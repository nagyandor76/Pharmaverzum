using System.Diagnostics;
using System.Net;
using System.Net.Http.Json;
using System.Net.Sockets;
using Dapper;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;

namespace Pharmaverzum.Api.Tests;

/// <summary>
/// Teszt-alkalmazás valódi Postgres-protokollal. Ha a TEST_DATABASE_URL meg van adva (pl. CI-ben valódi Postgres,
/// migrálva és demóadattal), azt használja; különben elindítja a tools/devdb PGlite-szervert (Docker nélkül).
/// </summary>
public sealed class TestApp : IAsyncLifetime
{
    private Process? _devDb;
    private WebApplicationFactory<Program>? _factory;
    private static int _seq;

    public NpgsqlDataSource Db => _factory!.Services.GetRequiredService<NpgsqlDataSource>();

    public async Task InitializeAsync()
    {
        var url = Environment.GetEnvironmentVariable("TEST_DATABASE_URL");
        if (string.IsNullOrEmpty(url)) url = await StartDevDbAsync();
        _factory = new WebApplicationFactory<Program>().WithWebHostBuilder(b => b.UseSetting("DATABASE_URL", url));
        _ = _factory.Server; // indítás
    }

    public Task DisposeAsync()
    {
        _factory?.Dispose();
        if (_devDb is { HasExited: false }) _devDb.Kill(entireProcessTree: true);
        return Task.CompletedTask;
    }

    public HttpClient Client() => _factory!.CreateClient(new WebApplicationFactoryClientOptions { HandleCookies = true });

    public async Task<HttpClient> LoginAsync(string username, string mode)
    {
        var c = Client();
        var res = await c.PostAsJsonAsync("/api/auth/login", new { username, mode });
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        return c;
    }

    public async Task<T> ScalarAsync<T>(string sql, object? args = null)
    {
        await using var conn = await Db.OpenConnectionAsync();
        return await conn.ExecuteScalarAsync<T>(sql, args);
    }

    public async Task ExecAsync(string sql, object? args = null)
    {
        await using var conn = await Db.OpenConnectionAsync();
        await conn.ExecuteAsync(sql, args);
    }

    public static string Unique(string prefix) => $"{prefix}{Interlocked.Increment(ref _seq)}_{Guid.NewGuid():N}"[..(prefix.Length + 16)];

    /// <summary>Új, regisztrált gyógyszertár Budapest XI. kerületben (vagy a megadott kerületben).</summary>
    public async Task<(long Id, string Username)> NewPharmacyAsync(int district = 11)
    {
        var username = Unique("ph");
        var id = await ScalarAsync<long>(
            """
            WITH p AS (INSERT INTO party (kind, username, registered_at, display_name, phone, email)
                       VALUES ('pharmacy', @username, now(), 'Teszt Patika ' || @username, '+36 1 000', @username || '@t.hu') RETURNING id)
            INSERT INTO pharmacy (id, pharmacy_type, county_id, locality_id, contact_name)
            SELECT p.id, 'public', 1, (SELECT id FROM locality WHERE county_id = 1 AND district_number = @district), 'Teszt Elek' FROM p
            RETURNING id
            """, new { username, district });
        return (id, username);
    }

    /// <summary>Új helyettes, akinek a Területe a megadott budapesti kerület.</summary>
    public async Task<(long Id, string Username)> NewLocumAsync(int district = 11, bool isPrivate = false, int? rate = 6000)
    {
        var username = Unique("pm");
        var id = await ScalarAsync<long>(
            """
            WITH p AS (INSERT INTO party (kind, username, registered_at, display_name, phone, email)
                       VALUES ('pharmacist', @username, now(), 'Dr. Teszt ' || @username, '+36 30 000', @username || '@t.hu') RETURNING id),
                 x AS (INSERT INTO pharmacist (id, is_private, hourly_rate_huf, employment_form) SELECT id, @isPrivate, @rate, 'invoicing' FROM p)
            INSERT INTO pharmacist_area (pharmacist_id, county_id, locality_id)
            SELECT p.id, 1, (SELECT id FROM locality WHERE county_id = 1 AND district_number = @district) FROM p
            RETURNING pharmacist_id
            """, new { username, district, isPrivate, rate });
        return (id, username);
    }

    private async Task<string> StartDevDbAsync()
    {
        var root = AppContext.BaseDirectory;
        while (root is not null && !File.Exists(Path.Combine(root, "tools", "devdb", "server.mjs")))
            root = Path.GetDirectoryName(root);
        if (root is null) throw new InvalidOperationException("Nem található a tools/devdb/server.mjs; adja meg a TEST_DATABASE_URL-t.");

        var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        var port = ((IPEndPoint)listener.LocalEndpoint).Port;
        listener.Stop();

        var psi = new ProcessStartInfo("node", $"tools/devdb/server.mjs --seed --port {port}")
        {
            WorkingDirectory = root,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            UseShellExecute = false,
        };
        var proc = Process.Start(psi)!;
        var ready = new TaskCompletionSource<string>();
        var log = new System.Text.StringBuilder();
        proc.OutputDataReceived += (_, e) =>
        {
            if (e.Data is null) return;
            log.AppendLine(e.Data);
            if (e.Data.StartsWith("READY ")) ready.TrySetResult(e.Data[6..]);
        };
        proc.ErrorDataReceived += (_, e) => { if (e.Data is not null) log.AppendLine(e.Data); };
        proc.Exited += (_, _) => ready.TrySetException(new InvalidOperationException("A devdb leállt:\n" + log));
        proc.EnableRaisingEvents = true;
        proc.BeginOutputReadLine();
        proc.BeginErrorReadLine();

        var done = await Task.WhenAny(ready.Task, Task.Delay(TimeSpan.FromSeconds(90)));
        if (done != ready.Task) { proc.Kill(true); throw new TimeoutException("A devdb nem indult el:\n" + log); }
        _devDb = proc;
        return await ready.Task;
    }
}

[CollectionDefinition("app")]
public sealed class AppCollection : ICollectionFixture<TestApp>;
