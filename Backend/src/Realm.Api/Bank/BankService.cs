using Dapper;
using Npgsql;
using Realm.Api.Characters;
using Realm.Api.Common;
using Realm.Api.Tutorials;

namespace Realm.Api.Bank;

public sealed record MoneyRequest(long Amount);
public sealed record TransferRequest(string? AccountNumber, long Amount, string? Note);

/// <summary>Money in the bank: deposits, withdrawals and transfers between players. Every movement is one balanced ledger transaction.</summary>
public sealed class BankService(NpgsqlDataSource source)
{
    public const long NewLimit = 100_000;
    private const long MaxAmount = 100_000_000_000;
    private sealed record AccountRow { public Guid Id { get; init; } public Guid Ledger { get; init; } public Guid Wallet { get; init; } public string Number { get; init; } = ""; public long Balance { get; init; } public string Status { get; init; } = ""; public string Name { get; init; } = ""; }
    private sealed record EntryRow { public long Id { get; init; } public string Kind { get; init; } = ""; public string Description { get; init; } = ""; public long Amount { get; init; } public long BalanceAfter { get; init; } public DateTime CreatedAt { get; init; } }

    public async Task<object> ViewAsync(Guid userId, Guid characterId, long? before)
    {
        await using var db = await source.OpenConnectionAsync();
        await CharacterService.EnsureOwnedAsync(db, userId, characterId);
        var account = await AccountAsync(db, characterId);
        var entries = await db.QueryAsync<EntryRow>("""
            SELECT e.id, t.kind, t.description, e.amount, e.balance_after, t.created_at FROM ledger_entries e JOIN ledger_transactions t ON t.id = e.transaction_id
            WHERE e.account_id = @Ledger AND e.id < @before ORDER BY e.id DESC LIMIT 50
            """, new { account.Ledger, before = before ?? long.MaxValue });
        // Moving money between one's own wallet and account is neither income nor spending.
        var (income, spending) = await db.QuerySingleAsync<(long, long)>("""
            SELECT coalesce(sum(e.amount) FILTER (WHERE e.amount > 0), 0)::bigint, coalesce(-sum(e.amount) FILTER (WHERE e.amount < 0), 0)::bigint
            FROM ledger_entries e JOIN ledger_transactions t ON t.id = e.transaction_id
            WHERE e.account_id IN (@Ledger, @Wallet) AND t.kind NOT IN ('deposit','withdrawal','starting_grant') AND t.created_at > now() - interval '7 days'
            """, new { account.Ledger, account.Wallet });
        return new { accountNumber = account.Number, account.Balance, account.Status, entries, week = new { income, spending } };
    }

    /// <summary>Positive amounts go into the account, negative ones come out to the wallet.</summary>
    public async Task MoveAsync(Guid userId, Guid characterId, long amount, string key, string? ip)
    {
        Check(Math.Abs(amount), key);
        await using var db = await source.OpenConnectionAsync();
        await CharacterService.EnsureOwnedAsync(db, userId, characterId);
        await using var tx = await db.BeginTransactionAsync();
        var account = await AccountAsync(db, characterId); var kind = amount > 0 ? "deposit" : "withdrawal";
        if (await PostAsync(db, userId, kind, key, amount > 0 ? "Gửi tiền vào tài khoản" : "Rút tiền mặt", [(account.Wallet, -amount), (account.Ledger, amount)]) is not { } id) { await SameAsync(db, userId, key, account.Ledger, amount); return; }
        await RecordAsync(db, account.Id, id, kind);
        await Audit.WriteAsync(db, userId, "bank." + kind, "bank_account", account.Id.ToString(), ip, new { amount });
        await tx.CommitAsync();
    }

    public async Task<string> TransferAsync(Guid userId, Guid characterId, TransferRequest request, string key, string? ip)
    {
        Check(request.Amount, key);
        var note = request.Note?.Trim() ?? ""; if (note.Length > 80 || note.Any(char.IsControl)) throw AppException.Invalid("The note can have at most 80 characters.");
        await using var db = await source.OpenConnectionAsync();
        await CharacterService.EnsureOwnedAsync(db, userId, characterId);
        await using var tx = await db.BeginTransactionAsync();
        var from = await AccountAsync(db, characterId);
        var to = await db.QuerySingleOrDefaultAsync<AccountRow>($"{Select} WHERE b.account_number = @number AND b.status = 'active' AND c.deleted_at IS NULL", new { number = request.AccountNumber?.Replace(" ", "") ?? "" }) ?? throw AppException.NotFound("Bank account");
        if (to.Id == from.Id) throw AppException.Conflict("self_transfer", "Choose another person's account.");
        // New characters come with money. Moving it all to one account at once is what people with many accounts do.
        if (request.Amount > NewLimit / 2 && await db.ExecuteScalarAsync<bool>("SELECT created_at > now() - interval '1 day' FROM characters WHERE id = @characterId", new { characterId }) && await db.ExecuteScalarAsync<long>("SELECT coalesce(-sum(e.amount), 0)::bigint FROM ledger_entries e JOIN ledger_transactions t ON t.id = e.transaction_id WHERE e.account_id = @Ledger AND e.amount < 0 AND t.kind = 'transfer' AND t.idempotency_key <> @key", new { from.Ledger, key }) + request.Amount > NewLimit) throw AppException.Conflict("new_account", $"Trong ngày đầu tiên bạn chuyển được nhiều nhất {NewLimit / 100} RC.");
        if (await PostAsync(db, userId, "transfer", key, $"{from.Name} chuyển cho {to.Name}{(note.Length > 0 ? ": " + note : "")}", [(from.Ledger, -request.Amount), (to.Ledger, request.Amount)]) is not { } id) { await SameAsync(db, userId, key, to.Ledger, request.Amount); return to.Name; }
        await RecordAsync(db, from.Id, id, "transfer"); await RecordAsync(db, to.Id, id, "transfer");
        await Audit.WriteAsync(db, userId, "bank.transfer", "bank_account", to.Id.ToString(), ip, new { request.Amount });
        await tx.CommitAsync();
        return to.Name;
    }

