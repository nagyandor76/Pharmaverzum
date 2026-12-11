using Dapper;
using Npgsql;
using Pharmaverzum.Api.Features.Auth;
using Pharmaverzum.Api.Infrastructure;

namespace Pharmaverzum.Api.Features.Messaging;

/// <summary>Üzenetszálak (egy gyógyszertár és egy gyógyszerész között egy) és harangértesítések.</summary>
public static class MessagingEndpoints
{
    public record ThreadDto(long Id, long CounterpartId, string CounterpartName, string? CounterpartPhone, string? LastMessage, DateTime? LastMessageAt, bool Unread);
    public record MessageDto(long Id, string Sender, bool Mine, string Body, long? AboutBookingId, DateTime CreatedAt);
    public record StartThread(long CounterpartId, string Body, long? AboutBookingId);
    public record SendMessage(string Body, long? AboutBookingId);
    public record NotificationDto(long Id, string Kind, string Text, string? LinkPath, DateTime CreatedAt, bool Read);
    public record NotificationsDto(int Unread, IEnumerable<NotificationDto> Items);

    public static IEndpointRouteBuilder MapMessagingEndpoints(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api").WithTags("Messaging").RequireAuthorization(Policies.LoggedIn);

        g.MapGet("/threads", async (HttpContext http, NpgsqlDataSource db) =>
        {
            var me = http.Party();
            var (mine, other, myRead) = Sides(me);
            await using var conn = await db.OpenConnectionAsync();
            return await conn.QueryAsync<ThreadDto>(
                $"""
                SELECT t.id, t.{other} AS counterpart_id, pa.display_name AS counterpart_name, pa.phone AS counterpart_phone,
                       (SELECT m.body FROM message m WHERE m.thread_id = t.id ORDER BY m.created_at DESC LIMIT 1) AS last_message,
                       t.last_message_at,
                       (t.last_message_at IS NOT NULL AND (t.{myRead} IS NULL OR t.{myRead} < t.last_message_at)
                        AND EXISTS (SELECT 1 FROM message m WHERE m.thread_id = t.id AND m.sender <> @mode AND m.created_at > COALESCE(t.{myRead}, '-infinity'))) AS unread
                FROM message_thread t JOIN party pa ON pa.id = t.{other}
                WHERE t.{mine} = @me
                ORDER BY t.last_message_at DESC NULLS LAST
                """, new { me = me.PartyId, mode = me.Mode });
        });

        g.MapGet("/threads/{id:long}/messages", async (long id, HttpContext http, NpgsqlDataSource db) =>
        {
            var me = http.Party();
            var (mine, _, myRead) = Sides(me);
            await using var conn = await db.OpenConnectionAsync();
            var n = await conn.ExecuteAsync($"UPDATE message_thread SET {myRead} = now() WHERE id = @id AND {mine} = @me", new { id, me = me.PartyId });
            if (n == 0) throw DomainException.NotFound("Az üzenetszál nem található.");
            return await conn.QueryAsync<MessageDto>(
                """
                SELECT id, sender, sender = @mode AS mine, body, about_booking_id, created_at
                FROM message WHERE thread_id = @id ORDER BY created_at
                """, new { id, mode = me.Mode });
        });

        // Új beszélgetés, vagy ha már van szál a párral, abba ír (egy pár = egy szál)
        g.MapPost("/threads", async (StartThread req, HttpContext http, NpgsqlDataSource db) =>
        {
            var me = http.Party();
            var body = RequireBody(req.Body);
            await using var conn = await db.OpenConnectionAsync();
            await using var tx = await conn.BeginTransactionAsync();
            var (pharmacyId, pharmacistId) = me.IsPharmacy ? (me.PartyId, req.CounterpartId) : (req.CounterpartId, me.PartyId);

            // A gyógyszertár csak a számára látható helyettesnek írhat (privát profil → csak Kapcsolat)
            var allowed = await conn.ExecuteScalarAsync<bool>(
                """
                SELECT EXISTS (SELECT 1 FROM pharmacy ph JOIN party pp ON pp.id = ph.id AND pp.username IS NOT NULL
                               JOIN pharmacist p ON p.id = @pharmacistId
                               WHERE ph.id = @pharmacyId
                                 AND (NOT p.is_private OR EXISTS (SELECT 1 FROM connection k WHERE k.pharmacy_id = ph.id AND k.pharmacist_id = p.id)))
                """, new { pharmacyId, pharmacistId }, tx);
            if (!allowed) throw DomainException.NotFound("A címzett nem található.");

            var threadId = await conn.ExecuteScalarAsync<long>(
                """
                INSERT INTO message_thread (pharmacy_id, pharmacist_id) VALUES (@pharmacyId, @pharmacistId)
                ON CONFLICT (pharmacy_id, pharmacist_id) DO UPDATE SET pharmacy_id = EXCLUDED.pharmacy_id
                RETURNING id
                """, new { pharmacyId, pharmacistId }, tx);
            await AddMessageAsync(conn, tx, threadId, me, body, req.AboutBookingId, req.CounterpartId);
            await tx.CommitAsync();
            return Results.Ok(new { threadId });
        });

        g.MapPost("/threads/{id:long}/messages", async (long id, SendMessage req, HttpContext http, NpgsqlDataSource db) =>
        {
            var me = http.Party();
            var (mine, other, _) = Sides(me);
            var body = RequireBody(req.Body);
            await using var conn = await db.OpenConnectionAsync();
            await using var tx = await conn.BeginTransactionAsync();
            var counterpart = await conn.ExecuteScalarAsync<long?>(
                $"SELECT {other} FROM message_thread WHERE id = @id AND {mine} = @me", new { id, me = me.PartyId }, tx)
                ?? throw DomainException.NotFound("Az üzenetszál nem található.");
            await AddMessageAsync(conn, tx, id, me, body, req.AboutBookingId, counterpart);
            await tx.CommitAsync();
            return Results.NoContent();
        });

        // ---------------- értesítések
        g.MapGet("/notifications", async (HttpContext http, NpgsqlDataSource db) =>
        {
            var me = http.Party().PartyId;
            await using var conn = await db.OpenConnectionAsync();
            var unread = await conn.ExecuteScalarAsync<int>(
                "SELECT count(*)::int FROM notification WHERE recipient_party_id = @me AND read_at IS NULL", new { me });
            var items = await conn.QueryAsync<NotificationDto>(
                """
                SELECT id, kind, text, link_path, created_at, read_at IS NOT NULL AS read
                FROM notification WHERE recipient_party_id = @me ORDER BY created_at DESC LIMIT 30
                """, new { me });
            return new NotificationsDto(unread, items);
        });

        g.MapPost("/notifications/read", async (HttpContext http, NpgsqlDataSource db) =>
        {
            await using var conn = await db.OpenConnectionAsync();
            await conn.ExecuteAsync("UPDATE notification SET read_at = now() WHERE recipient_party_id = @me AND read_at IS NULL",
                new { me = http.Party().PartyId });
            return Results.NoContent();
        });

        return app;
    }

