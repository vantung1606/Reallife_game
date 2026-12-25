using System.Security.Cryptography;
using System.Text;
using Npgsql;

namespace Realm.Migrations;

/// <summary>Applies ordered SQL files once each, one transaction per file, refusing files edited after they ran.</summary>
public sealed class MigrationRunner(string connectionString, Action<string> log)
{
    private const long LockId = 7_325_019_001;

    public async Task RunAsync(string migrationsDir, string seedsDir, CancellationToken ct = default)
    {
        await using var db = new NpgsqlConnection(connectionString);
        await db.OpenAsync(ct);
        await Exec(db, $"SELECT pg_advisory_lock({LockId})", ct);
        await Exec(db, """
            CREATE SCHEMA IF NOT EXISTS realm;
            SET search_path = realm, public;
            CREATE TABLE IF NOT EXISTS database_migrations (
              name text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now());
            """, ct);
        await Apply(db, "migration", migrationsDir, ct);
        await Apply(db, "seed", seedsDir, ct);
    }

    private async Task Apply(NpgsqlConnection db, string kind, string dir, CancellationToken ct)
    {
        var files = Directory.GetFiles(dir, "*.sql").Order(StringComparer.Ordinal).ToArray();
        if (files.Length == 0) throw new InvalidOperationException($"No SQL files found in '{dir}'.");
        foreach (var file in files)
        {
            var name = $"{kind}/{Path.GetFileName(file)}";
            var sql = (await File.ReadAllTextAsync(file, ct)).Replace("\r\n", "\n");
            var checksum = Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(sql)));
            await using var find = new NpgsqlCommand("SELECT checksum FROM database_migrations WHERE name = $1", db) { Parameters = { new() { Value = name } } };
            if (await find.ExecuteScalarAsync(ct) is string applied)
            {
                if (applied != checksum) throw new InvalidOperationException($"{name} was changed after it was applied. Add a new file instead.");
                continue;
            }
            await using var tx = await db.BeginTransactionAsync(ct);
            await Exec(db, sql, ct);
            await using var record = new NpgsqlCommand("INSERT INTO database_migrations(name, checksum) VALUES ($1, $2)", db, tx) { Parameters = { new() { Value = name }, new() { Value = checksum } } };
            await record.ExecuteNonQueryAsync(ct);
            await tx.CommitAsync(ct);
            log($"applied {name}");
        }
    }

    private static async Task Exec(NpgsqlConnection db, string sql, CancellationToken ct)
    {
        await using var command = new NpgsqlCommand(sql, db);
        await command.ExecuteNonQueryAsync(ct);
    }
}
