namespace Realm.Domain;

/// <summary>An upright rectangle on the floor of a house, in metres from the middle of the first house; +z points to the street.</summary>
public readonly record struct Area(double X0, double Z0, double X1, double Z1)
{
    public bool Overlaps(Area o, double slack = 0.02) => X1 - slack > o.X0 && o.X1 - slack > X0 && Z1 - slack > o.Z0 && o.Z1 - slack > Z0;
}
/// <summary>A piece of furniture standing in a house. Turn counts quarter turns; Color is a cloth from the palette.</summary>
public sealed record PlacedItem(string Kind, double X, double Z, int Turn, int Floor = 0, int Color = 0);
/// <summary>Inner walls of one floor as centre lines [x0, z0, x1, z1], and the middles of the doorways cut into them.</summary>
public sealed record RoomPlan(double[][] Walls, double[][] Doors);

/// <summary>The shape of a player's house at each level, and the rules for walls and furniture. The same rules as WebClient/src/build/plan.ts.</summary>
public static class HomePlan
{
    public const int Levels = 7;
    public const double Side = 4.2, Front = 3.7, Thickness = 0.12, DoorWidth = 1, Body = 0.3;
    private const double Grid = 0.1, Pocket = 1.2;
    private const int MaxWalls = 40, MaxDoors = 20, MaxItems = 80;
    private static readonly (int Floors, double Back)[] shapes = [(1, 0), (1, 3.5), (2, 3.5), (2, 5.5), (3, 5.5), (4, 5.5), (5, 5.5)];

    /// <summary>Width along x and depth along z before turning. Kinds with a zero size do not block the way.</summary>
    public static readonly IReadOnlyDictionary<string, (double W, double D)> Sizes = new Dictionary<string, (double, double)>
    {
        ["desk"] = (1.6, 0.8), ["chair"] = (0.5, 0.5), ["counter"] = (2, 0.7), ["bar"] = (2.4, 0.8), ["shelf"] = (2, 0.45), ["gondola"] = (2.4, 0.9), ["hospitalbed"] = (1.1, 2.1), ["bed"] = (1.7, 2.1),
        ["sofa"] = (2, 0.9), ["table"] = (0.9, 0.9), ["dining"] = (1.6, 0.9), ["cabinet"] = (1, 0.5), ["plant"] = (0.5, 0.5), ["machine"] = (2.2, 1.4), ["crate"] = (1.2, 1), ["conveyor"] = (4, 0.9),
        ["kitchen"] = (2.6, 0.65), ["fridge"] = (0.75, 0.7), ["tv"] = (1.6, 0.4), ["wardrobe"] = (1.4, 0.6), ["bench"] = (1.8, 0.5), ["sorter"] = (2.4, 0.6), ["singlebed"] = (1.02, 2.06), ["toilet"] = (0.42, 0.7), ["basin"] = (0.62, 0.5), ["shower"] = (0.92, 0.92), ["floorlamp"] = (0.4, 0.4), ["armchair"] = (0.9, 0.85), ["coffeetable"] = (1.1, 0.6), ["bookcase"] = (1.2, 0.4), ["piano"] = (1.5, 0.65), ["aquarium"] = (1.2, 0.45), ["fireplace"] = (1.5, 0.5), ["vanity"] = (1.1, 0.5), ["bathtub"] = (1.7, 0.8), ["washer"] = (0.65, 0.65), ["gamedesk"] = (1.6, 0.8), ["treadmill"] = (0.8, 1.7), ["firtree"] = (1.1, 1.1), ["chandelier"] = (0, 0), ["luggagecart"] = (1.0, 0.65), ["displaycase"] = (1.6, 0.6), ["loungechair"] = (0.85, 0.85), ["minibar"] = (0.9, 0.5), ["sculpture"] = (0.7, 0.7), ["unitdoor"] = (0, 0), ["runner"] = (0, 0), ["carpet"] = (0, 0), ["camera"] = (0, 0), ["bars"] = (0, 0), ["mailbox"] = (1.8, 0.3), ["slot"] = (0.8, 0.7), ["roulette"] = (2.6, 1.3), ["cardtable"] = (2.3, 1.3), ["dicetable"] = (2.6, 1.3), ["pooltable"] = (2.6, 1.45), ["cocktailbar"] = (2.4, 0.8), ["bottles"] = (2.4, 0.45), ["stool"] = (0.45, 0.45), ["djbooth"] = (2.6, 1), ["speaker"] = (0.8, 0.7), ["dancefloor"] = (0, 0), ["board"] = (0, 0), ["rug"] = (0, 0), ["picture"] = (0, 0)
    };
    /// <summary>Things that lie flat or hang still need room of their own inside the house.</summary>
    private static (double W, double D) Extent(string kind) => kind switch { "rug" => (2.4, 1.7), "picture" => (1.1, 0.06), _ => Sizes[kind] };

