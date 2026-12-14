using Dapper;
using Npgsql;
using Pharmaverzum.Api.Features.Auth;
using Pharmaverzum.Api.Infrastructure;

namespace Pharmaverzum.Api.Features.Profiles;

public static class ProfileEndpoints
{
    public record PharmacistProfile(
        long Id, string Username, string DisplayName, string Phone, string Email, string? NotificationEmail,
        string? Bio, short? YearsOfExperience, bool IsLocum, bool IsOpenToJob, bool IsPrivate,
        int? HourlyRateHuf, string? EmploymentForm, string Qualification,
        string JobShowExperience, string JobShowBio, string JobShowArea, string JobShowPhone, string JobShowEmail);

    public record PharmacistProfileUpdate(
        string DisplayName, string Phone, string Email, string? NotificationEmail,
        string? Bio, short? YearsOfExperience, bool IsLocum, bool IsOpenToJob, bool IsPrivate,
        int? HourlyRateHuf, string? EmploymentForm, string? Qualification = null,
        string? JobShowExperience = null, string? JobShowBio = null, string? JobShowArea = null,
        string? JobShowPhone = null, string? JobShowEmail = null);

    public record PharmacyProfile(
        long Id, string Username, string DisplayName, string? Phone, string? Email, string? NotificationEmail,
        string PharmacyType, short CountyId, string CountyName, int? LocalityId, string? LocalityName,
        string? PostalCode, string? StreetAddress, string? ContactName);

    public record PharmacyProfileUpdate(
        string DisplayName, string Phone, string? Email, string? NotificationEmail,
        string PharmacyType, string? PostalCode, string? StreetAddress, string ContactName);

    public record AreaItem(short CountyId, int? LocalityId);
    public record AreaItemDto(short CountyId, string CountyName, int? LocalityId, string? LocalityName);

