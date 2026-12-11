using Microsoft.AspNetCore.Authorization;

namespace Pharmaverzum.Api.Features.Auth;

public static class Policies
{
    public const string Pharmacy = "pharmacy";
    public const string Pharmacist = "pharmacist";
    public const string LoggedIn = "logged-in";

    public static AuthorizationBuilder AddPharmaverzumPolicies(this AuthorizationBuilder auth) => auth
        .AddPolicy(Pharmacy, p => p.RequireRole(AuthEndpoints.ModePharmacy))
        .AddPolicy(Pharmacist, p => p.RequireRole(AuthEndpoints.ModePharmacist))
        .AddPolicy(LoggedIn, p => p.RequireAuthenticatedUser());

    /// <summary>A belépett szereplő; csak jogosultsághoz kötött végpontokon hívható.</summary>
    public static CurrentParty Party(this HttpContext http) =>
        CurrentParty.From(http.User) ?? throw new InvalidOperationException("Nincs belépett szereplő.");
}
