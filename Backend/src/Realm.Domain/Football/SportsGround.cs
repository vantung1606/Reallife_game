using System.Numerics;

namespace Realm.Domain.Football;

/// <summary>Something at the football ground that can be used. Action: open a panel (play, rent, shop, kit, board), wash or drink. Pitch counts from 0.</summary>
public sealed record GroundStation(string Action, double X, double Z, double Yaw, string Label, int Pitch = -1);
/// <summary>A seat: where somebody sits, how high, and the free place from which they walk on.</summary>
public sealed record GroundSeat(double X, double Y, double Z, double Yaw, double FromX, double FromZ);

/// <summary>The football ground behind the hospital: two pitches in the north, stands and a hall in the middle, a square and parking in the south. The browser gets all of it from the server, so there is one set of numbers.</summary>
public static class SportsGround
{
    public const string Name = "Sân bóng Mini Nova";
    public const double X0 = 0.3, Z0 = -72, X1 = 102, Z1 = 25;
    /// <summary>The middles of the pitches.</summary>
    public static readonly IReadOnlyList<Vector2> Pitches = [new(25, -57.5f), new(77, -57.5f)];
    public static readonly Patch Bounds = new(X0, Z0, X1, Z1);
    /// <summary>The hall: solid behind the counters, open in front of them. Units from west to east, each with what it holds.</summary>
    public const double HallBack = -31, Counter = -25, HallFront = -20.5;
    public static readonly IReadOnlyList<(string Kind, double X0, double X1)> Units = [("wc", 13, 19), ("lockers", 19, 31), ("desk", 31, 45), ("shop", 57, 75), ("fitting", 75, 82), ("drinks", 82, 89)];
    /// <summary>Terraces for people who watch: three steps each, the lowest in the north.</summary>
    public static readonly IReadOnlyList<Patch> Stands = [new(7, -43.6, 39, -40), new(63, -43.6, 95, -40)];
    public const double StepHigh = 0.4, StepDeep = 1.2;
    /// <summary>Lighting masts.</summary>
    public static readonly IReadOnlyList<Vector2> Masts = [new(4, -71.1f), new(25, -71.1f), new(46, -71.1f), new(56, -71.1f), new(77, -71.1f), new(98, -71.1f), new(4, -44), new(46.4f, -42.6f), new(55.6f, -42.6f), new(98, -44)];
    /// <summary>Openings in the outer fence: from the avenue in the west, wide enough for cars, and from the south.</summary>
    public const double WestGate0 = 7, WestGate1 = 15, SouthGate0 = 45.4, SouthGate1 = 53.6;
    public static readonly Patch Parking = new(4, 1, 38, 22);
    /// <summary>The big ball on the square, in front of which pictures are taken.</summary>
    public static readonly Vector2 Statue = new(74, 5);
    public static readonly IReadOnlyList<(double X, double Z)> Trees = [(5, -36), (5, -26), (97, -36), (97, -27), (44, 20), (57, 20), (60, -13), (91, -14), (92, 6), (86, 19), (60, 11), (99, 19), (42, -13), (22, -12), (6, -12)];
    /// <summary>Cars that stand in the car park: place, direction, kind of car and paint.</summary>
    public static readonly IReadOnlyList<(double X, double Z, double Yaw, int Kind, int Paint)> Parked = [(8, 18.8, 0, 0, 0xe8604c), (13.6, 18.8, Math.PI, 1, 0x58b7b4), (24.8, 18.8, 0, 2, 0xffc24d), (19.2, 4.2, Math.PI, 3, 0xfff1d8), (33.2, 4.2, 0, 0, 0x6f8fd6)];
    public static readonly IReadOnlyList<(double X, double Z, double Yaw)> Lamps = [(44.6, 1, Math.PI / 2), (54.4, -7, -Math.PI / 2), (54.4, 14, -Math.PI / 2), (39.6, 16, -Math.PI / 2), (3, -9, Math.PI / 2), (68, 12, Math.PI / 2), (84, -5, -Math.PI / 2), (98, 8, -Math.PI / 2), (30, -9, Math.PI), (70, -9, Math.PI), (3.2, -33, Math.PI / 2), (98.6, -33, -Math.PI / 2)];
    /// <summary>Machines that sell drinks, in the passage through the hall.</summary>
    public static readonly IReadOnlyList<(double X, double Z, double Yaw)> Machines = [(45.55, -29.4, Math.PI / 2), (45.55, -28.2, Math.PI / 2)];
    /// <summary>Tables in front of the drinks, each with stools.</summary>
    public static readonly IReadOnlyList<(double X, double Z)> Tables = [(80, -14), (86, -11.5), (92, -20), (66, -12)];

