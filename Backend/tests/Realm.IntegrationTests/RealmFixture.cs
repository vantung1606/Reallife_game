using System.Collections.Concurrent;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using Realm.Api.Auth;
using Realm.Migrations;

namespace Realm.IntegrationTests;

public sealed class FakeMailbox : IEmailSender
{
    public ConcurrentDictionary<string, string> LastBody { get; } = new();
    public Task SendAsync(string to, string subject, string body, CancellationToken ct) { LastBody[to] = body; return Task.CompletedTask; }
}

public sealed record Player(HttpClient Http, string Username, string Email, string AccessToken, string RefreshToken);

/// <summary>Real PostgreSQL and Redis. Each half of the suite rebuilds the schema of its own test database.</summary>
public sealed class RealmFixture : IAsyncLifetime
{
    public const string Password = "integration-Pass-9";
    public static readonly string OwnerConnection = Environment.GetEnvironmentVariable("TEST_OWNER_CONNECTION")!;
    public static readonly string AppConnection = Environment.GetEnvironmentVariable("Realm__Database")!;
    public static readonly string DatabaseDir = Environment.GetEnvironmentVariable("REALM_DATABASE_DIR") ?? "/database";
    public static readonly string MigrationsDir = Path.Combine(DatabaseDir, "Migrations"), SeedsDir = Path.Combine(DatabaseDir, "Seeds");
    public string SeededGrant { get; private set; } = "";
    public FakeMailbox Mailbox { get; } = new();
    public WebApplicationFactory<Program> App { get; private set; } = null!;

    public async Task InitializeAsync()
    {
        if (!OwnerConnection.Contains("Database=realm_test_")) throw new InvalidOperationException("Tests must only run against realm_test.");
        await ExecuteAsync(OwnerConnection, "DROP SCHEMA IF EXISTS realm CASCADE");
        await new MigrationRunner(OwnerConnection, _ => { }).RunAsync(MigrationsDir, SeedsDir);
        // Most tests walk through the whole city; CompactCityTests looks at the part that is open.
        await ExecuteAsync(OwnerConnection + ";Search Path=realm,public", "UPDATE streets SET is_open = true");
        // Most tests are about spending, so they start with more than the real, small amount.
        SeededGrant = await ScalarAsync<string>("SELECT value #>> '{}' FROM system_configs WHERE key = 'newcomer_grant_cents'"); await ExecuteAsync(OwnerConnection + ";Search Path=realm,public", "UPDATE system_configs SET value = '500000' WHERE key = 'newcomer_grant_cents'");
        App = CreateApp(100_000);
    }

    public WebApplicationFactory<Program> CreateApp(int authPerMinute, string? database = null) => new WebApplicationFactory<Program>().WithWebHostBuilder(b =>
    {
        b.UseSetting("Realm:Festival", "none");   // prices and residents are the usual ones, whatever the time
        b.UseSetting("Realm:ListenSeconds", "3"); b.UseSetting("Realm:FishWait", "0.05"); b.UseSetting("Realm:GardenPace", "200"); b.UseSetting("Realm:FarmPace", "120"); b.UseSetting("Realm:MatchPace", "0.06"); b.UseSetting("Realm:ShortRaces", "true"); b.UseSetting("Realm:CitySites", "0");   // the city builds only when a test asks for it
        b.UseSetting("Realm:IncidentSeconds", "0");   // nothing happens in the streets unless a test asks for it
        b.UseSetting("Realm:RequestsPerMinute", "100000");
        b.UseSetting("Realm:AuthRequestsPerMinute", authPerMinute.ToString());
        if (database is not null) b.UseSetting("Realm:Database", database);
        b.ConfigureServices(s => s.AddSingleton<IEmailSender>(Mailbox));
    });

    public Task DisposeAsync() => App.DisposeAsync().AsTask();

    public async Task<Player> RegisterAsync()
    {
        var username = "u" + Guid.NewGuid().ToString("N")[..16];
        var http = App.CreateClient();
        var data = await http.PostAsJsonAsync("/api/v1/auth/register", new { username, email = $"{username}@test.local", password = Password }).DataAsync(201);
        var token = data.GetProperty("accessToken").GetString()!;
        http.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return new(http, username, $"{username}@test.local", token, data.GetProperty("refreshToken").GetString()!);
    }

    public static async Task<Guid> CreateCharacterAsync(Player player)
    {
        var name = "Nhân Vật " + string.Concat(Guid.NewGuid().ToString("N")[..20].Select(c => (char)('a' + c % 26)));
        var data = await player.Http.PostAsJsonAsync("/api/v1/characters", new { name, age = 25, displayGender = "female" }).DataAsync(201);
        return data.GetProperty("character").GetProperty("id").GetGuid();
    }

    public static async Task<T> ScalarAsync<T>(string sql, params object[] args)
    {
        await using var db = new NpgsqlConnection(OwnerConnection + ";Search Path=realm,public");
        await db.OpenAsync();
        await using var command = new NpgsqlCommand(sql, db);
        foreach (var arg in args) command.Parameters.Add(new() { Value = arg });
        return (T)(await command.ExecuteScalarAsync())!;
    }

    public static async Task ExecuteAsync(string connection, string sql)
    {
        await using var db = new NpgsqlConnection(connection);
        await db.OpenAsync();
        await using var command = new NpgsqlCommand(sql, db);
        await command.ExecuteNonQueryAsync();
    }
}

public static class ResponseExtensions
{
    public static async Task<JsonElement> DataAsync(this Task<HttpResponseMessage> pending, int status = 200)
    {
        var response = await pending;
        var body = await response.Content.ReadAsStringAsync();
        Assert.True((int)response.StatusCode == status, $"expected {status}, got {(int)response.StatusCode}: {body}");
        return JsonDocument.Parse(body).RootElement.GetProperty("data");
    }

    public static async Task FailsAsync(this Task<HttpResponseMessage> pending, int status, string code)
    {
        var response = await pending;
        var body = await response.Content.ReadAsStringAsync();
        Assert.True((int)response.StatusCode == status, $"expected {status}, got {(int)response.StatusCode}: {body}");
        Assert.Equal(code, JsonDocument.Parse(body).RootElement.GetProperty("error").GetProperty("code").GetString());
    }
}

[CollectionDefinition("realm")]
public sealed class RealmCollection : ICollectionFixture<RealmFixture>;
