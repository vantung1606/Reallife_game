using Dapper;
using Npgsql;
using Realm.Api.Common;

namespace Realm.Api.City;

/// <summary>Money between the treasury and the world outside the city: taxes come in, public building goes out.</summary>
public static class CityLedger
{
    /// <summary>Positive amounts go to the treasury. False when the city cannot pay; nothing happens the second time a key is used.</summary>
    public static async Task<bool> MoveAsync(NpgsqlConnection db, long amount, string kind, string key, string description)
    {
        if (amount == 0) return true;
        // The database refuses to overdraw the treasury should somebody else spend the same money meanwhile.
        if (amount < 0 && await TreasuryAsync(db) < -amount) return false;
        var id = await db.ExecuteScalarAsync<Guid?>("INSERT INTO ledger_transactions(kind, idempotency_scope, idempotency_key, description) VALUES (@kind, 'city', @key, @description) ON CONFLICT (idempotency_scope, idempotency_key) DO NOTHING RETURNING id", new { kind, key, description });
        try { if (id is not null) await db.ExecuteAsync("INSERT INTO ledger_entries(transaction_id, account_id, amount, balance_after) SELECT @id, a.id, CASE a.code WHEN 'CITY_TREASURY' THEN @amount ELSE -@amount END, 0 FROM ledger_accounts a WHERE a.code IN ('CITY_TREASURY', 'ISSUANCE') ORDER BY a.id", new { id, amount }); }
        catch (PostgresException e) when (e.ConstraintName == "ck_sufficient_funds") { throw AppException.Conflict("budget", "Ngân sách thành phố không đủ."); }
        return true;
    }
    public static Task<long> TreasuryAsync(NpgsqlConnection db) => db.ExecuteScalarAsync<long>("SELECT balance FROM ledger_accounts WHERE code = 'CITY_TREASURY'");
}