    private static void Check(long amount, string key)
    {
        if (amount is < 100 or > MaxAmount) throw AppException.Invalid("The amount must be between 1 and 1,000,000,000 RC.");
        if (key.Length is < 8 or > 90) throw AppException.Invalid("Header 'Idempotency-Key' must have 8-90 characters.");
    }
    private const string Select = """
        SELECT b.id, b.ledger_account_id AS ledger, w.ledger_account_id AS wallet, b.account_number AS number, a.balance, b.status, c.name::text AS name
        FROM bank_accounts b JOIN ledger_accounts a ON a.id = b.ledger_account_id JOIN characters c ON c.id = b.character_id JOIN wallets w ON w.character_id = c.id
        """;
    private static async Task<AccountRow> AccountAsync(NpgsqlConnection db, Guid characterId)
    {
        var account = await db.QuerySingleOrDefaultAsync<AccountRow>($"{Select} WHERE b.character_id = @characterId AND b.type = 'checking'", new { characterId }) ?? throw AppException.NotFound("Bank account");
        return account.Status == "active" ? account : throw AppException.Conflict("account_frozen", "This bank account cannot be used.");
    }
    private static string Scope(Guid userId) => $"bank:{userId}";

    private static async Task<Guid?> PostAsync(NpgsqlConnection db, Guid userId, string kind, string key, string description, (Guid Account, long Amount)[] entries)
    {
        var id = await db.ExecuteScalarAsync<Guid?>("""
            INSERT INTO ledger_transactions(kind, idempotency_scope, idempotency_key, actor_user_id, description) VALUES (@kind, @scope, @key, @userId, @description)
            ON CONFLICT (idempotency_scope, idempotency_key) DO NOTHING RETURNING id
            """, new { kind, scope = Scope(userId), key, userId, description });
        if (id is null) return null;
        try
        {
            // A fixed account order prevents deadlocks between simultaneous transfers.
            foreach (var (account, amount) in entries.OrderBy(e => e.Account)) await db.ExecuteAsync("INSERT INTO ledger_entries(transaction_id, account_id, amount, balance_after) VALUES (@id, @account, @amount, 0)", new { id, account, amount });
        }
        catch (PostgresException e) when (e.ConstraintName == "ck_sufficient_funds") { throw AppException.Conflict("insufficient_funds", "Not enough money."); }
        return id;
    }
    /// <summary>A repeated request is fine only when it asks for exactly the same movement.</summary>
    private static async Task SameAsync(NpgsqlConnection db, Guid userId, string key, Guid account, long amount)
    {
        if (!await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM ledger_transactions t JOIN ledger_entries e ON e.transaction_id = t.id WHERE t.idempotency_scope = @scope AND t.idempotency_key = @key AND e.account_id = @account AND e.amount = @amount)", new { scope = Scope(userId), key, account, amount }))
            throw AppException.Conflict("idempotency_mismatch", "This Idempotency-Key was used for a different request.");
    }
    private static Task RecordAsync(NpgsqlConnection db, Guid account, Guid ledger, string type) => db.ExecuteAsync("INSERT INTO bank_transactions(bank_account_id, ledger_transaction_id, type) VALUES (@account, @ledger, @type)", new { account, ledger, type });
}

public static class BankEndpoints
{
    public static void MapBank(this RouteGroupBuilder api)
    {
        static string Key(HttpContext h) => h.Request.Headers["Idempotency-Key"].ToString();
        var bank = api.MapGroup("/characters/{id:guid}/bank");
        bank.MapGet("/", async (Guid id, long? before, BankService s, HttpContext h) => Reply.Ok(await s.ViewAsync(h.User.UserId(), id, before)));
        bank.MapPost("/deposit", async (Guid id, MoneyRequest r, BankService s, TutorialService tutorial, HttpContext h) => { if (r.Amount <= 0) throw AppException.Invalid("The amount must be positive."); await s.MoveAsync(h.User.UserId(), id, r.Amount, Key(h), h.Ip()); tutorial.Happened(id, "deposit"); return Reply.Ok(await s.ViewAsync(h.User.UserId(), id, null)); });
        bank.MapPost("/withdraw", async (Guid id, MoneyRequest r, BankService s, HttpContext h) => { if (r.Amount <= 0) throw AppException.Invalid("The amount must be positive."); await s.MoveAsync(h.User.UserId(), id, -r.Amount, Key(h), h.Ip()); return Reply.Ok(await s.ViewAsync(h.User.UserId(), id, null)); });
        bank.MapPost("/transfer", async (Guid id, TransferRequest r, BankService s, HttpContext h) => Reply.Ok(new { to = await s.TransferAsync(h.User.UserId(), id, r, Key(h), h.Ip()) }));
    }
}
