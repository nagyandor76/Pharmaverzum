using Dapper;
using Npgsql;
using Pharmaverzum.Api.Features.Auth;
using Pharmaverzum.Api.Features.Substitution;
using Pharmaverzum.Api.Infrastructure;

namespace Pharmaverzum.Api.Features.Listings;

/// <summary>
/// Hirdetések nyilvános nézete: álláshirdetés, eladási hirdetés, apróhirdetés, valamint az álláskeresők.
///  - Nyilvános a hirdetés, ha aktív és nem járt le; eladási hirdetésből egyelőre csak az eladó (nem a kiadó) patika.
///  - A hirdető / kapcsolattartó neve mindenkinek látszik; telefon és e-mail csak belépve (vendégnek el sem küldjük).
///  - Anonim eladási hirdetésnél se név, se elérhetőség, se utcanév.
///  - Álláskereső: nyitott főállásra és nem privát profilú; a mezőit a saját beállítása szerint mutatjuk.
/// </summary>
public static class ListingEndpoints
{
    // ---------------- DTO-k
    public record JobPostingDto(
        long Id, string JobTitle, short WeeklyHours, string PharmacyName, string Place, string? SalaryText,
        DateOnly StartDate, string Description, DateTime PublishedAt, string? Phone, string? Email);

    public record JobSeekerDto(
        long Id, string Name, string Qualification, short? YearsOfExperience, string? Bio, string? Area, string? Phone, string? Email);

    public record SaleListingCardDto(
        long Id, string Title, string PharmacyType, string Place, long NetMonthlyRevenueHuf, long? AskingPriceHuf,
        string? PropertyTenure, long? MonthlyRentHuf, bool IncludesApartment, bool IsAnonymous, int ImageCount, DateTime PublishedAt);

    public record SaleListingDetailDto(
        SaleListingCardDto Card, string? Address, int? FloorAreaSqm, short? StaffCount, string? OpeningHours,
        int? PropertyAreaSqm, DateOnly? HandoverDate, string Description,
        string? ContactName, string? Phone, string? Email, DateTime ExpiresAt);

    public record ClassifiedAdDto(
        long Id, string Category, string OfferKind, string Title, string Description, long? PriceHuf, string Place,
        string ContactName, int SuccessfulDeals, int ImageCount, DateTime PublishedAt, string? Phone, string? Email);

    public record ListingCountsDto(int Jobs, int JobSeekers, int Sales, int Ads);
    public record SitemapItemDto(string Kind, long Id, DateTime UpdatedAt);

    // ---------------- közös SQL-darabok

    /// <summary>Hely olvasható formában: "Budapest XI. kerület", "Szeged, Csongrád-Csanád megye", "Baranya megye".</summary>
    private static string PlaceSql(string c, string l) =>
        $"""
        CASE WHEN {c}.is_capital THEN 'Budapest' || COALESCE(' ' || {l}.name, '')
             WHEN {l}.id IS NOT NULL THEN {l}.name || ', ' || {c}.name || ' megye'
             ELSE {c}.name || ' megye' END
        """;

    private const string PublicNow = "status = 'active' AND expires_at > now()";

    // A Helyettesek területe olvasható formában (ugyanaz, mint a toplistán)
    private const string AreaText =
        """
        (SELECT string_agg(x.txt, '; ' ORDER BY x.sort_order) FROM (
            SELECT c.sort_order,
                   CASE WHEN bool_or(a.locality_id IS NULL) THEN c.name || ' (egész)'
                        ELSE c.name || ': ' || string_agg(l.name, ', ' ORDER BY l.district_number, l.name) END AS txt
            FROM pharmacist_area a JOIN county c ON c.id = a.county_id LEFT JOIN locality l ON l.id = a.locality_id
            WHERE a.pharmacist_id = p.id GROUP BY c.id, c.name, c.sort_order) x)
        """;

    public static readonly string[] JobTitles = ["pharmacist", "head_pharmacist", "deputy_head_pharmacist"];
    public static readonly string[] Categories = ["furniture", "equipment", "service", "other"];
    public static readonly string[] OfferKinds = ["offer", "wanted"];
    public static readonly string[] PharmacyTypes = ["public", "branch", "dispensary"];
    public static readonly string[] Tenures = ["rented", "owned"];

