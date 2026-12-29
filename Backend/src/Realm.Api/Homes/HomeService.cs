using System.Text.Json;
using Dapper;
using Npgsql;
using Realm.Api.Characters;
using Realm.Api.Common;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.Homes;

/// <summary>Gives every new player one plot with a simple, furnished house, and answers questions about homes.</summary>
public sealed class HomeService(NpgsqlDataSource source, WorldMap map, HomeRegistry registry, ILogger<HomeService> logger)
{
    private const int WallColors = 8, RoofColors = 4;
    private sealed record PlotRow { public Guid OwnershipId { get; init; } public Guid ParcelId { get; init; } }
    private sealed record HomeRow
    {
        public Guid ParcelId { get; init; } public string ParcelCode { get; init; } = ""; public string Address { get; init; } = ""; public decimal AreaM2 { get; init; } public long ReferencePrice { get; init; }
        public string Setting { get; init; } = ""; public string Terrain { get; init; } = ""; public int MaxFloors { get; init; } public int MaxCoveragePct { get; init; } public int House { get; init; } public int Level { get; init; } public bool LightsOn { get; init; } public DateTime BuiltAt { get; init; } public int Wall { get; init; } public int Roof { get; init; } public int Door { get; init; } public int Fence { get; init; } public int FloorStyle { get; init; } public int RoomColor { get; init; }
        public int Style { get; init; } public int? WorkTarget { get; init; } public string? WorkKind { get; init; } public int? WorkStyle { get; init; } public DateTime? WorkStart { get; init; } public DateTime? WorkEnd { get; init; }
    }
    private sealed record ItemRow { public Guid Id { get; init; } public string Code { get; init; } = ""; public string Name { get; init; } = ""; public long ReferencePrice { get; init; } public Guid? ParcelId { get; init; } public double? X { get; init; } public double? Z { get; init; } public int? Turn { get; init; } public int Floor { get; init; } public int Color { get; init; } }

    /// <summary>
    /// Chooses a kind of neighbourhood first and a free plot in it second, so popular and quiet places are equally likely. Within it neighbours live side by side.
    /// Runs inside the caller's transaction; null when this account already has its plot or none is left.
    /// </summary>
    public async Task<HomeLook?> GrantAsync(NpgsqlConnection db, Guid userId, Guid characterId)
    {
        if (await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM starter_grants WHERE user_id = @userId)", new { userId })) return null;
        var settings = (await db.QueryAsync<string>("SELECT DISTINCT p.setting FROM starter_plots p JOIN land_parcels a ON a.id = p.parcel_id JOIN locations l ON l.id = a.location_id JOIN streets s ON s.id = l.street_id AND s.is_open WHERE NOT p.is_resident AND NOT EXISTS (SELECT 1 FROM starter_grants g WHERE g.parcel_id = p.parcel_id)")).ToArray();
        Random.Shared.Shuffle(settings);
        PlotRow? plot = null;
        foreach (var setting in settings)
        {
            // Next to the others, from the café and the shop on the main street outwards. Plots another newcomer is receiving at this moment are skipped, not waited for.
            plot = await db.QueryFirstOrDefaultAsync<PlotRow>("""
                SELECT o.id AS ownership_id, o.parcel_id FROM starter_plots p JOIN parcel_ownership o ON o.parcel_id = p.parcel_id JOIN land_parcels a ON a.id = p.parcel_id JOIN locations l ON l.id = a.location_id JOIN streets s ON s.id = l.street_id AND s.is_open
                WHERE p.setting = @setting AND NOT p.is_resident AND o.owner_type = 'government' AND o.released_at IS NULL ORDER BY abs(l.position[0] - 200) + 1.5 * abs(l.position[1] + 115), a.parcel_code LIMIT 1 FOR UPDATE OF o SKIP LOCKED
                """, new { setting });
            if (plot is not null) break;
        }
        if (plot is null) { logger.LogWarning("No starter plot is left for user {User}; a new residential area is needed", userId); return null; }
        var home = new HomeLook(map.IndexOf(plot.ParcelId), 1, Random.Shared.Next(WallColors), Random.Shared.Next(RoofColors), Owner: await db.QuerySingleAsync<string>("SELECT name::text FROM characters WHERE id = @characterId", new { characterId }), Holder: characterId, UserId: userId);
        await db.ExecuteAsync("""
            INSERT INTO starter_grants(user_id, character_id, parcel_id) VALUES (@userId, @characterId, @ParcelId);
            UPDATE parcel_ownership SET released_at = now() WHERE id = @OwnershipId;
            UPDATE property_certificates SET revoked_at = now() WHERE ownership_id = @OwnershipId;
            INSERT INTO parcel_ownership(id, parcel_id, owner_type, character_id) VALUES (@next, @ParcelId, 'character', @characterId);
            INSERT INTO property_certificates(ownership_id) VALUES (@next);
            INSERT INTO property_transactions(parcel_id, type, from_ownership_id, to_ownership_id, price, tax) VALUES (@ParcelId, 'starter_grant', @OwnershipId, @next, 0, 0);
            INSERT INTO homes(parcel_id, wall_color, roof_color) VALUES (@ParcelId, @Wall, @Roof);
            """, new { userId, characterId, plot.ParcelId, plot.OwnershipId, next = Guid.NewGuid(), home.Wall, home.Roof });
        await db.ExecuteAsync("INSERT INTO character_furniture(character_id, item_code, parcel_id, x, z, turn) VALUES (@characterId, @Kind, @ParcelId, @X, @Z, @Turn)", StarterHome.Furniture.Select(f => new { characterId, f.Kind, plot.ParcelId, f.X, f.Z, f.Turn }));
        await Audit.WriteAsync(db, userId, "home.grant", "parcel", plot.ParcelId.ToString(), null, new { characterId });
        return home;
    }

