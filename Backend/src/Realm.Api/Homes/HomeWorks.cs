using System.Collections.Concurrent;
using System.Text.Json;
using Dapper;
using Npgsql;
using Realm.Api.Characters;
using Realm.Api.Common;
using Realm.Api.Jobs;
using Realm.Api.Realtime;
using Realm.Api.Vehicles;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.Homes;

/// <summary>One thing on a floor: an owned piece by its id, or a new one by its code, which is then bought.</summary>
public sealed record DesignItem(Guid? Id, string? Code, double X, double Z, int Turn, int Color);
/// <summary>A floor as it should be afterwards. Pieces that stood there and are not listed go to storage. Prices are what the player was shown.</summary>
public sealed record DesignRequest(int Floor, DesignItem[]? Items, double[][]? Walls, double[][]? Doors, Guid[]? Sell, int Wall, int Roof, int Door, int Fence, int FloorStyle, int RoomColor, long ExpectedCost, int? House = null);

/// <summary>Changes to a player's own house: rooms, furniture, paint and new levels, which take time to build.</summary>
public sealed class HomeWorks(NpgsqlDataSource source, WorldMap map, HomeRegistry registry, HomeService homes, Activities activities, Garage city, Realm.Api.Tutorials.TutorialService tutorial, IConfiguration settings, ILogger<HomeWorks> logger) : BackgroundService
{
    /// <summary>In cents. Taking walls down is free.</summary>
    public const long WallPerMetre = 1500, Doorway = 3000, WallPaint = 4000, RoofPaint = 6000, DoorPaint = 2000, Fence = 12000, FloorCover = 10000, RoomPaint = 5000, HouseModel = 25000;
    /// <summary>How many models a small house can be given; the same list as HOUSE_MODELS in the browser. 0 is the one it was handed over as.</summary>
    public const int HouseModels = 14;
    private const int ResalePercent = 50, MaxOwned = 300;
    private sealed record Open { public Guid Id { get; init; } public Guid ParcelId { get; init; } public int TargetLevel { get; init; } public string Kind { get; init; } = ""; public int? Style { get; init; } public DateTime EndsAt { get; init; } }
    private const string OpenColumns = "id, parcel_id, target_level::int, kind, style::int, ends_at";
    private sealed record HomeRow { public Guid ParcelId { get; init; } public int Level { get; init; } public int Style { get; init; } public int Wall { get; init; } public int Roof { get; init; } public int Door { get; init; } public int Fence { get; init; } public int FloorStyle { get; init; } public int RoomColor { get; init; } public int House { get; init; } }
    private sealed record Piece { public Guid Id { get; init; } public string Code { get; init; } = ""; public Guid? ParcelId { get; init; } public int Floor { get; init; } public long Price { get; init; } }
    private sealed record LevelRow { public string Name { get; init; } = ""; public long Price { get; init; } public int Minutes { get; init; } public int LifeLevel { get; init; } }
    private sealed record StyleRow { public string Name { get; init; } = ""; public long Price { get; init; } public int Minutes { get; init; } public int MinLevel { get; init; } }
    private sealed record Ground { public double Area { get; init; } public int ZoneFloors { get; init; } public int Coverage { get; init; } }
    private readonly ConcurrentDictionary<Guid, Open> open = new();

    public async Task<object> CatalogueAsync()
    {
        await using var db = await source.OpenConnectionAsync();
        var levels = await db.QueryAsync("SELECT level, name, description, price, minutes, life_level FROM home_levels ORDER BY level");
        var styles = await db.QueryAsync("SELECT id, name, about, category, price, minutes, min_level FROM home_styles ORDER BY sort_order");
        var items = await db.QueryAsync("SELECT code, name, description, reference_price AS price, category FROM household_items ORDER BY sort_order, code");
        return new { levels = levels.Select(l => new { l.level, l.name, l.description, l.price, l.minutes, lifeLevel = l.life_level, floors = HomePlan.Floors((int)l.level) }), styles = styles.Select(q => new { q.id, q.name, q.about, q.category, q.price, q.minutes, minLevel = q.min_level }), items, resalePercent = ResalePercent, prices = new { wall = WallPerMetre, doorway = Doorway, wallPaint = WallPaint, roofPaint = RoofPaint, doorPaint = DoorPaint, fence = Fence, floorCover = FloorCover, roomPaint = RoomPaint, house = HouseModel } };
    }

