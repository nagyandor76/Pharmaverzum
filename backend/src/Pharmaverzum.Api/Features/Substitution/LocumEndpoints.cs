using Dapper;
using Npgsql;
using Pharmaverzum.Api.Features.Auth;
using Pharmaverzum.Api.Infrastructure;

namespace Pharmaverzum.Api.Features.Substitution;

/// <summary>
/// Helyettesek láthatósága (Q39):
///  - vendég: megyetérkép darabszámokkal és Toplista rövidített nevekkel;
///  - gyógyszertár: minden nyilvános helyettes, a privát profilúak közül csak a Kapcsolatai;
///  - gyógyszerész: csak a Toplista.
/// </summary>
public static class LocumEndpoints
{
    public record CountyCountDto(short CountyId, string CountyName, int Locums);
    public record ToplistRowDto(int Rank, long PharmacistId, string Name, string Area, int Points, decimal? AvgStars, int ReviewCount);
    public record LocumCardDto(
        long PharmacistId, string DisplayName, string Phone, int? HourlyRateHuf, string? EmploymentForm, short? YearsOfExperience,
        string Area, bool CoversMe, bool IsConnected, bool IsPrivate, decimal? AvgStars, int ReviewCount, int Points, int FreeDaysNext30);
    public record ReviewDto(short Stars, string? Text, string FromName, DateTime CreatedAt);
    public record AvailabilityDayDto(DateOnly Day, string SlotType, TimeOnly StartTime, TimeOnly EndTime);
    public record LocumDetailDto(LocumCardDto Card, string? Bio, IEnumerable<ReviewDto> Reviews, IEnumerable<AvailabilityDayDto> Availability);

    // Egy helyettes területe olvasható formában: "Budapest (XI., XII. kerület); Pest: Budaörs"
    private const string AreaText =
        """
        (SELECT string_agg(x.txt, '; ' ORDER BY x.sort_order) FROM (
            SELECT c.sort_order,
                   CASE WHEN bool_or(a.locality_id IS NULL) THEN c.name || ' (egész)'
                        ELSE c.name || ': ' || string_agg(l.name, ', ' ORDER BY l.district_number, l.name) END AS txt
            FROM pharmacist_area a JOIN county c ON c.id = a.county_id LEFT JOIN locality l ON l.id = a.locality_id
            WHERE a.pharmacist_id = p.id GROUP BY c.id, c.name, c.sort_order) x)
        """;

    private static string CardSql(string where) =>
        $"""
        SELECT p.id AS pharmacist_id, pa.display_name, pa.phone, p.hourly_rate_huf, p.employment_form, p.years_of_experience,
               COALESCE({AreaText}, '') AS area,
               EXISTS (SELECT 1 FROM pharmacist_area a WHERE a.pharmacist_id = p.id AND a.county_id = ph.county_id
                         AND (a.locality_id IS NULL OR a.locality_id = ph.locality_id)) AS covers_me,
               EXISTS (SELECT 1 FROM connection k WHERE k.pharmacy_id = ph.id AND k.pharmacist_id = p.id) AS is_connected,
               p.is_private, r.avg_stars, COALESCE(r.review_count, 0) AS review_count, COALESCE(pt.points, 0) AS points,
               (SELECT count(DISTINCT av.day)::int FROM availability av
                 WHERE av.pharmacist_id = p.id AND av.day BETWEEN @today AND @today + 30) AS free_days_next30
        FROM pharmacist p
        JOIN party pa ON pa.id = p.id
        JOIN pharmacy ph ON ph.id = @pharmacyId
        LEFT JOIN pharmacist_rating r ON r.pharmacist_id = p.id
        LEFT JOIN pharmacist_points pt ON pt.pharmacist_id = p.id
        WHERE p.is_locum
          AND (NOT p.is_private OR EXISTS (SELECT 1 FROM connection k WHERE k.pharmacy_id = ph.id AND k.pharmacist_id = p.id))
          {where}
        """;

