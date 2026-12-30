using System.Collections.Concurrent;
using Dapper;
using Npgsql;
using Realm.Domain;

namespace Realm.Api.World;

public readonly record struct Rect(double X0, double Z0, double X1, double Z1)
{
    public double Width => X1 - X0;
    public double Depth => Z1 - Z0;
}
public sealed record Building(string Style, Rect Footprint, int Floors, int Seed, int Facing);
public sealed record Lot(Guid ParcelId, string Code, string Kind, string? Name, string Number, string Street, string Zone, Rect Bounds, int Ward, Building? Building, string? Setting = null, bool Starter = false, Site? Site = null, Building? Grounds = null);
/// <summary>Building work on a plot. Plan is what will stand there; Start and End are milliseconds since 1970.</summary>
public sealed record Site(string Type, Building Plan, long Start, long End);
public sealed record Road(string Name, double X0, double Z0, double X1, double Z1, double Width);
/// <summary>Water in the shape of an ellipse with half axes Rx and Rz. Kind: lake or pond.</summary>
public sealed record Lake(string Name, double X, double Z, double Rx, double Rz, string Kind = "lake");
/// <summary>Look: city, village, fields, new (building land) or works (industry). It decides how the ground between the houses is laid out.</summary>
public sealed record Ward(string Name, string District, Rect Bounds, string Look = "city");
/// <summary>Where taxis wait: the middle of the bay, beside the avenue along the ward.</summary>
public sealed record TaxiStand(string Name, double X, double Z);

/// <summary>The city as built. The server derives it from the cadastre, uses it for collision, and sends it to clients to draw.</summary>
public sealed class WorldMap
{
    public const double SpawnX = 60, SpawnZ = 103;
    private const double MaxZ = 1676;
    /// <summary>How far one can walk. It follows from the avenues, so it grows when more streets are opened.</summary>
    public Rect Limits { get; }
    /// <summary>Where the streets end in the south; behind it lies the beach.</summary>
    public const double TownZ = 1580;
    private const double Cell = 32;
    /// <summary>Half of a bridge deck: beside the avenue, and beside a street. Wide enough for the pavements people walk on.</summary>
    public const double AvenueDeck = 12.5, StreetDeck = 12;
    private const double RiverZ = 1040, RiverHalf = 28, StreamX = 880, StreamHalf = 4, Bank = 0.5, SeaZ = 1644, SeaHalf = 60, EastSeaPier = 612, WestSeaPier = 300, RiverPier = 520, LakePier = 1420, FootbridgeZ = 1340;
    private static readonly string[] BridgeNames = ["Cầu Tây Nova", "Cầu Bến Thuyền", "Cầu Rồng Nova", "Cầu Cảng Khô", "Cầu Đông Nova"];
    public IReadOnlyList<Ward> Wards { get; }
    public IReadOnlyList<Road> Roads { get; }
    public IReadOnlyList<Lot> Lots => lots;
    private readonly Lot[] lots;
    /// <summary>The plots as the city was founded, before anybody rebuilt anything. This is what the map endpoint sends.</summary>
    public IReadOnlyList<Lot> Founded { get; }
    private static readonly Lake LotusLake = new("Hồ Sen", 1480, -20, 140, 32), VillagePond = new("Ao Làng", 333, 1268, 17, 11, "pond");
    public IReadOnlyList<Lake> Lakes { get; }
    private readonly ConcurrentDictionary<(int, int), (Rect Shape, int Lot)[]> solids = [];
    // Newcomers' plots are empty until a house is built on them; every other building always stands.
    private readonly bool[] standing;
    private readonly Dictionary<Guid, int> indexes;

    private sealed record WardRow { public Guid Id { get; init; } public string Name { get; init; } = ""; public string District { get; init; } = ""; public string Look { get; init; } = "city"; public double X0 { get; init; } public double Z0 { get; init; } public double X1 { get; init; } public double Z1 { get; init; } }
    private sealed record StreetRow { public string Name { get; init; } = ""; public double X0 { get; init; } public double Z { get; init; } public double X1 { get; init; } public double Width { get; init; } public Guid WardId { get; init; } }
    private sealed record LotRow
    {
        public Guid Id { get; init; } public string ParcelCode { get; init; } = ""; public string Kind { get; init; } = ""; public string? PlaceName { get; init; } public string HouseNumber { get; init; } = ""; public string Street { get; init; } = "";
        public string ZoningCode { get; init; } = ""; public string FoundedAs { get; init; } = ""; public string? Setting { get; init; } public bool IsResident { get; init; } public Guid WardId { get; init; } public double X0 { get; init; } public double Z0 { get; init; } public double X1 { get; init; } public double Z1 { get; init; } public double StreetZ { get; init; }
    }

