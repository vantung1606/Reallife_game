using Dapper;
using Npgsql;
using Realm.Api.Characters;
using Realm.Api.Common;
using Realm.Api.Jobs;
using Realm.Domain.Racing;

namespace Realm.Api.Racing;

public sealed record StyleRequest(int Color, int Rim, int Wing, int? Decal = null, int? Charm = null);
/// <summary>A car as it goes to the start: with what is built in, how it looks and what is broken.</summary>
public sealed record Entry(RaceCar Car, int Color, int Rim, int Wing, double[] Damage, bool Owned, int Decal = 0, int Charm = 0);
/// <summary>A race that is over, as the simulation saw it.</summary>
public sealed record RaceResult(Guid Id, Race Race, bool Cup, int Level, DateTimeOffset Started);
/// <summary>What one player got out of a race.</summary>
public sealed record Earned(long Reward, int Xp, bool Record);

/// <summary>Money and memory of Racing World. Cars, parts, prices and rewards are decided here; a browser only asks.</summary>
public sealed class RacingService(NpgsqlDataSource source, ILogger<RacingService> logger)
{
    public const int RentMinutes = 60, FullPrizes = 12; private const int Board = 10;
    private sealed record Row
    {
        public string Model { get; init; } = ""; public int Color { get; init; } public int Rim { get; init; } public int Wing { get; init; } public int Decal { get; init; } public int Charm { get; init; } public int Engine { get; init; } public int Brakes { get; init; } public int Tyres { get; init; } public int Suspension { get; init; } public int Gearbox { get; init; } public int Nitro { get; init; } public int[] Damage { get; init; } = [];
        public Tune Tune => new(Engine, Brakes, Tyres, Suspension, Gearbox, Nitro, Wing); public double[] Broken => [.. Damage.Select(d => d / 100.0)];
    }
    private const string Columns = "model, color::int, rim::int, wing::int, decal::int, charm::int, engine::int, brakes::int, tyres::int, suspension::int, gearbox::int, nitro::int, damage::int[] AS damage";
    private static Task LockAsync(NpgsqlConnection db, Guid id) => db.ExecuteAsync("SELECT 1 FROM characters WHERE id = @id FOR UPDATE", new { id });
    private static void Check(string key) { if (key.Length is < 8 or > 100) throw AppException.Invalid("Header 'Idempotency-Key' must have 8-100 characters."); }
    private static async Task<int> LevelAsync(NpgsqlConnection db, Guid id) => Race.LevelOf((double)await db.ExecuteScalarAsync<decimal>("SELECT coalesce((SELECT value FROM character_stats WHERE character_id = @id AND stat_key = 'racing_xp'), 0)", new { id }));
    private static Task<Row?> CarAsync(NpgsqlConnection db, Guid id, string model) => db.QuerySingleOrDefaultAsync<Row>($"SELECT {Columns} FROM racing_cars WHERE character_id = @id AND model = @model", new { id, model })!;
    private static RaceCar Model(string code) => RaceCar.Of(code) ?? throw AppException.NotFound("Racing car");

