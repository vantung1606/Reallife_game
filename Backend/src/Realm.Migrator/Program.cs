using Npgsql;
using Realm.Domain;
using Realm.Migrations;

static string Require(string name) => Environment.GetEnvironmentVariable(name) is { Length: > 0 } v ? v : throw new InvalidOperationException($"{name} is required.");

try
{
    // Either a ready owner connection, or the administrator address of a hosting service, from which the rest is set up.
    var hosted = Environment.GetEnvironmentVariable("REALM_OWNER_CONNECTION") is { Length: > 0 } ? null : HostedDatabase.Parse(Require("DATABASE_URL"));
    if (hosted is not null) await HostedSetup.RunAsync(hosted, Console.WriteLine);
    var connection = hosted?.OwnerConnection ?? Require("REALM_OWNER_CONNECTION");
    await new MigrationRunner(connection, Console.WriteLine).RunAsync(Require("REALM_MIGRATIONS_DIR"), Require("REALM_SEEDS_DIR"));
    if (Environment.GetEnvironmentVariable("REALM_ENVIRONMENT") == "Development") await SeedTestAccounts(connection);
    Console.WriteLine("database is up to date");
    return 0;
}
catch (Exception ex)
{
    Console.Error.WriteLine($"migration failed: {ex.Message}");
    return 1;
}

// Development only. The password comes from .env and is never stored in the repository.
static async Task SeedTestAccounts(string connection)
{
    var password = Require("REALM_TEST_ACCOUNT_PASSWORD");
    await using var db = new NpgsqlConnection(connection);
    await db.OpenAsync();
    foreach (var username in new[] { "test_player1", "test_player2" })
    {
        await using var command = new NpgsqlCommand("""
            WITH u AS (INSERT INTO realm.users(username, email, password_hash, is_test_account)
                       VALUES ($1, $1 || '@test.realm.local', $2, true) ON CONFLICT DO NOTHING RETURNING id),
                 s AS (INSERT INTO realm.account_security(user_id) SELECT id FROM u),
                 r AS (INSERT INTO realm.user_roles(user_id, role_code) SELECT id, 'player' FROM u)
            INSERT INTO realm.player_profiles(user_id, display_name) SELECT id, $1 FROM u
            """, db) { Parameters = { new() { Value = username }, new() { Value = PasswordHashing.Hash(password) } } };
        if (await command.ExecuteNonQueryAsync() > 0) Console.WriteLine($"created development account {username}");
    }
}