    public WorldMap(IReadOnlyList<Ward> wards, IReadOnlyList<Road> roads, IReadOnlyList<Lot> lots)
    {
        (Wards, Roads, this.lots, Founded) = (wards, roads, [.. lots], lots); var avenues = roads.Where(r => r.X0 == r.X1).ToArray(); Limits = new(avenues.Min(r => r.X0 - r.Width / 2) - 8, avenues.Min(r => r.Z0), avenues.Max(r => r.X0 + r.Width / 2) + 8, MaxZ);
        Lakes = [.. new[] { LotusLake, VillagePond }.Where(l => l.X < Limits.X1)]; seaPier = EastSeaPier < Limits.X1 - 20 ? EastSeaPier : WestSeaPier;
        standing = lots.Select(l => l.Building is not null && !l.Starter).ToArray(); indexes = lots.Select((l, i) => (l.ParcelId, i)).ToDictionary(p => p.ParcelId, p => p.i);
        for (var i = 0; i < lots.Count; i++) if (lots[i].Building is { } b) { Block(b.Footprint, i); foreach (var f in Fence(lots[i])) Block(f, i); }
        TaxiStands = [.. Bays()]; (Waters, Bridges) = Flow(); Sea = Waterway.Between("Biển Nova", true, Limits.X0 - 4, Limits.X1 + 4, SeaZ + SeaHalf, SeaHalf, 7, [.. new[] { 140, seaPier, StreamX, 1240, 1620, 2010 }.Where(x => x < Limits.X1)], 26); Piers = [.. Jetties()]; Stacks = [.. lots.Where(l => l.Kind == "yard").SelectMany(l => Yards.Fill(new(l.Bounds.X0, l.Bounds.Z0, l.Bounds.X1, l.Bounds.Z1), BuildingPlan.Seed(l.Code)))];
        Park = lots.FirstOrDefault(l => l.Kind == "park" && ParkGround.Fits(new(l.Bounds.X0, l.Bounds.Z0, l.Bounds.X1, l.Bounds.Z1)) && !Lakes.Any(w => w.X > l.Bounds.X0 && w.X < l.Bounds.X1 && w.Z > l.Bounds.Z0 && w.Z < l.Bounds.Z1)) is { } green ? new(green.Name ?? "Công viên", new(green.Bounds.X0, green.Bounds.Z0, green.Bounds.X1, green.Bounds.Z1), ParkGate(green)) : null;
        Shores = [.. Lakes.SelectMany(Shore).Concat(Wet()).SelectMany(Open)]; Rails = [.. Bridges.SelectMany(b => b.EastWest ? new[] { new Rect(b.Deck.X0, b.Deck.Z0 - 0.15, b.Deck.X1, b.Deck.Z0 + 0.15), new Rect(b.Deck.X0, b.Deck.Z1 - 0.15, b.Deck.X1, b.Deck.Z1 + 0.15) } : [new Rect(b.Deck.X0 - 0.15, b.Deck.Z0, b.Deck.X0 + 0.15, b.Deck.Z1), new Rect(b.Deck.X1 - 0.15, b.Deck.Z0, b.Deck.X1 + 0.15, b.Deck.Z1)])];
        Walls = [.. (Park?.Walls ?? []).Select(Of), .. PetrolGround.Walls().Select(Of), .. BusGround.Walls().Select(Of), .. Realm.Domain.Football.SportsGround.Walls().Select(Of), .. Realm.Domain.Racing.RacingGround.Walls().Select(Of), .. Realm.Domain.Farming.FarmGround.Walls().Select(Of), .. TaxiStands.SelectMany(Waiting), .. Piers.Select(p => Of(p.Stall)), .. Stacks.Select(s => new Rect(s.Ground.X0, s.Ground.Z0, s.Ground.X1, s.Ground.Z1))]; foreach (var r in Walls) Block(r, -1); foreach (var r in Shores) Block(r, AtWater); foreach (var r in Rails) Block(r, OnBridge);
    }
    private void Block(Rect r, int lot)
    {
        for (var x = (int)Math.Floor(r.X0 / Cell); x <= (int)Math.Floor(r.X1 / Cell); x++)
            for (var z = (int)Math.Floor(r.Z0 / Cell); z <= (int)Math.Floor(r.Z1 / Cell); z++)
                solids.AddOrUpdate((x, z), _ => [(r, lot)], (_, list) => [.. list, (r, lot)]);   // readers keep the list they have
    }
    /// <summary>A lake as strips of four metres, which is what keeps people out of the water.</summary>
    public static IEnumerable<Rect> Shore(Lake lake)
    {
        for (var z = -lake.Rz; z < lake.Rz; z += 4) { var half = lake.Rx * Math.Sqrt(Math.Max(0, 1 - Math.Pow((z + 2) / lake.Rz, 2))); yield return new(lake.X - half, lake.Z + z, lake.X + half, lake.Z + z + 4); }
    }
    /// <summary>The fence round the whole plot of a cottage: along the street with openings for the gate and the drive, then both sides and the back; last the row of vegetable beds, which nobody walks over. The same rule as fences in yard.ts, which draws it.</summary>
    public static IEnumerable<Rect> Fence(Lot lot)
    {
        if (lot.Building is not { Style: "cottage" } house) yield break; var (b, f) = (lot.Bounds, house.Footprint); double gate = (f.X0 + f.X1) / 2, drive = DriveX(lot), z = house.Facing > 0 ? b.Z1 - 0.51 : b.Z0 + 0.35;
        foreach (var (from, to) in new[] { (b.X0 + 0.35, gate - 0.95), (gate + 0.95, b.X1 - 0.35) })
        {
            var cut = drive > from && drive < to; if ((cut ? drive - DriveHalf : to) - from > 0.12) yield return new(from, z, cut ? drive - DriveHalf : to, z + 0.16); if (cut && to - (drive + DriveHalf) > 0.12) yield return new(drive + DriveHalf, z, to, z + 0.16);
        }
        double back = house.Facing > 0 ? b.Z0 + 0.19 : b.Z1 - 0.35, near = house.Facing > 0 ? back : b.Z0 + 0.35, far = house.Facing > 0 ? b.Z1 - 0.35 : back + 0.16;
        yield return new(b.X0 + 0.19, near, b.X0 + 0.35, far); yield return new(b.X1 - 0.35, near, b.X1 - 0.19, far); yield return new(b.X0 + 0.19, back, b.X1 - 0.19, back + 0.16);
        var beds = Beds(lot)!.Value; yield return new(beds.Middle - BedRow, beds.Z - BedDeep, beds.Middle + BedRow, beds.Z + BedDeep);
    }
    /// <summary>Metres between the middles of two vegetable beds, half the length of the row and half its depth.</summary>
    public const double BedStep = 2.4, BedRow = 6.95, BedDeep = 0.65;
    /// <summary>The middle of the row of vegetable beds along the back fence of a cottage. The same rule as bedsOf in yard.ts.</summary>
    public static (double Middle, double Z)? Beds(Lot lot)
    {
        if (lot.Building is not { Style: "cottage" } house) return null; var (b, f) = (lot.Bounds, house.Footprint); return (Math.Clamp((f.X0 + f.X1) / 2, b.X0 + BedRow + 0.85, b.X1 - BedRow - 0.85), house.Facing > 0 ? b.Z0 + 1.25 : b.Z1 - 1.25);
    }
    /// <summary>The bed somebody at this place stands in front of, counted along the x axis.</summary>
    public static int? BedAt(Lot lot, double x, double z)
    {
        if (Beds(lot) is not { } row) return null; var ahead = (z - row.Z) * (lot.Building!.Facing > 0 ? 1 : -1); return ahead is > 0.5 and < 2.1 && Math.Abs(x - row.Middle) <= BedRow + 0.3 ? Math.Clamp((int)Math.Floor((x - row.Middle) / BedStep + 3), 0, 5) : null;
    }
    private const double DriveHalf = 1.55;
    /// <summary>The middle of the free strip beside a cottage, where its car stands.</summary>
    public static double DriveX(Lot lot) { var f = lot.Building!.Footprint; double left = f.X0 - lot.Bounds.X0, right = lot.Bounds.X1 - f.X1; return right > left ? f.X1 + right / 2 : f.X0 - left / 2; }
    /// <summary>Something else now stands on the plot: a building site, a new building, or open grounds.</summary>
    public void Replace(int index, Lot lot)
    {
        foreach (var cell in solids.Keys) if (solids[cell].Any(s => s.Lot == index)) solids[cell] = [.. solids[cell].Where(s => s.Lot != index)];
        Volatile.Write(ref lots[index], lot); passages = null; if (Solid(lot) is { } f) Block(f, index); Volatile.Write(ref standing[index], Solid(lot) is not null);
    }
    /// <summary>Walls that come and go and belong to no plot of the city, such as the buildings of a farm. Those with the same key take the place of the ones before. key: 0 or more.</summary>
    public void Fill(int key, IEnumerable<Rect> walls)
    {
        var lot = -2 - key; lock (filling) { foreach (var cell in solids.Keys) if (solids[cell].Any(s => s.Lot == lot)) solids[cell] = [.. solids[cell].Where(s => s.Lot != lot)]; foreach (var r in walls) Block(r, lot); }
    }
    private readonly Lock filling = new();
    public const double SiteFence = 1.5;
    /// <summary>What nobody can walk through: the building, or the fence around the work.</summary>
    public static Rect? Solid(Lot lot) => lot.Site is { } s ? new(s.Plan.Footprint.X0 - SiteFence, s.Plan.Footprint.Z0 - SiteFence, s.Plan.Footprint.X1 + SiteFence, s.Plan.Footprint.Z1 + SiteFence) : lot.Building?.Footprint;
    /// <summary>1 when the street runs along the high-Z side of the plot, otherwise -1; and how wide that street is.</summary>
    public (int Facing, double Width) Street(Lot lot) { var road = Roads.First(r => r.Name == lot.Street); return (road.Z0 > lot.Bounds.Z0 ? 1 : -1, road.Width); }
    private volatile Passage[]? passages;
    /// <summary>Lanes that were opened between two streets. Both halves must be finished.</summary>
    public IReadOnlyList<Passage> Passages(IReadOnlyList<Lot>? of = null)
    {
        if (of is null && passages is { } known) return known; var halves = (of ?? Lots).Where(l => l.Grounds is { Style: "lane" }).ToArray(); double Row(Lot l) => Roads.First(r => r.Name == l.Street).Z0;
        Passage[] found = [.. from a in halves from b in halves let f = a.Grounds!.Footprint let g = b.Grounds!.Footprint where f.X0 == g.X0 && f.Z1 == g.Z0 select new Passage((f.X0 + f.X1) / 2, Row(a), Row(b))]; if (of is null) passages = found; return found;
    }
    public IReadOnlyList<TaxiStand> TaxiStands { get; }
    /// <summary>The river first, then the stream that runs into it.</summary>
    public IReadOnlyList<Waterway> Waters { get; }
    public IReadOnlyList<Bridge> Bridges { get; }
    public IReadOnlyList<Stack> Stacks { get; }
    /// <summary>The river south of the old city and the stream through the rice fields, with a bridge wherever a road crosses.</summary>
    private (Waterway[], Bridge[]) Flow()
    {
        double[] avenues = [.. Roads.Where(r => r.X0 == r.X1).Select(r => r.X0).Order()]; var streets = Roads.Where(r => r.Z0 == r.Z1 && r.Z0 > RiverZ && r.X0 < StreamX && r.X1 > StreamX).OrderBy(r => r.Z0).ToArray();
        var river = Waterway.Between("Sông Nova", true, Limits.X0 - 4, Limits.X1 + 4, RiverZ, RiverHalf, 10, avenues, 24); var stream = Waterway.Between("Suối Trong", false, RiverZ, TownZ + 4, StreamX, StreamHalf, 13, [RiverZ + 30, .. streets.Select(r => r.Z0)], 18);
        return (StreamX < Limits.X1 ? [river, stream] : [river], [.. avenues.Select((x, i) => new Bridge(i < BridgeNames.Length ? BridgeNames[i] : $"Cầu số {i + 1}", new(x - AvenueDeck, RiverZ - RiverHalf, x + AvenueDeck, RiverZ + RiverHalf), false, i == 2)), .. streets.Select(r => new Bridge($"Cầu {r.Name}", new(StreamX - StreamHalf, r.Z0 - StreetDeck, StreamX + StreamHalf, r.Z0 + StreetDeck), true, false))]);
    }
    private readonly double seaPier;
    /// <summary>The open sea south of the beach; its northern bank is the shore line.</summary>
    public Waterway Sea { get; }
    /// <summary>Places made for fishing: one at every kind of water.</summary>
    public IReadOnlyList<Pier> Piers { get; }
    private IEnumerable<Pier> Jetties()
    {
        var river = Waters[0]; double at; double Edge(Lake l, double x) => l.Z - l.Rz * Math.Sqrt(1 - Math.Pow((x - l.X) / l.Rx, 2));
        if (Lakes.Contains(VillagePond)) { at = Edge(VillagePond, 338); yield return new("Cầu ao Đình Làng", "pond", [new(336.6, at - 2.2, 339.4, at + 5.4)], false, 343.6, at - 8.6, Math.PI); }
        if (Lakes.Contains(LotusLake)) { at = Edge(LotusLake, LakePier); yield return new("Bến câu Hồ Sen", "lake", [new(LakePier - 1.5, at - 2.4, LakePier + 1.5, at + 11), new(LakePier - 4.5, at + 11, LakePier + 4.5, at + 15.5)], false, LakePier + 7, at - 9.6, Math.PI); }
        at = river.Middle(RiverPier) - river.Half; yield return new("Bến câu Sông Nova", "river", [new(RiverPier - 1.6, at - 2, RiverPier + 1.6, at + 9), new(RiverPier - 6, at + 9, RiverPier + 6, at + 13)], false, RiverPier + 6, at - 4.6, Math.PI);
        if (Waters.Count > 1) { at = Waters[1].Middle(FootbridgeZ); yield return new("Cầu gỗ Suối Trong", "stream", [new(at - 6.4, FootbridgeZ - 1.5, at + 6.4, FootbridgeZ + 1.5)], false, at + 12, FootbridgeZ - 5, -Math.PI / 2); }
        at = Sea.Middle(seaPier) - Sea.Half; yield return new("Bến câu Biển Nova", "sea", [new(seaPier - 1.7, at - 3, seaPier + 1.7, at + 18), new(seaPier - 7, at + 18, seaPier + 7, at + 23), new(seaPier + 7, at + 19.4, seaPier + 13.4, at + 21.8)], true, seaPier + 8, at - 14, Math.PI);
    }
    private static Rect Of(Patch p) => new(p.X0, p.Z0, p.X1, p.Z1);
    private IEnumerable<Rect> Open(Rect wall) => Pier.Carve(new(wall.X0, wall.Z0, wall.X1, wall.Z1), Piers.SelectMany(p => p.Decks)).Select(Of);
    private static bool Holds(Patch p, double x, double z, double spare) => x > p.X0 - spare && x < p.X1 + spare && z > p.Z0 - spare && z < p.Z1 + spare;
    /// <summary>The kind of water at a place, or null on land and on planks. spare: how far from every edge.</summary>
    public string? WaterAt(double x, double z, double spare = 0)
    {
        if (Piers.Any(p => p.Decks.Any(d => Holds(d, x, z, spare))) || Bridges.Any(b => Holds(b.Deck, x, z, spare))) return null;
        foreach (var l in Lakes) if (Math.Pow((x - l.X) / (l.Rx - spare), 2) + Math.Pow((z - l.Z) / (l.Rz - spare), 2) < 1) return l.Kind;
        if (z > Sea.Middle(x) - Sea.Half + spare) return "sea"; if (Math.Abs(z - Waters[0].Middle(x)) < Waters[0].Half - spare) return "river";
        return Waters.Count > 1 && z > RiverZ && z < SeaZ && Math.Abs(x - Waters[1].Middle(z)) < Waters[1].Half - spare ? "stream" : null;
    }
    /// <summary>Metres of ground a line may pass before it reaches the water.</summary>
    private const double OverLand = 4.5;
    /// <summary>Where a float comes down that is thrown in this direction, as far as reach allows; if there is no water that way, in the nearest direction where there is.</summary>
    public (double X, double Z, double Yaw, string Kind)? CastAt(double x, double z, double yaw, double reach)
    {
        for (var k = 0; k < 24; k++)
        {
            var turn = yaw + (k % 2 == 0 ? 1 : -1) * ((k + 1) / 2) * Math.PI / 12; double sin = Math.Sin(turn), cos = Math.Cos(turn); var first = 0.0; while (first < OverLand + 0.1 && WaterAt(x + sin * first, z + cos * first) is null) first += 0.4;
            if (first > OverLand) continue; for (var d = reach; d >= Math.Max(1.6, first + 0.4); d -= 0.4) if (WaterAt(x + sin * d, z + cos * d, 0.5) is { } kind) return (x + sin * d, z + cos * d, turn, kind);
        }
        return null;
    }
    private IEnumerable<Rect> Wet() => Waters.SelectMany((w, i) => w.Strips(i == 0 ? Limits.X0 - 4 : RiverZ + RiverHalf, i == 0 ? Limits.X1 + 4 : SeaZ + 12, Bridges.Where(b => b.EastWest != w.EastWest).Select(b => w.EastWest ? (b.Deck.X0, b.Deck.X1) : (b.Deck.Z0, b.Deck.Z1)), Bank)).Concat(Sea.Strips(Limits.X0 - 4, Limits.X1 + 4, [], Bank)).Select(Of);
    /// <summary>The city park with its courts, playground and pond, where the city has room for one.</summary>
    public ParkGround? Park { get; }
    /// <summary>Marks of the edges of all water, which stop wheels and people of the city but not a player who wants to swim, and of the railings of bridges, which only matter to a swimmer.</summary>
    private const int AtWater = int.MinValue, OnBridge = int.MinValue + 1;
    public IReadOnlyList<Rect> Shores { get; }
    public IReadOnlyList<Rect> Rails { get; }
    /// <summary>How fast somebody swims, as a share of walking.</summary>
    public const double SwimPace = 0.55;
    /// <summary>Whether the water at this place is too deep to stand in. The same rule as Shallows.deep in swim.ts.</summary>
    public bool Deep(double x, double z) => WaterAt(x, z, 0.4) is { } kind && (kind != "sea" || WaterAt(x, z, 7) is not null);
    /// <summary>Things that stand in the way and are no building: the client blocks the same.</summary>
    public IReadOnlyList<Rect> Walls { get; }
    /// <summary>One stand for each ward, on the wide pavement of the avenue at its western side, as far from the crossings as the ward allows.</summary>
    private IEnumerable<TaxiStand> Bays()
    {
        const double fromKerb = 7;
        foreach (var w in Wards)
        {
            if (Roads.Where(r => r.X0 == r.X1 && r.X0 < w.Bounds.X0).MaxBy(r => r.X0) is not { } avenue) continue; var middle = (w.Bounds.Z0 + w.Bounds.Z1) / 2;
            double[] rows = [.. Roads.Where(r => r.Z0 == r.Z1 && r.X0 < w.Bounds.X0 + 1 && r.X1 > w.Bounds.X0 + 1).Select(r => r.Z0).Distinct().Order()]; if (rows.Length < 2) continue;
            yield return new($"Trạm taxi {w.Name}", avenue.X0 + avenue.Width / 2 + fromKerb, rows.Zip(rows.Skip(1), (a, b) => (a + b) / 2).MinBy(z => Math.Abs(z - middle)));
        }
    }
    /// <summary>The two cars that wait at a stand. Drawn by taxis.ts.</summary>
    public static IEnumerable<Rect> Waiting(TaxiStand s) => new[] { -3.1, 3.1 }.Select(d => new Rect(s.X - 0.95, s.Z + d - 2.3, s.X + 0.95, s.Z + d + 2.3));
    public int IndexOf(Guid parcelId) => Find(parcelId) ?? throw Common.AppException.NotFound("Parcel");
    /// <summary>Null when the plot lies on a street that is closed.</summary>
    public int? Find(Guid parcelId) => indexes.TryGetValue(parcelId, out var i) ? i : null;
    public bool Inside(double x, double z) => x >= Limits.X0 && x <= Limits.X1 && z >= Limits.Z0 && z <= Limits.Z1 || Realm.Domain.Racing.RacingGround.Holds(x, z) || Realm.Domain.Farming.FarmGround.Holds(x, z);
    /// <summary>The wards in the order of Wards, as the database knows them.</summary>
    public IReadOnlyList<Guid> WardIds { get; private init; } = [];
    public bool Stands(int lot) => Volatile.Read(ref standing[lot]);
    public void SetZone(int lot, string zone) => Volatile.Write(ref lots[lot], lots[lot] with { Zone = zone });
    /// <summary>A house of this level now stands on the plot. It grows to the back, so the gate, the fence and the drive stay where they are.</summary>
    public void Raise(int lot, int level)
    {
        var house = lots[lot].Building!; var f = house.Footprint; var depth = CottageDepth + HomePlan.Back(level);
        if (f.Depth < depth - 0.01) { f = house.Facing > 0 ? f with { Z0 = f.Z1 - depth } : f with { Z1 = f.Z0 + depth }; Block(f, lot); }
        Volatile.Write(ref lots[lot], lots[lot] with { Building = house with { Footprint = f, Floors = HomePlan.Floors(level) } }); Volatile.Write(ref standing[lot], true);
    }
    internal const double CottageDepth = 8;

