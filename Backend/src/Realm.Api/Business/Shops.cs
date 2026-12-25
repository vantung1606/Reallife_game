using System.Collections.Concurrent;
using Realm.Api.World;

namespace Realm.Api.Business;

/// <summary>A business as the running game needs it.</summary>
public sealed record Shop(Guid Id, string Name, string Style, Guid Owner);

/// <summary>Which plots hold a business of a player. Filled at the start, changed when one opens or closes.</summary>
public sealed class Shops(WorldMap map)
{
    private readonly ConcurrentDictionary<int, Shop> open = new();
    public IEnumerable<KeyValuePair<int, Shop>> All => open;
    public Shop? At(int lot) => open.GetValueOrDefault(lot);
    public void Open(Guid parcel, Shop shop) => open[map.IndexOf(parcel)] = shop;
    public void Close(Guid parcel) => open.TryRemove(map.IndexOf(parcel), out _);
    /// <summary>The plot as visitors find it: under the name on the sign, furnished for the trade.</summary>
    public Lot Furnished(int lot) { var l = map.Lots[lot]; return At(lot) is { } s && l.Building is not null ? l with { Name = s.Name, Kind = s.Style == "shop" ? "shop" : "cafe", Building = l.Building with { Style = "shophouse" } } : l; }
    /// <summary>Plot, name and trade of every open shop, for the screens.</summary>
    public object[][] List() => [.. open.Select(p => new object[] { p.Key, p.Value.Name, p.Value.Style })];
    public object Message() => new { t = "shops", list = List() };
}
