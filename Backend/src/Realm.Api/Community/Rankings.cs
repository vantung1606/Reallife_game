using Dapper;
using Npgsql;
using Realm.Api.Characters;
using Realm.Api.Common;
using Realm.Api.Realtime;

namespace Realm.Api.Community;

/// <summary>The best of the week, from Monday to Sunday by the clock of Vietnam. The first three of each board get a prize when the week is over.</summary>
public sealed class Rankings(NpgsqlDataSource source, WorldServer world, ILogger<Rankings> logger) : BackgroundService
{
    public static readonly long[] Prizes = [30_000, 20_000, 10_000];
    /// <summary>Code, name, unit, and a query for (character, score) between @from and @to. Only what a server wrote down counts.</summary>
    private static readonly (string Code, string Name, string Unit, string Sql)[] boards =
    [
        ("race", "Đua xe", "điểm", "SELECT r.character_id, sum(CASE r.place WHEN 1 THEN 5 WHEN 2 THEN 3 WHEN 3 THEN 1 ELSE 0 END) AS score FROM race_results r JOIN races q ON q.id = r.race_id WHERE q.mode <> 'time' AND r.character_id IS NOT NULL AND q.ended_at >= @from AND q.ended_at < @to AND (SELECT count(*) FROM race_results o WHERE o.race_id = q.id AND o.character_id IS NOT NULL) > 1 GROUP BY 1"),
        ("football", "Bóng đá", "bàn và kiến tạo", "SELECT p.character_id, sum(p.goals + p.assists) AS score FROM football_match_players p JOIN football_matches m ON m.id = p.match_id WHERE p.character_id IS NOT NULL AND m.ended_at >= @from AND m.ended_at < @to AND (SELECT count(*) FROM football_match_players o WHERE o.match_id = m.id AND o.character_id IS NOT NULL) > 1 GROUP BY 1"),
        ("badminton", "Cầu lông", "trận thắng", "SELECT CASE winner WHEN 0 THEN character_a ELSE character_b END, count(*) AS score FROM badminton_matches WHERE NOT given_up AND ended_at >= @from AND ended_at < @to AND character_a IS NOT NULL AND character_b IS NOT NULL GROUP BY 1"),
        ("pool", "Bi-a", "trận thắng", "SELECT CASE winner WHEN 0 THEN character_a ELSE character_b END, count(*) AS score FROM pool_matches WHERE NOT given_up AND ended_at >= @from AND ended_at < @to AND character_a IS NOT NULL AND character_b IS NOT NULL GROUP BY 1"),
        ("fish", "Con cá nặng nhất", "g", "SELECT caught_by, max(weight_g) AS score FROM fish_catches WHERE caught_at >= @from AND caught_at < @to GROUP BY 1"),
        ("home", "Nhà đẹp", "tim", "SELECT owner_id, count(*) AS score FROM home_hearts WHERE given_at >= @from AND given_at < @to GROUP BY 1"),
        ("work", "Chăm chỉ", "ca làm", "SELECT e.character_id, count(*) AS score FROM salaries s JOIN employment e ON e.id = s.employment_id WHERE s.period_end >= @from AND s.period_end < @to GROUP BY 1")
    ];
    private const string Week = "date_trunc('week', now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date";
    private static Task<IEnumerable<(Guid Id, string Name, long Score)>> BestAsync(NpgsqlConnection db, string sql, DateTime from, DateTime to, int most) => db.QueryAsync<(Guid, string, long)>($"SELECT c.id, c.name::text, q.score::bigint FROM ({sql}) q(who, score) JOIN characters c ON c.id = q.who AND c.deleted_at IS NULL WHERE q.score > 0 ORDER BY q.score DESC, c.created_at LIMIT {most}", new { from, to });
    private static Task<(DateTime From, DateTime To, string Day)> SpanAsync(NpgsqlConnection db, int back) => db.QuerySingleAsync<(DateTime, DateTime, string)>($"SELECT ({Week} - @back * 7)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', ({Week} - @back * 7 + 7)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', ({Week} - @back * 7)::text", new { back });
    public async Task<object> LookAsync(Guid user, Guid me)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, user, me); var (from, to, _) = await SpanAsync(db, 0); List<object> made = [];
        foreach (var b in boards) { var all = (await BestAsync(db, b.Sql, from, to, 500)).ToArray(); var mine = Array.FindIndex(all, a => a.Id == me); made.Add(new { code = b.Code, name = b.Name, unit = b.Unit, best = all.Take(10).Select((a, i) => new { place = i + 1, name = a.Name, score = a.Score, me = a.Id == me }), mine = mine < 0 ? null : new { place = mine + 1, score = all[mine].Score } }); }
        var last = (await db.QueryAsync<(string Board, int Place, string Name, long Score, long Amount)>("SELECT p.board, p.place::int, c.name::text, p.score, p.amount FROM weekly_prizes p JOIN characters c ON c.id = p.character_id WHERE p.week = (SELECT max(week) FROM weekly_closed) ORDER BY p.board, p.place")).Select(p => new { board = p.Board, place = p.Place, name = p.Name, score = p.Score, amount = p.Amount }); return new { ends = to, prizes = Prizes, boards = made, last };
    }
    /// <summary>Closes last week once, whatever number of servers try.</summary>
    public async Task CloseAsync()
    {
        await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync(); var (from, to, day) = await SpanAsync(db, 1); if (await db.ExecuteAsync("INSERT INTO weekly_closed VALUES (@day::date) ON CONFLICT DO NOTHING", new { day }) == 0) return; List<(Guid, string)> tell = [];
        foreach (var b in boards) { var place = 0; foreach (var (id, _, score) in (await BestAsync(db, b.Sql, from, to, 3)).ToArray()) { var amount = Prizes[place++]; await db.ExecuteAsync("INSERT INTO weekly_prizes(week, board, place, character_id, score, amount) VALUES (@day::date, @Code, @place, @id, @score, @amount)", new { day, b.Code, place, id, score, amount }); await Purse.MoveAsync(db, null, "weekly", $"{day}:{b.Code}:{place}", "reward", $"Giải tuần {b.Name}, hạng {place}", (await Purse.BankAsync(db), -amount), (await Purse.WalletAsync(db, id), amount)); tell.Add((id, $"Bạn đứng hạng {place} bảng {b.Name} tuần trước, thưởng {amount / 100} RC.")); } }
        await tx.CommitAsync(); foreach (var (id, text) in tell) world.Tell(id, new { t = "notice", text });
    }
    protected override async Task ExecuteAsync(CancellationToken stop) { using var timer = new PeriodicTimer(TimeSpan.FromMinutes(5)); do try { await CloseAsync(); } catch (Exception e) when (e is not OperationCanceledException) { logger.LogError(e, "The week could not be closed"); } while (await timer.WaitForNextTickAsync(stop)); }
}
