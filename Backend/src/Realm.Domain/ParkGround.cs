namespace Realm.Domain;

/// <summary>Something in the park that can be used. Action: open (map, court, gear), move (exercise), wash or drink. Item: the court, or the number of the machine.</summary>
public sealed record ParkStation(string Action, double X, double Z, double Yaw, string Label, int Item = -1);
/// <summary>An exercise: what the body does, how long, and what it does for somebody.</summary>
public sealed record Exercise(string Motion, double Seconds, int Mood, int Thirst, double Health);
/// <summary>A thing with a place, a direction (quarter turns) and a size: W across, D deep. Low things without a size are walked past.</summary>
public sealed record ParkThing(string Kind, double X, double Z, double Yaw = 0, double W = 0, double D = 0);

/// <summary>
/// The large city park, laid out round its middle: a fountain where the paths meet, a pond with a footbridge in the north-west, a playground in the north-east,
/// outdoor exercise and flower gardens in the south-west, two badminton courts in the south-east, a running track around everything and a stage in the south.
/// Built from the plot and its gate, so it moves with the land registry. The browser gets all of it from the server.
/// </summary>
public sealed class ParkGround
{
    /// <summary>A park needs this much room for the layout; smaller ones stay simple.</summary>
    public const double Wide = 76, Deep = 80;
    public const double Fountain = 3.2, Plaza = 11, CourtX = 3.05, CourtZ = 6.7, NetHigh = 1.55, TrackHalf = 1.2;
    public string Name { get; } public Patch Bounds { get; } public double X { get; } public double Z { get; } public double Gate { get; }
    /// <summary>The opening in the south hedge, in front of the gap between the towers.</summary>
    public double Back { get; }
    public (double X, double Z, double Rx, double Rz) Pond { get; } public Patch Bridge { get; } public (double X, double Z) Shelter { get; }
    /// <summary>The middles of the badminton courts. The net runs from west to east.</summary>
    public IReadOnlyList<(double X, double Z)> Courts { get; } public Patch CourtGround { get; } public Patch Gym { get; } public (double X, double Z, double Rx, double Rz) Playground { get; }
    /// <summary>The middle line of the running track: a rounded rectangle.</summary>
    public Patch Track { get; } public const double Corner = 8;
    public double TrackLength => 2 * (Track.X1 - Track.X0 + Track.Z1 - Track.Z0) - (8 - 2 * Math.PI) * Corner;
    public IReadOnlyList<ParkThing> Things { get; } public IReadOnlyList<ParkThing> Benches { get; } public IReadOnlyList<ParkThing> Lamps { get; } public IReadOnlyList<ParkStation> Stations { get; }

    public static readonly IReadOnlyList<Exercise> Exercises = [new("pullup", 9, 4, 3, 0.6), new("stepper", 10, 3, 3, 0.6), new("situp", 9, 3, 2, 0.5), new("yoga", 12, 6, 1, 0.4), new("stretch", 8, 4, 1, 0.3), new("swinging", 16, 7, 0, 0), new("sliding", 4.4, 4, 0, 0), new("seesaw", 14, 6, 0, 0), new("seesaw2", 14, 6, 0, 0), new("carousel", 14, 6, 0, 0)];
    private static readonly string[] Moves = ["Tập xà đơn", "Tập đi bộ trên không", "Tập gập bụng", "Tập yoga", "Khởi động, giãn cơ", "Ngồi xích đu", "Chơi cầu trượt", "Chơi bập bênh", "Chơi bập bênh", "Ngồi đu quay"];