    public static int Floors(int level) => shapes[level - 1].Floors;
    /// <summary>How far the house reaches behind the first one, in metres.</summary>
    public static double Back(int level) => shapes[level - 1].Back;
    public static Area Bounds(int level) => new(-Side, -Front - Back(level), Side, Front);

    /// <summary>The flight of stairs, in the same place on every floor: up towards lower x.</summary>
    public static readonly Area Stairs = new(0.6, -5, 3.2, -4);
    public static readonly (double X, double Z) Foot = (3.65, -4.5), Head = (0.12, -4.5), Entrance = (0, 2.4);
    private static readonly Area footing = new(3.2, -5, Side, -4), landing = new(-0.4, -5, 0.6, -4), hallway = new(-0.75, 2.2, 0.75, Front);
    private static bool GoesUp(int level, int floor) => floor + 1 < Floors(level);

    public static RoomPlan Default(int level, int floor)
    {
        if (floor > 0) { var z = -3d; return new([[-Side, z, Side, z], [0, z, 0, Front]], [[-2.1, z], [2.1, z]]); }
        double[][] walls = [[-Side, -0.2, Side, -0.2], [0.7, -Front, 0.7, -0.26]], doors = [[-0.85, -0.2], [2.15, -0.2]];
        return level == 1 ? new(walls, doors) : Extend(new(walls, doors));
    }
    /// <summary>The first extension leaves the old rear wall standing and cuts a doorway through it.</summary>
    public static RoomPlan Extend(RoomPlan ground) => new([.. ground.Walls, [-Side, -3.76, Side, -3.76]], [.. ground.Doors, [-1.85, -3.76]]);

    /// <summary>
    /// What a floor becomes when the house reaches a new level. The owner's walls and furniture stay; only what stands where the new stairs begin has to go.
    /// Kept tells for every piece whether it stays; Moved whether walls had to be taken down.
    /// </summary>
    public static (RoomPlan Plan, bool[] Kept, bool Moved) Grow(int target, int floor, RoomPlan? mine, IReadOnlyList<PlacedItem> items)
    {
        var plan = mine is null ? Default(target, floor) : target == 2 && floor == 0 ? Extend(mine) : mine; var moved = false;
        if (Problem(target, floor, plan, []) is not null)
        {
            moved = true; List<Area> free = [Stairs]; if (GoesUp(target, floor)) free.Add(footing); if (floor > 0) free.Add(landing); if (floor == 0) free.Add(hallway);
            double[][] walls = [.. plan.Walls.Where(w => !Cut(new([w], [])).Solid.Any(s => free.Any(f => f.Overlaps(s))))]; plan = new(walls, [.. plan.Doors.Where(d => walls.Any(w => On(w, d)))]);
            if (Problem(target, floor, plan, []) is not null) plan = Default(target, floor);
        }
        List<PlacedItem> kept = []; var stays = new bool[items.Count]; for (var i = 0; i < items.Count; i++) if (Problem(target, floor, plan, [.. kept, items[i]]) is null) { kept.Add(items[i]); stays[i] = true; }
        return (plan, stays, moved);
    }

