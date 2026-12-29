using System.Text;
using Dapper;
using Npgsql;
using Realm.Api.Common;

namespace Realm.Api.Community;

/// <summary>One balanced movement of money between any accounts.</summary>
public static class Purse
{
    public static Task<Guid> WalletAsync(NpgsqlConnection db, Guid character) => db.ExecuteScalarAsync<Guid>("SELECT ledger_account_id FROM wallets WHERE character_id = @character", new { character });
    public static Task<Guid> CityAsync(NpgsqlConnection db) => db.ExecuteScalarAsync<Guid>("SELECT id FROM ledger_accounts WHERE code = 'CITY_TREASURY'");
    public static Task<Guid> BankAsync(NpgsqlConnection db) => db.ExecuteScalarAsync<Guid>("SELECT id FROM ledger_accounts WHERE kind = 'issuance' LIMIT 1");
    /// <summary>Null when this key was used before.</summary>
    public static async Task<Guid?> MoveAsync(NpgsqlConnection db, Guid? user, string scope, string key, string kind, string text, params (Guid Account, long Amount)[] entries)
    {
        if (await db.ExecuteScalarAsync<Guid?>("INSERT INTO ledger_transactions(kind, idempotency_scope, idempotency_key, actor_user_id, description) VALUES (@kind, @scope, @key, @user, @text) ON CONFLICT (idempotency_scope, idempotency_key) DO NOTHING RETURNING id", new { kind, scope, key, user, text }) is not { } id) return null;
        try { foreach (var (account, amount) in entries.Where(e => e.Amount != 0).OrderBy(e => e.Account)) await db.ExecuteAsync("INSERT INTO ledger_entries(transaction_id, account_id, amount, balance_after) VALUES (@id, @account, @amount, 0)", new { id, account, amount }); }
        catch (PostgresException e) when (e.ConstraintName == "ck_sufficient_funds") { throw AppException.Conflict("insufficient_funds", "Bạn không đủ tiền."); }
        return id;
    }
    public static void Key(string key) { if (key.Length is < 8 or > 90) throw AppException.Invalid("Header 'Idempotency-Key' must have 8-90 characters."); }
}

/// <summary>Words that nobody has to read. Letters are compared without case; whole words only, so that ordinary words with the same letters stay.</summary>
public static class Words
{
    private static readonly HashSet<string> bad = new(["địt", "đụ", "đéo", "đĩ", "lồn", "cặc", "buồi", "đmm", "đcm", "vcl", "vkl", "clgt", "dcm", "đkm", "cđm", "fuck", "fucking", "shit", "bitch", "nigger", "cunt"], StringComparer.OrdinalIgnoreCase);
    public static string Clean(string text)
    {
        var made = new StringBuilder(text.Length); var word = new StringBuilder(); void Flush() { var w = word.ToString(); made.Append(bad.Contains(w.Normalize()) ? new string('*', w.Length) : w); word.Clear(); }
        foreach (var c in text) if (char.IsLetter(c) || char.GetUnicodeCategory(c) == System.Globalization.UnicodeCategory.NonSpacingMark) word.Append(c); else { Flush(); made.Append(c); } Flush(); return made.ToString();
    }
    public static bool Fits(string text) => Clean(text) == text;
}
