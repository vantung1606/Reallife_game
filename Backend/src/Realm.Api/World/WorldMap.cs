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
/// <summary>Water in the shape of an ellipse with half axes Rx and Rz.</summary>
public sealed record Lake(string Name, double X, double Z, double Rx, double Rz);
/// <summary>Look: city, village, fields, new (building land) or works (industry). It decides how the ground between the houses is laid out.</summary>
public sealed record Ward(string Name, string District, Rect Bounds, string Look = "city");
/// <summary>Where taxis wait: the middle of the bay, beside the avenue along the ward.</summary>
public sealed record TaxiStand(string Name, double X, double Z);

/// <summary>The city as built. The server derives it from the cadastre, uses it for collision, and sends it to clients to draw.</summary>
public sealed class WorldMap
{
    public const double MinX = -36, MinZ = -400, MaxX = 2396, MaxZ = 1580, SpawnX = 60, SpawnZ = 103;
    private const double Cell = 32;
    /// <summary>Half of a bridge deck: beside the avenue, and beside a street. Wide enough for the pavements people walk on.</summary>
    public const double AvenueDeck = 12.5, StreetDeck = 12;
    private const double RiverZ = 1040, RiverHalf = 28, StreamX = 880, StreamHalf = 4, Bank = 0.5;
    private static readonly string[] BridgeNames = ["Cầu Tây Nova", "Cầu Bến Thuyền", "Cầu Rồng Nova", "Cầu Cảng Khô", "Cầu Đông Nova"];
    public IReadOnlyList<Ward> Wards { get; }
    public IReadOnlyList<Road> Roads { get; }
    public IReadOnlyList<Lot> Lots => lots;
    private readonly Lot[] lots;
    /// <summary>The plots as the city was founded, before anybody rebuilt anything. This is what the map endpoint sends.</summary>
    public IReadOnlyList<Lot> Founded { get; }
    public IReadOnlyList<Lake> Lakes { get; } = [new("Hồ Sen", 1480, -20, 140, 32)];
    private readonly ConcurrentDictionary<(int, int), (Rect Shape, int Lot)[]> solids = [];
    // Newcomers' plots are empty until a house is built on them; every other building always stands.
    private readonly bool[] standing;
    private readonly Dictionary<Guid, int> indexes;

    private sealed record WardRow { public Guid Id { get; init; } public string Name { get; init; } = ""; public string District { get; init; } = ""; public string Look { get; init; } = "city"; public double X0 { get; init; } public double Z0 { get; init; } public double X1 { get; init; } public double Z1 { get; init; } }
    private sealed record StreetRow { public string Name { get; init; } = ""; public double X0 { get; init; } public double Z { get; init; } public double X1 { get; init; } public double Width { get; init; } }
    private sealed record LotRow
    {
        public Guid Id { get; init; } public string ParcelCode { get; init; } = ""; public string Kind { get; init; } = ""; public string? PlaceName { get; init; } public string HouseNumber { get; init; } = ""; public string Street { get; init; } = "";
        public string ZoningCode { get; init; } = ""; public string FoundedAs { get; init; } = ""; public string? Setting { get; init; } public bool IsResident { get; init; } public Guid WardId { get; init; } public double X0 { get; init; } public double Z0 { get; init; } public double X1 { get; init; } public double Z1 { get; init; } public double StreetZ { get; init; }
    }

