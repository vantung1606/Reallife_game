using Realm.Domain.Football;

namespace Realm.Domain.Racing;

/// <summary>Racing World west of the old city: a boulevard from the end of Đại lộ Nova with houses on both sides, and five tracks around it. The browser gets all of it from the server, so there is one set of numbers.</summary>
public static class RacingGround
{
    public const string Name = "Racing World";
    public static readonly Patch Bounds = new(-600, -312, -36, 430);
    /// <summary>The opening in the fence towards the city.</summary>
    public const double Gate0 = 101, Gate1 = 129;
    /// <summary>The road from the gate to the west, and how far it goes.</summary>
    public static readonly Patch Boulevard = new(-404, 107, -36, 123);
    /// <summary>Houses along it. Kind says what is inside; Front is the direction the open side looks: 1 to the south, -1 to the north.</summary>
    public static readonly IReadOnlyList<(string Kind, string Sign, Patch Area, int Front)> Houses =
    [
        ("show", "SHOWROOM", new(-164, 66, -118, 95), 1), ("garage", "GARAGE", new(-206, 68, -172, 95), 1), ("tune", "NÂNG CẤP - SỬA CHỮA", new(-252, 68, -214, 95), 1), ("pit", "PIT STOP", new(-344, 60, -262, 72), 1),
        ("desk", "ĐĂNG KÝ ĐUA", new(-94, 135, -54, 156), -1), ("cafe", "TRẠM NGHỈ", new(-184, 135, -146, 153), -1), ("club", "CÂU LẠC BỘ OFF-ROAD", new(-392, 135, -362, 152), -1)
    ];
    /// <summary>Terraces: five steps, the lowest beside the track they look at. Look: -1 to the north, 1 to the south.</summary>
    public static readonly IReadOnlyList<(Patch Area, int Look)> Stands = [(new(-470, 41, -360, 52), -1), (new(-340, 41, -220, 52), -1), (new(-180, 41, -120, 52), -1), (new(-190, 171, -70, 182), 1), (new(-330, 171, -230, 182), 1)];
    public const double StepHigh = 0.45, StepDeep = 2.2;
    public static readonly Patch Parking = new(-110, 62, -48, 98);
    /// <summary>The board with the best times.</summary>
    public static readonly (double X, double Z) Board = (-120, 139);
    /// <summary>What nobody walks on: the tracks with their barriers.</summary>
    public static readonly IReadOnlyList<Patch> Tracks = [new(-600, -312, -36, 38), new(-202, 186, -46, 326), new(-405, 186, -214, 412), new(-592, 139, -414, 428)];
    public static IReadOnlyList<GroundStation> Stations { get; } =
    [
        new("race", -66, 133.6, 0, "Đăng ký đua"), new("rent", -82, 133.6, 0, "Thuê xe đua"), new("board", -120, 136.6, 0, "Bảng xếp hạng"), new("snack", -165, 133.6, 0, "Mua đồ ăn nhẹ"), new("help", -48, 131.6, 0, "Bảng hướng dẫn"),
        new("shop", -141, 96.4, Math.PI, "Xem và mua xe"), new("garage", -189, 96.4, Math.PI, "Garage của bạn"), new("tune", -225, 96.4, Math.PI, "Nâng cấp xe"), new("fix", -242, 96.4, Math.PI, "Sửa xe"), new("race", -303, 73.6, Math.PI, "Vào đường đua"), new("race", -377, 133.6, 0, "Đua địa hình")
    ];
    public static GroundStation? StationAt(double x, double z) => Stations.Where(s => Math.Pow(s.X - x, 2) + Math.Pow(s.Z - z, 2) < 1.6 * 1.6).MinBy(s => Math.Pow(s.X - x, 2) + Math.Pow(s.Z - z, 2));
    /// <summary>Where somebody stands who gets out of a racing car.</summary>
    public static (double X, double Z, double Yaw) Exit(int number) => (-60 - number % 6 * 1.4, 126 + number / 6 % 3 * 1.2, Math.PI);
    /// <summary>Seats on the terraces, every two metres.</summary>
    public static IReadOnlyList<GroundSeat> Seats { get; } = [.. Rows()];
    private static IEnumerable<GroundSeat> Rows()
    {
        foreach (var (a, look) in Stands) for (var x = a.X0 + 2; x < a.X1 - 1; x += 4) { var back = look < 0 ? a.Z1 : a.Z0; yield return new(x, StepHigh * 5, back + (look < 0 ? -0.9 : 0.9), look < 0 ? Math.PI : 0, x, back + (look < 0 ? 0.7 : -0.7)); }
    }
    public static readonly IReadOnlyList<(double X, double Z)> Trees = [.. Enumerable.Range(0, 11).SelectMany(i => new[] { (-52.0 - i * 32, 102.5), (-68.0 - i * 32, 127.5) }).Where(t => Stations.All(s => Math.Abs(s.X - t.Item1) > 2.5)), (-104, 150), (-136, 150), (-200, 146), (-215, 152), (-240, 146), (-270, 150), (-300, 146), (-335, 150)];
    public static readonly IReadOnlyList<(double X, double Z, double Yaw)> Lamps = [.. Enumerable.Range(0, 12).SelectMany(i => new[] { (-44.0 - i * 30, 105.4, 0.0), (-59.0 - i * 30, 124.6, Math.PI) })];
    public static readonly IReadOnlyList<(double X, double Z, double Yaw, int Kind, int Paint)> Parked = [(-58, 68, 0, 0, 0xe8604c), (-64, 68, Math.PI, 1, 0x58b7b4), (-82, 68, 0, 2, 0xffc24d), (-94, 92, Math.PI, 1, 0xfff1d8), (-70, 92, 0, 0, 0x6f8fd6), (-100, 68, 0, 3, 0x8fc07a)];

