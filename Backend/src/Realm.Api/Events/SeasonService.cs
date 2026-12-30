using Dapper;
using Npgsql;
using Realm.Api.Characters;
using Realm.Api.Common;
using Realm.Api.Community;
using Realm.Api.Diamonds;
using Realm.Api.Vehicles;
using Realm.Domain;

namespace Realm.Api.Events;

public sealed record TradeRequest(int Expected);
public sealed record VoucherRequest(int Color);

/// <summary>Seasons with their badges, the present of the day for coming by, and vehicles that wait in the bag. What somebody has done comes from the records of the city, never from the client.</summary>
public sealed class SeasonService(NpgsqlDataSource source, VehicleService vehicles, TimeProvider time)
{
    private sealed record Voucher { public Guid Id { get; init; } public string Code { get; init; } = ""; public string Name { get; init; } = ""; public string Category { get; init; } = ""; public DateTime CreatedAt { get; init; } }

    public async Task<object> LookAsync(Guid user, Guid me)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, user, me); var now = time.GetUtcNow(); var day = Journey.Day(now); var today = await GemService.FiguresAsync(db, me, day.From); var seasons = new List<object>();
        foreach (var s in Season.Around(now))
        {
            var open = s.Open(now); var since = open ? await GemService.FiguresAsync(db, me, s.Began) : today; var keys = (await db.QueryAsync<(string Kind, string Key)>("SELECT kind, key FROM season_entries WHERE character_id = @me AND season = @Code", new { me, s.Code })).ToHashSet();
            seasons.Add(new
            {
                s.Code, s.Name, s.Badge, s.From, last = s.To.AddDays(-1), open, balance = await BalanceAsync(db, me, s.Code),
                tasks = s.Tasks.Select(t => new { t.Code, t.Name, t.Goal, t.Badges, t.Daily, t.Go, value = open ? Math.Min(t.Goal, (t.Daily ? today : since)[t.Fact]) : 0, claimed = keys.Contains(("task", TaskKey(t, day.Key))) }),
                trades = s.Trades.Select(t => new { t.Code, t.Name, t.Kind, t.Codes, t.Amount, t.Badges, t.Most, taken = Enumerable.Range(1, t.Most).Count(n => keys.Contains(("trade", $"{t.Code}:{n}"))) }),
            });
        }
        return new { dayEnds = day.To, login = await LoginAsync(db, user, now), seasons, vouchers = await VouchersAsync(db, me) };
    }
    private static string TaskKey(SeasonTask t, string day) => t.Daily ? $"{day}:{t.Code}" : t.Code;
    private static async Task<int> BalanceAsync(NpgsqlConnection db, Guid me, string season) => await db.ExecuteScalarAsync<int?>("SELECT balance FROM season_wallets WHERE character_id = @me AND season = @season", new { me, season }) ?? 0;
    private static Task<IEnumerable<Voucher>> VouchersAsync(NpgsqlConnection db, Guid me) => db.QueryAsync<Voucher>("SELECT v.id, m.code, m.name, m.category, v.created_at FROM vehicle_vouchers v JOIN vehicle_models m ON m.code = v.model_code WHERE v.character_id = @me AND v.used_at IS NULL ORDER BY v.created_at", new { me });

    private static async Task<object> LoginAsync(NpgsqlConnection db, Guid user, DateTimeOffset now)
    {
        var days = await db.ExecuteScalarAsync<int>("SELECT count(*)::int FROM login_gifts WHERE user_id = @user", new { user }); var taken = await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM login_gifts WHERE user_id = @user AND day = @day::date)", new { user, day = Gems.Today(now) });
        return new { taken, step = (taken ? days - 1 : days) % LoginGift.Steps.Length, days, gifts = LoginGift.Steps.Select(g => new { g.Cash, g.Gems }) };
    }
    /// <summary>Today's present, once for an account.</summary>
    public async Task<object> TakeLoginAsync(Guid user, Guid me)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, user, me); await using var tx = await db.BeginTransactionAsync(); var day = Gems.Today(time.GetUtcNow());
        await db.ExecuteAsync("SELECT pg_advisory_xact_lock(hashtextextended(@user::text, 57))", new { user });
        var step = await db.ExecuteScalarAsync<int>("SELECT count(*)::int FROM login_gifts WHERE user_id = @user", new { user }) % LoginGift.Steps.Length; var gift = LoginGift.Steps[step];
        if (await db.ExecuteAsync("INSERT INTO login_gifts(user_id, day, character_id, step) VALUES (@user, @day::date, @me, @step) ON CONFLICT DO NOTHING", new { user, day, me, step }) == 0) throw AppException.Conflict("taken", "Hôm nay bạn đã nhận quà rồi. Mai lại có nữa.");
        if (gift.Cash > 0) await Purse.MoveAsync(db, user, "login", $"{user}:{day}", "reward", "Quà đăng nhập", (await Purse.BankAsync(db), -gift.Cash), (await Purse.WalletAsync(db, me), gift.Cash));
        if (gift.Gems > 0) await GemService.BookAsync(db, user, me, gift.Gems, "login", $"login:{day}"); await tx.CommitAsync(); return new { cash = gift.Cash, gems = gift.Gems };
    }

    private Season Now(string code) => Season.Around(time.GetUtcNow()).FirstOrDefault(s => s.Code == code) is { } s ? s.Open(time.GetUtcNow()) ? s : throw AppException.Conflict("not_open", "Sự kiện này chưa bắt đầu.") : throw AppException.NotFound("Season");
    /// <summary>Badges for a task that is done, once a day or once a season.</summary>
    public async Task<int> ClaimAsync(Guid user, Guid me, string season, string code)
    {
        var s = Now(season); var task = s.Tasks.FirstOrDefault(t => t.Code == code) ?? throw AppException.NotFound("Task"); await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, user, me); var day = Journey.Day(time.GetUtcNow());
        if ((await GemService.FiguresAsync(db, me, task.Daily ? day.From : s.Began))[task.Fact] < task.Goal) throw AppException.Conflict("not_done", "Nhiệm vụ này chưa xong.");
        if (!await BookAsync(db, me, s.Code, task.Badges, "task", TaskKey(task, day.Key))) throw AppException.Conflict("claimed", "Bạn đã nhận huy hiệu của nhiệm vụ này."); return task.Badges;
    }
    private static async Task<bool> BookAsync(NpgsqlConnection db, Guid me, string season, int amount, string kind, string key)
    {
        await db.ExecuteAsync("INSERT INTO season_wallets(character_id, season) VALUES (@me, @season) ON CONFLICT DO NOTHING", new { me, season });
        try { return await db.ExecuteAsync("INSERT INTO season_entries(character_id, season, amount, kind, key) VALUES (@me, @season, @amount, @kind, @key) ON CONFLICT (character_id, season, kind, key) DO NOTHING", new { me, season, amount, kind, key }) == 1; }
        catch (PostgresException e) when (e.ConstraintName == "ck_enough_badges") { throw AppException.Conflict("insufficient_badges", "Bạn chưa đủ huy hiệu."); }
    }
    /// <summary>Badges for things. Everything happens or nothing.</summary>
    public async Task TradeAsync(Guid user, Guid me, string season, string code, int expected)
    {
        var s = Now(season); var t = s.Trades.FirstOrDefault(x => x.Code == code) ?? throw AppException.NotFound("Trade"); if (t.Badges != expected) throw AppException.Conflict("price_changed", "Giá vừa thay đổi. Hãy xem lại.");
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, user, me); await using var tx = await db.BeginTransactionAsync();
        // Two presses at once wait for each other here.
        await db.ExecuteAsync("SELECT 1 FROM characters WHERE id = @me FOR NO KEY UPDATE", new { me }); var taken = await db.ExecuteScalarAsync<int>("SELECT count(*)::int FROM season_entries WHERE character_id = @me AND season = @Code AND kind = 'trade' AND key LIKE @keys", new { me, s.Code, keys = t.Code + ":%" });
        if (taken >= t.Most) throw AppException.Conflict("taken", "Bạn đã đổi hết lượt món này.");
        if (t.Kind == "wear" && await db.ExecuteScalarAsync<int>("SELECT count(*)::int FROM character_clothing WHERE character_id = @me AND item_code = ANY(@Codes)", new { me, t.Codes }) == t.Codes.Length) throw AppException.Conflict("already_owned", "Bạn đã có đủ các món này.");
        var key = $"{t.Code}:{taken + 1}"; if (!await BookAsync(db, me, s.Code, -t.Badges, "trade", key)) throw AppException.Conflict("used_key", "Yêu cầu này đã được dùng. Hãy thử lại."); var from = $"season:{s.Code}:{key}";
        switch (t.Kind)
        {
            case "wear": await WearAsync(db, me, t.Codes); break;
            case "car": await VoucherAsync(db, me, t.Codes[0], from); break;
            case "gems": if (!await GemService.BookAsync(db, user, me, (int)t.Amount, "season", from)) throw AppException.Conflict("taken", "Tài khoản của bạn đã đổi lượt kim cương này bằng nhân vật khác."); break;
            case "cash": await Purse.MoveAsync(db, user, "season", $"{me}:{from}", "reward", $"Đổi huy hiệu {s.Badge}", (await Purse.BankAsync(db), -t.Amount), (await Purse.WalletAsync(db, me), t.Amount)); break;
        }
        await tx.CommitAsync();
    }
    internal static Task WearAsync(NpgsqlConnection db, Guid me, string[] codes) => db.ExecuteAsync("INSERT INTO character_clothing(character_id, item_code) SELECT @me, unnest(@codes) ON CONFLICT DO NOTHING", new { me, codes });
    internal static Task VoucherAsync(NpgsqlConnection db, Guid me, string model, string from) => db.ExecuteAsync("INSERT INTO vehicle_vouchers(character_id, model_code, source) VALUES (@me, @model, @from) ON CONFLICT DO NOTHING", new { me, model, from });
    /// <summary>Brings a waiting vehicle in front of the house.</summary>
    public Task FetchAsync(Guid user, Guid me, Guid voucher, int color, string? ip) => vehicles.UnwrapAsync(user, me, voucher, color, ip);
}

