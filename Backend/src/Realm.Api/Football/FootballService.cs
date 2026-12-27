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
public sealed record Booking { public Guid Id { get; init; } public int Pitch { get; init; } public Guid CharacterId { get; init; } public string Name { get; init; } = ""; public DateTime StartsAt { get; init; } public DateTime EndsAt { get; init; } public string Mode { get; init; } = ""; public int Players { get; init; } public long Price { get; init; } }
public sealed record BookingRequest(int Pitch, int Minutes, DateTimeOffset? StartsAt, string? Mode, int Players);
public sealed record GoodRequest(bool Rent);
public sealed record KitRequest(string[]? Items, int Number);
/// <summary>A finished match as the simulation saw it.</summary>
public sealed record Result(int Pitch, string Mode, int Level, Guid? Booking, DateTimeOffset Started, Match Match, IReadOnlyList<int> Numbers);

/// <summary>Money and memory of the football ground. Prices, dates and results are decided here and in the simulation, never by a browser.</summary>
public sealed class FootballService(NpgsqlDataSource source, TimeProvider time, ILogger<FootballService> logger)
{
    public static readonly string[] Modes = ["friendly", "ai", "pvp", "training", "free"];
    public const string PitchBall = "bong_tieu_chuan";
    public const int DaysAhead = 2, MostBookings = 3; private const long Drink = 500;
    private IReadOnlyDictionary<string, FootballGood>? goods; private volatile IReadOnlyList<Booking> bookings = [];
    /// <summary>Bookings that have not ended, for the simulation.</summary>
    public IReadOnlyList<Booking> Bookings => bookings;
    public event Action? BookingsChanged;

    public async Task<IReadOnlyDictionary<string, FootballGood>> GoodsAsync()
    {
        if (goods is { } known) return known; await using var db = await source.OpenConnectionAsync();
        return goods = (await db.QueryAsync<FootballGood>("SELECT code, kind, name, about, price, rent, rent_minutes::int, min_level::int FROM football_goods ORDER BY sort_order")).ToDictionary(g => g.Code);
    }
    public async Task RefreshAsync()
    {
        await using var db = await source.OpenConnectionAsync();
        bookings = (await db.QueryAsync<Booking>("SELECT b.id, b.pitch::int, b.character_id, c.name::text, b.starts_at, b.ends_at, b.mode, b.players::int, b.price FROM pitch_bookings b JOIN characters c ON c.id = b.character_id WHERE b.cancelled_at IS NULL AND b.ends_at > now() ORDER BY b.starts_at")).ToArray(); BookingsChanged?.Invoke();
    }
    public Booking? Now(int pitch, DateTimeOffset now) => bookings.FirstOrDefault(b => b.Pitch == pitch && b.StartsAt <= now.UtcDateTime && b.EndsAt > now.UtcDateTime);
    public Booking? Next(int pitch, DateTimeOffset now) => bookings.FirstOrDefault(b => b.Pitch == pitch && b.StartsAt > now.UtcDateTime);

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

    // ---- Renting a pitch ----------------------------------------------------------------------------------------------

