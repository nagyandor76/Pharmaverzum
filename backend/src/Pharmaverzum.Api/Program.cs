using Dapper;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.DataProtection.KeyManagement;
using Npgsql;
using Pharmaverzum.Api.Features.Auth;
using Pharmaverzum.Api.Features.Listings;
using Pharmaverzum.Api.Features.Messaging;
using Pharmaverzum.Api.Features.Profiles;
using Pharmaverzum.Api.Features.Reference;
using Pharmaverzum.Api.Features.Substitution;
using Pharmaverzum.Api.Infrastructure;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddDatabase(builder.Configuration);
builder.Services.AddOpenApi();
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<DomainExceptionHandler>();

builder.Services.AddDataProtection().SetApplicationName("Pharmaverzum");
builder.Services.AddSingleton<Microsoft.Extensions.Options.IConfigureOptions<KeyManagementOptions>>(sp =>
    new Microsoft.Extensions.Options.ConfigureOptions<KeyManagementOptions>(o =>
        o.XmlRepository = new PostgresXmlRepository(sp.GetRequiredService<NpgsqlDataSource>())));

builder.Services
    .AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme)
    .AddCookie(o =>
    {
        o.Cookie.Name = "pv_session";
        o.Cookie.HttpOnly = true;
        o.Cookie.SameSite = SameSiteMode.Lax;
        o.Cookie.SecurePolicy = CookieSecurePolicy.SameAsRequest;
        o.ExpireTimeSpan = TimeSpan.FromDays(30);
        o.SlidingExpiration = true;
        // API: átirányítás helyett státuszkód
        o.Events.OnRedirectToLogin = ctx => { ctx.Response.StatusCode = 401; return Task.CompletedTask; };
        o.Events.OnRedirectToAccessDenied = ctx => { ctx.Response.StatusCode = 403; return Task.CompletedTask; };
    });
builder.Services.AddAuthorizationBuilder().AddPharmaverzumPolicies();

var app = builder.Build();

app.UseExceptionHandler();
app.UseAuthentication();
app.UseAuthorization();

app.MapOpenApi("/api/openapi.json");

app.MapGet("/api/health", async (NpgsqlDataSource db) =>
{
    await using var conn = await db.OpenConnectionAsync();
    var ok = await conn.ExecuteScalarAsync<int>("SELECT 1");
    return Results.Ok(new { status = ok == 1 ? "ok" : "db-error" });
}).WithTags("Health");

app.MapAuthEndpoints();
app.MapReferenceEndpoints();
app.MapProfileEndpoints();
app.MapAvailabilityEndpoints();
app.MapNeedEndpoints();
app.MapBookingEndpoints();
app.MapLocumEndpoints();
app.MapMessagingEndpoints();
app.MapListingEndpoints();

app.Run();

public partial class Program;