    public static IReadOnlyList<GroundStation> Stations { get; } =
    [
        new("play", 44.4, -43.9, Math.PI, "Vào Sân 1", 0), new("play", 57.6, -43.9, Math.PI, "Vào Sân 2", 1),
        new("rent", 38, Counter + 1, Math.PI, "Quầy lễ tân"), new("kit", 25, Counter + 1, Math.PI, "Phòng thay đồ"), new("wash", 16, Counter + 1, Math.PI, "Rửa mặt mũi, tay chân"),
        new("shop", 63, Counter + 1, Math.PI, "Cửa hàng bóng đá"), new("shop", 69.5, Counter + 1, Math.PI, "Quầy thu ngân"), new("kit", 78.5, Counter + 1, Math.PI, "Phòng thử đồ"), new("drink", 85.5, Counter + 1, Math.PI, "Mua nước"), new("drink", 47, -28.8, -Math.PI / 2, "Máy bán nước"),
        new("board", 51, -36.6, Math.PI, "Bảng lịch sân")
    ];
    private static IEnumerable<GroundSeat> Rows()
    {
        foreach (var s in Stands) for (var row = 0; row < 3; row++) for (var x = s.X0 + 1; x < s.X1 - 0.5; x += 1) if (Math.Abs(x - (s.X0 + s.X1) / 2) > 1) yield return new(x, (row + 1) * StepHigh, s.Z0 + (row + 0.62) * StepDeep, Math.PI, x, s.Z1 + 0.55);
    }
    /// <summary>Where benches stand: middle, and the way people on them look. Two sit on each.</summary>
    public static readonly IReadOnlyList<(double X, double Z, double Yaw)> BenchPlaces = [(22, -27.2, 0), (28, -27.2, 0), (44, -21.6, -Math.PI / 2), (51, -29.6, 0), (66, 0, Math.PI / 2), (82, 0, -Math.PI / 2), (74, 13, Math.PI), (30, -15, Math.PI), (20, -15, Math.PI), (52, 8, -Math.PI / 2), (10, -37, 0), (70, -37, 0), (88, -37, 0), (32, -37, 0)];
    public static IReadOnlyList<GroundSeat> Seats { get; } = [.. Rows(), .. Benches()];
    private static IEnumerable<GroundSeat> Benches()
    {
        foreach (var (x, z, yaw) in BenchPlaces) { if (Inside(x, z)) continue; double sx = Math.Cos(yaw), sz = -Math.Sin(yaw), fx = Math.Sin(yaw), fz = Math.Cos(yaw); foreach (var side in (double[])[-0.42, 0.42]) yield return new(x + sx * side, 0, z + sz * side, yaw, x + sx * side + fx * 0.75, z + sz * side + fz * 0.75); }
        foreach (var (x, z) in Tables) for (var i = 0; i < 4; i++) { var a = i * Math.PI / 2 + Math.PI / 4; yield return new(x + Math.Sin(a) * 0.95, 0, z + Math.Cos(a) * 0.95, a + Math.PI, x + Math.Sin(a) * 1.7, z + Math.Cos(a) * 1.7); }
    }