    private static async Task AddMessageAsync(NpgsqlConnection conn, NpgsqlTransaction tx, long threadId, CurrentParty me, string body, long? aboutBookingId, long counterpartId)
    {
        // A hivatkozott foglalásnak ehhez a párhoz kell tartoznia
        if (aboutBookingId is not null)
        {
            var ok = await conn.ExecuteScalarAsync<bool>(
                """
                SELECT EXISTS (SELECT 1 FROM booking b JOIN need n ON n.id = b.need_id JOIN message_thread t ON t.id = @threadId
                               WHERE b.id = @aboutBookingId AND n.pharmacy_id = t.pharmacy_id AND b.pharmacist_id = t.pharmacist_id)
                """, new { threadId, aboutBookingId }, tx);
            if (!ok) aboutBookingId = null;
        }
        await conn.ExecuteAsync(
            "INSERT INTO message (thread_id, sender, body, about_booking_id) VALUES (@threadId, @mode, @body, @aboutBookingId)",
            new { threadId, mode = me.Mode, body, aboutBookingId }, tx);
        var (_, _, myRead) = Sides(me);
        await conn.ExecuteAsync($"UPDATE message_thread SET last_message_at = now(), {myRead} = now() WHERE id = @threadId", new { threadId }, tx);
        var senderName = await conn.ExecuteScalarAsync<string>("SELECT display_name FROM party WHERE id = @id", new { id = me.PartyId }, tx);
        await Notifier.NotifyAsync(conn, tx, counterpartId, "message_received", $"Új üzenet: {senderName}", "/uzenetek", email: false);
    }

    private static string RequireBody(string? body)
    {
        var b = body?.Trim();
        if (string.IsNullOrEmpty(b)) throw new DomainException("Az üzenet nem lehet üres.");
        if (b.Length > 5000) throw new DomainException("Az üzenet legfeljebb 5000 karakter lehet.");
        return b;
    }

    // oszlopnevek a belépett fél oldaláról — fix értékek, nem felhasználói bemenet
    private static (string Mine, string Other, string MyRead) Sides(CurrentParty me) => me.IsPharmacy
        ? ("pharmacy_id", "pharmacist_id", "pharmacy_last_read_at")
        : ("pharmacist_id", "pharmacy_id", "pharmacist_last_read_at");
}