    public ParkGround(string name, Patch bounds, double gate)
    {
        (Name, Bounds, Gate) = (name, bounds, gate); X = (bounds.X0 + bounds.X1) / 2; Z = (bounds.Z0 + bounds.Z1) / 2; double x = X, z = Z; Back = x - 7.5;
        Pond = (x - 20.5, z - 19, 10.5, 7.5); Bridge = new(x - 21.8, z - 28, x - 19.2, z - 10); Shelter = (x - 30, z - 30.6);
        Courts = [(x + 14, z + 14.5), (x + 25, z + 14.5)]; CourtGround = new(x + 9.2, z + 5.4, x + 29.8, z + 23.6); Gym = new(x - 33, z + 5, x - 18, z + 22); Playground = (x + 26.5, z - 18.5, 8.6, 12); Track = new(x - 36.4, z - 36, x + 36.4, z + 26.8);
        ParkThing T(string kind, double u, double v, double yaw = 0, double w = 0, double d = 0) => new(kind, x + u, z + v, yaw, w, d); const double q = Math.PI / 2, h = Math.PI;
        Things =
        [
            T("toilet", 31, -39.6, 0, 9, 3), T("kiosk", 32.2, 7.2, h, 5, 3), T("map", gate - x - 4.6, -38.6, 0, 1.9, 0.3), T("rules", gate - x + 4.6, -38.6, 0, 1.5, 0.3),
            T("slide", 27.5, -25, 0, 2.6, 6.4), T("swings", 21.6, -17.5, q, 4.6, 0.9), T("seesaw", 30.5, -14, 0, 3.4, 0.6), T("spring", 24.6, -10.6, 0.6, 0.8, 0.8), T("spring", 27.4, -9.4, -0.5, 0.8, 0.8), T("carousel", 30.4, -19.4, 0, 2.2, 2.2), T("sandbox", 23.2, -28.2, 0, 0, 0),
            T("bar", -30, 8.6, 0, 3.4, 0.24), T("stepper", -24, 8.6, 0, 1.3, 1), T("stepper", -21, 8.6, 0, 1.3, 1), T("situp", -30.6, 14.5, 0, 0.7, 1.7), T("situp", -28.2, 14.5, 0, 0.7, 1.7), T("wheel", -21, 14.5, 0, 1.5, 0.5),
            T("tap", 9.6, -9.6, 0.8, 0.6, 0.6), T("sculpture", -13.5, 33.5, 0, 2.4, 2.4), T("arch", -7.5, 40.6), T("topiary", 4.6, 24, 0, 1, 1), T("topiary", -4.6, 24, 0, 1, 1),
            T("picnic", 14, 33.2, 0, 1.9, 1.7), T("picnic", 22.5, 34.6, 0.4, 1.9, 1.7), T("picnic", 30.5, 33, 0, 1.9, 1.7),
            .. new[] { (9.4, 5.8), (29.3, 5.8), (9.4, 23.2), (29.6, 23.2), (17.72, 5.9), (19.5, 23.2) }.Select(p => T("mast", p.Item1, p.Item2, 0, 0.3, 0.3)),
            .. new[] { (-1, -1), (1, -1), (-1, 1), (1, 1) }.Select(p => T("bed", p.Item1 * 8.2, p.Item2 * 8.2, Math.Atan2(p.Item1, p.Item2))),
            T("garden", -12.6, 13, 0, 4.6, 12), T("garden", -2.6, 15.6, 0, 1.6, 9)
        ];
        Benches =
        [
            .. new[] { 0.42, 1.15, 1.99, 2.72, 3.57, 4.30, 5.13, 5.86 }.Select(a => T("bench", Math.Sin(a) * 9.7, Math.Cos(a) * 9.7, a + h)),
            T("bench", 19.5, 11.4, -q), T("bench", 19.5, 17.6, q), T("bench", 24, 25.0, h), T("bench", 15, 25.0, h), T("bench", 17.4, -24, q), T("bench", 17.4, -11, q), T("bench", 35, -18.5, -q),
            T("bench", -33, -17, q), T("bench", -8, -23, -q), T("bench", -15.6, 9, q), T("bench", -15.6, 17, q), T("bench", -26, 3.2, h), T("bench", 24, -3.2, 0)
        ];
        Lamps = [.. new[] { (gate - x - 2.6, -33.0), (gate - x + 2.6, -27.0), (-5.5, 34.0), (5.5, 34.0), (2.2, 17.0), (-2.2, 25.0), (-15.0, 2.2), (-28.0, -2.2), (15.0, -2.2), (28.0, 2.2), (34.6, -28), (34.6, -9), (-34.6, -26), (-34.6, 16), (-17, -8.6), (-24.4, -29.4), (-18, 24.4) }.Select(p => T("lamp", p.Item1, p.Item2, Math.Atan2(-p.Item1, -p.Item2)))];
        Stations =
        [
            S("map", gate - x - 4.6, -37.4, h, "Bản đồ công viên"), S("map", gate - x + 4.6, -37.4, h, "Nội quy và giờ mở"), S("gear", 32.2, 5.0, 0, "Thuê vợt, thuê sân"), S("court", 14, 5.0, 0, "Vào Sân cầu lông 1", 0), S("court", 25, 5.0, 0, "Vào Sân cầu lông 2", 1),
            S("move", -30.8, 8.72, h, Moves[0], 0), S("move", -29.2, 8.72, h, Moves[0], 0), S("move", -24, 8.62, h, Moves[1], 1), S("move", -21, 8.62, h, Moves[1], 1), S("move", -30.6, 14.3, h, Moves[2], 2), S("move", -28.2, 14.3, h, Moves[2], 2), S("move", -24.5, 19.6, 0, Moves[3], 3), S("move", -29.5, 19.6, 0, Moves[3], 3), S("move", -21, 15.4, h, Moves[4], 4),
            S("move", 21.6, -16.4, q, Moves[5], 5), S("move", 21.6, -18.6, q, Moves[5], 5),
            S("move", 27.5, -21.25, 0, Moves[6], 6), S("move", 32.05, -13.25, -q, Moves[7], 7), S("move", 28.95, -14.75, q, Moves[8], 8), S("move", 28.9, -19.4, q, Moves[9], 9), S("move", 31.9, -19.4, -q, Moves[9], 9),
            S("wash", 28.6, -37.4, h, "Rửa mặt, rửa tay"), S("wash", 33.4, -37.4, h, "Rửa mặt, rửa tay"), S("drink", 9.0, -9.0, q / 2, "Uống nước")
        ];
        ParkStation S(string action, double u, double v, double yaw, string label, int item = -1) => new(action, x + u, z + v, yaw, label, item);
        walls = [.. Solid()];
    }
    /// <summary>The city park takes this layout; the green of a village does not.</summary>
    public static bool Fits(Patch b) => b.X1 - b.X0 >= Wide && b.Z1 - b.Z0 >= Deep;
    public bool Holds(double x, double z) => x > Bounds.X0 && x < Bounds.X1 && z > Bounds.Z0 && z < Bounds.Z1;
    public ParkStation? StationAt(double x, double z) => Stations.Where(s => Math.Pow(s.X - x, 2) + Math.Pow(s.Z - z, 2) < 1.3 * 1.3).OrderBy(s => Math.Pow(s.X - x, 2) + Math.Pow(s.Z - z, 2)).FirstOrDefault();

