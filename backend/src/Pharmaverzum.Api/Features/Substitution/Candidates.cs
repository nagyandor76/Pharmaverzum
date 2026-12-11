using Dapper;
using Npgsql;

namespace Pharmaverzum.Api.Features.Substitution;

/// <summary>
/// Kinek küldhet a gyógyszertár foglalási kérést egy igényre (Q33):
///  - Jelölt: Területe lefedi a gyógyszertárat, van az igénnyel időben átfedő Elérhetősége, és ebben az időben nincs foglalása;
///  - vagy Kapcsolat: elérhetőség és terület nélkül is, de foglalásütközés nélkül.
/// Privát profilú helyettes csak Kapcsolatként jöhet szóba.
/// Teljes egyezés: az átfedő elérhetőségek együtt lefedik az igény teljes idejét (Q44).
/// </summary>
public static class Candidates
{
    public record CandidateDto(
        long PharmacistId, string DisplayName, string Phone, int? HourlyRateHuf, string? EmploymentForm,
        short? YearsOfExperience, bool IsPrivate, bool IsConnected,
        string Match,                 // full | partial | none (csak Kapcsolat, elérhetőség nélkül)
        string? AvailabilitySummary,  // pl. "08:00–13:00, 20:00–08:00"
        decimal? AvgStars, int ReviewCount, int Points);

    private const string Sql =
        """
        WITH n AS (
            SELECT need.id, need.period, ph.id AS pharmacy_id, ph.county_id, ph.locality_id
            FROM need JOIN pharmacy ph ON ph.id = need.pharmacy_id
            WHERE need.id = @needId AND need.deleted_at IS NULL
        ),
        c AS (
            SELECT p.id AS pharmacist_id, pa.display_name, pa.phone, p.hourly_rate_huf, p.employment_form,
                   p.years_of_experience, p.is_private,
                   EXISTS (SELECT 1 FROM connection k WHERE k.pharmacy_id = n.pharmacy_id AND k.pharmacist_id = p.id) AS is_connected,
                   EXISTS (SELECT 1 FROM pharmacist_area a
                           WHERE a.pharmacist_id = p.id AND a.county_id = n.county_id
                             AND (a.locality_id IS NULL OR a.locality_id = n.locality_id)) AS in_area,
                   av.covered, av.summary, n.period AS need_period
            FROM n
            CROSS JOIN pharmacist p
            JOIN party pa ON pa.id = p.id
            LEFT JOIN LATERAL (
                SELECT range_agg(a.period) AS covered,
                       string_agg(to_char(a.start_time, 'HH24:MI') || '–' || to_char(a.end_time, 'HH24:MI'), ', ' ORDER BY a.start_time) AS summary
                FROM availability a
                WHERE a.pharmacist_id = p.id AND a.period && n.period
            ) av ON true
            WHERE p.is_locum
              AND (@pharmacistId::bigint IS NULL OR p.id = @pharmacistId)
              AND NOT EXISTS (SELECT 1 FROM booking b
                              WHERE b.pharmacist_id = p.id AND b.status = 'confirmed' AND b.period && n.period)
        )
        SELECT c.pharmacist_id, c.display_name, c.phone, c.hourly_rate_huf, c.employment_form, c.years_of_experience,
               c.is_private, c.is_connected,
               CASE WHEN c.covered IS NULL THEN 'none'
                    WHEN c.covered @> c.need_period THEN 'full'
                    ELSE 'partial' END AS match,
               c.summary AS availability_summary,
               r.avg_stars, COALESCE(r.review_count, 0) AS review_count, COALESCE(pt.points, 0) AS points
        FROM c
        LEFT JOIN pharmacist_rating r ON r.pharmacist_id = c.pharmacist_id
        LEFT JOIN pharmacist_points pt ON pt.pharmacist_id = c.pharmacist_id
        WHERE (c.in_area AND c.covered IS NOT NULL AND NOT c.is_private)
           OR c.is_connected
        ORDER BY (c.covered IS NOT NULL AND c.covered @> c.need_period) DESC,  -- teljes egyezés előre
                 (c.covered IS NOT NULL) DESC,
                 r.avg_stars DESC NULLS LAST, c.display_name
        """;

    public static Task<IEnumerable<CandidateDto>> ForNeedAsync(NpgsqlConnection conn, long needId, long? pharmacistId = null, NpgsqlTransaction? tx = null) =>
        conn.QueryAsync<CandidateDto>(Sql, new { needId, pharmacistId }, tx);
}
