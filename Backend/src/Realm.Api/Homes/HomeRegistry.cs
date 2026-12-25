using System.Collections.Concurrent;
using Dapper;
using Npgsql;
using Realm.Api.World;

namespace Realm.Api.Homes;

/// <summary>What everyone can see of a player's house. Lot is its index on the map; the colours are palette numbers.</summary>
public sealed record HomeLook(int Lot, int Level, int Wall, int Roof);

/// <summary>Every player-owned house that stands in the city, kept in memory for the simulation. The database is the source.</summary>
public sealed class HomeRegistry(WorldMap map)
{
    private sealed record Row { public Guid ParcelId { get; init; } public int Level { get; init; } public int Wall { get; init; } public int Roof { get; init; } }
    private readonly ConcurrentDictionary<int, HomeLook> homes = new();

    public event Action<HomeLook>? Built;
    public ICollection<HomeLook> All => homes.Values;

    public static async Task<HomeRegistry> LoadAsync(NpgsqlDataSource source, WorldMap map)
    {
        await using var db = await source.OpenConnectionAsync();
        var registry = new HomeRegistry(map);
        foreach (var r in await db.QueryAsync<Row>("SELECT parcel_id, level::int, wall_color::int AS wall, roof_color::int AS roof FROM homes")) registry.Set(new(map.IndexOf(r.ParcelId), r.Level, r.Wall, r.Roof));
        return registry;
    }

    private void Set(HomeLook home) { homes[home.Lot] = home; map.Raise(home.Lot); }
    public void Add(HomeLook home) { Set(home); Built?.Invoke(home); }
}
