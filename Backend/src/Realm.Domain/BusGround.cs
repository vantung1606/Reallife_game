namespace Realm.Domain;

/// <summary>A line of the city buses: from the station to one far stop and back.</summary>
/// <param name="Offset">Seconds by which its buses run behind those of the first line.</param>
public sealed record BusLine(string Code, string Name, string About, long Fare, int Offset, int Paint, double X, double Z);

/// <summary>The bus station on Đại lộ Nova: a hall with a ticket counter and benches, and a bay for every line. The browser gets all of it from the server.</summary>
public static class BusGround
{
    public const string Name = "Bến xe Nova";
    public static readonly Patch Bounds = new(478, 138.6, 556, 184), Hall = new(492, 142, 542, 152), Counter = new(511, 148.6, 523, 151.4), Lane = new(478, 168.6, 556, 180);
    public static readonly double[] Drives = [483.5, 550.5]; public const double DriveHalf = 4, Kerb = 127;
    /// <summary>Seconds between two buses of one line, how close to the sign one has to stand when it leaves, and the seconds on the road.</summary>
    public const int Every = 40; public const double Near = 9, Ride = 3;
    /// <summary>The far stops lie on pavements, clear of doors and taxis. A test looks whether one can stand there.</summary>
    public static readonly IReadOnlyList<BusLine> Lines =
    [
        new("bac", "Cổng Bắc", "Công viên, sân cầu lông, cà phê", 200, 0, 0x58b7b4, 262, -103.2), new("sang", "Sáng Tạo", "Gara sửa xe, khu văn phòng", 200, 8, 0xffc24d, -6.8, 718),
        new("lang", "Làng Nam Sông", "Đình làng, trường học, chợ quê", 300, 16, 0x7db463, -6.8, 1328), new("dua", "Racing World", "Đua xe, drift, showroom", 300, 24, 0xff7f6e, -32.7, 92), new("nong", "Nông trại", "Chợ nông sản, ruộng vườn", 400, 32, 0xa98be0, -112, 1216.6)
    ];
    public static double Bay(int line) => 497 + line * 10; public const double BayZ = 162;
    public static readonly IReadOnlyList<ParkThing> Benches = [.. new[] { 496.5, 502, 507.5, 526.5, 532, 537.5 }.SelectMany(x => new[] { new ParkThing("bench", x, 146.2, Math.PI, 1.7, 0.6), new ParkThing("bench", x, 149.6, 0, 1.7, 0.6) })];
    public static readonly IReadOnlyList<ParkThing> Things = [new("clock", 488.4, 140.6, 0, 0.6, 0.6), new("map", 494.4, 142.6, 0, 1.9, 0.3), new("bin", 509.4, 151, 0, 0.5, 0.5), new("machine", 525, 150.8, Math.PI, 1, 0.8)];
    public static readonly IReadOnlyList<ParkStation> Stations = [new("bus", 514, 147.6, 0, "Mua vé xe buýt"), new("bus", 520, 147.6, 0, "Mua vé xe buýt"), .. Lines.Select((l, i) => new ParkStation("bus", Bay(i), 154.4, 0, $"Đi xe buýt tới {l.Name}", i))];
    /// <summary>The pillars that carry the roof of the hall.</summary>
    public static readonly IReadOnlyList<(double X, double Z)> Pillars = [.. new[] { 493.2, 505, 529, 540.8 }.SelectMany(x => new[] { (x, 143d) }), (493.2, 151.2), (505, 151.2), (529, 151.2), (540.8, 151.2)];

    public static bool Holds(double x, double z) => x > Bounds.X0 && x < Bounds.X1 && z > Bounds.Z0 && z < Bounds.Z1;
    /// <summary>What there is for somebody here: -1 not at a stop, -2 anywhere in the station, or the line whose far stop this is.</summary>
    public static int StopAt(double x, double z, double reach) { if (Holds(x, z)) return -2; for (var i = 0; i < Lines.Count; i++) if (Math.Pow(Lines[i].X - x, 2) + Math.Pow(Lines[i].Z - z, 2) < reach * reach) return i; return -1; }
    public static ParkStation? StationAt(double x, double z) => Stations.FirstOrDefault(s => Math.Pow(s.X - x, 2) + Math.Pow(s.Z - z, 2) < 1.3 * 1.3);
    /// <summary>Seconds until the next bus of a line leaves; both ends leave at the same time.</summary>
    public static double Wait(int line, double unixSeconds) { var w = (Lines[line].Offset - unixSeconds) % Every; return w <= 0 ? w + Every : w; }

    public static IEnumerable<Patch> Walls()
    {
        yield return Counter; yield return new(Bounds.X0, Bounds.Z1 - 0.5, Bounds.X1, Bounds.Z1);
        foreach (var (x, z) in Pillars) yield return new(x - 0.25, z - 0.25, x + 0.25, z + 0.25);
        foreach (var t in Things) yield return new(t.X - t.W / 2, t.Z - t.D / 2, t.X + t.W / 2, t.Z + t.D / 2);
        for (var i = 0; i < Lines.Count; i++) yield return new(Bay(i) - 1.3, BayZ - 5.25, Bay(i) + 1.3, BayZ + 5.25);
        foreach (var l in Lines) yield return new(l.X - 0.1, l.Z - 0.1, l.X + 0.1, l.Z + 0.1);
    }
    public static object View() => new { Name, Bounds, Hall, Counter, Lane, Drives, driveHalf = DriveHalf, Kerb, Every, near = Near, lines = Lines.Select((l, i) => new { l.Code, l.Name, l.About, l.Fare, l.Offset, l.Paint, l.X, l.Z, bay = Bay(i) }), bayZ = BayZ, Benches, Things, pillars = Pillars.Select(p => new[] { p.X, p.Z }), Stations };
}