    public static Task OpenBankAccountAsync(NpgsqlConnection db, Guid characterId) => db.ExecuteAsync("""
        WITH a AS (INSERT INTO ledger_accounts(kind, character_id) SELECT 'bank', @characterId WHERE NOT EXISTS (SELECT 1 FROM bank_accounts WHERE character_id = @characterId AND type = 'checking') RETURNING id)
        INSERT INTO bank_accounts(ledger_account_id, type, character_id) SELECT id, 'checking', @characterId FROM a
        """, new { characterId });

    /// <summary>Shows a granted house to everyone. Call after the transaction has committed.</summary>
    public void Announce(HomeLook? home) { if (home is not null) registry.Show(home); }

    /// <summary>Characters made before homes existed, or while no plot was free, receive theirs when they next enter the city.</summary>
    public async Task EnsureAsync(Guid userId, Guid characterId)
    {
        await using var db = await source.OpenConnectionAsync();
        if (await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM starter_grants WHERE user_id = @userId) AND EXISTS (SELECT 1 FROM bank_accounts WHERE character_id = @characterId)", new { userId, characterId })) return;
        await using var tx = await db.BeginTransactionAsync();
        await db.ExecuteAsync("SELECT 1 FROM player_profiles WHERE user_id = @userId FOR UPDATE", new { userId });
        await OpenBankAccountAsync(db, characterId);
        var home = await GrantAsync(db, userId, characterId);
        await tx.CommitAsync();
        Announce(home);
    }

