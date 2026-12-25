using Dapper;
using Npgsql;
using Realm.Api.Characters;
using Realm.Api.Common;
using Realm.Api.World;

namespace Realm.Api.Homes;

/// <summary>Gives every new player one plot with a simple, furnished house, and answers questions about homes.</summary>
public sealed class HomeService(NpgsqlDataSource source, WorldMap map, HomeRegistry registry, ILogger<HomeService> logger)
{
    private const int WallColors = 8, RoofColors = 4;
    private sealed record PlotRow { public Guid OwnershipId { get; init; } public Guid ParcelId { get; init; } }
    private sealed record HomeRow
    {
        public Guid ParcelId { get; init; } public string ParcelCode { get; init; } = ""; public string Address { get; init; } = ""; public decimal AreaM2 { get; init; } public long ReferencePrice { get; init; }
        public string Setting { get; init; } = ""; public string Terrain { get; init; } = ""; public int MaxFloors { get; init; } public int MaxCoveragePct { get; init; } public int Level { get; init; } public bool LightsOn { get; init; } public DateTime BuiltAt { get; init; }
    }
    private sealed record ItemRow { public Guid Id { get; init; } public string Code { get; init; } = ""; public string Name { get; init; } = ""; public long ReferencePrice { get; init; } public Guid? ParcelId { get; init; } public double? X { get; init; } public double? Z { get; init; } public int? Turn { get; init; } }

    /// <summary>
    /// Chooses a kind of neighbourhood first and a free plot in it second, so popular and quiet places are equally likely.
    /// Runs inside the caller's transaction; null when this account already has its plot or none is left.
    /// </summary>
    public async Task<HomeLook?> GrantAsync(NpgsqlConnection db, Guid userId, Guid characterId)
    {
        if (await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM starter_grants WHERE user_id = @userId)", new { userId })) return null;
        var settings = (await db.QueryAsync<string>("SELECT DISTINCT p.setting FROM starter_plots p WHERE NOT p.is_resident AND NOT EXISTS (SELECT 1 FROM starter_grants g WHERE g.parcel_id = p.parcel_id)")).ToArray();
        Random.Shared.Shuffle(settings);
        PlotRow? plot = null;
        foreach (var setting in settings)
        {
            // Plots another newcomer is receiving at this moment are skipped, not waited for.
            plot = await db.QueryFirstOrDefaultAsync<PlotRow>("""
                SELECT o.id AS ownership_id, o.parcel_id FROM starter_plots p JOIN parcel_ownership o ON o.parcel_id = p.parcel_id
                WHERE p.setting = @setting AND NOT p.is_resident AND o.owner_type = 'government' AND o.released_at IS NULL ORDER BY random() LIMIT 1 FOR UPDATE OF o SKIP LOCKED
                """, new { setting });
            if (plot is not null) break;
        }
        if (plot is null) { logger.LogWarning("No starter plot is left for user {User}; a new residential area is needed", userId); return null; }
        var home = new HomeLook(map.IndexOf(plot.ParcelId), 1, Random.Shared.Next(WallColors), Random.Shared.Next(RoofColors));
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
    public void Announce(HomeLook? home) { if (home is not null) registry.Add(home); }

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

    /// <summary>Furniture standing in a house, or null when nobody owns furniture there (a resident's house).</summary>
    public async Task<IReadOnlyList<PlacedItem>> FurnitureAsync(Guid parcelId)
    {
        await using var db = await source.OpenConnectionAsync();
        return (await db.QueryAsync<PlacedItem>("SELECT item_code AS kind, x::float8 AS x, z::float8 AS z, turn::int AS turn FROM character_furniture WHERE parcel_id = @parcelId ORDER BY acquired_at, id", new { parcelId })).ToArray();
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
              z.max_floors::int, z.max_coverage_pct::int, h.level::int, h.lights_on, h.built_at
            FROM starter_grants g JOIN homes h ON h.parcel_id = g.parcel_id JOIN starter_plots sp ON sp.parcel_id = g.parcel_id JOIN land_parcels p ON p.id = g.parcel_id JOIN zoning_rules z ON z.code = p.zoning_code
            JOIN locations l ON l.id = p.location_id JOIN streets s ON s.id = l.street_id JOIN wards w ON w.id = s.ward_id JOIN districts d ON d.id = w.district_id JOIN cities c ON c.id = d.city_id WHERE g.user_id = @userId
            """, new { userId });
        if (home is null) return null;
        var items = await db.QueryAsync<ItemRow>("""
            SELECT f.id, f.item_code AS code, i.name, i.reference_price, f.parcel_id, f.x::float8 AS x, f.z::float8 AS z, f.turn::int AS turn
            FROM character_furniture f JOIN household_items i ON i.code = f.item_code JOIN characters c ON c.id = f.character_id WHERE c.user_id = @userId ORDER BY i.name, f.id
            """, new { userId });
        var lot = map.Lots[map.IndexOf(home.ParcelId)]; var house = lot.Building!; var built = house.Footprint.Width * house.Footprint.Depth; var (x, z) = Gate(lot);
        return new
        {
            home.ParcelId, home.ParcelCode, home.Address, home.AreaM2, home.ReferencePrice, home.Setting, home.Terrain, home.Level, home.LightsOn, home.BuiltAt, bounds = lot.Bounds, gate = new { x, z },
            buildings = new[] { new { kind = "house", areaM2 = built, house.Floors, house.Footprint } },
            expansion = new { home.MaxFloors, home.MaxCoveragePct, freeM2 = Math.Round((double)home.AreaM2 * home.MaxCoveragePct / 100 - built, 1) }, furniture = items
        };
    }

    /// <summary>Where someone stands who has just arrived at the front door.</summary>
    public static (double X, double Z) Gate(Lot lot) { var b = lot.Building!; var f = b.Footprint; return ((f.X0 + f.X1) / 2, b.Facing > 0 ? f.Z1 + 3 : f.Z0 - 3); }
}

public static class HomeEndpoints
{
    public static void MapHomes(this RouteGroupBuilder api) =>
        api.MapGet("/characters/{id:guid}/home", async (Guid id, HomeService homes, HttpContext h) => Reply.Ok(await homes.ViewAsync(h.User.UserId(), id)));
}