    /// <summary>What nobody walks through.</summary>
    public static IEnumerable<Patch> Walls()
    {
        const double t = 0.12; yield return new(X0, Z0, X1, Z0 + 2 * t); yield return new(X0, Z0, X0 + 2 * t, WestGate0); yield return new(X0, WestGate1, X0 + 2 * t, Z1); yield return new(X1 - 2 * t, Z0, X1, Z1); yield return new(X0, Z1 - 2 * t, SouthGate0, Z1); yield return new(SouthGate1, Z1 - 2 * t, X1, Z1);
        foreach (var p in Pitches) yield return new(p.X - Pitch.FenceX, p.Y - Pitch.FenceZ, p.X + Pitch.FenceX, p.Y + Pitch.FenceZ);
        foreach (var s in Stands) yield return s; yield return new(Units[0].X0, HallBack, Units[2].X1, Counter); yield return new(Units[3].X0, HallBack, Units[^1].X1, Counter);
        foreach (var u in Units) { yield return Around(u.X0, HallFront, 0.2); yield return Around(u.X1, HallFront, 0.2); }
        foreach (var m in Masts) yield return Around(m.X, m.Y, 0.28); yield return Around(Statue.X, Statue.Y, 1.7); foreach (var (x, z) in Trees) yield return Around(x, z, 0.32); foreach (var (x, z, _) in Lamps) yield return Around(x, z, 0.16); foreach (var (x, z, _) in Machines) yield return Around(x, z, 0.55); foreach (var p in Parked) yield return new(p.X - 0.95, p.Z - 2.1, p.X + 0.95, p.Z + 2.1); foreach (var (x, z) in Tables) yield return Around(x, z, 0.5);
        foreach (var (x, z, yaw) in BenchPlaces) if (!Inside(x, z)) { var across = Math.Abs(Math.Cos(yaw)) > 0.5; yield return new(x - (across ? 0.95 : 0.3), z - (across ? 0.3 : 0.95), x + (across ? 0.95 : 0.3), z + (across ? 0.3 : 0.95)); }
        foreach (var (x, z) in ((double, double)[])[(44.3, 3), (54.9, -9.2), (90.2, -36.6), (29.8, -36.6)]) yield return Around(x, z, 0.28); yield return new(39.1, 20.4, 43.1, 21.4); // bins, and stands for bicycles
        yield return new(49.2, -37.9, 52.8, -37.5); // the board with the times
    }
    /// <summary>Behind the counters: seen, but not walked on.</summary>
    private static bool Inside(double x, double z) => z is < Counter and > HallBack && Units.Any(u => x > u.X0 && x < u.X1);
    private static Patch Around(double x, double z, double r) => new(x - r, z - r, x + r, z + r);
    public static bool Holds(double x, double z, double spare = 0) => x > X0 - spare && x < X1 + spare && z > Z0 - spare && z < Z1 + spare;
    /// <summary>Where somebody stands who comes off a pitch.</summary>
    public static (double X, double Z, double Yaw) Gate(int pitch) => (Stations[pitch].X, Stations[pitch].Z + 0.4, Math.PI);
    public static GroundStation? StationAt(double x, double z) => Stations.Where(s => Math.Abs(s.X - x) < 1.7 && Math.Abs(s.Z - z) < 1.5).MinBy(s => (s.X - x) * (s.X - x) + (s.Z - z) * (s.Z - z));

    /// <summary>What everybody is worth who plays: only experience, never money.</summary>
    public const int XpPerLevel = 60, MaxLevel = 20;
    public static int Level(double xp) => Math.Min(MaxLevel, 1 + (int)(xp / XpPerLevel));
    public static int Xp(Tally t, bool won, double share) => (int)Math.Round((8 + (won ? 6 : 0) + Math.Clamp(t.Worth, 0, 12)) * Math.Clamp(share, 0, 1));

    /// <summary>Share of the price that comes back when a booking is given up: all of it half an hour before, half of it until the start.</summary>
    public static int Refund(DateTimeOffset starts, DateTimeOffset now) => starts - now >= TimeSpan.FromMinutes(30) ? 100 : now < starts ? 50 : 0;
}
