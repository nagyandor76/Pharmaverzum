using System.Security.Claims;
using Dapper;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Npgsql;

namespace Pharmaverzum.Api.Features.Auth;

/// <summary>
/// Ideiglenes, felhasználónév-alapú belépés (ADR 0002). Ez az egyetlen hely, amit a nagy rendszer
/// azonosításának bekötésekor cserélni kell; a többi kód csak a <see cref="CurrentParty"/>-t használja.
/// </summary>
public static class AuthEndpoints
{
    public const string ModePharmacy = "pharmacy";
    public const string ModePharmacist = "pharmacist";

    public record LoginRequest(string Username, string Mode);
    public record SessionDto(long PartyId, string Mode, string DisplayName);

    public static IEndpointRouteBuilder MapAuthEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/auth").WithTags("Auth");

        group.MapPost("/login", async (LoginRequest req, NpgsqlDataSource db, HttpContext http) =>
        {
            if (req.Mode is not (ModePharmacy or ModePharmacist))
                return Results.BadRequest(new { error = "Ismeretlen belépési mód." });
            if (string.IsNullOrWhiteSpace(req.Username))
                return Results.BadRequest(new { error = "Adja meg a felhasználónevét." });

            await using var conn = await db.OpenConnectionAsync();
            var party = await conn.QuerySingleOrDefaultAsync<SessionDto>(
                """
                SELECT id AS party_id, kind AS mode, display_name
                FROM party
                WHERE username = @username::citext AND kind = @mode
                """,
                new { username = req.Username.Trim(), mode = req.Mode });

            if (party is null)
                return Results.Json(new { error = "Nincs ilyen felhasználónév ebben a belépési módban." }, statusCode: 401);

            var identity = new ClaimsIdentity(
                [
                    new Claim(ClaimTypes.NameIdentifier, party.PartyId.ToString()),
                    new Claim(ClaimTypes.Role, party.Mode),
                    new Claim(ClaimTypes.Name, party.DisplayName),
                ],
                CookieAuthenticationDefaults.AuthenticationScheme);
            await http.SignInAsync(CookieAuthenticationDefaults.AuthenticationScheme, new ClaimsPrincipal(identity));
            return Results.Ok(party);
        });

        group.MapPost("/logout", async (HttpContext http) =>
        {
            await http.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);
            return Results.NoContent();
        });

        // Vendégnek is 200: { session: null }, hogy a szerveroldali renderelés egyszerűen el tudja dönteni a módot.
        group.MapGet("/me", (HttpContext http) =>
        {
            var current = CurrentParty.From(http.User);
            return Results.Ok(new
            {
                session = current is null ? null : new SessionDto(current.PartyId, current.Mode, http.User.Identity!.Name ?? ""),
            });
        });

        return app;
    }
}

/// <summary>A belépett szereplő; vendégnél null.</summary>
public sealed record CurrentParty(long PartyId, string Mode)
{
    public bool IsPharmacy => Mode == AuthEndpoints.ModePharmacy;
    public bool IsPharmacist => Mode == AuthEndpoints.ModePharmacist;

    public static CurrentParty? From(ClaimsPrincipal user)
    {
        if (user.Identity?.IsAuthenticated != true) return null;
        var id = user.FindFirstValue(ClaimTypes.NameIdentifier);
        var mode = user.FindFirstValue(ClaimTypes.Role);
        return long.TryParse(id, out var partyId) && mode is not null ? new CurrentParty(partyId, mode) : null;
    }
}
