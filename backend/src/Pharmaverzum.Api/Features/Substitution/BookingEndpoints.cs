using Dapper;
using Npgsql;
using Pharmaverzum.Api.Features.Auth;
using Pharmaverzum.Api.Infrastructure;

namespace Pharmaverzum.Api.Features.Substitution;

/// <summary>
/// Kérések és foglalások mindkét oldalról: listák, elfogadás / elutasítás (helyettes),
/// lemondás és értékelés (mindkét fél).
/// </summary>
public static class BookingEndpoints
{
    public const int ReviewWindowDays = 14;

    /// <summary>
    /// Egy sor a „Kérések és foglalások” listában. State:
    ///  request_pending | request_missed (elmaradt) | request_declined | request_withdrawn | request_superseded |
    ///  booking_upcoming | booking_completed | booking_cancelled
    /// </summary>
    public record ItemDto(
        string State, long RequestId, long? BookingId, long NeedId,
        DateOnly Day, string SlotType, TimeOnly StartTime, TimeOnly EndTime,
        long PharmacyId, string PharmacyName, string? PharmacyPhone,
        long PharmacistId, string PharmacistName, string? PharmacistPhone,
        string? Note, string? CancelledBy, DateTime CreatedAt,
        bool CanReview, short? MyReviewStars, bool HasConflict);

    public record ReviewRequest(short Stars, string? Text);

    private const string ItemsSql =
        """
        SELECT CASE
                 WHEN b.id IS NOT NULL AND b.status = 'cancelled' THEN 'booking_cancelled'
                 WHEN b.id IS NOT NULL AND upper(b.period) <= @now THEN 'booking_completed'
                 WHEN b.id IS NOT NULL THEN 'booking_upcoming'
                 WHEN q.status = 'pending' AND n.day < @today THEN 'request_missed'
                 ELSE 'request_' || q.status
               END AS state,
               q.id AS request_id, b.id AS booking_id, n.id AS need_id,
               n.day, n.slot_type, n.start_time, n.end_time,
               n.pharmacy_id, ph.display_name AS pharmacy_name, ph.phone AS pharmacy_phone,
               q.pharmacist_id, pm.display_name AS pharmacist_name, pm.phone AS pharmacist_phone,
               q.note, b.cancelled_by, q.created_at,
               (b.status = 'confirmed' AND upper(b.period) <= @now
                 AND upper(b.period) > @now - make_interval(days => @window)
                 AND my.id IS NULL) IS TRUE AS can_review,
               my.stars AS my_review_stars,
               (q.status = 'pending' AND EXISTS (
                   SELECT 1 FROM booking ob WHERE ob.pharmacist_id = q.pharmacist_id AND ob.status = 'confirmed'
                     AND ob.period && n.period)) AS has_conflict
        FROM booking_request q
        JOIN need n ON n.id = q.need_id
        JOIN party ph ON ph.id = n.pharmacy_id
        JOIN party pm ON pm.id = q.pharmacist_id
        LEFT JOIN booking b ON b.request_id = q.id
        LEFT JOIN review my ON my.booking_id = b.id AND my.direction = @direction
        WHERE (n.deleted_at IS NULL OR b.id IS NOT NULL)
        """;