    public static IEndpointRouteBuilder MapProfileEndpoints(this IEndpointRouteBuilder app)
    {
        // ---------------- gyógyszerész
        var pm = app.MapGroup("/api/pharmacist").WithTags("Pharmacist profile").RequireAuthorization(Policies.Pharmacist);

        pm.MapGet("/profile", async (HttpContext http, NpgsqlDataSource db) =>
        {
            await using var conn = await db.OpenConnectionAsync();
            return await conn.QuerySingleAsync<PharmacistProfile>(
                """
                SELECT p.id, pa.username::text AS username, pa.display_name, pa.phone, pa.email::text AS email,
                       pa.notification_email::text AS notification_email, p.bio, p.years_of_experience,
                       p.is_locum, p.is_open_to_job, p.is_private, p.hourly_rate_huf, p.employment_form, p.qualification,
                       p.job_show_experience, p.job_show_bio, p.job_show_area, p.job_show_phone, p.job_show_email
                FROM pharmacist p JOIN party pa ON pa.id = p.id WHERE p.id = @id
                """, new { id = http.Party().PartyId });
        });

        pm.MapPut("/profile", async (PharmacistProfileUpdate u, HttpContext http, NpgsqlDataSource db) =>
        {
            Require(!string.IsNullOrWhiteSpace(u.DisplayName), "A név kötelező.");
            Require(!string.IsNullOrWhiteSpace(u.Phone), "A telefonszám kötelező.");
            Require(!string.IsNullOrWhiteSpace(u.Email), "Az e-mail cím kötelező.");
            Require(u.HourlyRateHuf is null or > 0, "Az óradíj pozitív szám legyen, vagy hagyja üresen.");
            Require(u.EmploymentForm is null or "invoicing" or "simplified", "Ismeretlen foglalkoztatási forma.");
            Require(u.Qualification is null or "pharmacist" or "assistant", "Ismeretlen végzettség.");
            foreach (var v in new[] { u.JobShowExperience, u.JobShowBio, u.JobShowArea })
                Require(v is null or "public" or "members" or "hidden", "Ismeretlen láthatósági beállítás.");
            foreach (var v in new[] { u.JobShowPhone, u.JobShowEmail })
                Require(v is null or "members" or "hidden", "A telefonszám és az e-mail cím nem lehet nyilvános.");

            var id = http.Party().PartyId;
            await using var conn = await db.OpenConnectionAsync();
            await using var tx = await conn.BeginTransactionAsync();
            await conn.ExecuteAsync(
                """
                UPDATE party SET display_name = @DisplayName, phone = @Phone, email = @Email,
                       notification_email = NULLIF(@NotificationEmail, ''), updated_at = now()
                WHERE id = @id
                """, new { u.DisplayName, u.Phone, u.Email, u.NotificationEmail, id }, tx);
            await conn.ExecuteAsync(
                """
                UPDATE pharmacist SET bio = @Bio, years_of_experience = @YearsOfExperience, is_locum = @IsLocum,
                       is_open_to_job = @IsOpenToJob, is_private = @IsPrivate, hourly_rate_huf = @HourlyRateHuf,
                       employment_form = @EmploymentForm, qualification = COALESCE(@Qualification, qualification),
                       job_show_experience = COALESCE(@JobShowExperience, job_show_experience),
                       job_show_bio = COALESCE(@JobShowBio, job_show_bio),
                       job_show_area = COALESCE(@JobShowArea, job_show_area),
                       job_show_phone = COALESCE(@JobShowPhone, job_show_phone),
                       job_show_email = COALESCE(@JobShowEmail, job_show_email)
                WHERE id = @id
                """, new { u.Bio, u.YearsOfExperience, u.IsLocum, u.IsOpenToJob, u.IsPrivate, u.HourlyRateHuf, u.EmploymentForm,
                       u.Qualification, u.JobShowExperience, u.JobShowBio, u.JobShowArea, u.JobShowPhone, u.JobShowEmail, id }, tx);
            await tx.CommitAsync();
            return Results.NoContent();
        });

        pm.MapGet("/area", async (HttpContext http, NpgsqlDataSource db) =>
        {
            await using var conn = await db.OpenConnectionAsync();
            return await conn.QueryAsync<AreaItemDto>(
                """
                SELECT a.county_id, c.name AS county_name, a.locality_id, l.name AS locality_name
                FROM pharmacist_area a JOIN county c ON c.id = a.county_id LEFT JOIN locality l ON l.id = a.locality_id
                WHERE a.pharmacist_id = @id
                ORDER BY c.sort_order, l.district_number NULLS LAST, l.name
                """, new { id = http.Party().PartyId });
        });

        // A teljes Területet cseréli. Ha egy megye egészként szerepel, az ott felsorolt települések feleslegesek → elhagyjuk.
        pm.MapPut("/area", async (List<AreaItem> items, HttpContext http, NpgsqlDataSource db) =>
        {
            var id = http.Party().PartyId;
            var wholeCounties = items.Where(i => i.LocalityId is null).Select(i => i.CountyId).ToHashSet();
            var normalized = items
                .Where(i => i.LocalityId is null || !wholeCounties.Contains(i.CountyId))
                .DistinctBy(i => (i.CountyId, i.LocalityId))
                .ToList();

            await using var conn = await db.OpenConnectionAsync();
            await using var tx = await conn.BeginTransactionAsync();
            await conn.ExecuteAsync("DELETE FROM pharmacist_area WHERE pharmacist_id = @id", new { id }, tx);
            foreach (var i in normalized)
            {
                try
                {
                    await conn.ExecuteAsync(
                        "INSERT INTO pharmacist_area (pharmacist_id, county_id, locality_id) VALUES (@id, @CountyId, @LocalityId)",
                        new { id, i.CountyId, i.LocalityId }, tx);
                }
                catch (PostgresException e) when (e.SqlState == PostgresErrorCodes.ForeignKeyViolation)
                {
                    throw new DomainException("A kiválasztott település nem az adott megyéhez tartozik.");
                }
            }
            await tx.CommitAsync();
            return Results.NoContent();
        });

        // ---------------- gyógyszertár
        var ph = app.MapGroup("/api/pharmacy").WithTags("Pharmacy profile").RequireAuthorization(Policies.Pharmacy);

        ph.MapGet("/profile", async (HttpContext http, NpgsqlDataSource db) =>
        {
            await using var conn = await db.OpenConnectionAsync();
            return await conn.QuerySingleAsync<PharmacyProfile>(
                """
                SELECT p.id, pa.username::text AS username, pa.display_name, pa.phone, pa.email::text AS email,
                       pa.notification_email::text AS notification_email, p.pharmacy_type, p.county_id, c.name AS county_name,
                       p.locality_id, l.name AS locality_name, p.postal_code, p.street_address, p.contact_name
                FROM pharmacy p JOIN party pa ON pa.id = p.id JOIN county c ON c.id = p.county_id
                LEFT JOIN locality l ON l.id = p.locality_id
                WHERE p.id = @id
                """, new { id = http.Party().PartyId });
        });

        // A helyszín (megye, település) a patikalistából jön, itt nem szerkeszthető.
        ph.MapPut("/profile", async (PharmacyProfileUpdate u, HttpContext http, NpgsqlDataSource db) =>
        {
            Require(!string.IsNullOrWhiteSpace(u.DisplayName), "A gyógyszertár neve kötelező.");
            Require(!string.IsNullOrWhiteSpace(u.Phone), "A telefonszám kötelező.");
            Require(!string.IsNullOrWhiteSpace(u.ContactName), "A kapcsolattartó neve kötelező.");
            Require(u.PharmacyType is "public" or "branch" or "dispensary", "Ismeretlen gyógyszertártípus.");
            Require(string.IsNullOrEmpty(u.PostalCode) || System.Text.RegularExpressions.Regex.IsMatch(u.PostalCode, "^[0-9]{4}$"), "Az irányítószám 4 számjegy.");

            var id = http.Party().PartyId;
            await using var conn = await db.OpenConnectionAsync();
            await using var tx = await conn.BeginTransactionAsync();
            await conn.ExecuteAsync(
                """
                UPDATE party SET display_name = @DisplayName, phone = @Phone, email = NULLIF(@Email, ''),
                       notification_email = NULLIF(@NotificationEmail, ''), updated_at = now()
                WHERE id = @id
                """, new { u.DisplayName, u.Phone, u.Email, u.NotificationEmail, id }, tx);
            await conn.ExecuteAsync(
                """
                UPDATE pharmacy SET pharmacy_type = @PharmacyType, postal_code = NULLIF(@PostalCode, ''),
                       street_address = @StreetAddress, contact_name = @ContactName
                WHERE id = @id
                """, new { u.PharmacyType, u.PostalCode, u.StreetAddress, u.ContactName, id }, tx);
            await tx.CommitAsync();
            return Results.NoContent();
        });

        return app;
    }

    private static void Require(bool condition, string message)
    {
        if (!condition) throw new DomainException(message);
    }
}
