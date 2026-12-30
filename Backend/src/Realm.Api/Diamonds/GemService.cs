using Dapper;
using Npgsql;
using Realm.Api.Characters;
using Realm.Api.Common;
using Realm.Api.Jobs;
using Realm.Domain;

namespace Realm.Api.Diamonds;

public sealed record ExchangeRequest(int Gems);
/// <param name="Expected">The price that was shown, in diamonds or in cents.</param>
public sealed record OutfitPurchase(string Code, bool WithGems, long Expected);

/// <summary>Diamonds of an account: earned with the quests of the week or paid for, and spent on RC or special outfits.</summary>
public sealed class GemService(NpgsqlDataSource source, TopUps topUps, TimeProvider time)
{
    private const int HistoryLength = 12;
    private sealed record Entry { public int Amount { get; init; } public string Kind { get; init; } = ""; public DateTime CreatedAt { get; init; } }
    private sealed record Outfit { public string Code { get; init; } = ""; public string Name { get; init; } = ""; public long Price { get; init; } public bool Vip { get; init; } }

    public async Task<object> GetAsync(Guid userId, Guid id)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id);
        var now = time.GetUtcNow(); var week = Gems.Week(now); var done = await FiguresAsync(db, id, week.From);
        var taken = (await db.QueryAsync<string>("SELECT key FROM gem_entries WHERE user_id = @userId AND kind = 'weekly' AND key LIKE @week", new { userId, week = week.Key + ":%" })).ToHashSet();
        return new
        {
            balance = await BalanceAsync(db, userId), rate = Gems.Rate, most = Gems.MostAtOnce, weekEnds = week.To,
            quests = Gems.Quests(now).Select(q => new { q.Code, q.Name, q.About, q.Goal, value = Math.Min(q.Goal, done[q.Fact]), q.Gems, claimed = taken.Contains($"{week.Key}:{q.Code}") }),
            history = await db.QueryAsync<Entry>("SELECT amount, kind, created_at FROM gem_entries WHERE user_id = @userId ORDER BY id DESC LIMIT @HistoryLength", new { userId, HistoryLength }),
            topUp = await topUps.ViewAsync(db, userId)
        };
    }

    /// <summary>Hands over the reward of a quest, once per account and week, when the city's records say that it is done.</summary>
    public async Task<int> ClaimAsync(Guid userId, Guid id, string code)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id);
        var now = time.GetUtcNow(); var week = Gems.Week(now); var quest = Gems.Quests(now).FirstOrDefault(q => q.Code == code) ?? throw AppException.NotFound("Quest");
        if ((await FiguresAsync(db, id, week.From))[quest.Fact] < quest.Goal) throw AppException.Conflict("not_done", "Nhiệm vụ này chưa xong.");
        if (!await BookAsync(db, userId, id, quest.Gems, "weekly", $"{week.Key}:{code}")) throw AppException.Conflict("claimed", "Bạn đã nhận thưởng nhiệm vụ này trong tuần.");
        return quest.Gems;
    }

    public async Task ExchangeAsync(Guid userId, Guid id, int gems, string key)
    {
        if (gems < 1 || gems > Gems.MostAtOnce) throw AppException.Invalid($"Mỗi lần đổi từ 1 đến {Gems.MostAtOnce} kim cương.");
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id);
        await using var tx = await db.BeginTransactionAsync(); if (!await BookAsync(db, userId, id, -gems, "exchange", key)) return;
        try { await JobService.TransferAsync(db, userId, id, gems * Gems.Rate, "reward", $"gems:{key}", $"Đổi {gems} kim cương"); }
        catch (AppException e) when (e.Code == "insufficient_funds") { throw AppException.Conflict("city_empty", "Ngân sách thành phố tạm hết. Hãy đổi lại sau, kim cương của bạn vẫn còn."); }
        await tx.CommitAsync();
    }

    public async Task<object> OutfitsAsync(Guid userId, Guid id)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id);
        return (await ForSaleAsync(db, id)).Select(o => new { o.Code, o.Name, o.Price, gems = Gems.For(o.Price), o.Vip });
    }

    public async Task BuyAsync(Guid userId, Guid id, OutfitPurchase r, string key)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id); await using var tx = await db.BeginTransactionAsync();
        // Two presses at once wait for each other here; the second finds the outfit owned already.
        await db.ExecuteAsync("SELECT 1 FROM characters WHERE id = @id FOR NO KEY UPDATE", new { id });
        if (await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM character_clothing WHERE character_id = @id AND item_code = @Code)", new { id, r.Code })) return;
        var outfit = (await ForSaleAsync(db, id)).FirstOrDefault(o => o.Code == r.Code) ?? throw AppException.NotFound("Outfit");
        if (outfit.Vip && !r.WithGems) throw AppException.Invalid("Trang phục VIP chỉ bán bằng kim cương.");
        if ((r.WithGems ? Gems.For(outfit.Price) : outfit.Price) != r.Expected) throw AppException.Conflict("price_changed", "Giá vừa thay đổi. Hãy xem lại.");
        var paid = r.WithGems ? await BookAsync(db, userId, id, -Gems.For(outfit.Price), "outfit", key) : await JobService.TransferAsync(db, userId, id, -outfit.Price, "purchase", $"outfit:{key}", outfit.Name) is not null;
        if (!paid) throw AppException.Conflict("used_key", "Yêu cầu này đã được dùng. Hãy thử lại.");
        await db.ExecuteAsync("INSERT INTO character_clothing(character_id, item_code) VALUES (@id, @Code)", new { id, r.Code });
        if (outfit.Vip) await FashionService.RecordAsync(db, userId, id, null, [r.Code], Gems.For(outfit.Price));
        await tx.CommitAsync();
    }

    /// <summary>Books a movement of diamonds. False when it was booked before.</summary>
    internal static async Task<bool> BookAsync(NpgsqlConnection db, Guid userId, Guid? characterId, int amount, string kind, string key)
    {
        await db.ExecuteAsync("INSERT INTO gem_wallets(user_id) VALUES (@userId) ON CONFLICT DO NOTHING", new { userId });
        try { return await db.ExecuteAsync("INSERT INTO gem_entries(user_id, character_id, amount, kind, key) VALUES (@userId, @characterId, @amount, @kind, @key) ON CONFLICT (user_id, kind, key) DO NOTHING", new { userId, characterId, amount, kind, key }) == 1; }
        catch (PostgresException e) when (e.ConstraintName == "ck_enough_gems") { throw AppException.Conflict("insufficient_gems", "Bạn không đủ kim cương."); }
    }
    internal static async Task<int> BalanceAsync(NpgsqlConnection db, Guid userId) => await db.ExecuteScalarAsync<int?>("SELECT balance FROM gem_wallets WHERE user_id = @userId", new { userId }) ?? 0;

    private async Task<Outfit[]> ForSaleAsync(NpgsqlConnection db, Guid id)
    {
        return [.. await db.QueryAsync<Outfit>("""
            SELECT i.code, i.name, i.reference_price AS price, i.vip FROM clothing_items i
            WHERE (i.for_sale OR i.vip) AND (i.sold_until IS NULL OR i.sold_until >= @today::date) AND i.asset_status = 'final' AND NOT EXISTS (SELECT 1 FROM character_clothing c WHERE c.character_id = @id AND c.item_code = i.code)
            ORDER BY i.reference_price, i.code
            """, new { id, today = Gems.Today(time.GetUtcNow()) })];
    }

    /// <summary>What the character has done since a moment, the beginning of the week or of the day.</summary>
    internal static async Task<Dictionary<string, long>> FiguresAsync(NpgsqlConnection db, Guid id, DateTimeOffset from)
    {
        var row = (IDictionary<string, object?>)await db.QuerySingleAsync("""
            WITH pay AS (SELECT count(*) AS shifts, count(DISTINCT e.job_title) AS trades, count(*) FILTER (WHERE j.code = 'courier') AS deliveries, coalesce(sum(s.gross - s.tax), 0) AS wages,
                           count(DISTINCT (s.period_end AT TIME ZONE 'Asia/Ho_Chi_Minh')::date) AS days
                         FROM employment e JOIN salaries s ON s.employment_id = e.id LEFT JOIN job_types j ON j.title = e.job_title WHERE e.character_id = @id AND s.period_end >= @from)
            SELECT pay.*,
              (SELECT count(*) FROM npc_acquaintances WHERE character_id = @id AND last_met_at >= @from) AS neighbours,
              (SELECT count(*) FROM event_visits WHERE character_id = @id AND visited_at >= @from) AS festivals,
              (SELECT count(*) FROM character_furniture f JOIN characters c ON c.id = f.character_id WHERE f.character_id = @id AND f.acquired_at >= @from AND f.acquired_at > c.created_at
                 AND NOT EXISTS (SELECT 1 FROM character_achievements a WHERE a.gift_id = f.id)) AS pieces,
              (SELECT coalesce(sum(e.amount), 0) FROM bank_accounts b JOIN ledger_entries e ON e.account_id = b.ledger_account_id JOIN ledger_transactions t ON t.id = e.transaction_id
                 WHERE b.character_id = @id AND t.kind = 'deposit' AND e.amount > 0 AND t.created_at >= @from) AS saved,
              ((SELECT count(*) FROM ledger_transactions t JOIN ledger_entries e ON e.transaction_id = t.id JOIN wallets w ON w.ledger_account_id = e.account_id
                 WHERE w.character_id = @id AND t.kind = 'purchase' AND t.idempotency_key LIKE 'meal:%' AND t.created_at >= @from)
               + (SELECT count(*) FROM audit_logs a WHERE a.action = 'goods.buy' AND a.data @> '{"meal": true}'::jsonb AND ((a.entity_type = 'character' AND a.entity_id = @id::text) OR (a.entity_type = 'business' AND a.data->>'buyer' = @id::text)) AND a.created_at >= @from)) AS meals,
              (SELECT count(*) FROM race_results r JOIN races q ON q.id = r.race_id WHERE r.character_id = @id AND q.ended_at >= @from) AS races,
              ((SELECT count(*) FROM football_match_players p JOIN football_matches m ON m.id = p.match_id WHERE p.character_id = @id AND m.ended_at >= @from)
               + (SELECT count(*) FROM badminton_matches WHERE (character_a = @id OR character_b = @id) AND ended_at >= @from)
               + (SELECT count(*) FROM pool_matches WHERE (character_a = @id OR character_b = @id) AND ended_at >= @from)) AS sports
            FROM pay
            """, new { id, from = from.UtcDateTime });
        return row.ToDictionary(p => p.Key, p => Convert.ToInt64(p.Value));
    }
}

