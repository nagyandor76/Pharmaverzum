using Dapper;
using Npgsql;
using Pharmaverzum.Api.Features.Auth;
using Pharmaverzum.Api.Infrastructure;

namespace Pharmaverzum.Api.Features.Substitution;

/// <summary>A gyógyszertár oldala: Igények, jelöltek, foglalási kérés küldése és visszavonása.</summary>
public static class NeedEndpoints
{
    public record NeedDto(
        long Id, DateOnly Day, string SlotType, TimeOnly StartTime, TimeOnly EndTime,
        string Status,                // open | pending | booked | unfilled (múltbeli, foglalás nélkül)
        long? RequestId, long? BookingId, long? PharmacistId, string? PharmacistName, string? PharmacistPhone, string? RequestNote);

    public record DayCountDto(DateOnly Day, int Available);
    public record PharmacyCalendarDto(IEnumerable<NeedDto> Needs, IEnumerable<DayCountDto> AvailableLocums, DateOnly Today, DateOnly HorizonEnd);
    public record CreateNeed(DateOnly Day, string SlotType, TimeOnly? StartTime, TimeOnly? EndTime);
    public record SendRequest(long PharmacistId, string? Note);

    internal const string NeedSelect =
        """
        SELECT n.id, n.day, n.slot_type, n.start_time, n.end_time,
               CASE WHEN b.id IS NOT NULL THEN 'booked'
                    WHEN n.day < @today THEN 'unfilled'
                    WHEN q.id IS NOT NULL THEN 'pending'
                    ELSE 'open' END AS status,
               q.id AS request_id, b.id AS booking_id,
               COALESCE(b.pharmacist_id, q.pharmacist_id) AS pharmacist_id,
               pa.display_name AS pharmacist_name, pa.phone AS pharmacist_phone, q.note AS request_note
        FROM need n
        LEFT JOIN booking b ON b.need_id = n.id AND b.status = 'confirmed'
        LEFT JOIN booking_request q ON q.need_id = n.id AND q.status = 'pending'
        LEFT JOIN party pa ON pa.id = COALESCE(b.pharmacist_id, q.pharmacist_id)
        WHERE n.deleted_at IS NULL
        """;

