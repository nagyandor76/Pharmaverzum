using Npgsql;

namespace Pharmaverzum.Api.Infrastructure;

/// <summary>
/// Postgres-kapcsolat. A kapcsolati adatot a DATABASE_URL környezeti változóból veszi
/// (Railway és dbmate formátum: postgresql://user:pass@host:port/db?sslmode=...),
/// vagy a ConnectionStrings:Default beállításból (Npgsql formátum).
/// </summary>
public static class Database
{
    public static string ResolveConnectionString(IConfiguration config)
    {
        var url = config["DATABASE_URL"];
        var cs = !string.IsNullOrWhiteSpace(url)
            ? FromUrl(url)
            : config.GetConnectionString("Default")
              ?? throw new InvalidOperationException("Nincs adatbázis-kapcsolat: DATABASE_URL vagy ConnectionStrings:Default szükséges.");

        var builder = new NpgsqlConnectionStringBuilder(cs)
        {
            // Az időpontok helyi (budapesti) idő szerint tárolódnak; a localtimestamp ehhez igazodik.
            Timezone = "Europe/Budapest",
        };
        return builder.ConnectionString;
    }

    public static string FromUrl(string url)
    {
        var uri = new Uri(url);
        var userInfo = uri.UserInfo.Split(':', 2);
        var builder = new NpgsqlConnectionStringBuilder
        {
            Host = uri.Host,
            Port = uri.IsDefaultPort || uri.Port <= 0 ? 5432 : uri.Port,
            Database = Uri.UnescapeDataString(uri.AbsolutePath.TrimStart('/')),
            Username = Uri.UnescapeDataString(userInfo[0]),
            Password = userInfo.Length > 1 ? Uri.UnescapeDataString(userInfo[1]) : null,
        };

        var query = System.Web.HttpUtility.ParseQueryString(uri.Query);
        var sslMode = query["sslmode"];
        if (!string.IsNullOrEmpty(sslMode) && Enum.TryParse<SslMode>(sslMode.Replace("-", ""), ignoreCase: true, out var mode))
            builder.SslMode = mode;

        return builder.ConnectionString;
    }

    public static IServiceCollection AddDatabase(this IServiceCollection services, IConfiguration config)
    {
        DapperSetup.Configure();

        var dataSource = new NpgsqlDataSourceBuilder(ResolveConnectionString(config)).Build();
        services.AddSingleton(dataSource);
        return services;
    }
}