    /// <summary>With fewer free plots than this for newcomers, another housing street is opened when the server starts.</summary>
    private const int FewPlots = 12;
    public static async Task<WorldMap> LoadAsync(NpgsqlDataSource source)
    {
        await using var db = await source.OpenConnectionAsync(); await db.ExecuteScalarAsync<int>("SELECT open_more_homes(@FewPlots)", new { FewPlots });
        var wards = (await db.QueryAsync<WardRow>("SELECT w.id, w.name, d.name AS district, w.look, (w.bounds[1])[0] AS x0, (w.bounds[1])[1] AS z0, (w.bounds[0])[0] AS x1, (w.bounds[0])[1] AS z1 FROM wards w JOIN districts d ON d.id = w.district_id WHERE EXISTS (SELECT 1 FROM streets s WHERE s.ward_id = w.id AND s.is_open) ORDER BY w.code")).ToList();
        var streets = (await db.QueryAsync<StreetRow>("SELECT name, (centerline[0])[0] AS x0, (centerline[0])[1] AS z, (centerline[1])[0] AS x1, width_m::float8 AS width, ward_id FROM streets WHERE is_open ORDER BY code")).ToList(); var part = (await db.QueryAsync<Guid>("SELECT DISTINCT ward_id FROM streets WHERE NOT is_open")).ToHashSet();
        var rows = (await db.QueryAsync<LotRow>("""
            SELECT p.id, p.parcel_code, l.kind, l.place_name, l.house_number, s.name AS street, p.zoning_code, p.founded_as, sp.setting, coalesce(sp.is_resident, false) AS is_resident, s.ward_id, (s.centerline[0])[1] AS street_z,
              (p.bounds[1])[0] AS x0, (p.bounds[1])[1] AS z0, (p.bounds[0])[0] AS x1, (p.bounds[0])[1] AS z1
            FROM land_parcels p JOIN locations l ON l.id = p.location_id JOIN streets s ON s.id = l.street_id LEFT JOIN starter_plots sp ON sp.parcel_id = p.id WHERE s.is_open ORDER BY p.parcel_code
            """)).ToList();
        var order = wards.Select((w, i) => (w.Id, i)).ToDictionary(p => p.Id, p => p.i);
        // Addressed streets run east-west and continue through the gaps; unnamed connectors fill the north-south gaps, beside every open ward.
        var north = Math.Min(rows.Min(r => r.Z0) - 12, streets.Min(s => s.Z) - 55);
        var roads = streets.Select(s => new Road(s.Name, s.X0 - 40, s.Z, s.X1 + 40, s.Z, s.Width))
            .Concat(wards.SelectMany(w => new[] { w.X0 - 20, w.X1 + 20 }).Distinct().Order().Select(x => new Road("Trục Bắc - Nam", x, north, x, TownZ, 16))).ToList();
        // A ward of which some streets are closed reaches as far as the plots on the others.
        Rect Reach(WardRow w) => !part.Contains(w.Id) ? new(w.X0, w.Z0, w.X1, w.Z1) : rows.Where(r => r.WardId == w.Id).ToArray() is var own ? new(w.X0, Math.Max(w.Z0, own.Min(r => r.Z0) - 8), w.X1, Math.Min(w.Z1, own.Max(r => r.Z1) + 8)) : default;
        var lots = rows.Select(r =>
        {
            var bounds = new Rect(r.X0, r.Z0, r.X1, r.Z1);
            return new Lot(r.Id, r.ParcelCode, r.Kind, r.PlaceName, r.HouseNumber, r.Street, r.ZoningCode, bounds, order[r.WardId], BuildingPlan.For(r.ParcelCode, r.Kind, r.FoundedAs, bounds, r.StreetZ < r.Z0), r.Setting, r.Setting is not null && !r.IsResident);
        }).ToList();
        var map = new WorldMap(wards.Select(w => new Ward(w.Name, w.District, Reach(w), w.Look)).ToList(), roads, lots) { WardIds = [.. wards.Select(w => w.Id)] }; await City.Developments.ApplyAsync(db, map); return map;
    }