public static class GemEndpoints
{
    internal static string Key(HttpContext h) => h.Request.Headers["Idempotency-Key"].ToString() is { Length: >= 8 and <= 80 } key ? key : throw AppException.Invalid("Header 'Idempotency-Key' must have 8-80 characters.");

    public static void MapGems(this RouteGroupBuilder api)
    {
        var me = api.MapGroup("/characters/{id:guid}");
        me.MapGet("/gems", async (Guid id, GemService s, HttpContext h) => Reply.Ok(await s.GetAsync(h.User.UserId(), id)));
        me.MapPost("/gems/weekly/{code}", async (Guid id, string code, GemService s, HttpContext h) => Reply.Ok(new { gems = await s.ClaimAsync(h.User.UserId(), id, code) }));
        me.MapPost("/gems/exchange", async (Guid id, ExchangeRequest r, GemService s, HttpContext h) => { await s.ExchangeAsync(h.User.UserId(), id, r.Gems, Key(h)); return Reply.Ok(null); });
        me.MapPost("/gems/orders", async (Guid id, OrderRequest r, TopUps t, HttpContext h) => Reply.Created(await t.OrderAsync(h.User.UserId(), id, r.Pack)));
        me.MapGet("/outfits/shop", async (Guid id, GemService s, HttpContext h) => Reply.Ok(await s.OutfitsAsync(h.User.UserId(), id)));
        me.MapPost("/outfits/shop", async (Guid id, OutfitPurchase r, GemService s, HttpContext h) => { await s.BuyAsync(h.User.UserId(), id, r, Key(h)); return Reply.Ok(null); });
        api.MapPost("/payments/sepay", async (TopUps t, HttpContext h) => await t.ReceiveAsync(h)).AllowAnonymous();
    }
}
