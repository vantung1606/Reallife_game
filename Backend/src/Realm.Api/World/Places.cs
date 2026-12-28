using Realm.Domain;
using Realm.Domain.Farming;
using Realm.Domain.Football;
using Realm.Domain.Racing;

namespace Realm.Api.World;

public readonly record struct Stop(double X, double Z);
/// <summary>
/// How one gets to a place. Center is only for showing it. Entrance is where one stands before the door or gate, and Facing looks into it.
/// Drop is where a taxi stops: on the pavement before the front, never on the road. Spare are further stops, the best first.
/// Access: road when a car reaches the stop, foot when the last part has to be walked.
/// </summary>
public sealed record Place(string Id, string Kind, Stop Center, Stop Entrance, double Facing, string Entry, Stop Drop, string Access, IReadOnlyList<Stop> Spare, IReadOnlyList<Stop> Others)
{
    /// <summary>The way someone looks who has just got out at this stop: towards the entrance.</summary>
    public double YawFrom(Stop s) => Math.Abs(Entrance.X - s.X) + Math.Abs(Entrance.Z - s.Z) < 0.3 ? Facing : Math.Atan2(Entrance.X - s.X, Entrance.Z - s.Z);
}

/// <summary>Whether somebody can be put down at a place, and whether they can walk on from there.</summary>
public static class SafePosition
{
    private const double Body = 0.4, Step = 0.25;
    public static bool Free(WorldMap map, Stop p, double radius = Body) { if (!double.IsFinite(p.X) || !double.IsFinite(p.Z) || !map.Inside(p.X, p.Z)) return false; var (x, z) = map.Resolve(p.X, p.Z, radius); return Math.Abs(x - p.X) + Math.Abs(z - p.Z) < 1e-9 && map.WaterAt(p.X, p.Z) is null; }
    public static bool OnRoad(WorldMap map, Stop p) => map.Roads.Any(r => { var half = r.Width / 2 + 0.3; return r.X0 == r.X1 ? Math.Abs(p.X - r.X0) < half && p.Z > Math.Min(r.Z0, r.Z1) && p.Z < Math.Max(r.Z0, r.Z1) : Math.Abs(p.Z - r.Z0) < half && p.X > Math.Min(r.X0, r.X1) && p.X < Math.Max(r.X0, r.X1); });
    /// <summary>Free ground beside the road.</summary>
    public static bool Stand(WorldMap map, Stop p) => Free(map, p) && !OnRoad(map, p);
    /// <summary>One can walk from corner to corner in straight lines.</summary>
    public static bool Walk(WorldMap map, params Stop[] way)
    {
        for (var i = 1; i < way.Length; i++)
        {
            var (a, b) = (way[i - 1], way[i]); var n = Math.Max(1, (int)Math.Ceiling(Math.Sqrt(Math.Pow(b.X - a.X, 2) + Math.Pow(b.Z - a.Z, 2)) / Step));
            for (var k = 0; k <= n; k++) if (!Free(map, new(a.X + (b.X - a.X) * k / n, a.Z + (b.Z - a.Z) * k / n), 0.35)) return false;
        }
        return true;
    }
}

/// <summary>Finds the door, the gate or the path that leads into a plot. The front of a building is fixed when it is planned.</summary>
public static class EntranceResolver
{
    public static (Stop At, double Yaw, string Entry) Of(WorldMap map, Lot lot)
    {
        var facing = lot.Building?.Facing ?? map.Street(lot).Facing; var into = facing > 0 ? Math.PI : 0; var b = lot.Bounds;
        // Nobody gets into a building site: the entrance is before its fence.
        if (WorldMap.Solid(lot) is { } solid) return (new((solid.X0 + solid.X1) / 2, facing > 0 ? solid.Z1 + 1.6 : solid.Z0 - 1.6), into, lot.Site is null ? "door" : "fence");
        var edge = facing > 0 ? b.Z1 + 0.6 : b.Z0 - 0.6;
        // Fields and parks may lie behind a row of houses; then one gets in through a gap between them.
        return (new(map.ParkGate(lot), edge), into, lot.Kind == "park" ? "gate" : "path");
    }
}

