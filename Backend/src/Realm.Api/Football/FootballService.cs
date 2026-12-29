using System.Text.Json;
using Dapper;
using Npgsql;
using Realm.Api.Characters;
using Realm.Api.Common;
using Realm.Api.Jobs;
using Realm.Domain.Football;

namespace Realm.Api.Football;

public sealed record FootballGood { public string Code { get; init; } = ""; public string Kind { get; init; } = ""; public string Name { get; init; } = ""; public string About { get; init; } = ""; public long Price { get; init; } public long? Rent { get; init; } public int? RentMinutes { get; init; } public int MinLevel { get; init; } }
/// <summary>What somebody wears on the pitch, and the number on the shirt.</summary>
public sealed record Kit(string[] Items, int Number) { public static readonly Kit Plain = new([], 10); }
public sealed record GoodRequest(bool Rent);
public sealed record KitRequest(string[]? Items, int Number);
/// <summary>A finished match as the simulation saw it.</summary>
public sealed record Result(int Pitch, string Mode, int Level, DateTimeOffset Started, Match Match, IReadOnlyList<int> Numbers);

/// <summary>Money and memory of the football ground. Prices, dates and results are decided here and in the simulation, never by a browser.</summary>
public sealed class FootballService(NpgsqlDataSource source, TimeProvider time, ILogger<FootballService> logger)
{
    public static readonly string[] Modes = ["friendly", "ai", "pvp", "training", "free"];
    public const string PitchBall = "bong_tieu_chuan";
    private const long Drink = 500;
    private IReadOnlyDictionary<string, FootballGood>? goods;

    public async Task<IReadOnlyDictionary<string, FootballGood>> GoodsAsync()
    {
        if (goods is { } known) return known; await using var db = await source.OpenConnectionAsync();
        return goods = (await db.QueryAsync<FootballGood>("SELECT code, kind, name, about, price, rent, rent_minutes::int, min_level::int FROM football_goods ORDER BY sort_order")).ToDictionary(g => g.Code);
    }
    /// <summary>Pitches are no longer rented: whoever comes plays. What somebody paid for a time that was still to come, or was over since yesterday at most, goes back to the wallet, once.</summary>
    public async Task<int> GiveBackAsync()
    {
        await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync(); var open = (await db.QueryAsync<(Guid Id, Guid Character, Guid User, long Price, int Pitch)>("SELECT b.id, b.character_id, c.user_id, b.price, b.pitch::int FROM pitch_bookings b JOIN characters c ON c.id = b.character_id WHERE b.cancelled_at IS NULL AND b.ends_at > @since AND c.deleted_at IS NULL ORDER BY b.character_id FOR UPDATE OF b", new { since = time.GetUtcNow().AddDays(-1).UtcDateTime })).ToArray();
        foreach (var b in open) { await LockAsync(db, b.Character); var ledger = await JobService.TransferAsync(db, b.User, b.Character, b.Price, "rent", $"refund:{b.Id}", $"Hoàn tiền thuê sân bóng {b.Pitch + 1}, sân nay miễn phí"); await db.ExecuteAsync("UPDATE pitch_bookings SET cancelled_at = now(), refund_transaction_id = @ledger WHERE id = @Id", new { b.Id, ledger }); }
        await tx.CommitAsync(); if (open.Length > 0) logger.LogInformation("{Count} pitch rentals were paid back", open.Length); return open.Length;
    }