public static class SeasonEndpoints
{
    public static void MapSeasons(this RouteGroupBuilder api)
    {
        var me = api.MapGroup("/characters/{id:guid}/seasons"); static Guid U(HttpContext h) => h.User.UserId();
        me.MapGet("", async (Guid id, SeasonService s, HttpContext h) => Reply.Ok(await s.LookAsync(U(h), id)));
        me.MapPost("/login", async (Guid id, SeasonService s, HttpContext h) => Reply.Ok(await s.TakeLoginAsync(U(h), id)));
        me.MapPost("/{season}/tasks/{code}", async (Guid id, string season, string code, SeasonService s, HttpContext h) => Reply.Ok(new { badges = await s.ClaimAsync(U(h), id, season, code) }));
        me.MapPost("/{season}/trades/{code}", async (Guid id, string season, string code, TradeRequest r, SeasonService s, HttpContext h) => { await s.TradeAsync(U(h), id, season, code, r.Expected); return Reply.Ok(null); });
        me.MapPost("/vouchers/{voucher:guid}", async (Guid id, Guid voucher, VoucherRequest r, SeasonService s, HttpContext h) => { await s.FetchAsync(U(h), id, voucher, r.Color, h.Connection.RemoteIpAddress?.ToString()); return Reply.Ok(null); });
    }
}