    private sealed record PlanRow { public int Floor { get; init; } public string Walls { get; init; } = ""; public string Doors { get; init; } = ""; }
    /// <summary>Floors whose walls the owner changed.</summary>
    public async Task<IReadOnlyDictionary<int, RoomPlan>> PlansAsync(NpgsqlConnection db, Guid parcelId) =>
        (await db.QueryAsync<PlanRow>("SELECT floor::int, walls::text, doors::text FROM home_layouts WHERE parcel_id = @parcelId", new { parcelId })).ToDictionary(r => r.Floor, r => new RoomPlan(JsonSerializer.Deserialize<double[][]>(r.Walls)!, JsonSerializer.Deserialize<double[][]>(r.Doors)!));
    /// <summary>Walls, furniture and finish of one house, all floors.</summary>
    public async Task<HomeDesign> DesignAsync(Guid parcelId)
    {
        await using var db = await source.OpenConnectionAsync();
        var (level, floorStyle, roomColor) = await db.QuerySingleAsync<(int, int, int)>("SELECT level::int, floor_style::int, room_color::int FROM homes WHERE parcel_id = @parcelId", new { parcelId });
        var items = (await db.QueryAsync<PlacedItem>("SELECT item_code AS kind, x::float8 AS x, z::float8 AS z, turn::int AS turn, floor::int AS floor, color::int AS color FROM character_furniture WHERE parcel_id = @parcelId ORDER BY acquired_at, id", new { parcelId })).ToArray();
        return new(level, items, await PlansAsync(db, parcelId), floorStyle, roomColor);
    }

    /// <summary>The plot this account started with. Characters of one account share a household.</summary>
    public async Task<Lot?> LotAsync(Guid userId)
    {
        await using var db = await source.OpenConnectionAsync();
        return await db.ExecuteScalarAsync<Guid?>("SELECT parcel_id FROM starter_grants WHERE user_id = @userId", new { userId }) is { } id ? map.Lots[map.IndexOf(id)] : null;
    }

    public async Task SetLightsAsync(Guid parcelId, bool on)
    {
        await using var db = await source.OpenConnectionAsync();
        await db.ExecuteAsync("UPDATE homes SET lights_on = @on WHERE parcel_id = @parcelId", new { parcelId, on });
    }
    public async Task<bool> LightsAsync(Guid parcelId)
    {
        await using var db = await source.OpenConnectionAsync();
        return await db.ExecuteScalarAsync<bool?>("SELECT lights_on FROM homes WHERE parcel_id = @parcelId", new { parcelId }) ?? true;
    }

    public async Task<object?> ViewAsync(Guid userId, Guid characterId)
    {
        await using var db = await source.OpenConnectionAsync();
        await CharacterService.EnsureOwnedAsync(db, userId, characterId);
        var home = await db.QuerySingleOrDefaultAsync<HomeRow>("""
            SELECT p.id AS parcel_id, p.parcel_code, concat_ws(', ', l.house_number || ' ' || s.name, w.name, d.name, c.name) AS address, p.area_m2, p.reference_price, sp.setting, sp.terrain,
              z.max_floors::int, z.max_coverage_pct::int, h.level::int, h.lights_on, h.built_at, h.wall_color::int AS wall, h.roof_color::int AS roof, h.door_color::int AS door, h.fence_style::int AS fence, h.floor_style::int, h.room_color::int, h.house_model::int AS house, h.style::int,
              k.target_level::int AS work_target, k.kind AS work_kind, k.style::int AS work_style, k.started_at AS work_start, k.ends_at AS work_end
            FROM starter_grants g JOIN homes h ON h.parcel_id = g.parcel_id JOIN starter_plots sp ON sp.parcel_id = g.parcel_id JOIN land_parcels p ON p.id = g.parcel_id JOIN zoning_rules z ON z.code = p.zoning_code
            JOIN locations l ON l.id = p.location_id JOIN streets s ON s.id = l.street_id JOIN wards w ON w.id = s.ward_id JOIN districts d ON d.id = w.district_id JOIN cities c ON c.id = d.city_id
              LEFT JOIN home_works k ON k.parcel_id = h.parcel_id AND k.finished_at IS NULL WHERE g.user_id = @userId
            """, new { userId });
        if (home is null) return null;
        var items = await db.QueryAsync<ItemRow>("""
            SELECT f.id, f.item_code AS code, i.name, i.reference_price, f.parcel_id, f.x::float8 AS x, f.z::float8 AS z, f.turn::int AS turn, f.floor::int, f.color::int
            FROM character_furniture f JOIN household_items i ON i.code = f.item_code JOIN characters c ON c.id = f.character_id WHERE c.user_id = @userId ORDER BY i.name, f.id
            """, new { userId });
        var lot = map.Lots[map.IndexOf(home.ParcelId)]; var house = lot.Building!; var built = house.Footprint.Width * house.Footprint.Depth; var plans = await PlansAsync(db, home.ParcelId); var (x, z) = Gate(lot);
        return new
        {
            home.ParcelId, home.ParcelCode, home.Address, home.AreaM2, home.ReferencePrice, home.Setting, home.Terrain, home.Level, home.Style, home.LightsOn, home.BuiltAt, bounds = lot.Bounds, gate = new { x, z },
            buildings = new[] { new { kind = "house", areaM2 = built, house.Floors, house.Footprint } },
            expansion = new { home.MaxFloors, home.MaxCoveragePct, freeM2 = Math.Round((double)home.AreaM2 * home.MaxCoveragePct / 100 - built, 1) }, furniture = items,
            look = new { home.Wall, home.Roof, home.Door, home.Fence, home.FloorStyle, home.RoomColor, home.House }, plans = Enumerable.Range(0, HomePlan.Floors(home.Level)).Select(f => plans.TryGetValue(f, out var p) ? p : HomePlan.Default(home.Level, f)),
            work = home.WorkTarget is null ? null : new { level = home.WorkTarget, kind = home.WorkKind, style = home.WorkStyle, startedAt = home.WorkStart, endsAt = home.WorkEnd, now = DateTime.UtcNow }
        };
    }

