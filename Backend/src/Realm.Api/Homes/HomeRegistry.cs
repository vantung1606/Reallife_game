using System.Collections.Concurrent;
using Dapper;
using Npgsql;
using Realm.Api.World;

namespace Realm.Api.Homes;

/// <summary>What everyone can see of a player's house. Lot is its index on the map; the colours are palette numbers. Target is the level being built, or 0; Owner is the name on the board over the gate; Holder is that character, whom nobody is told of.</summary>
public sealed record HomeLook(int Lot, int Level, int Wall, int Roof, int Door = 0, int Fence = 0, int Target = 0, string Owner = "", Guid Holder = default, int House = 0, int Style = 0, Guid UserId = default)
{
    public object[] Message() => [Lot, Level, Wall, Roof, Door, Fence, Target, Owner, House, Style];
}

/// <summary>Every player-owned house that stands in the city, kept in memory for the simulation. The database is the source.</summary>
public sealed class HomeRegistry(WorldMap map)
{
    private sealed record Row { public Guid ParcelId { get; init; } public int Level { get; init; } public int Wall { get; init; } public int Roof { get; init; } public int Door { get; init; } public int Fence { get; init; } public int Target { get; init; } public int Style { get; init; } public string Owner { get; init; } = ""; public Guid Holder { get; init; } public Guid UserId { get; init; } public int House { get; init; } }
    private readonly ConcurrentDictionary<int, HomeLook> homes = new();

    public event Action<HomeLook>? Built;
    public ICollection<HomeLook> All => homes.Values;

    public static async Task<HomeRegistry> LoadAsync(NpgsqlDataSource source, WorldMap map)
    {
        await using var db = await source.OpenConnectionAsync();
        var registry = new HomeRegistry(map);
        foreach (var r in await db.QueryAsync<Row>("""
            SELECT h.parcel_id, h.level::int, h.wall_color::int AS wall, h.roof_color::int AS roof, h.door_color::int AS door, h.fence_style::int AS fence, h.house_model::int AS house, h.style::int, coalesce(w.target_level, 0)::int AS target, coalesce(c.name::text, '') AS owner, coalesce(c.id, '00000000-0000-0000-0000-000000000000') AS holder, coalesce(c.user_id, g.user_id, '00000000-0000-0000-0000-000000000000') AS user_id
            FROM homes h LEFT JOIN home_works w ON w.parcel_id = h.parcel_id AND w.finished_at IS NULL
            LEFT JOIN parcel_ownership o ON o.parcel_id = h.parcel_id AND o.released_at IS NULL LEFT JOIN characters c ON c.id = o.character_id
            LEFT JOIN starter_grants g ON g.parcel_id = h.parcel_id
            """)) if (map.Find(r.ParcelId) is { } lot) registry.Set(new(lot, r.Level, r.Wall, r.Roof, r.Door, r.Fence, r.Target, r.Owner, r.Holder, r.House, r.Style, r.UserId));
        return registry;
    }

    private void Set(HomeLook home) { homes[home.Lot] = home; map.Raise(home.Lot, home.Level); }
    /// <summary>A new house, or new looks for one that stands.</summary>
    public void Show(HomeLook home) { Set(home); Built?.Invoke(home); }
    public HomeLook Of(int lot) => homes[lot];
}