    public async Task<object> PitchesAsync(Guid userId, Guid viewer)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, viewer); await RefreshAsync(); var now = time.GetUtcNow();
        return new
        {
            now, days = DaysAhead, most = MostBookings, pitches = (await db.QueryAsync("SELECT id::int, name, about FROM pitches ORDER BY id")).Select(p => new { p.id, p.name, p.about }), rates = (await db.QueryAsync("SELECT minutes::int, price FROM pitch_rates ORDER BY minutes")).Select(r => new { r.minutes, r.price }),
            bookings = bookings.Select(b => new { b.Id, b.Pitch, from = b.StartsAt, to = b.EndsAt, b.Mode, b.Players, b.Name, mine = b.CharacterId == viewer, price = b.CharacterId == viewer ? b.Price : (long?)null, refund = b.CharacterId == viewer ? SportsGround.Refund(new(b.StartsAt, TimeSpan.Zero), now) : (int?)null })
        };
    }
    /// <summary>Rents a pitch from now or from a full or half hour. The table itself refuses two bookings at one time.</summary>
    public async Task<Guid> BookAsync(Guid userId, Guid id, BookingRequest r, string key, string? ip)
    {
        Check(key); if (!Modes.Contains(r.Mode) || r.Players is < 1 or > 10 || r.Pitch < 0 || r.Pitch >= SportsGround.Pitches.Count) throw AppException.Invalid("Hãy chọn sân, kiểu chơi và từ 1 đến 10 người."); var now = time.GetUtcNow(); var from = r.StartsAt?.ToUniversalTime() ?? now;
        if (r.StartsAt is not null && (from.Minute % 30 != 0 || from.Second != 0 || from.Millisecond != 0)) throw AppException.Invalid("Giờ bắt đầu phải tròn giờ hoặc nửa giờ."); if (from < now.AddMinutes(-1)) throw AppException.Conflict("past", "Giờ này đã qua, hãy chọn giờ khác."); if (from > now.AddDays(DaysAhead)) throw AppException.Conflict("too_far", $"Chỉ đặt trước được {DaysAhead} ngày.");
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id); await using var tx = await db.BeginTransactionAsync(); await LockAsync(db, id);
        if (await db.ExecuteScalarAsync<Guid?>("SELECT b.id FROM ledger_transactions t JOIN pitch_bookings b ON b.ledger_transaction_id = t.id WHERE t.idempotency_scope = @scope AND t.idempotency_key = @key", new { scope = $"user:{userId}", key }) is { } known) return known;
        var price = await db.ExecuteScalarAsync<long?>("SELECT price FROM pitch_rates WHERE minutes = @Minutes", new { r.Minutes }) ?? throw AppException.Invalid("Hãy chọn 30, 60, 90 hoặc 120 phút."); if (await db.ExecuteScalarAsync<int>("SELECT count(*)::int FROM pitch_bookings WHERE character_id = @id AND cancelled_at IS NULL AND ends_at > now()", new { id }) >= MostBookings) throw AppException.Conflict("too_many", $"Mỗi người giữ tối đa {MostBookings} lượt đặt sân.");
        var taken = AppException.Conflict("taken", "Khung giờ này đã có người đặt. Hãy chọn giờ hoặc sân khác."); if (await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM pitch_bookings WHERE pitch = @Pitch AND cancelled_at IS NULL AND tstzrange(starts_at, ends_at) && tstzrange(@from, @to))", new { r.Pitch, from, to = from.AddMinutes(r.Minutes) })) throw taken;
        if (await JobService.TransferAsync(db, userId, id, -price, "rent", key, $"Thuê sân {r.Pitch + 1}, {r.Minutes} phút") is not { } ledger) throw AppException.Invalid("Lượt đặt này đã được dùng. Hãy thử lại.");
        Guid booking; try { booking = await db.ExecuteScalarAsync<Guid>("INSERT INTO pitch_bookings(pitch, character_id, starts_at, ends_at, mode, players, price, ledger_transaction_id) VALUES (@Pitch, @id, @from, @to, @Mode, @Players, @price, @ledger) RETURNING id", new { r.Pitch, id, from, to = from.AddMinutes(r.Minutes), r.Mode, r.Players, price, ledger }); }
        catch (PostgresException e) when (e.SqlState == PostgresErrorCodes.ExclusionViolation) { throw taken; }   // somebody else was quicker; the payment is rolled back with it
        await Audit.WriteAsync(db, userId, "football.book", "pitch_booking", booking.ToString(), ip, new { r.Pitch, from, r.Minutes, price }); await tx.CommitAsync(); await RefreshAsync(); return booking;
    }
    public async Task<long> CancelAsync(Guid userId, Guid id, Guid booking, string? ip)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id); await using var tx = await db.BeginTransactionAsync(); await LockAsync(db, id);
        var b = await db.QuerySingleOrDefaultAsync<(DateTime Starts, long Price, int Pitch)?>("SELECT starts_at, price, pitch::int FROM pitch_bookings WHERE id = @booking AND character_id = @id AND cancelled_at IS NULL FOR UPDATE", new { booking, id }) ?? throw AppException.NotFound("Booking");
        var share = SportsGround.Refund(new(b.Starts, TimeSpan.Zero), time.GetUtcNow()); if (share == 0) throw AppException.Conflict("started", "Giờ thuê đã bắt đầu, không hủy được nữa."); var back = b.Price * share / 100;
        var ledger = await JobService.TransferAsync(db, userId, id, back, "rent", $"refund:{booking}", $"Hoàn tiền hủy sân {b.Pitch + 1}"); await db.ExecuteAsync("UPDATE pitch_bookings SET cancelled_at = now(), refund_transaction_id = @ledger WHERE id = @booking", new { booking, ledger });
        await Audit.WriteAsync(db, userId, "football.cancel", "pitch_booking", booking.ToString(), ip, new { back }); await tx.CommitAsync(); await RefreshAsync(); return back;
    }

    // ---- What happened ------------------------------------------------------------------------------------------------

    /// <summary>Writes a finished match down and gives experience to the players of it. Returns the experience by place.</summary>
    public async Task<(Guid Id, IReadOnlyDictionary<int, int> Xp)> RecordAsync(Result r)
    {
        var m = r.Match; var held = m.Possession[0] + m.Possession[1]; var best = m.Best?.Index ?? -1; await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync();
        var id = await db.ExecuteScalarAsync<Guid>("INSERT INTO football_matches(pitch, mode, level, booking_id, started_at, seconds, score, spots, winner, possession, goals) VALUES (@Pitch, @Mode, @Level, @Booking, @Started, @seconds, @score, @spots, @Winner, @possession, @goals::jsonb) RETURNING id",
            new { r.Pitch, r.Mode, r.Level, r.Booking, r.Started, seconds = (int)m.Played, score = m.Score.Select(s => (short)s).ToArray(), spots = m.Spots.Select(s => (short)s).ToArray(), m.Winner, possession = held > 0 ? m.Possession[0] * 100 / held : 50, goals = JsonSerializer.Serialize(m.Goals.Select(g => new { at = (int)g.At, team = g.Team, who = g.Who, by = g.By, own = g.Own })) });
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