    private readonly Patch[] walls;
    /// <summary>What nobody walks through.</summary>
    public IReadOnlyList<Patch> Walls => walls;
    private const double Hedge = 0.35, Opening = 2.6;
    private IEnumerable<Patch> Solid()
    {
        var b = Bounds; yield return new(b.X0, b.Z0, Gate - Opening, b.Z0 + 2 * Hedge); yield return new(Gate + Opening, b.Z0, b.X1, b.Z0 + 2 * Hedge); yield return new(b.X0, b.Z1 - 2 * Hedge, Back - Opening, b.Z1); yield return new(Back + Opening, b.Z1 - 2 * Hedge, b.X1, b.Z1); yield return new(b.X0, b.Z0, b.X0 + 2 * Hedge, b.Z1); yield return new(b.X1 - 2 * Hedge, b.Z0, b.X1, b.Z1);
        foreach (var s in Round(X, Z, Fountain, Fountain, 0.8)) yield return s;
        // The water, with the bridge left free.
        foreach (var s in Round(Pond.X, Pond.Z, Pond.Rx, Pond.Rz, 1.5)) { if (s.X0 < Bridge.X0) yield return s with { X1 = Math.Min(s.X1, Bridge.X0) }; if (s.X1 > Bridge.X1) yield return s with { X0 = Math.Max(s.X0, Bridge.X1) }; }
        foreach (var t in Things.Where(t => t.W > 0 && t.Kind != "garden")) { var across = Math.Abs(Math.Cos(t.Yaw)) > 0.7; double w = (across ? t.W : t.D) / 2, d = (across ? t.D : t.W) / 2; yield return new(t.X - w, t.Z - d, t.X + w, t.Z + d); }
        for (var k = 0; k < 6; k++) { var a = (k + 0.5) * Math.PI / 3; yield return Around(Shelter.X + Math.Sin(a) * 2.7, Shelter.Z + Math.Cos(a) * 2.7, 0.14); } yield return Around(Shelter.X, Shelter.Z, 0.55);
        foreach (var (cx, cz) in Courts) yield return new(cx - CourtX - 0.1, cz - 0.07, cx + CourtX + 0.1, cz + 0.07);
        foreach (var side in new[] { -1, 1 }) yield return Around(Gate + side * 2.5, Bounds.Z0 + 0.35, 0.45);
    }
    private static Patch Around(double x, double z, double r) => new(x - r, z - r, x + r, z + r);
    private static IEnumerable<Patch> Round(double x, double z, double rx, double rz, double step)
    {
        var n = (int)Math.Ceiling(2 * rz / step); for (var i = 0; i < n; i++) { double a = -rz + 2 * rz * i / n, b = -rz + 2 * rz * (i + 1) / n, m = Math.Abs(a + b) / 2, half = rx * Math.Sqrt(Math.Max(0, 1 - m * m / (rz * rz))); yield return new(x - half, z + a, x + half, z + b); }
    }
    /// <summary>A place on the running track, by the metres from its north-west corner clockwise as seen on the map; used to follow somebody who runs.</summary>
    public (int Quarter, double Away) OnTrack(double x, double z)
    {
        double dx = Math.Max(Track.X0 - x, x - Track.X1), dz = Math.Max(Track.Z0 - z, z - Track.Z1); var away = Math.Abs(Math.Max(dx, dz)); double u = (x - (Track.X0 + Track.X1) / 2) / (Track.X1 - Track.X0), v = (z - (Track.Z0 + Track.Z1) / 2) / (Track.Z1 - Track.Z0);
        return (Math.Abs(u) > Math.Abs(v) ? u > 0 ? 1 : 3 : v > 0 ? 2 : 0, away);
    }
    public object View() => new { Name, Bounds, X, Z, Gate, Back, pond = new[] { Pond.X, Pond.Z, Pond.Rx, Pond.Rz }, Bridge, shelter = new[] { Shelter.X, Shelter.Z }, courts = Courts.Select(c => new[] { c.X, c.Z }), CourtGround, Gym, playground = new[] { Playground.X, Playground.Z, Playground.Rx, Playground.Rz }, Track, lap = Math.Round(TrackLength), Things, Benches, Lamps, Stations };
}