    private static async Task<HomeRow> OwnAsync(NpgsqlConnection db, Guid userId, Guid characterId)
    {
        await CharacterService.EnsureOwnedAsync(db, userId, characterId);
        return await db.QuerySingleOrDefaultAsync<HomeRow>("""
            SELECT h.parcel_id, h.level::int, h.style::int, h.wall_color::int AS wall, h.roof_color::int AS roof, h.door_color::int AS door, h.fence_style::int AS fence, h.floor_style::int, h.room_color::int, h.house_model::int AS house
            FROM homes h JOIN starter_grants g ON g.parcel_id = h.parcel_id WHERE g.user_id = @userId FOR UPDATE OF h
            """, new { userId }) ?? throw AppException.NotFound("Home");
    }
    private static void CheckKey(string key) { if (key.Length is < 8 or > 90) throw AppException.Invalid("Header 'Idempotency-Key' must have 8-90 characters."); }
    private static async Task<bool> UsedAsync(NpgsqlConnection db, Guid userId, string key) => await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM ledger_transactions WHERE idempotency_scope = @scope AND idempotency_key = @key)", new { scope = $"user:{userId}", key });

    /// <summary>Applies a whole drawing at once: all of it is allowed and paid for, or nothing changes.</summary>
    public async Task DesignAsync(Guid userId, Guid characterId, DesignRequest r, string key, string? ip)
    {
        CheckKey(key); DesignItem[] items = r.Items ?? []; Guid[] sell = r.Sell ?? []; var plan = new RoomPlan(r.Walls ?? [], r.Doors ?? []);
        if (r.Wall is < 0 or > 7 || r.Roof is < 0 or > 3 || r.Door is < 0 or > 5 || r.Fence is < 0 or > 3 || r.FloorStyle is < 0 or > 3 || r.RoomColor is < 0 or > 5 || r.House is < 0 or > HouseModels || items.Any(i => i is null || i.Color is < 0 or > 3 || (i.Id is null) == (i.Code is null)) || plan.Walls.Any(w => w is null) || plan.Doors.Any(d => d is null)) throw AppException.Invalid("The drawing is not valid.");
        var ids = items.Where(i => i.Id is not null).Select(i => i.Id!.Value).Concat(sell).ToArray(); if (ids.Distinct().Count() != ids.Length) throw AppException.Invalid("A piece of furniture is listed twice.");
        await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync();
        var home = await OwnAsync(db, userId, characterId); if (await UsedAsync(db, userId, key)) return;
        var owned = (await db.QueryAsync<Piece>("SELECT f.id, f.item_code AS code, f.parcel_id, f.floor::int, i.reference_price AS price FROM character_furniture f JOIN household_items i ON i.code = f.item_code JOIN characters c ON c.id = f.character_id WHERE c.user_id = @userId FOR UPDATE OF f", new { userId })).ToDictionary(p => p.Id);
        if (ids.Any(i => !owned.ContainsKey(i))) throw AppException.Conflict("not_owned", "Có món đồ không còn thuộc về bạn. Hãy mở lại chế độ xây.");
        var prices = (await db.QueryAsync<(string Code, long Price)>("SELECT code, reference_price FROM household_items")).ToDictionary(p => p.Code, p => p.Price); if (items.Any(i => i.Code is { } c && !prices.ContainsKey(c))) throw AppException.NotFound("Item");
        if (owned.Count + items.Count(i => i.Code is not null) - sell.Length > MaxOwned) throw AppException.Conflict("too_many", $"Mỗi nhà giữ được nhiều nhất {MaxOwned} món đồ. Hãy bán bớt.");
        var placed = items.Select(i => new PlacedItem(i.Code ?? owned[i.Id!.Value].Code, Math.Round(i.X, 2), Math.Round(i.Z, 2), i.Turn, r.Floor, i.Color)).ToArray();
        if (HomePlan.Problem(home.Level, r.Floor, plan, placed) is { } problem) throw AppException.Conflict("bad_design", problem);
        var old = (await homes.PlansAsync(db, home.ParcelId)).TryGetValue(r.Floor, out var custom) ? custom : HomePlan.Default(home.Level, r.Floor);
        var cost = Cost(home, r, old, plan) + items.Where(i => i.Code is not null).Sum(i => prices[i.Code!]) - sell.Sum(i => owned[i].Price * ResalePercent / 100);
        if (cost != r.ExpectedCost) throw AppException.Conflict("price_changed", "Giá vừa thay đổi. Hãy xem lại.");
        if (cost != 0 && await JobService.TransferAsync(db, userId, characterId, -cost, cost > 0 ? "purchase" : "resale", key, cost > 0 ? "Sửa sang và sắm đồ cho nhà" : "Bán đồ trong nhà") is null) return;

        if (sell.Length > 0) await db.ExecuteAsync("DELETE FROM character_furniture WHERE id = ANY(@sell)", new { sell });
        var stay = items.Where(i => i.Id is not null).Select(i => i.Id!.Value).ToHashSet(); var away = owned.Values.Where(p => p.ParcelId == home.ParcelId && p.Floor == r.Floor && !stay.Contains(p.Id) && !sell.Contains(p.Id)).Select(p => p.Id).ToArray();
        await StoreAsync(db, away);
        await db.ExecuteAsync("UPDATE character_furniture SET parcel_id = @ParcelId, x = @X, z = @Z, turn = @Turn, floor = @Floor, color = @Color WHERE id = @Id", items.Where(i => i.Id is not null).Select(i => new { home.ParcelId, i.X, i.Z, i.Turn, r.Floor, i.Color, i.Id }));
        await db.ExecuteAsync("INSERT INTO character_furniture(character_id, item_code, parcel_id, x, z, turn, floor, color) VALUES (@characterId, @Code, @ParcelId, @X, @Z, @Turn, @Floor, @Color)", items.Where(i => i.Code is not null).Select(i => new { characterId, i.Code, home.ParcelId, i.X, i.Z, i.Turn, r.Floor, i.Color }));
        await SavePlanAsync(db, home.ParcelId, r.Floor, plan);
        await db.ExecuteAsync("UPDATE homes SET wall_color = @Wall, roof_color = @Roof, door_color = @Door, fence_style = @Fence, floor_style = @FloorStyle, room_color = @RoomColor, house_model = coalesce(@House, house_model) WHERE parcel_id = @ParcelId", new { r.Wall, r.Roof, r.Door, r.Fence, r.FloorStyle, r.RoomColor, r.House, home.ParcelId });
        await Audit.WriteAsync(db, userId, "home.design", "parcel", home.ParcelId.ToString(), ip, new { r.Floor, cost, bought = items.Count(i => i.Code is not null), sold = sell.Length });
        await tx.CommitAsync(); await RefreshAsync(home.ParcelId, h => h with { Wall = r.Wall, Roof = r.Roof, Door = r.Door, Fence = r.Fence, House = r.House ?? h.House });
        if (items.Any(i => i.Code is not null)) tutorial.Happened(characterId, "furnish");
    }
    private static long Cost(HomeRow h, DesignRequest r, RoomPlan old, RoomPlan plan)
    {
        long Changed(bool changed, long price) => changed ? price : 0;
        return (long)Math.Round(Math.Max(0, HomePlan.Length(plan) - HomePlan.Length(old)) * WallPerMetre) + Math.Max(0, plan.Doors.Length - old.Doors.Length) * Doorway
            + Changed(h.Wall != r.Wall, WallPaint) + Changed(h.Roof != r.Roof, RoofPaint) + Changed(h.Door != r.Door, DoorPaint) + Changed(h.Fence != r.Fence, Fence) + Changed(h.FloorStyle != r.FloorStyle, FloorCover) + Changed(h.RoomColor != r.RoomColor, RoomPaint) + Changed(r.House is { } house && h.House != house, HouseModel);
    }
    private static Task StoreAsync(NpgsqlConnection db, Guid[] ids) => ids.Length == 0 ? Task.CompletedTask : db.ExecuteAsync("UPDATE character_furniture SET parcel_id = NULL, x = NULL, z = NULL, turn = NULL, floor = 0 WHERE id = ANY(@ids)", new { ids });
    private static Task SavePlanAsync(NpgsqlConnection db, Guid parcelId, int floor, RoomPlan plan) => db.ExecuteAsync("INSERT INTO home_layouts(parcel_id, floor, walls, doors) VALUES (@parcelId, @floor, @walls::jsonb, @doors::jsonb) ON CONFLICT (parcel_id, floor) DO UPDATE SET walls = EXCLUDED.walls, doors = EXCLUDED.doors, updated_at = now()", new { parcelId, floor, walls = JsonSerializer.Serialize(plan.Walls), doors = JsonSerializer.Serialize(plan.Doors) });

    private sealed record Next(int Level, LevelRow Row, BuildCheck[] Checks);
    /// <summary>The next level with everything that speaks for or against it now; null when the house cannot grow any more.</summary>
    private async Task<Next?> NextAsync(NpgsqlConnection db, Guid characterId, Guid parcelId, int level)
    {
        if (level >= HomePlan.Levels) return null; var target = level + 1; var row = await db.QuerySingleAsync<LevelRow>("SELECT name, price, minutes, life_level::int FROM home_levels WHERE level = @target", new { target });
        var ground = await db.QuerySingleAsync<Ground>("SELECT p.area_m2::float8 AS area, z.max_floors::int AS zone_floors, z.max_coverage_pct::int AS coverage FROM land_parcels p JOIN zoning_rules z ON z.code = p.zoning_code WHERE p.id = @parcelId", new { parcelId });
        var cash = await db.ExecuteScalarAsync<long>("SELECT a.balance FROM wallets w JOIN ledger_accounts a ON a.id = w.ledger_account_id WHERE w.character_id = @characterId", new { characterId }); var plans = await homes.PlansAsync(db, parcelId); var pieces = await StandingAsync(db, parcelId);
        var now = Enumerable.Range(0, HomePlan.Floors(level)).Select(f => plans.TryGetValue(f, out var p) ? p : HomePlan.Default(level, f)).ToArray();
        var after = now.Select((_, f) => HomePlan.Grow(target, f, plans.GetValueOrDefault(f), [.. pieces.Where(p => p.Item.Floor == f).Select(p => p.Item)])).ToArray();
        var facts = new BuildFacts(level, ground.Area, ground.ZoneFloors, ground.Coverage, [.. now.Select(HomePlan.Length)], row.LifeLevel > 1 ? await Growth.GrowthService.LevelAsync(db, characterId) : 1, cash, after.Sum(g => g.Kept.Count(k => !k)), [.. Enumerable.Range(0, after.Length).Where(f => after[f].Moved)]);
        return new(target, row, HomeRules.Checks(target, facts, row.LifeLevel, row.Price));
    }
    private static async Task<(Guid Id, PlacedItem Item)[]> StandingAsync(NpgsqlConnection db, Guid parcelId) =>
        [.. (await db.QueryAsync<(Guid Id, string Kind, double X, double Z, int Turn, int Floor)>("SELECT id, item_code, x::float8, z::float8, turn::int, floor::int FROM character_furniture WHERE parcel_id = @parcelId ORDER BY acquired_at, id", new { parcelId })).Select(p => (p.Id, new PlacedItem(p.Kind, p.X, p.Z, p.Turn, p.Floor)))];
    private static async Task EnsureIdleAsync(NpgsqlConnection db, Guid parcelId) { if (await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM home_works WHERE parcel_id = @parcelId AND finished_at IS NULL)", new { parcelId })) throw AppException.Conflict("already_building", "Nhà đang được xây rồi."); }

    /// <summary>What the office of the house shows: the next level with its conditions, and everything that was built here.</summary>
    public async Task<object> OfficeAsync(Guid userId, Guid characterId)
    {
        await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync(); var home = await OwnAsync(db, userId, characterId); var next = await NextAsync(db, characterId, home.ParcelId, home.Level);
        var works = (await db.QueryAsync("SELECT w.id, w.kind, coalesce(s.name, l.name) AS name, w.price, w.started_at, w.ends_at, w.finished_at FROM home_works w JOIN home_levels l ON l.level = w.target_level LEFT JOIN home_styles s ON s.id = w.style WHERE w.parcel_id = @ParcelId ORDER BY w.started_at DESC LIMIT 20", new { home.ParcelId })).ToArray();
        var boosts = (await db.QueryAsync("SELECT home_work_id, percent, gems, seconds, created_at FROM work_speedups WHERE home_work_id = ANY(@ids) ORDER BY id", new { ids = works.Select(w => (Guid)w.id).ToArray() })).ToLookup(b => (Guid)b.home_work_id);
        return new
        {
            next = next is null ? null : new { next.Level, next.Row.Name, next.Row.Price, next.Row.Minutes, floors = HomePlan.Floors(next.Level), next.Checks, materials = HomeRules.Materials(next.Level) },
            history = works.Select(w => new { w.id, w.kind, w.name, w.price, startedAt = w.started_at, endsAt = w.ends_at, finishedAt = w.finished_at, boosts = boosts[(Guid)w.id].Select(b => new { b.percent, b.gems, b.seconds, at = b.created_at }) })
        };
    }

    /// <summary>Pays for the next level and starts building it.</summary>
    public async Task UpgradeAsync(Guid userId, Guid characterId, long expectedPrice, string key, string? ip)
    {
        CheckKey(key); await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync();
        var home = await OwnAsync(db, userId, characterId); if (await UsedAsync(db, userId, key)) return;
        await EnsureIdleAsync(db, home.ParcelId); var next = await NextAsync(db, characterId, home.ParcelId, home.Level) ?? throw AppException.Conflict("top_level", "Nhà đã ở cấp cao nhất.");
        if (next.Row.Price != expectedPrice) throw AppException.Conflict("price_changed", "Giá vừa thay đổi. Hãy xem lại.");
        if (next.Checks.FirstOrDefault(c => !c.Ok && c.Code != "money") is { } missing) throw AppException.Conflict("not_ready", $"{missing.Text} {missing.Fix}");
        if (await JobService.TransferAsync(db, userId, characterId, -next.Row.Price, "purchase", key, "Xây " + next.Row.Name.ToLowerInvariant()) is null) return;
        var work = await StartAsync(db, home.ParcelId, characterId, next.Level, null, next.Row.Price, next.Row.Minutes);
        await Audit.WriteAsync(db, userId, "home.build", "parcel", home.ParcelId.ToString(), ip, new { target = next.Level, next.Row.Price }); await tx.CommitAsync();
        open[work.Id] = work; await RefreshAsync(home.ParcelId, h => h with { Target = next.Level });
    }

    /// <summary>Pays for another style and starts the work. Rooms, furniture and paint are not touched.</summary>
    public async Task RestyleAsync(Guid userId, Guid characterId, int style, long expectedPrice, string key, string? ip)
    {
        CheckKey(key); await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync();
        var home = await OwnAsync(db, userId, characterId); if (await UsedAsync(db, userId, key)) return; await EnsureIdleAsync(db, home.ParcelId);
        var row = await db.QuerySingleOrDefaultAsync<StyleRow>("SELECT name, price, minutes::int, min_level::int FROM home_styles WHERE id = @style", new { style }) ?? throw AppException.NotFound("Style");
        if (home.Style == style) throw AppException.Conflict("same_style", "Nhà đang theo kiểu này rồi."); if (home.Level < row.MinLevel) throw AppException.Conflict("not_ready", $"Kiểu này cần nhà từ cấp {row.MinLevel}. Hãy nâng tầng trước.");
        var (price, minutes) = HomeRules.Restyle(row.Price, row.Minutes, home.Level); if (price != expectedPrice) throw AppException.Conflict("price_changed", "Giá vừa thay đổi. Hãy xem lại.");
        if (await JobService.TransferAsync(db, userId, characterId, -price, "purchase", key, $"Đổi kiểu nhà: {row.Name}") is null) return;
        var work = await StartAsync(db, home.ParcelId, characterId, home.Level, style, price, minutes);
        await Audit.WriteAsync(db, userId, "home.style", "parcel", home.ParcelId.ToString(), ip, new { style, price }); await tx.CommitAsync(); open[work.Id] = work; await RefreshAsync(home.ParcelId, h => h with { Target = home.Level });
    }
    private Task<Open> StartAsync(NpgsqlConnection db, Guid parcelId, Guid characterId, int target, int? style, long price, int minutes) => db.QuerySingleAsync<Open>(
        $"INSERT INTO home_works(parcel_id, character_id, target_level, kind, style, price, ends_at) VALUES (@parcelId, @characterId, @target, @kind, @style, @price, now() + make_interval(secs => @seconds)) RETURNING {OpenColumns}",
        new { parcelId, characterId, target, kind = style is null ? "level" : "style", style = (short?)style, price, seconds = settings.GetValue<double?>("Realm:BuildSeconds") ?? minutes * 60 });
    /// <summary>The work ends at another moment than planned. The database knows it already.</summary>
    internal void Reschedule(Guid work, DateTime endsAt) { if (open.TryGetValue(work, out var w)) open.TryUpdate(work, w with { EndsAt = endsAt }, w); }

    protected override async Task ExecuteAsync(CancellationToken stop)
    {
        await using (var db = await source.OpenConnectionAsync(stop)) foreach (var w in await db.QueryAsync<Open>($"SELECT {OpenColumns} FROM home_works WHERE finished_at IS NULL")) open[w.Id] = w;
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(1));
        while (await timer.WaitForNextTickAsync(stop)) foreach (var w in open.Values.Where(w => w.EndsAt <= DateTime.UtcNow))
        {
            // A house that could not be finished now is tried again at the next tick.
            try { await FinishAsync(w.Id); open.TryRemove(w.Id, out _); } catch (Exception e) when (e is not OperationCanceledException) { logger.LogError(e, "House {Parcel} could not be finished", w.ParcelId); }
        }
    }

    /// <summary>The builders leave: the house has its new level, and what stood in the way of the stairs is in storage.</summary>
    public async Task FinishAsync(Guid work)
    {
        await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync();
        var w = await db.QuerySingleOrDefaultAsync<Open>($"UPDATE home_works SET finished_at = now() WHERE id = @work AND finished_at IS NULL RETURNING {OpenColumns}", new { work }); if (w is null) return;
        if (w.Style is { } style)
        {
            await db.ExecuteAsync("UPDATE homes SET style = @style WHERE parcel_id = @ParcelId", new { style = (short)style, w.ParcelId }); await tx.CommitAsync(); await RefreshAsync(w.ParcelId, h => h with { Style = style, Target = 0 });
            logger.LogInformation("House {Parcel} has style {Style}", w.ParcelId, style); return;
        }
        await db.ExecuteAsync("UPDATE homes SET level = @TargetLevel WHERE parcel_id = @ParcelId AND level = @TargetLevel - 1", w);
        // Every floor that was there before: the owner's walls stay unless the new stairs need their place.
        var plans = await homes.PlansAsync(db, w.ParcelId); var pieces = await StandingAsync(db, w.ParcelId); List<Guid> away = [];
        for (var floor = 0; floor < HomePlan.Floors(w.TargetLevel - 1); floor++)
        {
            var here = pieces.Where(p => p.Item.Floor == floor).ToArray(); var mine = plans.GetValueOrDefault(floor); var (plan, kept, _) = HomePlan.Grow(w.TargetLevel, floor, mine, [.. here.Select(p => p.Item)]);
            if (mine is not null) await SavePlanAsync(db, w.ParcelId, floor, plan); away.AddRange(here.Where((_, i) => !kept[i]).Select(p => p.Id));
        }
        await StoreAsync(db, [.. away]); await tx.CommitAsync(); await RefreshAsync(w.ParcelId, h => h with { Level = w.TargetLevel, Target = 0 });
        logger.LogInformation("House {Parcel} reached level {Level}; {Count} pieces went to storage", w.ParcelId, w.TargetLevel, away.Count);
    }

    /// <summary>Shows the change to the whole city and to whoever is inside, on the simulation loop.</summary>
    private async Task RefreshAsync(Guid parcelId, Func<HomeLook, HomeLook> change)
    {
        var lot = map.IndexOf(parcelId); var design = await homes.DesignAsync(parcelId);
        await city.Ask(() => { registry.Show(change(registry.Of(lot))); activities.Rebuild(lot, design); return true; });
    }
}
