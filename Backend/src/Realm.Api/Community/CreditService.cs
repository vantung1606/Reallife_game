using Dapper;
using Npgsql;
using Realm.Api.Characters;
using Realm.Api.Common;

namespace Realm.Api.Community;

public sealed record CreditMove(string Do, long Amount);

/// <summary>Savings that earn a little, and a loan for people who work. A loan that is overdue is taken from purse and account.</summary>
public sealed class CreditService(NpgsqlDataSource source, ILogger<CreditService> logger) : BackgroundService
{
    /// <summary>Interest a day in hundredths of a percent, on at most MostEarning, for at most MostDays at a time.</summary>
    public const int RateBps = 50, MostDays = 14, FeeBps = 500, LoanDays = 7, ShiftsNeeded = 5; public const long MostEarning = 500_000, ALoanPerShift = 10_000, MostLoan = 300_000;
    private sealed record Savings { public Guid Id { get; init; } public Guid Ledger { get; init; } public long Balance { get; init; } public DateTime? Since { get; init; } }
    private static Task<Savings?> SavingsAsync(NpgsqlConnection db, Guid me) => db.QuerySingleOrDefaultAsync<Savings?>("SELECT b.id, b.ledger_account_id AS ledger, a.balance, b.interest_since AS since FROM bank_accounts b JOIN ledger_accounts a ON a.id = b.ledger_account_id WHERE b.character_id = @me AND b.type = 'savings'", new { me });
    public static long Interest(long balance, double days) => (long)(Math.Min(balance, MostEarning) * RateBps / 10_000.0 * Math.Clamp(days, 0, MostDays));
    private static long Due(Savings s) => s.Since is { } t ? Interest(s.Balance, (DateTime.UtcNow - t.ToUniversalTime()).TotalDays) : 0;
    private sealed record Loan { public Guid Id { get; init; } public long Principal { get; init; } public long Outstanding { get; init; } public DateTime DueAt { get; init; } public string Status { get; init; } = ""; }
    private static Task<Loan?> LoanAsync(NpgsqlConnection db, Guid me) => db.QuerySingleOrDefaultAsync<Loan?>("SELECT id, principal, outstanding, due_at, status FROM loans WHERE borrower_character_id = @me AND status <> 'repaid'", new { me });
    private static Task<int> ShiftsAsync(NpgsqlConnection db, Guid me) => db.ExecuteScalarAsync<int>("SELECT count(*)::int FROM salaries s JOIN employment e ON e.id = s.employment_id WHERE e.character_id = @me", new { me });
    private static long Limit(int shifts) => shifts < ShiftsNeeded ? 0 : Math.Min(MostLoan, shifts * ALoanPerShift);
    public async Task<object> LookAsync(Guid user, Guid me)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, user, me); var s = await SavingsAsync(db, me); var l = await LoanAsync(db, me); var shifts = await ShiftsAsync(db, me);
        return new { savings = s?.Balance ?? 0, interest = s is null ? 0 : Due(s), rateBps = RateBps, mostEarning = MostEarning, mostDays = MostDays, loan = l is null ? null : new { l.Principal, l.Outstanding, l.DueAt, overdue = l.DueAt < DateTime.UtcNow }, limit = Limit(shifts), shifts, shiftsNeeded = ShiftsNeeded, feeBps = FeeBps, loanDays = LoanDays };
    }
    public async Task ActAsync(Guid user, Guid me, CreditMove m, string key)
    {
        Purse.Key(key); if (m.Amount is < 100 or > 100_000_000_000 && m.Do != "interest") throw AppException.Invalid("Số tiền từ 1 RC trở lên."); await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, user, me); await using var tx = await db.BeginTransactionAsync(); await db.ExecuteAsync("SELECT pg_advisory_xact_lock(hashtextextended(@me, 13))", new { me = me.ToString() }); var scope = $"credit:{me}"; if (await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM ledger_transactions WHERE idempotency_scope = @scope AND idempotency_key = @key)", new { scope, key })) return; var purse = await Purse.WalletAsync(db, me);
        if (m.Do is "save" or "withdraw" or "interest")
        {
            var s = await SavingsAsync(db, me); if (s is null) { if (m.Do != "save") throw AppException.Conflict("no_savings", "Bạn chưa có sổ tiết kiệm."); await db.ExecuteAsync("WITH a AS (INSERT INTO ledger_accounts(kind, character_id) VALUES ('bank', @me) RETURNING id) INSERT INTO bank_accounts(ledger_account_id, type, character_id, interest_since) SELECT id, 'savings', @me, now() FROM a", new { me }); s = (await SavingsAsync(db, me))!; }
            // Interest so far is paid first, so that a deposit just before does not earn for the days gone by.
            var due = Due(s); if (due > 0) await Purse.MoveAsync(db, user, scope, $"i:{key}", "interest", "Lãi tiết kiệm", (await Purse.BankAsync(db), -due), (s.Ledger, due)); else if (m.Do == "interest") throw AppException.Conflict("no_interest", "Chưa có lãi để nhận."); if (due > 0 || s.Balance == 0) await db.ExecuteAsync("UPDATE bank_accounts SET interest_since = now() WHERE id = @Id", s);
            if (m.Do == "save") await Purse.MoveAsync(db, user, scope, key, "deposit", "Gửi tiết kiệm", (purse, -m.Amount), (s.Ledger, m.Amount)); else if (m.Do == "withdraw") await Purse.MoveAsync(db, user, scope, key, "withdrawal", "Rút tiết kiệm", (s.Ledger, -m.Amount), (purse, m.Amount));
        }
        else if (m.Do == "borrow")
        {
            if (await LoanAsync(db, me) is not null) throw AppException.Conflict("has_loan", "Hãy trả khoản vay cũ trước."); var limit = Limit(await ShiftsAsync(db, me)); if (limit == 0) throw AppException.Conflict("no_credit", $"Làm đủ {ShiftsNeeded} ca rồi ngân hàng mới cho vay."); if (m.Amount > limit || m.Amount < 10_000) throw AppException.Conflict("bad_amount", $"Bạn vay được từ 100 đến {limit / 100} RC.");
            var id = await Purse.MoveAsync(db, user, scope, key, "loan", "Vay ngân hàng", (await Purse.BankAsync(db), -m.Amount), (purse, m.Amount)); await db.ExecuteAsync("INSERT INTO loans(borrower_character_id, principal, outstanding, interest_rate_bps, disbursement_transaction_id, due_at) VALUES (@me, @Amount, @owed, @FeeBps, @id, now() + make_interval(days => @LoanDays))", new { me, m.Amount, owed = m.Amount + m.Amount * FeeBps / 10_000, FeeBps, id, LoanDays });
        }
        else if (m.Do == "repay") { var l = await LoanAsync(db, me) ?? throw AppException.Conflict("no_loan", "Bạn không có khoản vay nào."); var pay = Math.Min(m.Amount, l.Outstanding); await Purse.MoveAsync(db, user, scope, key, "loan_payment", "Trả nợ ngân hàng", (purse, -pay), (await Purse.BankAsync(db), pay)); await PaidAsync(db, l.Id, pay); }
        else throw AppException.Invalid("Unknown move."); await tx.CommitAsync();
    }
    private static Task PaidAsync(NpgsqlConnection db, Guid id, long pay) => db.ExecuteAsync("UPDATE loans SET outstanding = outstanding - @pay, status = CASE WHEN outstanding = @pay THEN 'repaid' ELSE status END WHERE id = @id", new { id, pay });
    /// <summary>Takes what is overdue from purse and accounts, as far as there is something.</summary>
    public async Task CollectAsync()
    {
        await using var db = await source.OpenConnectionAsync(); foreach (var (id, me) in (await db.QueryAsync<(Guid, Guid)>("SELECT id, borrower_character_id FROM loans WHERE status <> 'repaid' AND due_at < now()")).ToArray())
        {
            await using var tx = await db.BeginTransactionAsync(); await db.ExecuteAsync("SELECT pg_advisory_xact_lock(hashtextextended(@me, 13))", new { me = me.ToString() }); if (await LoanAsync(db, me) is not { } l) continue; var left = l.Outstanding; var bank = await Purse.BankAsync(db);
            foreach (var (account, balance) in (await db.QueryAsync<(Guid, long)>("SELECT id, balance FROM ledger_accounts WHERE character_id = @me AND balance > 0 ORDER BY kind DESC", new { me })).ToArray()) { var pay = Math.Min(left, balance); if (pay == 0) break; await Purse.MoveAsync(db, null, "collect", Guid.NewGuid().ToString(), "loan_payment", "Ngân hàng thu nợ quá hạn", (account, -pay), (bank, pay)); await PaidAsync(db, id, pay); left -= pay; } await tx.CommitAsync();
        }
    }
    protected override async Task ExecuteAsync(CancellationToken stop) { using var timer = new PeriodicTimer(TimeSpan.FromMinutes(10)); while (await timer.WaitForNextTickAsync(stop)) try { await CollectAsync(); } catch (Exception e) when (e is not OperationCanceledException) { logger.LogError(e, "Loans could not be collected"); } }
}

