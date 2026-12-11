using Dapper;
using Npgsql;
using Pharmaverzum.Api.Features.Auth;
using Pharmaverzum.Api.Infrastructure;

namespace Pharmaverzum.Api.Features.Substitution;

/// <summary>A gyógyszerész Naptára: Elérhetőségek, és mellettük a foglalások és függő kérések.</summary>
public static class AvailabilityEndpoints
{
    public record AvailabilityDto(long Id, DateOnly Day, string SlotType, TimeOnly StartTime, TimeOnly EndTime);
    public record CalendarBookingDto(long BookingId, DateOnly Day, string SlotType, TimeOnly StartTime, TimeOnly EndTime, long PharmacyId, string PharmacyName);
    public record CalendarRequestDto(long RequestId, DateOnly Day, string SlotType, TimeOnly StartTime, TimeOnly EndTime, long PharmacyId, string PharmacyName);
    public record CalendarDto(
        IEnumerable<AvailabilityDto> Availability, IEnumerable<CalendarBookingDto> Bookings,
        IEnumerable<CalendarRequestDto> PendingRequests, DateOnly Today, DateOnly HorizonEnd);

    public record CreateAvailability(DateOnly Day, string SlotType, TimeOnly? StartTime, TimeOnly? EndTime);
    public record BulkAvailability(DateOnly From, DateOnly To, int[] Weekdays, string SlotType, TimeOnly? StartTime, TimeOnly? EndTime);
    public record BulkResult(int Created, int Skipped);

    public static IEndpointRouteBuilder MapAvailabilityEndpoints(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api/pharmacist/calendar").WithTags("Pharmacist calendar").RequireAuthorization(Policies.Pharmacist);

        g.MapGet("", async (DateOnly from, DateOnly to, HttpContext http, NpgsqlDataSource db) =>
        {
            var id = http.Party().PartyId;
            await using var conn = await db.OpenConnectionAsync();
            var avail = await conn.QueryAsync<AvailabilityDto>(
                """
                SELECT id, day, slot_type, start_time, end_time FROM availability
                WHERE pharmacist_id = @id AND day BETWEEN @from AND @to ORDER BY day, start_time
                """, new { id, from, to });
            var bookings = await conn.QueryAsync<CalendarBookingDto>(
                """
                SELECT b.id AS booking_id, n.day, n.slot_type, n.start_time, n.end_time, n.pharmacy_id, pa.display_name AS pharmacy_name
                FROM booking b JOIN need n ON n.id = b.need_id JOIN party pa ON pa.id = n.pharmacy_id
                WHERE b.pharmacist_id = @id AND b.status = 'confirmed' AND n.day BETWEEN @from AND @to
                ORDER BY n.day, n.start_time
                """, new { id, from, to });
            var requests = await conn.QueryAsync<CalendarRequestDto>(
                """
                SELECT q.id AS request_id, n.day, n.slot_type, n.start_time, n.end_time, n.pharmacy_id, pa.display_name AS pharmacy_name
                FROM booking_request q JOIN need n ON n.id = q.need_id JOIN party pa ON pa.id = n.pharmacy_id
                WHERE q.pharmacist_id = @id AND q.status = 'pending' AND n.day BETWEEN @from AND @to
                ORDER BY n.day, n.start_time
                """, new { id, from, to });
            return new CalendarDto(avail, bookings, requests, Clock.Today, Clock.PlanningHorizonEnd);
        });

        g.MapPost("/availability", async (CreateAvailability req, HttpContext http, NpgsqlDataSource db) =>
        {
            Slots.RequirePlanningDay(req.Day);
            var (start, end) = Slots.Resolve(req.SlotType, req.StartTime, req.EndTime);
            await using var conn = await db.OpenConnectionAsync();
            try
            {
                var id = await conn.ExecuteScalarAsync<long>(
                    """
                    INSERT INTO availability (pharmacist_id, day, slot_type, start_time, end_time)
                    VALUES (@pharmacistId, @Day, @SlotType, @start, @end) RETURNING id
                    """, new { pharmacistId = http.Party().PartyId, req.Day, req.SlotType, start, end });
                return Results.Ok(new AvailabilityDto(id, req.Day, req.SlotType, start, end));
            }
            catch (PostgresException e) when (e.SqlState == PostgresErrorCodes.ExclusionViolation)
            {
                throw DomainException.Conflict("Ez az idősáv átfed egy már megadott elérhetőségével.");
            }
        });

        // Gyors kitöltés: az ütköző napokat kihagyja (Q43).
        g.MapPost("/availability/bulk", async (BulkAvailability req, HttpContext http, NpgsqlDataSource db) =>
        {
            if (req.Weekdays is not { Length: > 0 }) throw new DomainException("Válasszon legalább egy napot a héten.");
            if (req.To < req.From) throw new DomainException("Az időszak vége nem lehet a kezdete előtt.");
            var from = req.From < Clock.Today ? Clock.Today : req.From;
            var to = req.To > Clock.PlanningHorizonEnd ? Clock.PlanningHorizonEnd : req.To;
            var (start, end) = Slots.Resolve(req.SlotType, req.StartTime, req.EndTime);

            // ISO hét napjai: 1 = hétfő … 7 = vasárnap
            var days = new List<DateOnly>();
            for (var d = from; d <= to; d = d.AddDays(1))
                if (req.Weekdays.Contains(d.DayOfWeek == DayOfWeek.Sunday ? 7 : (int)d.DayOfWeek)) days.Add(d);

            await using var conn = await db.OpenConnectionAsync();
            var created = await conn.ExecuteAsync(
                """
                INSERT INTO availability (pharmacist_id, day, slot_type, start_time, end_time)
                SELECT @pharmacistId, d, @SlotType, @start, @end
                FROM unnest(@days::date[]) AS d
                WHERE NOT EXISTS (
                    SELECT 1 FROM availability a
                    WHERE a.pharmacist_id = @pharmacistId
                      AND a.period && tsrange(d + @start::time,
                                              CASE WHEN @end::time <= @start::time THEN (d + 1) + @end::time ELSE d + @end::time END, '[)'))
                  -- az előző nap esti ügyelete is ütközhet, ezt a fenti átfedés kezeli; két egymás utáni új ügyelet nem fed át
                """, new { pharmacistId = http.Party().PartyId, req.SlotType, start, end, days = days.ToArray() });
            return new BulkResult(created, days.Count - created);
        });

        g.MapDelete("/availability/{id:long}", async (long id, HttpContext http, NpgsqlDataSource db) =>
        {
            await using var conn = await db.OpenConnectionAsync();
            var n = await conn.ExecuteAsync(
                "DELETE FROM availability WHERE id = @id AND pharmacist_id = @pharmacistId AND day >= @today",
                new { id, pharmacistId = http.Party().PartyId, today = Clock.Today });
            return n == 1 ? Results.NoContent() : throw DomainException.NotFound("Az elérhetőség nem található, vagy már elmúlt.");
        });

        return app;
    }
}