    public static IEndpointRouteBuilder MapLocumEndpoints(this IEndpointRouteBuilder app)
    {
        // ---------------- nyilvános
        app.MapGet("/api/public/locum-map", async (NpgsqlDataSource db) =>
        {
            await using var conn = await db.OpenConnectionAsync();
            return await conn.QueryAsync<CountyCountDto>(
                """
                SELECT c.id AS county_id, c.name AS county_name,
                       (SELECT count(DISTINCT a.pharmacist_id)::int FROM pharmacist_area a
                          JOIN pharmacist p ON p.id = a.pharmacist_id AND p.is_locum AND NOT p.is_private
                        WHERE a.county_id = c.id) AS locums
                FROM county c ORDER BY c.sort_order
                """);
        }).WithTags("Public");

        app.MapGet("/api/toplist", async (string? sort, short? countyId, HttpContext http, NpgsqlDataSource db) =>
        {
            var guest = CurrentParty.From(http.User) is null;
            var order = sort == "rating" ? "t.avg_stars DESC NULLS LAST, t.review_count DESC, t.points DESC" : "t.points DESC, t.avg_stars DESC NULLS LAST";
            await using var conn = await db.OpenConnectionAsync();
            var rows = await conn.QueryAsync<ToplistRowDto>(
                $"""
                SELECT (row_number() OVER (ORDER BY {order}))::int AS rank, t.pharmacist_id, t.full_name AS name,
                       COALESCE({AreaText}, '') AS area, t.points, t.avg_stars, t.review_count
                FROM toplist t JOIN pharmacist p ON p.id = t.pharmacist_id
                WHERE @countyId::smallint IS NULL OR EXISTS (SELECT 1 FROM pharmacist_area a WHERE a.pharmacist_id = p.id AND a.county_id = @countyId)
                ORDER BY {order}
                LIMIT 100
                """, new { countyId });
            return guest ? rows.Select(r => r with { Name = MaskName(r.Name) }) : rows;
        }).WithTags("Public");

        // ---------------- gyógyszertár
        var g = app.MapGroup("/api/pharmacy/locums").WithTags("Locums").RequireAuthorization(Policies.Pharmacy);

        g.MapGet("", async (short? countyId, bool? coversMe, HttpContext http, NpgsqlDataSource db) =>
        {
            await using var conn = await db.OpenConnectionAsync();
            var rows = await conn.QueryAsync<LocumCardDto>(
                CardSql("AND (@countyId::smallint IS NULL OR EXISTS (SELECT 1 FROM pharmacist_area a WHERE a.pharmacist_id = p.id AND a.county_id = @countyId))")
                + " ORDER BY covers_me DESC, r.avg_stars DESC NULLS LAST, pa.display_name",
                new { pharmacyId = http.Party().PartyId, countyId, today = Clock.Today });
            return coversMe == true ? rows.Where(r => r.CoversMe) : rows;
        });

        g.MapGet("/{id:long}", async (long id, HttpContext http, NpgsqlDataSource db) =>
        {
            await using var conn = await db.OpenConnectionAsync();
            var card = await conn.QuerySingleOrDefaultAsync<LocumCardDto>(
                CardSql("AND p.id = @id"), new { pharmacyId = http.Party().PartyId, id, today = Clock.Today })
                ?? throw DomainException.NotFound("A helyettes nem található.");
            var bio = await conn.ExecuteScalarAsync<string?>("SELECT bio FROM pharmacist WHERE id = @id", new { id });
            var reviews = await conn.QueryAsync<ReviewDto>(
                """
                SELECT r.stars, r.text, ph.display_name AS from_name, r.created_at
                FROM review r JOIN booking b ON b.id = r.booking_id JOIN need n ON n.id = b.need_id JOIN party ph ON ph.id = n.pharmacy_id
                WHERE b.pharmacist_id = @id AND r.direction = 'pharmacy_to_pharmacist'
                ORDER BY r.created_at DESC LIMIT 50
                """, new { id });
            var avail = await conn.QueryAsync<AvailabilityDayDto>(
                """
                SELECT day, slot_type, start_time, end_time FROM availability
                WHERE pharmacist_id = @id AND day BETWEEN @today AND @horizon ORDER BY day, start_time
                """, new { id, today = Clock.Today, horizon = Clock.PlanningHorizonEnd });
            return new LocumDetailDto(card, bio, reviews, avail);
        });

        return app;
    }

    /// <summary>"Dr. Kovács Eszter" → "Dr. Kovács E."</summary>
    public static string MaskName(string name)
    {
        var parts = name.Split(' ', StringSplitOptions.RemoveEmptyEntries).ToList();
        if (parts.Count < 2) return name;
        var last = parts[^1];
        parts[^1] = last[..1] + ".";
        return string.Join(' ', parts);
    }
}
