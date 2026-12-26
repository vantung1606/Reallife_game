using Dapper;
using Npgsql;
using Realm.Api.Characters;
using Realm.Api.Common;
using Realm.Api.Diamonds;
using Realm.Api.Jobs;
using Realm.Domain;

namespace Realm.Api.Growth;

/// <summary>The tasks of the day and the path of ten chapters. What is done comes from the records of the city, never from the client.</summary>
public sealed class JourneyService(NpgsqlDataSource source, GrowthService growth, TimeProvider time)
{
    private const string Bonus = "all";
    private static string Key(string day, string code) => $"daily:{day}:{code}";

    public async Task<object> GetAsync(Guid userId, Guid id)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id);
        var now = time.GetUtcNow(); var day = Journey.Day(now); var today = await GemService.FiguresAsync(db, id, day.From); var life = await GrowthService.FiguresAsync(db, id);
        var paid = (await db.QueryAsync<string>("SELECT idempotency_key FROM ledger_transactions WHERE idempotency_scope = @scope AND kind = 'reward' AND idempotency_key LIKE @keys", new { scope = $"user:{userId}", keys = Key(day.Key, "%") })).ToHashSet();
        var bonus = await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM gem_entries WHERE user_id = @userId AND kind = 'daily' AND key = @key)", new { userId, key = Key(day.Key, Bonus) });
        var finished = await FinishedAsync(db, id); var at = Journey.Now(finished); var tasks = Journey.Today(now);
        return new
        {
            dayEnds = day.To, at, reward = Journey.DailyReward,
            tasks = tasks.Select(t => new { t.Code, t.Name, t.About, t.Goal, t.Go, value = Math.Min(t.Goal, today[t.Fact]), claimed = paid.Contains(Key(day.Key, t.Code)) }),
            bonus = new { gems = Journey.DailyGems, ready = tasks.All(t => today[t.Fact] >= t.Goal), claimed = bonus },
            path = Journey.Path.Select((c, n) => new { c.Code, c.Name, c.Story, c.Opens, c.Reward, done = n < at, ready = n == at && Journey.Reached(c, life), goals = c.Goals.Select(g => new { g.Text, g.Need, g.Go, value = Math.Min(g.Need, life.GetValueOrDefault(g.Fact)) }) })
        };
    }

    /// <summary>Pays for a task of the day, once per account and day.</summary>
    public async Task<long> ClaimTaskAsync(Guid userId, Guid id, string code)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id);
        var now = time.GetUtcNow(); var day = Journey.Day(now); var task = Journey.Today(now).FirstOrDefault(t => t.Code == code) ?? throw AppException.NotFound("Task");
        if ((await GemService.FiguresAsync(db, id, day.From))[task.Fact] < task.Goal) throw AppException.Conflict("not_done", "Việc này chưa xong.");
        await using var tx = await db.BeginTransactionAsync(); if (await PayAsync(db, userId, id, Journey.DailyReward, Key(day.Key, code), $"Nhiệm vụ ngày: {task.Name}") is null) throw AppException.Conflict("claimed", "Hôm nay bạn đã nhận thưởng việc này.");
        await tx.CommitAsync(); return Journey.DailyReward;
    }

    /// <summary>A few diamonds for everything the day asked for.</summary>
    public async Task<int> ClaimBonusAsync(Guid userId, Guid id)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id);
        var now = time.GetUtcNow(); var day = Journey.Day(now); var figures = await GemService.FiguresAsync(db, id, day.From);
        if (Journey.Today(now).Any(t => figures[t.Fact] < t.Goal)) throw AppException.Conflict("not_done", "Hãy làm xong cả ba việc của hôm nay.");
        if (!await GemService.BookAsync(db, userId, id, Journey.DailyGems, "daily", Key(day.Key, Bonus))) throw AppException.Conflict("claimed", "Hôm nay bạn đã nhận kim cương rồi."); return Journey.DailyGems;
    }

    /// <summary>Closes the chapter the player is in and pays its reward. The next one begins right away.</summary>
    public async Task<long> FinishAsync(Guid userId, Guid id, string code)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id);
        var chapter = Journey.Path.FirstOrDefault(c => c.Code == code) ?? throw AppException.NotFound("Chapter"); var life = await GrowthService.FiguresAsync(db, id);
        await using (var tx = await db.BeginTransactionAsync())
        {
            await db.ExecuteAsync("SELECT 1 FROM characters WHERE id = @id FOR NO KEY UPDATE", new { id }); var finished = await FinishedAsync(db, id);
            if (finished.Contains(code)) throw AppException.Conflict("claimed", "Bạn đã xong chương này.");
            if (Journey.Path[Journey.Now(finished)] != chapter || !Journey.Reached(chapter, life)) throw AppException.Conflict("not_done", "Chương này chưa xong.");
            var ledger = await PayAsync(db, userId, id, chapter.Reward, $"path:{id}:{code}", $"Xong chương: {chapter.Name}") ?? throw AppException.Conflict("claimed", "Bạn đã xong chương này.");
            await db.ExecuteAsync("INSERT INTO path_steps(character_id, code, ledger_transaction_id) VALUES (@id, @code, @ledger)", new { id, code, ledger }); await tx.CommitAsync();
        }
        await growth.CheckAsync(id); return chapter.Reward;
    }

    private static async Task<Guid?> PayAsync(NpgsqlConnection db, Guid userId, Guid id, long amount, string key, string text)
    {
        try { return await JobService.TransferAsync(db, userId, id, amount, "reward", key, text); }
        catch (AppException e) when (e.Code == "insufficient_funds") { throw AppException.Conflict("city_empty", "Ngân sách thành phố tạm hết. Hãy nhận lại sau, phần thưởng vẫn còn trong hôm nay."); }
    }
    private static async Task<HashSet<string>> FinishedAsync(NpgsqlConnection db, Guid id) => [.. await db.QueryAsync<string>("SELECT code FROM path_steps WHERE character_id = @id", new { id })];
}

public static class JourneyEndpoints
{
    public static void MapJourney(this RouteGroupBuilder api)
    {
        var me = api.MapGroup("/characters/{id:guid}/journey");
        me.MapGet("", async (Guid id, JourneyService s, HttpContext h) => Reply.Ok(await s.GetAsync(h.User.UserId(), id)));
        me.MapPost("/daily", async (Guid id, JourneyService s, HttpContext h) => Reply.Ok(new { gems = await s.ClaimBonusAsync(h.User.UserId(), id) }));
        me.MapPost("/daily/{code}", async (Guid id, string code, JourneyService s, HttpContext h) => Reply.Ok(new { amount = await s.ClaimTaskAsync(h.User.UserId(), id, code) }));
        me.MapPost("/path/{code}", async (Guid id, string code, JourneyService s, HttpContext h) => Reply.Ok(new { amount = await s.FinishAsync(h.User.UserId(), id, code) }));
    }
}