    public static IEndpointRouteBuilder MapNeedEndpoints(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api/pharmacy").WithTags("Pharmacy substitution").RequireAuthorization(Policies.Pharmacy);

        g.MapGet("/calendar", async (DateOnly from, DateOnly to, HttpContext http, NpgsqlDataSource db) =>
        {
            var pharmacyId = http.Party().PartyId;
            await using var conn = await db.OpenConnectionAsync();
            var needs = await conn.QueryAsync<NeedDto>(
                NeedSelect + " AND n.pharmacy_id = @pharmacyId AND n.day BETWEEN @from AND @to ORDER BY n.day, n.start_time",
                new { pharmacyId, from, to, today = Clock.Today });

            // Hány (a patika számára látható) helyettesnek van aznap szabad sávja a patika körzetében
            var counts = await conn.QueryAsync<DayCountDto>(
                """
                SELECT a.day, count(DISTINCT a.pharmacist_id)::int AS available
                FROM availability a
                JOIN pharmacist p ON p.id = a.pharmacist_id AND p.is_locum
                JOIN pharmacy ph ON ph.id = @pharmacyId
                WHERE a.day BETWEEN GREATEST(@from, @today) AND @to
                  AND EXISTS (SELECT 1 FROM pharmacist_area ar WHERE ar.pharmacist_id = p.id AND ar.county_id = ph.county_id
                                AND (ar.locality_id IS NULL OR ar.locality_id = ph.locality_id))
                  AND (NOT p.is_private OR EXISTS (SELECT 1 FROM connection k WHERE k.pharmacy_id = ph.id AND k.pharmacist_id = p.id))
                GROUP BY a.day ORDER BY a.day
                """, new { pharmacyId, from, to, today = Clock.Today });
            return new PharmacyCalendarDto(needs, counts, Clock.Today, Clock.PlanningHorizonEnd);
        });

        g.MapPost("/needs", async (CreateNeed req, HttpContext http, NpgsqlDataSource db) =>
        {
            Slots.RequirePlanningDay(req.Day);
            var (start, end) = Slots.Resolve(req.SlotType, req.StartTime, req.EndTime);
            await using var conn = await db.OpenConnectionAsync();
            var id = await conn.ExecuteScalarAsync<long>(
                """
                INSERT INTO need (pharmacy_id, day, slot_type, start_time, end_time)
                VALUES (@pharmacyId, @Day, @SlotType, @start, @end) RETURNING id
                """, new { pharmacyId = http.Party().PartyId, req.Day, req.SlotType, start, end });
            return Results.Ok(new { id });
        });

        g.MapGet("/needs/{id:long}", async (long id, HttpContext http, NpgsqlDataSource db) =>
        {
            await using var conn = await db.OpenConnectionAsync();
            return await LoadOwnNeedAsync(conn, null, id, http.Party().PartyId);
        });

        // Igény törlése csak nyitott állapotban (nincs függő kérés és visszaigazolt foglalás)
        g.MapDelete("/needs/{id:long}", async (long id, HttpContext http, NpgsqlDataSource db) =>
        {
            await using var conn = await db.OpenConnectionAsync();
            var need = await LoadOwnNeedAsync(conn, null, id, http.Party().PartyId);
            if (need.Status != "open") throw DomainException.Conflict("Csak nyitott igény törölhető. Előbb vonja vissza a kérést, illetve mondja le a foglalást.");
            await conn.ExecuteAsync("UPDATE need SET deleted_at = now() WHERE id = @id", new { id });
            return Results.NoContent();
        });

        g.MapGet("/needs/{id:long}/candidates", async (long id, HttpContext http, NpgsqlDataSource db) =>
        {
            await using var conn = await db.OpenConnectionAsync();
            await LoadOwnNeedAsync(conn, null, id, http.Party().PartyId);
            return await Candidates.ForNeedAsync(conn, id);
        });

        g.MapPost("/needs/{id:long}/requests", async (long id, SendRequest req, HttpContext http, NpgsqlDataSource db) =>
        {
            var pharmacyId = http.Party().PartyId;
            var note = string.IsNullOrWhiteSpace(req.Note) ? null : req.Note.Trim();
            if (note is { Length: > 500 }) throw new DomainException("A megjegyzés legfeljebb 500 karakter lehet.");

            await using var conn = await db.OpenConnectionAsync();
            await using var tx = await conn.BeginTransactionAsync();
            // sorzár az igényen, hogy két párhuzamos küldés ne versenyezzen
            await conn.ExecuteAsync("SELECT 1 FROM need WHERE id = @id FOR UPDATE", new { id }, tx);
            var need = await LoadOwnNeedAsync(conn, tx, id, pharmacyId);
            if (need.Day < Clock.Today) throw new DomainException("Múltbeli igényre nem küldhető kérés.");
            if (need.Status == "booked") throw DomainException.Conflict("Ez az igény már be van töltve.");
            if (need.Status == "pending") throw DomainException.Conflict("Ehhez az igényhez már van függő kérés. Előbb vonja vissza.");

            var candidate = (await Candidates.ForNeedAsync(conn, id, req.PharmacistId, tx)).SingleOrDefault();
            if (candidate is null)
                throw DomainException.Conflict("Ennek a helyettesnek nem küldhető kérés erre az igényre (nincs megfelelő elérhetősége vagy foglalt).");

            var requestId = await conn.ExecuteScalarAsync<long>(
                """
                INSERT INTO booking_request (need_id, pharmacist_id, note) VALUES (@id, @PharmacistId, @note) RETURNING id
                """, new { id, req.PharmacistId, note }, tx);

            var pharmacyName = await conn.ExecuteScalarAsync<string>("SELECT display_name FROM party WHERE id = @pharmacyId", new { pharmacyId }, tx);
            await Notifier.NotifyAsync(conn, tx, req.PharmacistId, "booking_request_received",
                $"Új foglalási kérés: {pharmacyName} – {Slots.Describe(need.Day, need.SlotType)}", "/foglalasok", email: true);
            await tx.CommitAsync();
            return Results.Ok(new { id = requestId });
        });

        g.MapPost("/requests/{id:long}/withdraw", async (long id, HttpContext http, NpgsqlDataSource db) =>
        {
            var pharmacyId = http.Party().PartyId;
            await using var conn = await db.OpenConnectionAsync();
            await using var tx = await conn.BeginTransactionAsync();
            var r = await conn.QuerySingleOrDefaultAsync<(long PharmacistId, DateOnly Day, string SlotType, string PharmacyName)>(
                """
                UPDATE booking_request q SET status = 'withdrawn', resolved_at = now()
                FROM need n, party pa
                WHERE q.id = @id AND q.status = 'pending' AND n.id = q.need_id AND n.pharmacy_id = @pharmacyId AND pa.id = n.pharmacy_id
                RETURNING q.pharmacist_id, n.day, n.slot_type, pa.display_name
                """, new { id, pharmacyId }, tx);
            if (r == default) throw DomainException.NotFound("Nincs ilyen függő kérés.");
            await Notifier.NotifyAsync(conn, tx, r.PharmacistId, "booking_request_withdrawn",
                $"Visszavont foglalási kérés: {r.PharmacyName} – {Slots.Describe(r.Day, r.SlotType)}", "/foglalasok", email: true);
            await tx.CommitAsync();
            return Results.NoContent();
        });

        return app;
    }

    internal static async Task<NeedDto> LoadOwnNeedAsync(NpgsqlConnection conn, NpgsqlTransaction? tx, long needId, long pharmacyId) =>
        await conn.QuerySingleOrDefaultAsync<NeedDto>(
            NeedSelect + " AND n.id = @needId AND n.pharmacy_id = @pharmacyId",
            new { needId, pharmacyId, today = Clock.Today }, tx)
        ?? throw DomainException.NotFound("Az igény nem található.");
}