    /// <summary>Where the path from the street reaches a park: in the middle, or through the gap between the houses in front of it. The same rule as parkGate in streets.ts.</summary>
    public double ParkGate(Lot park)
    {
        var b = park.Bounds; double middle = (b.X0 + b.X1) / 2, street = Roads.First(r => r.Name == park.Street).Z0, z0 = Math.Min(street, b.Z0), z1 = Math.Max(street, b.Z0);
        var front = Lots.Where(l => l != park && l.Bounds.Z1 > z0 && l.Bounds.Z0 < z1 && l.Bounds.X1 > b.X0 && l.Bounds.X0 < b.X1).Select(l => l.Bounds).ToArray(); bool Free(double x) => front.All(r => x < r.X0 - 0.9 || x > r.X1 + 0.9);
        for (var k = 0; k < b.Width; k++) foreach (var s in new[] { 0.5, -0.5 }) if (Free(middle + s * k)) return middle + s * k; return middle;
    }

    /// <summary>Slides a body of the given radius out of buildings and keeps it inside the city.</summary>
    public (double X, double Z) Resolve(double x, double z, double radius = 0.35, bool swims = false)
    {
        // West of the city lie Racing World and, beside the village, the farms; their fences keep people in, and let them through at the gates.
        var west = z > Realm.Domain.Farming.FarmGround.Bounds.Z0 - 2 ? Realm.Domain.Farming.FarmGround.Bounds : Realm.Domain.Racing.RacingGround.Bounds; if (x < Limits.X0 && z > west.Z0 - 2 && z < west.Z1 + 2) { x = Math.Max(x, west.X0); z = Math.Clamp(z, west.Z0, west.Z1); } else { x = Math.Clamp(x, Limits.X0, Limits.X1); z = Math.Clamp(z, Limits.Z0, Limits.Z1); }
        for (var dx = -1; dx <= 1; dx++) for (var dz = -1; dz <= 1; dz++)
        {
            if (!solids.TryGetValue(((int)Math.Floor(x / Cell) + dx, (int)Math.Floor(z / Cell) + dz), out var list)) continue;
            foreach (var (r, lot) in list)
            {
                if (lot >= 0 && !Stands(lot) || lot == (swims ? AtWater : OnBridge)) continue;
                double left = x - (r.X0 - radius), right = r.X1 + radius - x, top = z - (r.Z0 - radius), bottom = r.Z1 + radius - z;
                if (left <= 0 || right <= 0 || top <= 0 || bottom <= 0) continue;
                var least = Math.Min(Math.Min(left, right), Math.Min(top, bottom));
                if (least == left) x -= left; else if (least == right) x += right; else if (least == top) z -= top; else z += bottom;
            }
        }
        return (x, z);
    }
}

