namespace Realm.Domain;

/// <summary>The petrol station on Đại lộ Nova: a roof over two islands with two pumps each, a shop behind it, air for the tyres and a few places to park. The browser gets all of it from the server.</summary>
public static class PetrolGround
{
    public const string Name = "Trạm xăng Nova";
    public static readonly Patch Bounds = new(480, 50, 554, 91.4), Shop = new(503, 52.5, 531, 60.5), Roof = new(500, 67, 534, 85), Planter = new(496, 88, 538, 90);
    /// <summary>The middles of the ways in and out, half their width, and the kerb they lead to.</summary>
    public static readonly double[] Drives = [488.5, 545.5]; public const double DriveHalf = 4, Kerb = 103, IslandLong = 2.6, IslandDeep = 0.6;
    public static readonly IReadOnlyList<(double X, double Z)> Pumps = [(509, 72), (525, 72), (509, 80), (525, 80)];
    public static readonly IReadOnlyList<ParkThing> Things = [new("totem", 499, 86.4, 0, 2.2, 0.5), new("air", 546, 54.4, 0, 0.7, 0.6), new("bin", 501.4, 61.4, 0, 0.5, 0.5), new("machine", 529, 61, 0, 1, 0.7)];
    /// <summary>Where cars may be left: the middle of each place.</summary>
    public static readonly IReadOnlyList<double> Parking = [535.5, 538.7, 541.9]; public const double ParkingZ = 55.6;
    public static readonly IReadOnlyList<ParkStation> Stations = [new("petrol", 513, 61.5, Math.PI, "Hỏi giá xăng"), new("snack", 521, 61.5, Math.PI, "Mua bánh mì và nước, 3 RC")];

    /// <summary>Cents for a litre; for the can that comes to a car that has run dry, and how much of the tank is in it; for a snack.</summary>
    public const long PerLitre = 50, Can = 800, Snack = 300; public const double CanFills = 20;
    /// <summary>Percent of the tank that flow in every second, below which the lamp lights, and metres per second a dry car still makes.</summary>
    public const double Flow = 14, Low = 15, Limp = 4;
    public static long Cost(double percent, CarModel m) => (long)Math.Ceiling(Math.Max(0, percent) / 100 * m.Tank * PerLitre);

    /// <summary>Whether a car stands beside a pump, near enough for the hose.</summary>
    public static bool AtPump(double x, double z) => Pumps.Any(p => Math.Abs(p.X - x) < 3.4 && Math.Abs(p.Z - z) is > 0.6 and < 4.2);
    public static ParkStation? StationAt(double x, double z) => Stations.FirstOrDefault(s => Math.Pow(s.X - x, 2) + Math.Pow(s.Z - z, 2) < 1.3 * 1.3);

    /// <summary>What stands in the way.</summary>
    public static IEnumerable<Patch> Walls()
    {
        yield return Shop; yield return Planter; yield return new(Bounds.X0, Bounds.Z0, Bounds.X1, Bounds.Z0 + 0.5);
        foreach (var (x, z) in Pumps) yield return new(x - IslandLong, z - IslandDeep, x + IslandLong, z + IslandDeep);
        foreach (var t in Things) yield return new(t.X - t.W / 2, t.Z - t.D / 2, t.X + t.W / 2, t.Z + t.D / 2);
    }
    public static object View() => new { Name, Bounds, Shop, Roof, Planter, Drives, driveHalf = DriveHalf, Kerb, island = new[] { IslandLong, IslandDeep }, pumps = Pumps.Select(p => new[] { p.X, p.Z }), Things, Parking, parkingZ = ParkingZ, Stations, perLitre = PerLitre, low = Low };
}