    /// <summary>Láthatósági beállítás: 'public' mindenkinek, 'members' csak belépve, 'hidden' senkinek.</summary>
    public static bool Visible(string setting, bool loggedIn) => setting == "public" || (setting == "members" && loggedIn);

    private static string? Only(string? value, string[] allowed) => value is not null && allowed.Contains(value) ? value : null;

    public static IEndpointRouteBuilder MapListingEndpoints(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api/public").WithTags("Public listings");

        // ---------------- állásajánlat
        const string JobSql =
            """
            SELECT j.id, j.job_title, j.weekly_hours, pa.display_name AS pharmacy_name, {0} AS place, j.salary_text,
                   j.start_date, j.description, j.published_at,
                   CASE WHEN @loggedIn THEN pa.phone END AS phone, CASE WHEN @loggedIn THEN pa.email::text END AS email
            FROM job_posting j
            JOIN party pa ON pa.id = j.pharmacy_id
            JOIN county c ON c.id = j.county_id
            LEFT JOIN locality l ON l.id = j.locality_id
            WHERE j.{1}
            """;
        var jobSql = string.Format(JobSql, PlaceSql("c", "l"), PublicNow);

        g.MapGet("/jobs", async (short? countyId, string? jobTitle, HttpContext http, NpgsqlDataSource db) =>
        {
            await using var conn = await db.OpenConnectionAsync();
            return await conn.QueryAsync<JobPostingDto>(
                jobSql + """
                     AND (@countyId::smallint IS NULL OR j.county_id = @countyId)
                     AND (@jobTitle::text IS NULL OR j.job_title = @jobTitle)
                   ORDER BY j.published_at DESC
                   """,
                new { loggedIn = LoggedIn(http), countyId, jobTitle = Only(jobTitle, JobTitles) });
        });

        g.MapGet("/jobs/{id:long}", async (long id, HttpContext http, NpgsqlDataSource db) =>
        {
            await using var conn = await db.OpenConnectionAsync();
            return await conn.QuerySingleOrDefaultAsync<JobPostingDto>(jobSql + " AND j.id = @id", new { loggedIn = LoggedIn(http), id })
                ?? throw DomainException.NotFound("A hirdetés nem található vagy már nem aktív.");
        });

        // ---------------- álláskeresés
        g.MapGet("/job-seekers", async (short? countyId, HttpContext http, NpgsqlDataSource db) =>
        {
            var loggedIn = LoggedIn(http);
            await using var conn = await db.OpenConnectionAsync();
            var rows = await conn.QueryAsync<JobSeekerRow>(
                $"""
                SELECT p.id, pa.display_name, p.qualification, p.years_of_experience, p.bio, {AreaText} AS area,
                       pa.phone, pa.email::text AS email,
                       p.job_show_experience, p.job_show_bio, p.job_show_area, p.job_show_phone, p.job_show_email
                FROM pharmacist p JOIN party pa ON pa.id = p.id
                WHERE p.is_open_to_job AND NOT p.is_private
                  AND (@countyId::smallint IS NULL OR EXISTS (
                        SELECT 1 FROM pharmacist_area a WHERE a.pharmacist_id = p.id AND a.county_id = @countyId))
                ORDER BY pa.display_name
                """, new { countyId });
            return rows.Select(r => new JobSeekerDto(
                r.Id,
                loggedIn ? r.DisplayName : LocumEndpoints.MaskName(r.DisplayName),
                r.Qualification,
                Visible(r.JobShowExperience, loggedIn) ? r.YearsOfExperience : null,
                Visible(r.JobShowBio, loggedIn) ? r.Bio : null,
                Visible(r.JobShowArea, loggedIn) ? r.Area : null,
                Visible(r.JobShowPhone, loggedIn) ? r.Phone : null,
                Visible(r.JobShowEmail, loggedIn) ? r.Email : null));
        });

        // ---------------- eladó patikák
        const string SaleSql =
            """
            SELECT s.id, s.title, s.pharmacy_type,
                   CASE WHEN s.show_county_only THEN c.name || ' megye' ELSE {0} END AS place,
                   s.net_monthly_revenue_huf, s.asking_price_huf, s.property_tenure, s.monthly_rent_huf, s.includes_apartment,
                   s.is_anonymous, (SELECT count(*)::int FROM listing_image i WHERE i.sale_listing_id = s.id) AS image_count,
                   s.published_at,
                   s.postal_code, s.street_address, s.show_exact_address, s.show_county_only,
                   s.floor_area_sqm, s.staff_count, s.opening_hours, s.property_area_sqm, s.handover_date, s.description,
                   s.contact_name, s.contact_phone, s.contact_email::text AS contact_email, s.expires_at,
                   l.name AS locality_name, c.is_capital
            FROM sale_listing s
            JOIN county c ON c.id = s.county_id
            LEFT JOIN locality l ON l.id = s.locality_id
            WHERE s.{1} AND s.listing_kind = 'sale'
            """;
        var saleSql = string.Format(SaleSql, PlaceSql("c", "l"), PublicNow);

        g.MapGet("/sales", async (short? countyId, long? minRevenue, long? maxRevenue, long? maxPrice, string? tenure, string? pharmacyType,
            NpgsqlDataSource db) =>
        {
            await using var conn = await db.OpenConnectionAsync();
            var rows = await conn.QueryAsync<SaleRow>(
                saleSql + """
                     AND (@countyId::smallint IS NULL OR s.county_id = @countyId)
                     AND (@minRevenue::bigint IS NULL OR s.net_monthly_revenue_huf >= @minRevenue)
                     AND (@maxRevenue::bigint IS NULL OR s.net_monthly_revenue_huf <= @maxRevenue)
                     AND (@maxPrice::bigint IS NULL OR s.asking_price_huf IS NULL OR s.asking_price_huf <= @maxPrice)
                     AND (@tenure::text IS NULL OR s.property_tenure = @tenure)
                     AND (@pharmacyType::text IS NULL OR s.pharmacy_type = @pharmacyType)
                   ORDER BY s.published_at DESC
                   """,
                new { countyId, minRevenue, maxRevenue, maxPrice, tenure = Only(tenure, Tenures), pharmacyType = Only(pharmacyType, PharmacyTypes) });
            return rows.Select(r => r.Card());
        });

        g.MapGet("/sales/{id:long}", async (long id, HttpContext http, NpgsqlDataSource db) =>
        {
            var loggedIn = LoggedIn(http);
            await using var conn = await db.OpenConnectionAsync();
            var r = await conn.QuerySingleOrDefaultAsync<SaleRow>(saleSql + " AND s.id = @id", new { id })
                ?? throw DomainException.NotFound("A hirdetés nem található vagy már nem aktív.");
            var showContact = loggedIn && !r.IsAnonymous;
            // Pontos cím: csak ha a hirdető kérte, belépve, és nem anonim hirdetésnél
            var address = showContact && r.ShowExactAddress && !r.ShowCountyOnly && !string.IsNullOrWhiteSpace(r.StreetAddress)
                ? string.Join(", ", new[] { string.Join(" ", new[] { r.PostalCode, r.IsCapital ? "Budapest" : r.LocalityName }.Where(x => !string.IsNullOrEmpty(x))), r.StreetAddress }
                    .Where(x => !string.IsNullOrEmpty(x)))
                : null;
            return new SaleListingDetailDto(
                r.Card(), address, r.FloorAreaSqm, r.StaffCount, r.OpeningHours, r.PropertyAreaSqm, r.HandoverDate, r.Description,
                r.IsAnonymous ? null : r.ContactName,
                showContact ? r.ContactPhone : null,
                showContact ? r.ContactEmail : null,
                r.ExpiresAt);
        });

        // ---------------- apróhirdetések
        const string AdSql =
            """
            SELECT a.id, a.category, a.offer_kind, a.title, a.description, a.price_huf, {0} AS place,
                   COALESCE(NULLIF(a.contact_name, ''), pa.display_name) AS contact_name, a.successful_deals,
                   (SELECT count(*)::int FROM listing_image i WHERE i.classified_ad_id = a.id) AS image_count, a.published_at,
                   CASE WHEN @loggedIn THEN a.contact_phone END AS phone, CASE WHEN @loggedIn THEN pa.email::text END AS email
            FROM classified_ad a
            JOIN party pa ON pa.id = a.owner_party_id
            JOIN county c ON c.id = a.county_id
            LEFT JOIN locality l ON l.id = a.locality_id
            WHERE a.{1}
            """;
        var adSql = string.Format(AdSql, PlaceSql("c", "l"), PublicNow);

        g.MapGet("/ads", async (string? category, string? kind, short? countyId, HttpContext http, NpgsqlDataSource db) =>
        {
            await using var conn = await db.OpenConnectionAsync();
            return await conn.QueryAsync<ClassifiedAdDto>(
                adSql + """
                    AND (@category::text IS NULL OR a.category = @category)
                    AND (@kind::text IS NULL OR a.offer_kind = @kind)
                    AND (@countyId::smallint IS NULL OR a.county_id = @countyId)
                  ORDER BY a.published_at DESC
                  """,
                new { loggedIn = LoggedIn(http), category = Only(category, Categories), kind = Only(kind, OfferKinds), countyId });
        });

        g.MapGet("/ads/{id:long}", async (long id, HttpContext http, NpgsqlDataSource db) =>
        {
            await using var conn = await db.OpenConnectionAsync();
            return await conn.QuerySingleOrDefaultAsync<ClassifiedAdDto>(adSql + " AND a.id = @id", new { loggedIn = LoggedIn(http), id })
                ?? throw DomainException.NotFound("A hirdetés nem található vagy már nem aktív.");
        });

        // ---------------- kezdőlap és sitemap
        g.MapGet("/listing-counts", async (NpgsqlDataSource db) =>
        {
            await using var conn = await db.OpenConnectionAsync();
            return await conn.QuerySingleAsync<ListingCountsDto>(
                $"""
                SELECT (SELECT count(*)::int FROM job_posting WHERE {PublicNow}) AS jobs,
                       (SELECT count(*)::int FROM pharmacist WHERE is_open_to_job AND NOT is_private) AS job_seekers,
                       (SELECT count(*)::int FROM sale_listing WHERE {PublicNow} AND listing_kind = 'sale') AS sales,
                       (SELECT count(*)::int FROM classified_ad WHERE {PublicNow}) AS ads
                """);
        });

        // Csak a hirdetések; az álláskeresők nem kerülnek a sitemapbe.
        g.MapGet("/sitemap-items", async (NpgsqlDataSource db) =>
        {
            await using var conn = await db.OpenConnectionAsync();
            return await conn.QueryAsync<SitemapItemDto>(
                $"""
                SELECT 'job' AS kind, id, updated_at FROM job_posting WHERE {PublicNow}
                UNION ALL SELECT 'sale', id, updated_at FROM sale_listing WHERE {PublicNow} AND listing_kind = 'sale'
                UNION ALL SELECT 'ad', id, updated_at FROM classified_ad WHERE {PublicNow}
                ORDER BY 1, 2
                """);
        });

        return app;
    }