/// <summary>Finds where a taxi stops for an entrance: straight before it on the pavement, else a little to the side, else at the entrance itself.</summary>
public static class DropoffResolver
{
    /// <summary>Metres from the kerb where people walk, on a street for cars and on a lane. The same as in Footways.</summary>
    public const double FromKerb = 3, FromLaneKerb = 2, Main = 10;
    private static readonly double[] Aside = [0, 2, -2, 4, -4, 6.5, -6.5, 9, -9, 12, -12];
    /// <summary>outward: +1 when the street lies towards higher z.</summary>
    public static IReadOnlyList<Stop> Before(WorldMap map, Stop entrance, int outward, double streetZ, double width, Lot? of = null)
    {
        var line = streetZ - outward * (width / 2 + (width >= Main ? FromKerb : FromLaneKerb)); var stops = new List<Stop>();
        // Where the plot comes close to the kerb, the entrance may already lie beyond that line.
        if ((line - entrance.Z) * outward < 0) line = entrance.Z;
        foreach (var dx in Aside) { Stop p = new(entrance.X + dx, line), turn = new(entrance.X, line); if (SafePosition.Stand(map, p) && SafePosition.Walk(map, p, turn, entrance) && !Crosses(map, of, turn, entrance)) stops.Add(p); }
        if (SafePosition.Stand(map, entrance)) stops.Add(entrance); return stops;
    }
    /// <summary>The way to the entrance leads over somebody else's plot.</summary>
    private static bool Crosses(WorldMap map, Lot? of, Stop a, Stop b) => map.Lots.Any(l => l.ParcelId != of?.ParcelId && l.Kind != "park" && l.Grounds is null && a.X > l.Bounds.X0 && a.X < l.Bounds.X1 && Math.Min(a.Z, b.Z) < l.Bounds.Z1 && Math.Max(a.Z, b.Z) > l.Bounds.Z0);
    /// <summary>For places without a street before them: at the entrance, or beside it.</summary>
    public static IReadOnlyList<Stop> Around(WorldMap map, Stop entrance)
    {
        var stops = new List<Stop>(); foreach (var r in new[] { 0, 1.2, 2.4, 3.6, 5 }) for (var k = 0; k < (r == 0 ? 1 : 12); k++) { Stop p = new(entrance.X + Math.Sin(k * Math.PI / 6) * r, entrance.Z + Math.Cos(k * Math.PI / 6) * r); if (SafePosition.Stand(map, p) && SafePosition.Walk(map, p, entrance)) stops.Add(p); if (stops.Count > 8) return stops; }
        return stops;
    }
}

/// <summary>All places of the city with their entrances and stops. Found once and kept, and found again when something else stands on a plot. Taxis and the way finder both read it.</summary>
public sealed class PlaceRegistry(WorldMap map)
{
    private readonly (Lot Of, Place? Place)[] plots = new (Lot, Place?)[map.Lots.Count];
    private readonly Lazy<Dictionary<string, Place>> grounds = new(() => Grounds(map).ToDictionary(p => p.Id));
    private readonly Lock gate = new(); private int changes;

    /// <summary>A plot by its number, a stand, a pier or one of the grounds. Null when there is no such place, or nowhere to stop.</summary>
    public Place? Find(string id) => Guid.TryParse(id, out var parcel) ? map.Find(parcel) is { } index ? Of(index) : null : grounds.Value.GetValueOrDefault(id);
    public Place? Of(int index)
    {
        lock (gate)
        {
            // A plot that was rebuilt is another record.
            var lot = map.Lots[index]; if (ReferenceEquals(plots[index].Of, lot)) return plots[index].Place;
            var place = Plot(map, lot); if (place is null || plots[index].Place is not { } old || !Same(old, place)) changes++; plots[index] = (lot, place); return place;
        }
    }
    private static bool Same(Place a, Place b) => a.Entrance == b.Entrance && a.Drop == b.Drop && a.Entry == b.Entry;
    /// <summary>Every place, and a number that changes with them.</summary>
    public (int Version, IReadOnlyList<Place> Places) All() { List<Place> list = [.. grounds.Value.Values]; for (var i = 0; i < plots.Length; i++) if (Of(i) is { } p) list.Add(p); return (Volatile.Read(ref changes), list); }