    private static Task LockAsync(NpgsqlConnection db, Guid id) => db.ExecuteAsync("SELECT 1 FROM characters WHERE id = @id FOR UPDATE", new { id });
    private static Task<decimal> XpAsync(NpgsqlConnection db, Guid id) => db.ExecuteScalarAsync<decimal>("SELECT coalesce((SELECT value FROM character_stats WHERE character_id = @id AND stat_key = 'football_xp'), 0)", new { id });
    private static void Check(string key) { if (key.Length is < 8 or > 100) throw AppException.Invalid("Header 'Idempotency-Key' must have 8-100 characters."); }
    private static Task<bool> UsedAsync(NpgsqlConnection db, Guid userId, string key) => db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM ledger_transactions WHERE idempotency_scope = @scope AND idempotency_key = @key)", new { scope = $"user:{userId}", key });
    private sealed record Mine { public string GoodCode { get; init; } = ""; public bool Owned { get; init; } public DateTime? RentedUntil { get; init; } }
    private static async Task<Dictionary<string, Mine>> MineAsync(NpgsqlConnection db, Guid id) => (await db.QueryAsync<Mine>("SELECT good_code, owned, CASE WHEN rented_until > now() THEN rented_until END AS rented_until FROM character_football_goods WHERE character_id = @id AND (owned OR rented_until > now())", new { id })).ToDictionary(m => m.GoodCode);

    /// <summary>All a player sees: the shop with what is theirs, the kit, and how good they are.</summary>
    public async Task<object> GetAsync(Guid userId, Guid id)
    {
        var all = await GoodsAsync(); await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id); var xp = (int)await XpAsync(db, id); var level = SportsGround.Level(xp); var mine = await MineAsync(db, id); var kit = await KitAsync(db, id, mine);
        var sum = await db.QuerySingleAsync("SELECT count(*)::int AS matches, coalesce(sum((m.winner = p.team)::int), 0)::int AS won, coalesce(sum(p.goals), 0)::int AS goals, coalesce(sum(p.assists), 0)::int AS assists, coalesce(sum(p.saves), 0)::int AS saves, coalesce(sum(p.best::int), 0)::int AS best FROM football_match_players p JOIN football_matches m ON m.id = p.match_id WHERE p.character_id = @id", new { id });
        return new { xp, level, from = (level - 1) * SportsGround.XpPerLevel, next = level < SportsGround.MaxLevel ? level * SportsGround.XpPerLevel : (int?)null, kit, total = new { sum.matches, sum.won, sum.goals, sum.assists, sum.saves, sum.best }, goods = all.Values.Select(g => new { g.Code, g.Kind, g.Name, g.About, g.Price, g.Rent, g.RentMinutes, g.MinLevel, owned = mine.GetValueOrDefault(g.Code)?.Owned ?? false, until = mine.GetValueOrDefault(g.Code)?.RentedUntil }) };
    }

    /// <summary>Buys something for good or borrows it for a while. Borrowing again before the time is up makes it longer.</summary>
    public async Task BuyAsync(Guid userId, Guid id, string code, bool rent, string key, string? ip)
    {
        Check(key); var good = (await GoodsAsync()).GetValueOrDefault(code) ?? throw AppException.NotFound("Football good"); if (rent && good.Rent is null) throw AppException.Conflict("not_lent", $"{good.Name} chỉ bán, không cho thuê.");
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id); await using var tx = await db.BeginTransactionAsync(); await LockAsync(db, id); if (await UsedAsync(db, userId, key)) return;
        if (SportsGround.Level((double)await XpAsync(db, id)) < good.MinLevel) throw AppException.Conflict("level", $"{good.Name} cần cấp bóng đá {good.MinLevel}.");
        if ((await MineAsync(db, id)).GetValueOrDefault(code)?.Owned == true) throw AppException.Conflict("owned", $"Bạn đã có {good.Name.ToLowerInvariant()} rồi.");
        var price = rent ? good.Rent!.Value : good.Price; if (await JobService.TransferAsync(db, userId, id, -price, rent ? "rent" : "purchase", key, $"{(rent ? "Thuê" : "Mua")} {good.Name.ToLowerInvariant()}") is null) return;
        await db.ExecuteAsync("""
            INSERT INTO character_football_goods AS g (character_id, good_code, owned, rented_until) VALUES (@id, @code, NOT @rent, CASE WHEN @rent THEN now() + make_interval(mins => @minutes) END)
            ON CONFLICT (character_id, good_code) DO UPDATE SET owned = g.owned OR excluded.owned, rented_until = CASE WHEN @rent THEN greatest(now(), g.rented_until) + make_interval(mins => @minutes) ELSE g.rented_until END
            """, new { id, code, rent, minutes = good.RentMinutes ?? 0 });
        await Audit.WriteAsync(db, userId, rent ? "football.rent" : "football.buy", "character", id.ToString(), ip, new { code, price }); await tx.CommitAsync();
    }

    private async Task<Kit> KitAsync(NpgsqlConnection db, Guid id, Dictionary<string, Mine> mine)
    {
        var row = await db.QuerySingleOrDefaultAsync<(string[] Items, int Number)?>("SELECT items, number::int FROM football_kits WHERE character_id = @id", new { id }); return row is { } r ? new([.. r.Items.Where(mine.ContainsKey)], r.Number) : Kit.Plain;
    }
    /// <summary>What somebody really has and wears; what was borrowed and is overdue is left out.</summary>
    public async Task<Kit> KitAsync(Guid id) { await using var db = await source.OpenConnectionAsync(); return await KitAsync(db, id, await MineAsync(db, id)); }
    public async Task<bool> HasBallAsync(Guid id, string code) { if (code == PitchBall) return true; if ((await GoodsAsync()).GetValueOrDefault(code)?.Kind != "ball") return false; await using var db = await source.OpenConnectionAsync(); return (await MineAsync(db, id)).ContainsKey(code); }
    public async Task<Kit> SaveKitAsync(Guid userId, Guid id, KitRequest r)
    {
        var all = await GoodsAsync(); var items = (r.Items ?? []).Distinct().ToArray(); if (r.Number is < 1 or > 99) throw AppException.Invalid("Số áo phải từ 1 đến 99."); if (items.Length > 10 || items.Any(i => all.GetValueOrDefault(i) is null or { Kind: "ball" })) throw AppException.Invalid("Không có món đồ này."); if (items.GroupBy(i => all[i].Kind is "keeper" or "bib" ? "shirt" : all[i].Kind).Any(g => g.Count() > 1)) throw AppException.Invalid("Mỗi loại chỉ mặc được một món.");
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id); var mine = await MineAsync(db, id); if (items.FirstOrDefault(i => !mine.ContainsKey(i)) is { } missing) throw AppException.Conflict("not_yours", $"Bạn chưa có {all[missing].Name.ToLowerInvariant()}.");
        await db.ExecuteAsync("INSERT INTO football_kits(character_id, items, number) VALUES (@id, @items, @Number) ON CONFLICT (character_id) DO UPDATE SET items = excluded.items, number = excluded.number, updated_at = now()", new { id, items, r.Number }); return new(items, r.Number);
    }

    /// <summary>A cup from the machine. Paid with the wallet like everything else.</summary>
    public async Task DrinkAsync(Guid userId, Guid id, Guid key) { await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync(); await JobService.TransferAsync(db, userId, id, -Drink, "purchase", $"drink:{key}", "Nước ở sân bóng"); await tx.CommitAsync(); }

    // ---- What happened ------------------------------------------------------------------------------------------------

    /// <summary>Writes a finished match down and gives experience to the players of it. Returns the experience by place.</summary>
    public async Task<(Guid Id, IReadOnlyDictionary<int, int> Xp)> RecordAsync(Result r)
    {
        var m = r.Match; var held = m.Possession[0] + m.Possession[1]; var best = m.Best?.Index ?? -1; await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync();
        var id = await db.ExecuteScalarAsync<Guid>("INSERT INTO football_matches(pitch, mode, level, started_at, seconds, score, spots, winner, possession, goals) VALUES (@Pitch, @Mode, @Level, @Started, @seconds, @score, @spots, @Winner, @possession, @goals::jsonb) RETURNING id",
            new { r.Pitch, r.Mode, r.Level, r.Started, seconds = (int)m.Played, score = m.Score.Select(s => (short)s).ToArray(), spots = m.Spots.Select(s => (short)s).ToArray(), m.Winner, possession = held > 0 ? m.Possession[0] * 100 / held : 50, goals = JsonSerializer.Serialize(m.Goals.Select(g => new { at = (int)g.At, team = g.Team, who = g.Who, by = g.By, own = g.Own })) });
        var xp = new Dictionary<int, int>(); foreach (var k in m.Kickers)
        {
            var t = k.Tally; await db.ExecuteAsync("INSERT INTO football_match_players VALUES (@id, @Index, @Team, @Owner, @Name, @number, @Goals, @Own, @Assists, @Shots, @OnTarget, @Passes, @Accurate, @Tackles, @Blocks, @Saves, @Fouls, @best)", new { id, k.Index, k.Team, k.Owner, k.Name, number = r.Numbers[k.Index], t.Goals, t.Own, t.Assists, t.Shots, t.OnTarget, t.Passes, t.Accurate, t.Tackles, t.Blocks, t.Saves, t.Fouls, best = k.Index == best });
            if (k.Owner is not { } owner) continue; xp[k.Index] = SportsGround.Xp(t, m.Winner == k.Team, m.Played / 180.0); await JobService.ChangeStatAsync(db, owner, "football_xp", xp[k.Index]);
        }
        await tx.CommitAsync(); logger.LogInformation("Match {Id} on pitch {Pitch}: {A}-{B}", id, r.Pitch + 1, m.Score[0], m.Score[1]); return (id, xp);
    }
    public async Task<object> HistoryAsync(Guid userId, Guid id)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id);
        return (await db.QueryAsync("SELECT m.id, m.pitch::int, m.mode, m.level::int, m.ended_at, m.seconds, m.score::int[] AS score, m.spots::int[] AS spots, m.winner::int, p.team::int, p.goals::int, p.assists::int, p.saves::int, p.best FROM football_match_players p JOIN football_matches m ON m.id = p.match_id WHERE p.character_id = @id ORDER BY m.ended_at DESC LIMIT 30", new { id })).Select(m => new { m.id, m.pitch, m.mode, m.level, endedAt = m.ended_at, m.seconds, m.score, m.spots, m.winner, m.team, m.goals, m.assists, m.saves, m.best });
    }
    /// <summary>One match in full, for those who played it.</summary>
    public async Task<object> MatchAsync(Guid userId, Guid id, Guid match)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id); if (!await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM football_match_players WHERE match_id = @match AND character_id = @id)", new { match, id })) throw AppException.NotFound("Match");
        var m = await db.QuerySingleAsync("SELECT id, pitch::int, mode, level::int, ended_at, seconds, score::int[] AS score, spots::int[] AS spots, winner::int, possession::int, goals::text AS goals FROM football_matches WHERE id = @match", new { match });
        var players = await db.QueryAsync("SELECT place::int, team::int, character_id, name, number::int, goals::int, own_goals::int, assists::int, shots::int, on_target::int, passes::int, accurate::int, tackles::int, blocks::int, saves::int, fouls::int, best FROM football_match_players WHERE match_id = @match ORDER BY place", new { match });
        return new { m.id, m.pitch, m.mode, m.level, endedAt = m.ended_at, m.seconds, m.score, m.spots, m.winner, m.possession, goals = JsonDocument.Parse((string)m.goals).RootElement, players = players.Select(p => new { p.place, p.team, me = p.character_id == id, person = p.character_id is not null, p.name, p.number, p.goals, own = p.own_goals, p.assists, p.shots, onTarget = p.on_target, p.passes, p.accurate, p.tackles, p.blocks, p.saves, p.fouls, p.best }) };
    }
}
