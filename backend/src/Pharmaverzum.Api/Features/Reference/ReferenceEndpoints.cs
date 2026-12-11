using Dapper;
using Npgsql;

namespace Pharmaverzum.Api.Features.Reference;

public static class ReferenceEndpoints
{
    public record CountyDto(short Id, string Name, bool IsCapital);
    public record LocalityDto(int Id, short CountyId, string Name, string Kind, short? DistrictNumber);
    public record HolidayDto(DateOnly Day, string Name);

    public static IEndpointRouteBuilder MapReferenceEndpoints(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api/ref").WithTags("Reference");

        g.MapGet("/counties", async (NpgsqlDataSource db) =>
        {
            await using var conn = await db.OpenConnectionAsync();
            return await conn.QueryAsync<CountyDto>("SELECT id, name, is_capital FROM county ORDER BY sort_order");
        });

        // Budapestnél kerületek (sorszám szerint), máshol települések: előbb városok, utána községek, ábécérendben
        g.MapGet("/counties/{countyId:int}/localities", async (short countyId, NpgsqlDataSource db) =>
        {
            await using var conn = await db.OpenConnectionAsync();
            return await conn.QueryAsync<LocalityDto>(
                """
                SELECT id, county_id, name, kind, district_number
                FROM locality WHERE county_id = @countyId
                ORDER BY district_number NULLS LAST, (kind = 'town') DESC, name COLLATE "C"
                """, new { countyId });
        });

        g.MapGet("/holidays", async (DateOnly from, DateOnly to, NpgsqlDataSource db) =>
        {
            await using var conn = await db.OpenConnectionAsync();
            return await conn.QueryAsync<HolidayDto>(
                "SELECT day, name FROM public_holiday WHERE day BETWEEN @from AND @to ORDER BY day", new { from, to });
        });

        return app;
    }
}