    /// <summary>All a player sees: every car with what is theirs, how good they are, and the best times of everybody.</summary>
    public async Task<object> GetAsync(Guid userId, Guid id)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id); var xp = (int)await db.ExecuteScalarAsync<decimal>("SELECT coalesce((SELECT value FROM character_stats WHERE character_id = @id AND stat_key = 'racing_xp'), 0)", new { id }); var level = Race.LevelOf(xp);
        var mine = (await db.QueryAsync<Row>($"SELECT {Columns} FROM racing_cars WHERE character_id = @id", new { id })).ToDictionary(r => r.Model); var rented = (await db.QueryAsync<(string Model, DateTime Until)>("SELECT model, until FROM racing_rentals WHERE character_id = @id AND until > now()", new { id })).ToDictionary(r => r.Model, r => r.Until);
        var sum = await db.QuerySingleAsync("SELECT count(*)::int AS races, count(*) FILTER (WHERE place = 1 AND r.mode <> 'time')::int AS won, coalesce(sum(reward), 0)::bigint AS earned, coalesce(max(top_speed), 0)::int AS top, coalesce(max(score), 0)::int AS drift FROM race_results p JOIN races r ON r.id = p.race_id WHERE character_id = @id", new { id });
        var best = await db.QueryAsync("""
            SELECT track, name, model, best, mine, rank FROM (
              SELECT r.track, p.name, p.model, p.best, p.character_id = @id AS mine, row_number() OVER (PARTITION BY r.track ORDER BY p.best)::int AS rank FROM (
                SELECT DISTINCT ON (r.track, q.character_id) r.track, q.character_id, q.name, q.model, CASE r.track WHEN 'arena' THEN -q.score ELSE q.best_lap_ms END AS best
                FROM race_results q JOIN races r ON r.id = q.race_id WHERE q.character_id IS NOT NULL AND CASE r.track WHEN 'arena' THEN q.score > 0 ELSE q.best_lap_ms IS NOT NULL END ORDER BY r.track, q.character_id, CASE r.track WHEN 'arena' THEN -q.score ELSE q.best_lap_ms END) p JOIN LATERAL (SELECT p.track) r ON true) t WHERE rank <= @Board OR mine ORDER BY track, rank
            """, new { id, Board });
        var last = await db.QueryAsync("SELECT r.track, r.mode, r.ended_at, p.place::int, p.time_ms, p.best_lap_ms, p.score, p.reward, p.model, (SELECT count(*)::int FROM race_results q WHERE q.race_id = r.id) AS cars FROM race_results p JOIN races r ON r.id = p.race_id WHERE p.character_id = @id ORDER BY r.ended_at DESC LIMIT 15", new { id });
        return new
        {
            xp, level, from = (level - 1) * Race.XpPerLevel, next = level < Race.MaxLevel ? level * Race.XpPerLevel : (int?)null, total = new { sum.races, sum.won, sum.earned, sum.top, sum.drift }, fee = Race.Fee, style = RaceCar.Style, rentMinutes = RentMinutes,
            cars = RaceCar.All.Select(c =>
            {
                var own = mine.GetValueOrDefault(c.Code); var tuned = own is null ? c : c.With(own.Tune); return new
                {
                    c.Code, c.Name, c.Class, c.About, c.Price, c.Rent, c.Level, c.Drive, loan = c.Code == RaceCar.Loan, owned = own is not null, until = rented.TryGetValue(c.Code, out var u) ? u : (DateTime?)null, color = own?.Color ?? DefaultColor(c.Code), rim = own?.Rim ?? 0, wing = own?.Wing ?? 0, decal = own?.Decal ?? 0, charm = own?.Charm ?? 0, damage = own?.Damage ?? [0, 0, 0, 0],
                    parts = Tune.Parts.Select(p => new { part = p, step = own?.Tune.Of(p) ?? 0, price = own is not null && own.Tune.Of(p) < 3 ? Tune.Price(c, p, own.Tune.Of(p) + 1) : (long?)null }), repair = own is null ? 0 : c.Repair(own.Broken),
                    facts = new { power = Math.Round(tuned.Power), mass = c.Mass, top = Math.Round(tuned.Top * 3.6), grip = Math.Round(tuned.Grip * 100), brake = Math.Round(tuned.Brake * 100), loose = Math.Round(tuned.Loose * 100), shift = Math.Round(tuned.Shift * 1000), nitro = Math.Round(tuned.Nitro, 1) }
                };
            }),
            boards = RaceTrack.All.Select(t => new { track = t.Code, rows = best.Where(b => b.track == t.Code).Select(b => new { b.rank, b.name, b.model, best = Math.Abs((int)b.best), b.mine }) }), last = last.Select(l => new { l.track, l.mode, endedAt = l.ended_at, l.place, l.cars, timeMs = l.time_ms, bestLapMs = l.best_lap_ms, l.score, l.reward, l.model })
        };
    }
    public static int DefaultColor(string model) => RaceCar.IndexOf(model) switch { 0 => 0, 1 => 2, 2 => 1, 3 => 11, 4 => 5, 5 => 3, 6 => 7, _ => 4 };

    /// <summary>The car somebody may start with, or a reason why not.</summary>
    public async Task<Entry> EntryAsync(Guid id, string model)
    {
        var car = Model(model); await using var db = await source.OpenConnectionAsync(); if (await CarAsync(db, id, model) is { } own) return new(car.With(own.Tune), own.Color, own.Rim, own.Wing, own.Broken, true, own.Decal, own.Charm);
        if (model != RaceCar.Loan && !await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM racing_rentals WHERE character_id = @id AND model = @model AND until > now())", new { id, model })) throw AppException.Conflict("not_yours", $"Bạn chưa có {car.Name}. Hãy mua hoặc thuê trước."); return new(car, DefaultColor(model), 0, 0, [0, 0, 0, 0], false);
    }

    private async Task PayAsync(Guid userId, Guid id, string key, string? ip, string what, Func<NpgsqlConnection, Task<(long Price, string Kind, string Text, Func<Guid, Task> Then)>> work)
    {
        Check(key); await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id); await using var tx = await db.BeginTransactionAsync(); await LockAsync(db, id);
        if (await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM ledger_transactions WHERE idempotency_scope = @scope AND idempotency_key = @key)", new { scope = $"user:{userId}", key })) return;   // the same request once more
        var (price, kind, text, then) = await work(db); if (await JobService.TransferAsync(db, userId, id, -price, kind, key, text) is not { } ledger) return; await then(ledger); await Audit.WriteAsync(db, userId, what, "character", id.ToString(), ip, new { text, price }); await tx.CommitAsync();
    }
    public Task BuyAsync(Guid userId, Guid id, string model, string key, string? ip) => PayAsync(userId, id, key, ip, "racing.buy", async db =>
    {
        var car = Model(model); if (await LevelAsync(db, id) < car.Level) throw AppException.Conflict("level", $"{car.Name} cần cấp tay đua {car.Level}."); if (await CarAsync(db, id, model) is not null) throw AppException.Conflict("owned", $"Bạn đã có {car.Name} rồi.");
        return (car.Price, "purchase", $"Mua xe đua {car.Name}", ledger => db.ExecuteAsync("INSERT INTO racing_cars(character_id, model, price, ledger_transaction_id, color) VALUES (@id, @model, @Price, @ledger, @color)", new { id, model, car.Price, ledger, color = DefaultColor(model) }));
    });
    public Task RentAsync(Guid userId, Guid id, string model, string key, string? ip) => PayAsync(userId, id, key, ip, "racing.rent", async db =>
    {
        var car = Model(model); if (model == RaceCar.Loan) throw AppException.Conflict("free", $"{car.Name} được lái miễn phí, không cần thuê."); if (await CarAsync(db, id, model) is not null) throw AppException.Conflict("owned", $"Bạn đã có {car.Name} rồi.");
        return (car.Rent, "rent", $"Thuê xe đua {car.Name} {RentMinutes} phút", _ => db.ExecuteAsync("INSERT INTO racing_rentals AS r VALUES (@id, @model, now() + make_interval(mins => @RentMinutes)) ON CONFLICT (character_id, model) DO UPDATE SET until = greatest(now(), r.until) + make_interval(mins => @RentMinutes)", new { id, model, RentMinutes }));
    });
    public Task UpgradeAsync(Guid userId, Guid id, string model, string part, string key, string? ip) => PayAsync(userId, id, key, ip, "racing.upgrade", async db =>
    {
        var car = Model(model); if (!Tune.Parts.Contains(part)) throw AppException.NotFound("Part"); var own = await CarAsync(db, id, model) ?? throw AppException.Conflict("not_yours", "Chỉ nâng cấp được xe của mình."); var step = own.Tune.Of(part); if (step >= 3) throw AppException.Conflict("full", "Bộ phận này đã ở mức cao nhất.");
        return (Tune.Price(car, part, step + 1), "purchase", $"Nâng cấp {car.Name}", _ => db.ExecuteAsync($"UPDATE racing_cars SET {part} = {part} + 1 WHERE character_id = @id AND model = @model", new { id, model }));   // part is one of Tune.Parts
    });
    public Task StyleAsync(Guid userId, Guid id, string model, StyleRequest r, string key, string? ip) => PayAsync(userId, id, key, ip, "racing.style", async db =>
    {
        var car = Model(model); if (r.Color is < 0 or >= RaceCar.Colors || r.Rim is < 0 or >= RaceCar.Rims || r.Wing is < 0 or >= RaceCar.Wings || r.Decal is < 0 or >= RaceCar.Decals || r.Charm is < 0 or >= RaceCar.Charms) throw AppException.Invalid("Không có kiểu này."); var own = await CarAsync(db, id, model) ?? throw AppException.Conflict("not_yours", "Chỉ đổi được xe của mình."); int decal = r.Decal ?? own.Decal, charm = r.Charm ?? own.Charm; if ((own.Color, own.Rim, own.Wing, own.Decal, own.Charm) == (r.Color, r.Rim, r.Wing, decal, charm)) throw AppException.Conflict("same", "Xe đang như vậy rồi.");
        return (RaceCar.Style, "purchase", $"Đổi màu, tem, phụ kiện {car.Name}", _ => db.ExecuteAsync("UPDATE racing_cars SET color = @Color, rim = @Rim, wing = @Wing, decal = @decal, charm = @charm WHERE character_id = @id AND model = @model", new { id, model, r.Color, r.Rim, r.Wing, decal, charm }));
    });
    public Task RepairAsync(Guid userId, Guid id, string model, string key, string? ip) => PayAsync(userId, id, key, ip, "racing.repair", async db =>
    {
        var car = Model(model); var own = await CarAsync(db, id, model) ?? throw AppException.Conflict("not_yours", "Chỉ sửa được xe của mình."); var price = car.Repair(own.Broken); if (price == 0) throw AppException.Conflict("whole", "Xe còn nguyên, không cần sửa.");
        return (price, "purchase", $"Sửa xe đua {car.Name}", _ => db.ExecuteAsync("UPDATE racing_cars SET damage = '{0,0,0,0}' WHERE character_id = @id AND model = @model", new { id, model }));
    });
    /// <summary>The fee of a cup, taken when the race begins. The number of the race keeps anybody from paying twice.</summary>
    public async Task FeeAsync(Guid userId, Guid id, Guid race) { await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync(); await JobService.TransferAsync(db, userId, id, -Race.Fee, "purchase", $"race-fee:{race}", "Phí tham gia giải đua"); await tx.CommitAsync(); }

    /// <summary>Writes a race down once, pays the prizes and keeps the damage of everybody's own car. Returns what each player got, by the number of their car.</summary>
    public async Task<IReadOnlyDictionary<int, Earned>> RecordAsync(RaceResult r)
    {
        var race = r.Race; var earned = new Dictionary<int, Earned>(); await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync();
        if (await db.ExecuteAsync("INSERT INTO races(id, track, mode, cup, level, laps, started_at, wet) VALUES (@Id, @Code, @Mode, @Cup, @Level, @Laps, @Started, @wet) ON CONFLICT DO NOTHING", new { r.Id, race.Track.Code, race.Mode, r.Cup, r.Level, race.Laps, r.Started, wet = race.Wet < 1 }) == 0) return earned;
        foreach (var c in race.Cars)
        {
            long reward = 0; var xp = 0; var record = false; if (c.Owner is { } id && c.Finished is not null)
            {
                await LockAsync(db, id); var user = await db.ExecuteScalarAsync<Guid>("SELECT user_id FROM characters WHERE id = @id", new { id }); reward = Race.Prize(race.Track, race.Mode, race.Laps, race.Cars.Count, c.Place, r.Level, c.Score); if (r.Cup) reward = (long)(reward * Race.CupShare / 100) * 100;
                // After a dozen paid races a day the prizes are only a fifth, so that nobody makes money by driving in circles all night.
                if (await db.ExecuteScalarAsync<int>("SELECT count(*)::int FROM race_results p JOIN races q ON q.id = p.race_id WHERE p.character_id = @id AND p.reward > 0 AND q.ended_at > now() - interval '1 day'", new { id }) >= FullPrizes) reward = reward / 5 / 100 * 100;
                xp = Race.Xp(c.Place, race.Cars.Count, race.Distance); if (reward > 0) await JobService.TransferAsync(db, user, id, reward, "reward", $"race:{r.Id}", $"Thưởng đua xe, hạng {c.Place} {race.Track.Name}"); await JobService.ChangeStatAsync(db, id, "racing_xp", xp);
                var before = await db.ExecuteScalarAsync<int?>("SELECT CASE WHEN @arena THEN max(p.score) ELSE min(p.best_lap_ms) END FROM race_results p JOIN races q ON q.id = p.race_id WHERE p.character_id = @id AND q.track = @Code", new { id, race.Track.Code, arena = race.Track.Code == "arena" }); var now = race.Track.Code == "arena" ? (int)c.Score : (int)((c.BestLap ?? 0) * 1000); record = now > 0 && (before is null || (race.Track.Code == "arena" ? now > before : now < before));
            }
            if (c.Owner is { } who) { earned[c.Index] = new(reward, xp, record); await db.ExecuteAsync("UPDATE racing_cars SET damage = @damage WHERE character_id = @who AND model = @Code", new { who, c.Body.Car.Code, damage = c.Body.Damage.Select(d => (short)Math.Clamp(Math.Round(d * 100), 0, 100)).ToArray() }); }
            await db.ExecuteAsync("INSERT INTO race_results VALUES (@Id, @Index, @Owner, @Name, @Code, @Place, @time, @best, @score, @top, @reward, @xp)", new { r.Id, c.Index, c.Owner, c.Name, c.Body.Car.Code, c.Place, time = c.Finished is { } t ? (int?)Math.Max(1, t * 1000) : null, best = c.BestLap is { } b ? (int?)Math.Max(1, b * 1000) : null, score = (int)c.Score, top = (short)(c.Fastest * 3.6), reward, xp });
        }
        await tx.CommitAsync(); logger.LogInformation("Race {Id} on {Track}: {Cars} cars, {Clock:0.0} s", r.Id, race.Track.Code, race.Cars.Count, race.Clock); return earned;
    }
}
