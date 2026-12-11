using System.Data;
using Dapper;
using Microsoft.AspNetCore.Diagnostics;
using Npgsql;

namespace Pharmaverzum.Api.Infrastructure;

/// <summary>Budapesti helyi idő. Az adatbázis is helyi idő szerint, időzóna nélkül tárol.</summary>
public static class Clock
{
    private static readonly TimeZoneInfo Budapest = TimeZoneInfo.FindSystemTimeZoneById("Europe/Budapest");

    public static DateTime Now => TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, Budapest);
    public static DateOnly Today => DateOnly.FromDateTime(Now);

    /// <summary>Elérhetőség és igény legfeljebb ennyi hónapra előre rögzíthető.</summary>
    public const int PlanningHorizonMonths = 3;
    public static DateOnly PlanningHorizonEnd => Today.AddMonths(PlanningHorizonMonths);
}

/// <summary>Üzleti szabálysértés; a felhasználónak szóló magyar üzenettel.</summary>
public sealed class DomainException(string message, int statusCode = StatusCodes.Status400BadRequest) : Exception(message)
{
    public int StatusCode { get; } = statusCode;

    public static DomainException NotFound(string what = "A keresett elem nem található.") => new(what, StatusCodes.Status404NotFound);
    public static DomainException Conflict(string message) => new(message, StatusCodes.Status409Conflict);
    public static DomainException Forbidden(string message = "Ehhez nincs jogosultsága.") => new(message, StatusCodes.Status403Forbidden);
}

public sealed class DomainExceptionHandler : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext http, Exception exception, CancellationToken ct)
    {
        var (status, message) = exception switch
        {
            DomainException d => (d.StatusCode, d.Message),
            // Az adatbázis kényszerei (pl. átfedő foglalás) utolsó védvonalként
            PostgresException { SqlState: PostgresErrorCodes.ExclusionViolation } => (409, "Időbeli ütközés egy meglévő bejegyzéssel."),
            PostgresException { SqlState: PostgresErrorCodes.UniqueViolation } => (409, "Ez már létezik."),
            BadHttpRequestException => (400, "Hibás kérés."),
            _ => (0, ""),
        };
        if (status == 0) return false;
        http.Response.StatusCode = status;
        await http.Response.WriteAsJsonAsync(new { error = message }, ct);
        return true;
    }
}

public static class DapperSetup
{
    public static void Configure()
    {
        DefaultTypeMap.MatchNamesWithUnderscores = true;
        SqlMapper.AddTypeHandler(new DateOnlyHandler());
        SqlMapper.AddTypeHandler(new TimeOnlyHandler());
    }

    private sealed class DateOnlyHandler : SqlMapper.TypeHandler<DateOnly>
    {
        public override void SetValue(IDbDataParameter parameter, DateOnly value) => parameter.Value = value;
        public override DateOnly Parse(object value) => value switch
        {
            DateOnly d => d,
            DateTime dt => DateOnly.FromDateTime(dt),
            _ => DateOnly.Parse(value.ToString()!),
        };
    }

    private sealed class TimeOnlyHandler : SqlMapper.TypeHandler<TimeOnly>
    {
        public override void SetValue(IDbDataParameter parameter, TimeOnly value) => parameter.Value = value;
        public override TimeOnly Parse(object value) => value switch
        {
            TimeOnly t => t,
            TimeSpan ts => TimeOnly.FromTimeSpan(ts),
            DateTime dt => TimeOnly.FromDateTime(dt),
            _ => TimeOnly.Parse(value.ToString()!),
        };
    }
}

/// <summary>
/// Harangértesítés, és ha kell, e-mail az outboxba (az első verzió nem küldi ki, Q17).
/// Mindig a hívó tranzakciójában fut, hogy az értesítés az üzleti változással együtt rögzüljön.
/// </summary>
public static class Notifier
{
    public static async Task NotifyAsync(
        NpgsqlConnection conn, NpgsqlTransaction tx,
        long recipientPartyId, string kind, string text, string? linkPath, bool email)
    {
        var notificationId = await conn.ExecuteScalarAsync<long>(
            """
            INSERT INTO notification (recipient_party_id, kind, text, link_path)
            VALUES (@recipientPartyId, @kind, @text, @linkPath)
            RETURNING id
            """,
            new { recipientPartyId, kind, text, linkPath }, tx);

        if (!email) return;
        await conn.ExecuteAsync(
            """
            INSERT INTO email_outbox (recipient_party_id, notification_id, to_email, subject, body_text)
            SELECT p.id, @notificationId, COALESCE(p.notification_email, p.email), 'Pharmaverzum: ' || @text, @text
            FROM party p
            WHERE p.id = @recipientPartyId AND COALESCE(p.notification_email, p.email) IS NOT NULL
            """,
            new { recipientPartyId, notificationId, text }, tx);
    }
}