    private static bool Along(double[] w) => Math.Abs(w[1] - w[3]) < 1e-9;
    private static bool On(double[] wall, double[] door)
    {
        var (a, b) = Along(wall) ? (Math.Min(wall[0], wall[2]), Math.Max(wall[0], wall[2])) : (Math.Min(wall[1], wall[3]), Math.Max(wall[1], wall[3])); var (at, off) = Along(wall) ? (door[0], door[1] - wall[1]) : (door[1], door[0] - wall[0]);
        return Math.Abs(off) < 0.01 && at - DoorWidth / 2 > a - 0.01 && at + DoorWidth / 2 < b + 0.01;
    }
    /// <summary>Turns centre lines into the pieces of wall that stand and the openings between them.</summary>
    public static (List<Area> Solid, List<Area> Open) Cut(RoomPlan plan)
    {
        const double half = Thickness / 2; List<Area> solid = [], open = [];
        foreach (var w in plan.Walls)
        {
            var along = Along(w); var (from, to, fixedAt) = along ? (Math.Min(w[0], w[2]), Math.Max(w[0], w[2]), w[1]) : (Math.Min(w[1], w[3]), Math.Max(w[1], w[3]), w[0]);
            Area Piece(double a, double b) => along ? new(a, fixedAt - half, b, fixedAt + half) : new(fixedAt - half, a, fixedAt + half, b);
            foreach (var at in plan.Doors.Where(d => On(w, d)).Select(d => along ? d[0] : d[1]).Order()) { if (at - DoorWidth / 2 - from > 0.02) solid.Add(Piece(from, at - DoorWidth / 2)); open.Add(Piece(at - DoorWidth / 2, at + DoorWidth / 2)); from = at + DoorWidth / 2; }
            if (to - from > 0.02) solid.Add(Piece(from, to));
        }
        return (solid, open);
    }
    public static double Length(RoomPlan plan) => plan.Walls.Sum(w => Math.Abs(w[2] - w[0]) + Math.Abs(w[3] - w[1]));

    public static Area Space(PlacedItem i) { var (w, d) = Extent(i.Kind); if (i.Turn % 2 == 1) (w, d) = (d, w); return new(i.X - w / 2, i.Z - d / 2, i.X + w / 2, i.Z + d / 2); }