    public static IEndpointRouteBuilder MapBookingEndpoints(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api/bookings").WithTags("Requests and bookings").RequireAuthorization(Policies.LoggedIn);

        // A belépett fél összes kérése és foglalása (a felület fülekre bontja)
        g.MapGet("", async (HttpContext http, NpgsqlDataSource db) =>
        {
            var me = http.Party();
            await using var conn = await db.OpenConnectionAsync();
            var filter = me.IsPharmacy ? " AND n.pharmacy_id = @partyId" : " AND q.pharmacist_id = @partyId";
            return await conn.QueryAsync<ItemDto>(
                ItemsSql + filter + " ORDER BY n.day DESC, n.start_time DESC",
                new { partyId = me.PartyId, now = Clock.Now, today = Clock.Today, window = ReviewWindowDays, direction = Direction(me) });
        });

        // ---------------- helyettes: elfogadás / elutasítás
        g.MapPost("/requests/{id:long}/accept", async (long id, HttpContext http, NpgsqlDataSource db) =>
        {
            var me = RequirePharmacist(http);
            await using var conn = await db.OpenConnectionAsync();
            await using var tx = await conn.BeginTransactionAsync();
            var r = await conn.QuerySingleOrDefaultAsync<(long NeedId, long PharmacyId, DateOnly Day, string SlotType, string PharmacistName)>(
                """
                SELECT q.need_id, n.pharmacy_id, n.day, n.slot_type, pa.display_name
                FROM booking_request q JOIN need n ON n.id = q.need_id JOIN party pa ON pa.id = q.pharmacist_id
                WHERE q.id = @id AND q.pharmacist_id = @me AND q.status = 'pending'
                FOR UPDATE OF q
                """, new { id, me = me.PartyId }, tx);
            if (r == default) throw DomainException.NotFound("Nincs ilyen függő kérés.");
            if (r.Day < Clock.Today) throw DomainException.Conflict("Ez a kérés elmaradt, már nem fogadható el.");

            long bookingId;
            try
            {
                bookingId = await conn.ExecuteScalarAsync<long>(
                    """
                    INSERT INTO booking (request_id, need_id, pharmacist_id, period)
                    SELECT q.id, q.need_id, q.pharmacist_id, n.period
                    FROM booking_request q JOIN need n ON n.id = q.need_id WHERE q.id = @id
                    RETURNING id
                    """, new { id }, tx);
            }
            catch (PostgresException e) when (e.SqlState == PostgresErrorCodes.ExclusionViolation)
            {
                throw DomainException.Conflict("Ütközik egy visszaigazolt foglalásával.");
            }

            await conn.ExecuteAsync("UPDATE booking_request SET status = 'accepted', resolved_at = now() WHERE id = @id", new { id }, tx);
            await conn.ExecuteAsync(
                """
                INSERT INTO connection (pharmacy_id, pharmacist_id, first_booking_id)
                VALUES (@PharmacyId, @me, @bookingId) ON CONFLICT DO NOTHING
                """, new { r.PharmacyId, me = me.PartyId, bookingId }, tx);
            await Notifier.NotifyAsync(conn, tx, r.PharmacyId, "booking_request_accepted",
                $"{r.PharmacistName} elfogadta a foglalási kérést – {Slots.Describe(r.Day, r.SlotType)}", "/foglalasok", email: true);

            // A helyettes vele ütköző többi függő kérése automatikusan elutasítódik (Q34)
            var superseded = await conn.QueryAsync<(long PharmacyId, DateOnly Day, string SlotType)>(
                """
                UPDATE booking_request q SET status = 'superseded', resolved_at = now()
                FROM need n, booking b
                WHERE q.pharmacist_id = @me AND q.status = 'pending' AND q.id <> @id
                  AND n.id = q.need_id AND b.id = @bookingId AND n.period && b.period
                RETURNING n.pharmacy_id, n.day, n.slot_type
                """, new { me = me.PartyId, id, bookingId }, tx);
            foreach (var s in superseded)
                await Notifier.NotifyAsync(conn, tx, s.PharmacyId, "booking_request_superseded",
                    $"{r.PharmacistName} erre az időre már máshol vállalt helyettesítést, a kérés automatikusan elutasítva – {Slots.Describe(s.Day, s.SlotType)}",
                    "/foglalasok", email: true);

            await tx.CommitAsync();
            return Results.Ok(new { bookingId });
        });

        g.MapPost("/requests/{id:long}/decline", async (long id, HttpContext http, NpgsqlDataSource db) =>
        {
            var me = RequirePharmacist(http);
            await using var conn = await db.OpenConnectionAsync();
            await using var tx = await conn.BeginTransactionAsync();
            var r = await conn.QuerySingleOrDefaultAsync<(long PharmacyId, DateOnly Day, string SlotType, string PharmacistName)>(
                """
                UPDATE booking_request q SET status = 'declined', resolved_at = now()
                FROM need n, party pa
                WHERE q.id = @id AND q.pharmacist_id = @me AND q.status = 'pending' AND n.id = q.need_id AND pa.id = q.pharmacist_id
                RETURNING n.pharmacy_id, n.day, n.slot_type, pa.display_name
                """, new { id, me = me.PartyId }, tx);
            if (r == default) throw DomainException.NotFound("Nincs ilyen függő kérés.");
            await Notifier.NotifyAsync(conn, tx, r.PharmacyId, "booking_request_declined",
                $"{r.PharmacistName} elutasította a foglalási kérést – {Slots.Describe(r.Day, r.SlotType)}", "/foglalasok", email: true);
            await tx.CommitAsync();
            return Results.NoContent();
        });

        // ---------------- mindkét fél: lemondás (bármikor, amíg nem teljesült — Q37)
        g.MapPost("/{id:long}/cancel", async (long id, HttpContext http, NpgsqlDataSource db) =>
        {
            var me = http.Party();
            await using var conn = await db.OpenConnectionAsync();
            await using var tx = await conn.BeginTransactionAsync();
            var b = await conn.QuerySingleOrDefaultAsync<(long PharmacyId, long PharmacistId, DateOnly Day, string SlotType, string PharmacyName, string PharmacistName)>(
                """
                UPDATE booking b SET status = 'cancelled', cancelled_at = now(), cancelled_by = @mode
                FROM need n, party ph, party pm
                WHERE b.id = @id AND b.status = 'confirmed' AND upper(b.period) > @now
                  AND n.id = b.need_id AND ph.id = n.pharmacy_id AND pm.id = b.pharmacist_id
                  AND ((@mode = 'pharmacy' AND n.pharmacy_id = @me) OR (@mode = 'pharmacist' AND b.pharmacist_id = @me))
                RETURNING n.pharmacy_id, b.pharmacist_id, n.day, n.slot_type, ph.display_name, pm.display_name
                """, new { id, me = me.PartyId, mode = me.Mode, now = Clock.Now }, tx);
            if (b == default) throw DomainException.NotFound("Nincs ilyen lemondható foglalás.");
            var (recipient, who) = me.IsPharmacy ? (b.PharmacistId, b.PharmacyName) : (b.PharmacyId, b.PharmacistName);
            await Notifier.NotifyAsync(conn, tx, recipient, "booking_cancelled",
                $"{who} lemondta a foglalást – {Slots.Describe(b.Day, b.SlotType)}", "/foglalasok", email: true);
            await tx.CommitAsync();
            return Results.NoContent();
        });

        // ---------------- mindkét fél: értékelés (teljesített foglalás után 14 napig, egyszer — Q38)
        g.MapPost("/{id:long}/review", async (long id, ReviewRequest req, HttpContext http, NpgsqlDataSource db) =>
        {
            var me = http.Party();
            if (req.Stars is < 1 or > 5) throw new DomainException("Az értékelés 1–5 csillag lehet.");
            var text = string.IsNullOrWhiteSpace(req.Text) ? null : req.Text.Trim();
            if (text is { Length: > 2000 }) throw new DomainException("A vélemény legfeljebb 2000 karakter lehet.");

            await using var conn = await db.OpenConnectionAsync();
            await using var tx = await conn.BeginTransactionAsync();
            var b = await conn.QuerySingleOrDefaultAsync<(long PharmacyId, long PharmacistId, DateTime EndsAt)>(
                """
                SELECT n.pharmacy_id, b.pharmacist_id, upper(b.period)
                FROM booking b JOIN need n ON n.id = b.need_id
                WHERE b.id = @id AND b.status = 'confirmed'
                  AND ((@mode = 'pharmacy' AND n.pharmacy_id = @me) OR (@mode = 'pharmacist' AND b.pharmacist_id = @me))
                """, new { id, me = me.PartyId, mode = me.Mode }, tx);
            if (b == default) throw DomainException.NotFound("Nincs ilyen foglalás.");
            if (b.EndsAt > Clock.Now) throw new DomainException("Csak teljesített foglalás értékelhető.");
            if (b.EndsAt < Clock.Now.AddDays(-ReviewWindowDays))
                throw new DomainException($"Az értékelésre a foglalás után {ReviewWindowDays} nap áll rendelkezésre, ez lejárt.");

            try
            {
                await conn.ExecuteAsync(
                    "INSERT INTO review (booking_id, direction, stars, text) VALUES (@id, @direction, @Stars, @text)",
                    new { id, direction = Direction(me), req.Stars, text }, tx);
            }
            catch (PostgresException e) when (e.SqlState == PostgresErrorCodes.UniqueViolation)
            {
                throw DomainException.Conflict("Ezt a foglalást már értékelte; az értékelés nem módosítható.");
            }
            await Notifier.NotifyAsync(conn, tx, me.IsPharmacy ? b.PharmacistId : b.PharmacyId, "review_received",
                $"Új értékelést kapott ({req.Stars} csillag).", "/profil", email: false);
            await tx.CommitAsync();
            return Results.NoContent();
        });

        return app;
    }

    private static string Direction(CurrentParty me) => me.IsPharmacy ? "pharmacy_to_pharmacist" : "pharmacist_to_pharmacy";

    private static CurrentParty RequirePharmacist(HttpContext http)
    {
        var me = http.Party();
        return me.IsPharmacist ? me : throw DomainException.Forbidden("Ezt csak a helyettes teheti meg.");
    }
}