    private static bool LoggedIn(HttpContext http) => CurrentParty.From(http.User) is not null;

    private sealed record JobSeekerRow(
        long Id, string DisplayName, string Qualification, short? YearsOfExperience, string? Bio, string? Area, string? Phone, string? Email,
        string JobShowExperience, string JobShowBio, string JobShowArea, string JobShowPhone, string JobShowEmail);

    private sealed class SaleRow
    {
        public long Id { get; init; }
        public string Title { get; init; } = "";
        public string PharmacyType { get; init; } = "";
        public string Place { get; init; } = "";
        public long NetMonthlyRevenueHuf { get; init; }
        public long? AskingPriceHuf { get; init; }
        public string? PropertyTenure { get; init; }
        public long? MonthlyRentHuf { get; init; }
        public bool IncludesApartment { get; init; }
        public bool IsAnonymous { get; init; }
        public int ImageCount { get; init; }
        public DateTime PublishedAt { get; init; }
        public string? PostalCode { get; init; }
        public string? StreetAddress { get; init; }
        public bool ShowExactAddress { get; init; }
        public bool ShowCountyOnly { get; init; }
        public int? FloorAreaSqm { get; init; }
        public short? StaffCount { get; init; }
        public string? OpeningHours { get; init; }
        public int? PropertyAreaSqm { get; init; }
        public DateOnly? HandoverDate { get; init; }
        public string Description { get; init; } = "";
        public string? ContactName { get; init; }
        public string? ContactPhone { get; init; }
        public string? ContactEmail { get; init; }
        public DateTime ExpiresAt { get; init; }
        public string? LocalityName { get; init; }
        public bool IsCapital { get; init; }

        public SaleListingCardDto Card() => new(
            Id, Title, PharmacyType, Place, NetMonthlyRevenueHuf, AskingPriceHuf, PropertyTenure, MonthlyRentHuf,
            IncludesApartment, IsAnonymous, ImageCount, PublishedAt);
    }
}