    /// <summary>Why this floor cannot be built or furnished like this, in words for the player; null when it can.</summary>
    public static string? Problem(int level, int floor, RoomPlan plan, IReadOnlyList<PlacedItem> items)
    {
        if (floor < 0 || floor >= Floors(level)) return "Nhà chưa có tầng này.";
        var room = Bounds(level); if (ProblemOfWalls(plan, room) is { } wrong) return wrong;
        var (walls, openings) = Cut(plan); List<Area> kept = [], solid = [.. walls];
        if (floor == 0) kept.Add(hallway); if (Floors(level) > 1) { solid.Add(Stairs); if (GoesUp(level, floor)) kept.Add(footing); if (floor > 0) kept.Add(landing); }
        if (walls.Any(w => kept.Any(k => k.Overlaps(w)) || (Floors(level) > 1 && Stairs.Overlaps(w)))) return "Tường đang chắn cửa chính hoặc cầu thang.";
        if (items.Count > MaxItems) return $"Mỗi tầng đặt được nhiều nhất {MaxItems} món.";
        List<Area> placed = [];
        foreach (var i in items)
        {
            if (!Sizes.TryGetValue(i.Kind, out var size) || i.Turn is < 0 or > 3 || !double.IsFinite(i.X) || !double.IsFinite(i.Z)) return "Món đồ không hợp lệ.";
            var s = Space(i); if (s.X0 < room.X0 - 0.03 || s.Z0 < room.Z0 - 0.03 || s.X1 > room.X1 + 0.03 || s.Z1 > room.Z1 + 0.03) return "Có món đồ nằm ngoài nhà.";
            if (size.W == 0) { if (i.Kind == "picture" && !Hangs(i, room, walls)) return "Tranh phải treo sát tường."; if (i.Kind == "rug" && Floors(level) > 1 && s.Overlaps(Stairs)) return "Thảm không trải được dưới cầu thang."; continue; }
            if (kept.Any(k => k.Overlaps(s))) return "Phải chừa lối đi trước cửa chính và hai đầu cầu thang.";
            if (solid.Any(w => w.Overlaps(s))) return "Có món đồ chạm vào tường hoặc cầu thang."; if (openings.Any(o => o.Overlaps(s))) return "Có món đồ chắn cửa phòng."; if (placed.Any(p => p.Overlaps(s))) return "Có hai món đồ chồng lên nhau.";
            placed.Add(s);
        }
        solid.AddRange(placed); return Closed(level, floor, room, solid) ? "Có chỗ bị bịt kín, không đi vào được. Hãy mở cửa hoặc dời đồ." : null;
    }
    private static string? ProblemOfWalls(RoomPlan plan, Area room)
    {
        if (plan.Walls.Length > MaxWalls || plan.Doors.Length > MaxDoors) return "Quá nhiều tường hoặc cửa trong một tầng.";
        if (plan.Walls.Any(w => w.Length != 4 || w.Any(v => !double.IsFinite(v))) || plan.Doors.Any(d => d.Length != 2 || d.Any(v => !double.IsFinite(v)))) return "Bản vẽ tường không hợp lệ.";
        foreach (var w in plan.Walls)
        {
            if (Math.Abs(w[0] - w[2]) > 1e-9 && Math.Abs(w[1] - w[3]) > 1e-9) return "Tường phải thẳng theo chiều nhà."; if (Math.Abs(w[2] - w[0]) + Math.Abs(w[3] - w[1]) < 0.3) return "Có đoạn tường quá ngắn.";
            if (Math.Min(w[0], w[2]) < room.X0 - 0.01 || Math.Max(w[0], w[2]) > room.X1 + 0.01 || Math.Min(w[1], w[3]) < room.Z0 - 0.01 || Math.Max(w[1], w[3]) > room.Z1 + 0.01) return "Có đoạn tường nằm ngoài nhà.";
        }
        if (plan.Doors.Any(d => !plan.Walls.Any(w => On(w, d)))) return "Cửa phải nằm trọn trên một bức tường.";
        for (var i = 0; i < plan.Doors.Length; i++) for (var k = 0; k < i; k++) if (Math.Abs(plan.Doors[i][0] - plan.Doors[k][0]) + Math.Abs(plan.Doors[i][1] - plan.Doors[k][1]) < DoorWidth) return "Hai cửa quá sát nhau.";
        return null;
    }
    internal static bool Hangs(PlacedItem i, Area room, List<Area> walls)
    {
        // Its back is towards the wall: at turn 0 the wall lies at lower z.
        var (dx, dz) = i.Turn switch { 1 => (-1, 0), 2 => (0, 1), 3 => (1, 0), _ => (0, -1) }; double x = i.X + dx * 0.08, z = i.Z + dz * 0.08;
        return x < room.X0 || x > room.X1 || z < room.Z0 || z > room.Z1 || walls.Any(w => x > w.X0 && x < w.X1 && z > w.Z0 && z < w.Z1);
    }
    /// <summary>Walks through the floor from its entrance; true when more than a corner cannot be reached.</summary>
    private static bool Closed(int level, int floor, Area room, List<Area> solid)
    {
        int nx = (int)Math.Round((room.X1 - room.X0) / Grid), nz = (int)Math.Round((room.Z1 - room.Z0) / Grid); var free = new bool[nx, nz]; var left = 0;
        for (var i = 0; i < nx; i++) for (var k = 0; k < nz; k++)
        {
            double x = room.X0 + (i + 0.5) * Grid, z = room.Z0 + (k + 0.5) * Grid;
            free[i, k] = x > room.X0 + Body && x < room.X1 - Body && z > room.Z0 + Body && z < room.Z1 - Body && !solid.Any(s => x > s.X0 - Body && x < s.X1 + Body && z > s.Z0 - Body && z < s.Z1 + Body); if (free[i, k]) left++;
        }
        (int, int) Cell((double X, double Z) p) => ((int)((p.X - room.X0) / Grid), (int)((p.Z - room.Z0) / Grid));
        var start = Cell(floor == 0 ? Entrance : Head); if (!free[start.Item1, start.Item2]) return true;
        var queue = new Queue<(int I, int K)>(); queue.Enqueue(start); free[start.Item1, start.Item2] = false; left--;
        while (queue.TryDequeue(out var c)) foreach (var (di, dk) in new[] { (1, 0), (-1, 0), (0, 1), (0, -1) }) { var (i, k) = (c.I + di, c.K + dk); if (i < 0 || k < 0 || i >= nx || k >= nz || !free[i, k]) continue; free[i, k] = false; left--; queue.Enqueue((i, k)); }
        if (GoesUp(level, floor)) { var foot = Cell(Foot); if (free[foot.Item1, foot.Item2]) return true; }
        return left * Grid * Grid > Pocket;
    }
}