    public static IEnumerable<Patch> Walls()
    {
        var b = Bounds; const double t = 0.24; yield return new(b.X1 - t, b.Z0, b.X1, Gate0); yield return new(b.X1 - t, Gate1, b.X1, b.Z1);
        foreach (var r in Tracks) yield return r; foreach (var h in Houses) yield return h.Area; foreach (var (a, _) in Stands) yield return a; yield return new(Board.X - 5, Board.Z - 0.4, Board.X + 5, Board.Z + 0.4);
        foreach (var z in (double[])[Gate0 + 1.2, Gate1 - 1.2]) yield return Around(-41, z, 1.1); foreach (var (x, z) in Trees) yield return Around(x, z, 0.35); foreach (var (x, z, _) in Lamps) yield return Around(x, z, 0.18); foreach (var p in Parked) yield return new(p.X - 0.95, p.Z - 2.1, p.X + 0.95, p.Z + 2.1); yield return new(-50.4, 132.6, -45.6, 133);
    }
    private static Patch Around(double x, double z, double r) => new(x - r, z - r, x + r, z + r);
    public static bool Holds(double x, double z, double spare = 0) => x > Bounds.X0 - spare && x < Bounds.X1 + spare && z > Bounds.Z0 - spare && z < Bounds.Z1 + spare;
    /// <summary>Everything the map tells about it.</summary>
    public static object View() => new { name = Name, bounds = Bounds, gate = new[] { Gate0, Gate1 }, boulevard = Boulevard, houses = Houses.Select(h => new { h.Kind, h.Sign, h.Area, h.Front }), stands = Stands.Select(s => new { s.Area, s.Look }), stepHigh = StepHigh, stepDeep = StepDeep, parking = Parking, board = new[] { Board.X, Board.Z }, tracks = Tracks, stations = Stations, seats = Seats, trees = Trees.Select(t => new[] { t.X, t.Z }), lamps = Lamps.Select(l => new[] { l.X, l.Z, l.Yaw }), parked = Parked.Select(p => new[] { p.X, p.Z, p.Yaw, p.Kind, p.Paint }) };
}