public static class BuildingPlan
{
    public static int Seed(string code) => (int)(code.Aggregate(2166136261u, (h, c) => (h ^ c) * 16777619u) & 0x7fffffff);

    /// <param name="northOfStreet">True when the street lies on the low-Z side of the lot.</param>
    public static Building? For(string code, string kind, string zone, Rect lot, bool northOfStreet)
    {
        var seed = Seed(code);
        int Pick(int min, int max, int salt) => min + (int)((uint)(seed * 31 + salt * 7919) % (uint)(max - min + 1));
        var (style, floors, width, depth, setback) = kind switch
        {
            "park" or "parking" or "farm" or "plot" or "yard" => ("", 0, 0d, 0d, 0d),
            "city_hall" or "court" => ("civic", 4, 0.82, 0.6, 9),
            "hospital" => ("hospital", 7, 0.84, 0.6, 9),
            "police" or "fire_station" or "land_registry" or "post_office" or "bus_station" => ("civic", 3, 0.8, 0.55, 8),
            "garage" => ("industrial", 1, 0.8, 0.42, 14), "pet_center" => ("shophouse", 2, 0.72, 0.5, 6),
            "cafe" or "shop" => ("shophouse", 2, 0.72, 0.6, 5), "bar" => ("casino", 4, 0.84, 0.62, 7), "bank" => ("tower", 12, 0.7, 0.55, 7), "hotel" => ("hotel", 10, 0.74, 0.5, 8), "casino" => ("casino", 3, 0.84, 0.55, 9), "mall" => ("mall", 4, 0.9, 0.72, 6), "school" => ("school", 4, 0.86, 0.45, 12),
            "utility" => ("industrial", 2, 0.8, 0.55, 8), "military" => ("civic", 3, 0.75, 0.5, 14),
            _ => zone switch
            {
                "C1" => Pick(0, 2, 1) == 0 ? ("shophouse", Pick(4, 6, 2), 0.86, 0.6, 3.5) : ("tower", Pick(8, 22, 2), 0.72, 0.56, 5),
                "R1" => ("house", Pick(2, 4, 2), 0.42, 0.42, 6), "R2" => ("apartment", Pick(9, 18, 2), 0.76, 0.42, 7),
                "I1" => ("industrial", Pick(1, 2, 2), 0.82, 0.64, 7), _ => ("house", 1, 0.32, 0.2, 7)
            }
        };
        if (kind == "home")
        {
            // A small house near one side boundary, which leaves room to build on the other side and at the back.
            const double wide = 9, deep = WorldMap.CottageDepth, front = 5.5, margin = 1.6; var x0 = Pick(0, 1, 3) == 0 ? lot.X0 + margin : lot.X1 - margin - wide; var z0 = northOfStreet ? lot.Z0 + front : lot.Z1 - front - deep;
            return new("cottage", new(x0, z0, x0 + wide, z0 + deep), 1, seed, northOfStreet ? -1 : 1);
        }
        if (floors == 0) return null;
        double w = Math.Round(lot.Width * width), d = Math.Round(lot.Depth * depth), x = lot.X0 + (lot.Width - w) / 2;
        var z = northOfStreet ? lot.Z0 + setback : lot.Z1 - setback - d;
        return new(style, new(x, z, x + w, z + d), floors, seed, northOfStreet ? -1 : 1);
    }
}