    /// <summary>Where someone stands who has just arrived at the front door.</summary>
    public static (double X, double Z) Gate(Lot lot) { var b = lot.Building!; var f = b.Footprint; return ((f.X0 + f.X1) / 2, b.Facing > 0 ? f.Z1 + 3 : f.Z0 - 3); }
}

public sealed record UpgradeRequest(long ExpectedPrice);
public sealed record RestyleRequest(int Style, long ExpectedPrice);

public static class HomeEndpoints
{
    public static void MapHomes(this RouteGroupBuilder api)
    {
        static string Key(HttpContext h) => h.Request.Headers["Idempotency-Key"].ToString(); var home = api.MapGroup("/characters/{id:guid}/home");
        home.MapGet("/", async (Guid id, HomeService homes, HttpContext h) => Reply.Ok(await homes.ViewAsync(h.User.UserId(), id)));
        home.MapPost("/design", async (Guid id, DesignRequest r, HomeWorks works, HomeService homes, HttpContext h) => { await works.DesignAsync(h.User.UserId(), id, r, Key(h), h.Ip()); return Reply.Ok(await homes.ViewAsync(h.User.UserId(), id)); });
        home.MapPost("/upgrade", async (Guid id, UpgradeRequest r, HomeWorks works, HomeService homes, HttpContext h) => { await works.UpgradeAsync(h.User.UserId(), id, r.ExpectedPrice, Key(h), h.Ip()); return Reply.Ok(await homes.ViewAsync(h.User.UserId(), id)); });
        home.MapPost("/style", async (Guid id, RestyleRequest r, HomeWorks works, HomeService homes, HttpContext h) => { await works.RestyleAsync(h.User.UserId(), id, r.Style, r.ExpectedPrice, Key(h), h.Ip()); return Reply.Ok(await homes.ViewAsync(h.User.UserId(), id)); });
        home.MapGet("/works", async (Guid id, HomeWorks works, HttpContext h) => Reply.Ok(await works.OfficeAsync(h.User.UserId(), id)));
        api.MapGet("/world/home-catalogue", async (HomeWorks works) => Reply.Ok(await works.CatalogueAsync()));
    }
}