    private static Place? Plot(WorldMap map, Lot lot)
    {
        var (at, yaw, entry) = EntranceResolver.Of(map, lot); var street = map.Roads.First(r => r.Name == lot.Street); var stops = DropoffResolver.Before(map, at, yaw == 0 ? -1 : 1, street.Z0, street.Width, lot); if (stops.Count == 0) return null; var b = lot.Bounds;
        return new(lot.ParcelId.ToString(), lot.Kind, new((b.X0 + b.X1) / 2, (b.Z0 + b.Z1) / 2), at, yaw, entry, stops[0], "road", [.. stops.Skip(1)], []);
    }
    private static IEnumerable<Place> Grounds(WorldMap map)
    {
        for (var i = 0; i < map.TaxiStands.Count; i++) { var s = map.TaxiStands[i]; if (Make($"stand-{i}", "stand", new(s.X, s.Z), new(s.X - 2.5, s.Z), Math.PI / 2, "stand", DropoffResolver.Around(map, new(s.X - 2.5, s.Z)), "road") is { } p) yield return p; }
        for (var i = 0; i < map.Piers.Count; i++) { var q = map.Piers[i]; Stop at = new(q.X + Math.Sin(q.Yaw) * 2, q.Z + Math.Cos(q.Yaw) * 2); if (Make($"pier-{i}", "pier", new(q.X, q.Z), at, Math.Atan2(q.X - at.X, q.Z - at.Z), "counter", DropoffResolver.Around(map, at), "foot") is { } p) yield return p; }
        if (map.Walls.Count > 0)
        {
            // Two gates: the taxi goes to the one that lies nearer to a road.
            var g = SportsGround.Bounds; Stop south = new((SportsGround.SouthGate0 + SportsGround.SouthGate1) / 2, g.Z1 + 0.8), west = new(g.X0 - 0.8, (SportsGround.WestGate0 + SportsGround.WestGate1) / 2);
            var street = map.Roads.Where(r => r.Z0 == r.Z1 && r.Z0 > g.Z1 && r.X0 < south.X && r.X1 > south.X).MinBy(r => r.Z0); var beside = map.Roads.Where(r => r.X0 == r.X1 && r.X0 < g.X0).MaxBy(r => r.X0);
            IReadOnlyList<Stop> atSouth = street is null ? DropoffResolver.Around(map, south) : DropoffResolver.Before(map, south, 1, street.Z0, street.Width), atWest = beside is null ? [] : [.. new[] { 0, 2, -2, 4, -4 }.Select(d => new Stop(beside.X0 + beside.Width / 2 + DropoffResolver.FromKerb, west.Z + d)).Append(west).Where(s => SafePosition.Stand(map, s) && SafePosition.Walk(map, s, west))];
            double Walk(IReadOnlyList<Stop> stops, Stop to) => stops.Count == 0 ? double.MaxValue : Math.Abs(stops[0].X - to.X) + Math.Abs(stops[0].Z - to.Z); var side = Walk(atWest, west) < Walk(atSouth, south);
            if (Make("sports", "sports", new((g.X0 + g.X1) / 2, (g.Z0 + g.Z1) / 2), side ? west : south, side ? Math.PI / 2 : Math.PI, "gate", side ? atWest : atSouth, "road", [side ? south : west]) is { } p) yield return p;
            // The petrol station and the bus station lie open towards Đại lộ Nova, on either side of it.
            Stop pumps = new(517, PetrolGround.Bounds.Z1 + 1), hall = new(517, BusGround.Hall.Z0 - 1.5);
            if (Make("petrol", "petrol", new(517, 71), pumps, 0, "gate", [.. new[] { 0, 3, -3, 6 }.Select(d => new Stop(pumps.X + d, PetrolGround.Kerb - DropoffResolver.FromKerb)).Where(s => SafePosition.Stand(map, s) && SafePosition.Walk(map, s, pumps))], "road") is { } fuel) yield return fuel;
            if (Make("bus", "bus", new(517, 158), hall, Math.PI, "gate", [.. new[] { 0, 3, -3, 6 }.Select(d => new Stop(hall.X + d, BusGround.Kerb + DropoffResolver.FromKerb)).Where(s => SafePosition.Stand(map, s) && SafePosition.Walk(map, s, hall))], "road") is { } station) yield return station;
            // The gate of Racing World lies beside the westernmost avenue; the boulevard behind it is for cars.
            var w = RacingGround.Bounds; var avenue = map.Roads.Where(r => r.X0 == r.X1).MinBy(r => r.X0)!; Stop gate = new(w.X1 - 1, (RacingGround.Gate0 + RacingGround.Boulevard.Z0) / 2), stop = new(avenue.X0 - avenue.Width / 2 - DropoffResolver.FromKerb, gate.Z);
            if (Make("racing", "racing", new((w.X0 + w.X1) / 2, (w.Z0 + w.Z1) / 2), gate, -Math.PI / 2, "gate", [.. new[] { stop, stop with { Z = stop.Z - 2 }, stop with { Z = stop.Z - 4 }, gate }.Where(s => SafePosition.Stand(map, s) && SafePosition.Walk(map, s, gate))], "road") is { } r) yield return r;
            // The farm land has lanes of its own: taxis drive through its gate, to the market and to the gate of every farmstead.
            const double Verge = FarmGround.BoulevardZ + FarmGround.BoulevardHalf + 1.3; Stop yard = new(FarmGround.Bounds.X1 - 14, FarmGround.BoulevardZ + 6);
            if (Make("farm", "farm", yard with { Z = FarmGround.BoulevardZ }, yard, -Math.PI / 2, "gate", [.. new[] { 0, 3, -3 }.Select(d => new Stop(yard.X + d, Verge)).Where(s => SafePosition.Stand(map, s) && SafePosition.Walk(map, s, new(yard.X, Verge), yard))], "road") is { } land) yield return land;
            var market0 = FarmGround.Houses.First(h => h.Kind == "cho").Area; Stop counter = new((market0.X0 + market0.X1) / 2, market0.Z1 + 1.6); const double Kerb = FarmGround.BoulevardZ - FarmGround.BoulevardHalf - 1.3;
            if (Make("farm-market", "farm", new(counter.X, (market0.Z0 + market0.Z1) / 2), counter, Math.PI, "counter", [.. new[] { 0, 2, -2 }.Select(d => new Stop(counter.X + d, Kerb)).Where(s => SafePosition.Stand(map, s) && SafePosition.Walk(map, s, counter with { Z = Kerb }, counter))], "road") is { } market) yield return market;
            foreach (var e in FarmGround.Estates)
            {
                Stop front = new(e.GateX, e.Line + e.Front * 1.1);
                if (Make($"farm-{e.Number}", "farm", new((e.Area.X0 + e.Area.X1) / 2, (e.Area.Z0 + e.Area.Z1) / 2), front, e.Front > 0 ? Math.PI : 0, "gate", [.. new[] { 0, 1.5, -1.5 }.Select(d => front with { X = front.X + d }).Where(s => SafePosition.Stand(map, s) && SafePosition.Walk(map, s, front))], "road") is { } own) yield return own;
            }
        }
    }
    private static Place? Make(string id, string kind, Stop center, Stop entrance, double yaw, string entry, IReadOnlyList<Stop> stops, string access, IReadOnlyList<Stop>? others = null) => stops.Count == 0 ? null : new(id, kind, center, entrance, yaw, entry, stops[0], access, [.. stops.Skip(1)], others ?? []);
}