public static class CommunityEndpoints
{
    private sealed record TextRequest(string? Text); private sealed record BuyRequest(long Expected);
    public static void MapCommunity(this RouteGroupBuilder api)
    {
        var me = api.MapGroup("/characters/{id:guid}"); static Guid U(HttpContext h) => h.User.UserId(); static string K(HttpContext h) => h.Request.Headers["Idempotency-Key"].ToString();
        me.MapGet("/rooms/{room}", async (Guid id, string room, long? before, ClubService s, HttpContext h) => Reply.Ok(await s.ReadAsync(U(h), id, room, before))); me.MapPost("/rooms/{room}", async (Guid id, string room, TextRequest r, ClubService s, HttpContext h) => Reply.Ok(await s.WriteAsync(U(h), id, room, r.Text)));
        me.MapGet("/clubs", async (Guid id, string? find, ClubService s, HttpContext h) => Reply.Ok(await s.LookAsync(U(h), id, find))); me.MapPost("/clubs", async (Guid id, ClubMove r, ClubService s, HttpContext h) => { await s.FoundAsync(U(h), id, r, K(h)); return Reply.Ok(await s.LookAsync(U(h), id, null)); }); me.MapPost("/clubs/{club:guid}", async (Guid id, Guid club, ClubMove r, ClubService s, HttpContext h) => { await s.ActAsync(U(h), id, club, r, K(h)); return Reply.Ok(await s.LookAsync(U(h), id, null)); });
        me.MapGet("/market", async (Guid id, MarketService s, HttpContext h) => Reply.Ok(await s.LookAsync(U(h), id))); me.MapPost("/market", async (Guid id, OfferRequest r, MarketService s, HttpContext h) => { await s.OfferAsync(U(h), id, r, K(h)); return Reply.Ok(await s.LookAsync(U(h), id)); }); me.MapPost("/market/{offer:guid}/buy", async (Guid id, Guid offer, BuyRequest r, MarketService s, HttpContext h) => { await s.BuyAsync(U(h), id, offer, r.Expected, K(h)); return Reply.Ok(await s.LookAsync(U(h), id)); }); me.MapDelete("/market/{offer:guid}", async (Guid id, Guid offer, MarketService s, HttpContext h) => { await s.CancelAsync(U(h), id, offer); return Reply.Ok(await s.LookAsync(U(h), id)); });
        me.MapGet("/hearts", async (Guid id, HeartService s, HttpContext h) => Reply.Ok(await s.LookAsync(U(h), id))); me.MapPost("/hearts", async (Guid id, HeartService s, HttpContext h) => { await s.GiveAsync(U(h), id); return Reply.Ok(await s.LookAsync(U(h), id)); });
        me.MapGet("/holiday", async (Guid id, HolidayService s, HttpContext h) => Reply.Ok(await s.LookAsync(U(h), id))); me.MapPost("/holiday", async (Guid id, HolidayService s, HttpContext h) => { await s.TakeAsync(U(h), id); return Reply.Ok(await s.LookAsync(U(h), id)); });
        me.MapGet("/rankings", async (Guid id, Rankings s, HttpContext h) => Reply.Ok(await s.LookAsync(U(h), id))); me.MapGet("/credit", async (Guid id, CreditService s, HttpContext h) => Reply.Ok(await s.LookAsync(U(h), id))); me.MapPost("/credit", async (Guid id, CreditMove r, CreditService s, HttpContext h) => { await s.ActAsync(U(h), id, r, K(h)); return Reply.Ok(await s.LookAsync(U(h), id)); });
    }
}
