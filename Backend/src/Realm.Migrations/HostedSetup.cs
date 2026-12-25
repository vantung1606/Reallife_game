using Npgsql;
using Realm.Domain;

namespace Realm.Migrations;

/// <summary>Creates the same roles and database as Database/Setup/roles.sql on a hosted PostgreSQL. Safe to run at every start.</summary>
public static class HostedSetup
{
    public static async Task RunAsync(HostedDatabase host, Action<string> log, CancellationToken ct = default)
    {
        await using var db = await OpenAsync(host.AdminConnection, log, ct);
        await Exec(db, "SELECT pg_advisory_lock(7325019002)", ct);
        foreach (var role in new[] { "realm_owner", "realm_app" })
        {
            // Role names are fixed above and the password is lower-case hex, so nothing here needs quoting.
            var exists = await Is(db, "SELECT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = $1)", role, ct);
            await Exec(db, $"{(exists ? "ALTER" : "CREATE")} ROLE {role} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD '{host.Key(role)}'", ct);
        }
        if (await Is(db, "SELECT EXISTS (SELECT 1 FROM pg_database WHERE datname = $1)", HostedDatabase.Name, ct)) return;
        // PostgreSQL 16 and later let only members of a role give it a database.
        await Exec(db, "GRANT realm_owner TO CURRENT_USER", ct);
        await Exec(db, $"CREATE DATABASE {HostedDatabase.Name} OWNER realm_owner", ct);
        await Exec(db, $"REVOKE CONNECT ON DATABASE {HostedDatabase.Name} FROM PUBLIC", ct);
        await Exec(db, $"GRANT CONNECT ON DATABASE {HostedDatabase.Name} TO realm_app", ct);
        log("created the database");
    }

    /// <summary>The database service may still be starting when this one does.</summary>
    private static async Task<NpgsqlConnection> OpenAsync(string connection, Action<string> log, CancellationToken ct)
    {
        for (var attempt = 1; ; attempt++)
        {
            var db = new NpgsqlConnection(connection);
            try { await db.OpenAsync(ct); return db; }
            catch (NpgsqlException e) when (attempt < 10 && (e is not PostgresException || e.SqlState == PostgresErrorCodes.CannotConnectNow)) { await db.DisposeAsync(); log($"waiting for the database ({attempt})"); await Task.Delay(TimeSpan.FromSeconds(3), ct); }
        }
    }
    private static async Task<bool> Is(NpgsqlConnection db, string sql, string value, CancellationToken ct) { await using var c = new NpgsqlCommand(sql, db) { Parameters = { new() { Value = value } } }; return (bool)(await c.ExecuteScalarAsync(ct))!; }
    private static async Task Exec(NpgsqlConnection db, string sql, CancellationToken ct) { await using var c = new NpgsqlCommand(sql, db); await c.ExecuteNonQueryAsync(ct); }
}
