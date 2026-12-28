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
    private sealed record Open { public Guid Id { get; init; } public Guid ParcelId { get; init; } public int TargetLevel { get; init; } public DateTime EndsAt { get; init; } }
    private sealed record HomeRow { public Guid ParcelId { get; init; } public int Level { get; init; } public int Wall { get; init; } public int Roof { get; init; } public int Door { get; init; } public int Fence { get; init; } public int FloorStyle { get; init; } public int RoomColor { get; init; } public int House { get; init; } }
    private sealed record Piece { public Guid Id { get; init; } public string Code { get; init; } = ""; public Guid? ParcelId { get; init; } public int Floor { get; init; } public long Price { get; init; } }
    private sealed record LevelRow { public string Name { get; init; } = ""; public long Price { get; init; } public int Minutes { get; init; } }
    private readonly ConcurrentDictionary<Guid, Open> open = new();

    public async Task<object> CatalogueAsync()
    {
        await using var db = await source.OpenConnectionAsync();
        var levels = await db.QueryAsync("SELECT level, name, description, price, minutes FROM home_levels ORDER BY level");
        var items = await db.QueryAsync("SELECT code, name, description, reference_price AS price, category FROM household_items ORDER BY sort_order, code");
        return new { levels, items, resalePercent = ResalePercent, prices = new { wall = WallPerMetre, doorway = Doorway, wallPaint = WallPaint, roofPaint = RoofPaint, doorPaint = DoorPaint, fence = Fence, floorCover = FloorCover, roomPaint = RoomPaint, house = HouseModel } };
    }

    private static async Task<HomeRow> OwnAsync(NpgsqlConnection db, Guid userId, Guid characterId)
    {
        await CharacterService.EnsureOwnedAsync(db, userId, characterId);
        return await db.QuerySingleOrDefaultAsync<HomeRow>("""
            SELECT h.parcel_id, h.level::int, h.wall_color::int AS wall, h.roof_color::int AS roof, h.door_color::int AS door, h.fence_style::int AS fence, h.floor_style::int, h.room_color::int, h.house_model::int AS house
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

    /// <summary>Pays for the next level and starts building it.</summary>
    public async Task UpgradeAsync(Guid userId, Guid characterId, long expectedPrice, string key, string? ip)
    {
        CheckKey(key); await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync();
        var home = await OwnAsync(db, userId, characterId); if (await UsedAsync(db, userId, key)) return;
        if (await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM home_works WHERE parcel_id = @ParcelId AND finished_at IS NULL)", new { home.ParcelId })) throw AppException.Conflict("already_building", "Nhà đang được xây rồi.");
        if (home.Level >= HomePlan.Levels) throw AppException.Conflict("top_level", "Nhà đã ở cấp cao nhất.");
        var target = home.Level + 1; var level = await db.QuerySingleAsync<LevelRow>("SELECT name, price, minutes FROM home_levels WHERE level = @target", new { target }); if (level.Price != expectedPrice) throw AppException.Conflict("price_changed", "Giá vừa thay đổi. Hãy xem lại.");
        if (await JobService.TransferAsync(db, userId, characterId, -level.Price, "purchase", key, "Xây " + level.Name.ToLowerInvariant()) is null) return;
        var seconds = settings.GetValue<double?>("Realm:BuildSeconds") ?? level.Minutes * 60;
        var work = await db.QuerySingleAsync<Open>("INSERT INTO home_works(parcel_id, character_id, target_level, price, ends_at) VALUES (@ParcelId, @characterId, @target, @Price, now() + make_interval(secs => @seconds)) RETURNING id, parcel_id, target_level::int, ends_at", new { home.ParcelId, characterId, target, level.Price, seconds });
        await Audit.WriteAsync(db, userId, "home.build", "parcel", home.ParcelId.ToString(), ip, new { target, level.Price }); await tx.CommitAsync();
        open[work.Id] = work; await RefreshAsync(home.ParcelId, h => h with { Target = target });
    }

    protected override async Task ExecuteAsync(CancellationToken stop)
    {
        await using (var db = await source.OpenConnectionAsync(stop)) foreach (var w in await db.QueryAsync<Open>("SELECT id, parcel_id, target_level::int, ends_at FROM home_works WHERE finished_at IS NULL")) open[w.Id] = w;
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
        var w = await db.QuerySingleOrDefaultAsync<Open>("UPDATE home_works SET finished_at = now() WHERE id = @work AND finished_at IS NULL RETURNING id, parcel_id, target_level::int, ends_at", new { work }); if (w is null) return;
        await db.ExecuteAsync("UPDATE homes SET level = @TargetLevel WHERE parcel_id = @ParcelId AND level = @TargetLevel - 1", w);
        var plans = await homes.PlansAsync(db, w.ParcelId); var pieces = (await db.QueryAsync<(Guid Id, string Kind, double X, double Z, int Turn)>("SELECT id, item_code, x::float8, z::float8, turn::int FROM character_furniture WHERE parcel_id = @ParcelId AND floor = 0 ORDER BY acquired_at, id", w)).ToArray();
        var plan = HomePlan.Default(w.TargetLevel, 0);
        if (plans.TryGetValue(0, out var mine))
        {
            var next = w.TargetLevel == 2 ? HomePlan.Extend(mine) : mine;
            // The owner's walls stay unless the new stairs need their place.
            if (HomePlan.Problem(w.TargetLevel, 0, next, []) is null) plan = next; await SavePlanAsync(db, w.ParcelId, 0, plan);
        }
        List<PlacedItem> kept = []; List<Guid> away = [];
        foreach (var p in pieces) { var item = new PlacedItem(p.Kind, p.X, p.Z, p.Turn); if (HomePlan.Problem(w.TargetLevel, 0, plan, [.. kept, item]) is null) kept.Add(item); else away.Add(p.Id); }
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