    public WorldMap(IReadOnlyList<Ward> wards, IReadOnlyList<Road> roads, IReadOnlyList<Lot> lots)
    {
        (Wards, Roads, this.lots, Founded) = (wards, roads, [.. lots], lots);
        standing = lots.Select(l => l.Building is not null && !l.Starter).ToArray(); indexes = lots.Select((l, i) => (l.ParcelId, i)).ToDictionary(p => p.ParcelId, p => p.i);
        for (var i = 0; i < lots.Count; i++) if (lots[i].Building is { } b) { Block(b.Footprint, i); foreach (var f in Fence(lots[i])) Block(f, i); }
        foreach (var lake in Lakes) foreach (var r in Shore(lake)) Block(r, -1);
        TaxiStands = [.. Bays()]; (Waters, Bridges) = Flow(); Stacks = [.. lots.Where(l => l.Kind == "yard").SelectMany(l => Yards.Fill(new(l.Bounds.X0, l.Bounds.Z0, l.Bounds.X1, l.Bounds.Z1), BuildingPlan.Seed(l.Code)))];
        Walls = [.. TaxiStands.SelectMany(Waiting), .. Wet(), .. Stacks.Select(s => new Rect(s.Ground.X0, s.Ground.Z0, s.Ground.X1, s.Ground.Z1))]; foreach (var r in Walls) Block(r, -1);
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
    /// <summary>The fence along the street side of a cottage's plot, with openings for the gate and the drive. The same rule as fences in cottage.ts, which draws it.</summary>
    public static IEnumerable<Rect> Fence(Lot lot)
    {
        if (lot.Building is not { Style: "cottage" } house) yield break; var (b, f) = (lot.Bounds, house.Footprint); double gate = (f.X0 + f.X1) / 2, drive = DriveX(lot), z = house.Facing > 0 ? b.Z1 - 0.51 : b.Z0 + 0.35;
        foreach (var (from, to) in new[] { (b.X0 + 0.35, gate - 0.95), (gate + 0.95, b.X1 - 0.35) })
        {
            var cut = drive > from && drive < to; if ((cut ? drive - DriveHalf : to) - from > 0.12) yield return new(from, z, cut ? drive - DriveHalf : to, z + 0.16); if (cut && to - (drive + DriveHalf) > 0.12) yield return new(drive + DriveHalf, z, to, z + 0.16);
        }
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
        var river = Waterway.Between("Sông Nova", true, MinX - 4, MaxX + 4, RiverZ, RiverHalf, 10, avenues, 24); var stream = Waterway.Between("Suối Trong", false, RiverZ, MaxZ + 4, StreamX, StreamHalf, 13, [RiverZ + 30, .. streets.Select(r => r.Z0)], 18);
        return ([river, stream], [.. avenues.Select((x, i) => new Bridge(i < BridgeNames.Length ? BridgeNames[i] : $"Cầu số {i + 1}", new(x - AvenueDeck, RiverZ - RiverHalf, x + AvenueDeck, RiverZ + RiverHalf), false, i == 2)), .. streets.Select(r => new Bridge($"Cầu {r.Name}", new(StreamX - StreamHalf, r.Z0 - StreetDeck, StreamX + StreamHalf, r.Z0 + StreetDeck), true, false))]);
    }
    private IEnumerable<Rect> Wet() => Waters.SelectMany((w, i) => w.Strips(i == 0 ? MinX - 4 : RiverZ + RiverHalf, (i == 0 ? MaxX : MaxZ) + 4, Bridges.Where(b => b.EastWest != w.EastWest).Select(b => w.EastWest ? (b.Deck.X0, b.Deck.X1) : (b.Deck.Z0, b.Deck.Z1)), Bank)).Select(p => new Rect(p.X0, p.Z0, p.X1, p.Z1));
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
    public int IndexOf(Guid parcelId) => indexes[parcelId];
    public bool Stands(int lot) => Volatile.Read(ref standing[lot]);
    /// <summary>A house of this level now stands on the plot. It grows to the back, so the gate, the fence and the drive stay where they are.</summary>
    public void Raise(int lot, int level)
    {
        var house = lots[lot].Building!; var f = house.Footprint; var depth = CottageDepth + HomePlan.Back(level);
        if (f.Depth < depth - 0.01) { f = house.Facing > 0 ? f with { Z0 = f.Z1 - depth } : f with { Z1 = f.Z0 + depth }; Block(f, lot); }
        Volatile.Write(ref lots[lot], lots[lot] with { Building = house with { Footprint = f, Floors = HomePlan.Floors(level) } }); Volatile.Write(ref standing[lot], true);
    }
    internal const double CottageDepth = 8;

    public static async Task<WorldMap> LoadAsync(NpgsqlDataSource source)
    {
        await using var db = await source.OpenConnectionAsync();
        var wards = (await db.QueryAsync<WardRow>("SELECT w.id, w.name, d.name AS district, w.look, (w.bounds[1])[0] AS x0, (w.bounds[1])[1] AS z0, (w.bounds[0])[0] AS x1, (w.bounds[0])[1] AS z1 FROM wards w JOIN districts d ON d.id = w.district_id ORDER BY w.code")).ToList();
        var streets = await db.QueryAsync<StreetRow>("SELECT name, (centerline[0])[0] AS x0, (centerline[0])[1] AS z, (centerline[1])[0] AS x1, width_m::float8 AS width FROM streets ORDER BY code");
        var rows = await db.QueryAsync<LotRow>("""
            SELECT p.id, p.parcel_code, l.kind, l.place_name, l.house_number, s.name AS street, p.zoning_code, p.founded_as, sp.setting, coalesce(sp.is_resident, false) AS is_resident, s.ward_id, (s.centerline[0])[1] AS street_z,
              (p.bounds[1])[0] AS x0, (p.bounds[1])[1] AS z0, (p.bounds[0])[0] AS x1, (p.bounds[0])[1] AS z1
            FROM land_parcels p JOIN locations l ON l.id = p.location_id JOIN streets s ON s.id = l.street_id LEFT JOIN starter_plots sp ON sp.parcel_id = p.id ORDER BY p.parcel_code
            """);
        var order = wards.Select((w, i) => (w.Id, i)).ToDictionary(p => p.Id, p => p.i);
        // Addressed streets run east-west and continue through the gaps; unnamed connectors fill the north-south gaps.
        var roads = streets.Select(s => new Road(s.Name, s.X0 - 40, s.Z, s.X1 + 40, s.Z, s.Width))
            .Concat(new[] { -20d, 580, 1180, 1780, 2380 }.Select(x => new Road("Trục Bắc - Nam", x, MinZ, x, MaxZ, 16))).ToList();
        var lots = rows.Select(r =>
        {
            var bounds = new Rect(r.X0, r.Z0, r.X1, r.Z1);
            return new Lot(r.Id, r.ParcelCode, r.Kind, r.PlaceName, r.HouseNumber, r.Street, r.ZoningCode, bounds, order[r.WardId], BuildingPlan.For(r.ParcelCode, r.Kind, r.FoundedAs, bounds, r.StreetZ < r.Z0), r.Setting, r.Setting is not null && !r.IsResident);
        }).ToList();
        var map = new WorldMap(wards.Select(w => new Ward(w.Name, w.District, new(w.X0, w.Z0, w.X1, w.Z1), w.Look)).ToList(), roads, lots); await City.Developments.ApplyAsync(db, map); return map;
    }

    /// <summary>Where the path from the street reaches a park: in the middle, or through the gap between the houses in front of it. The same rule as parkGate in streets.ts.</summary>
    public double ParkGate(Lot park)
    {
        var b = park.Bounds; double middle = (b.X0 + b.X1) / 2, street = Roads.First(r => r.Name == park.Street).Z0, z0 = Math.Min(street, b.Z0), z1 = Math.Max(street, b.Z0);
        var front = Lots.Where(l => l != park && l.Bounds.Z1 > z0 && l.Bounds.Z0 < z1 && l.Bounds.X1 > b.X0 && l.Bounds.X0 < b.X1).Select(l => l.Bounds).ToArray(); bool Free(double x) => front.All(r => x < r.X0 - 0.9 || x > r.X1 + 0.9);
        for (var k = 0; k < b.Width; k++) foreach (var s in new[] { 0.5, -0.5 }) if (Free(middle + s * k)) return middle + s * k; return middle;
    }

    /// <summary>Slides a body of the given radius out of buildings and keeps it inside the city.</summary>
    public (double X, double Z) Resolve(double x, double z, double radius = 0.35)
    {
        x = Math.Clamp(x, MinX, MaxX); z = Math.Clamp(z, MinZ, MaxZ);
        for (var dx = -1; dx <= 1; dx++) for (var dz = -1; dz <= 1; dz++)
        {
            if (!solids.TryGetValue(((int)Math.Floor(x / Cell) + dx, (int)Math.Floor(z / Cell) + dz), out var list)) continue;
            foreach (var (r, lot) in list)
            {
                if (lot >= 0 && !Stands(lot)) continue;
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
            "cafe" or "shop" => ("shophouse", 2, 0.72, 0.6, 5), "bank" => ("tower", 12, 0.7, 0.55, 7), "mall" => ("mall", 4, 0.9, 0.72, 6), "school" => ("school", 4, 0.86, 0.45, 12),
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
