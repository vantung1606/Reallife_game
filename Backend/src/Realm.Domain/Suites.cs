namespace Realm.Domain;

/// <summary>A kind of flat or hotel room. Half: half the width and half the depth in metres. Price: cents for a square metre when it is sold, or for a night.</summary>
public sealed record SuiteKind(string Code, string Name, bool Hotel, double X, double Z, int Rooms, long Price)
{
    public int Area => (int)Math.Round(4 * X * Z);
}
/// <summary>Walls, furniture and size of one flat, in its own coordinates: the door to the corridor at (0, -Z), the windows and the balcony at +Z.</summary>
public sealed record SuiteLayout(double X, double Z, RoomPlan Plan, IReadOnlyList<PlacedItem> Items);

/// <summary>Flats in the tall houses and rooms in hotels: which there are on every floor, what they cost, and how they are laid out. Nothing of it is stored; the same building always has the same flats.</summary>
public static class Suites
{
    public static readonly SuiteKind[] Kinds =
    [
        new("studio", "Căn studio", false, 3.6, 4.8, 1, 1100), new("one", "Căn một phòng ngủ", false, 4.4, 5, 2, 1150), new("two", "Căn hai phòng ngủ", false, 5.8, 5.4, 3, 1200), new("three", "Căn ba phòng ngủ", false, 6.6, 6.6, 4, 1250), new("penthouse", "Penthouse", false, 7.6, 7, 4, 1700),
        new("standard", "Phòng tiêu chuẩn", true, 3.4, 4.2, 1, 800), new("deluxe", "Phòng cao cấp", true, 3.9, 4.8, 1, 1400), new("family", "Phòng gia đình", true, 4.8, 5, 1, 2000), new("vip", "Phòng VIP", true, 5, 5.4, 2, 4000), new("president", "Phòng tổng thống", true, 7.4, 6.8, 4, 9000)
    ];
    public static SuiteKind Kind(string code) => Kinds.First(k => k.Code == code);
    /// <summary>A night in a hotel is a day of the city; flats are let by real days.</summary>
    public const double NightMinutes = 1440 / CityClock.Rate / 60; public const int DepositDays = 3, MostNights = 14; public static readonly int[] Terms = [1, 7, 30];
    public static readonly (string Name, int Wall, int Floor)[] Styles = [("Ấm áp", 0, 0), ("Tối giản", 1, 1), ("Bắc Âu", 2, 2), ("Hiện đại", 3, 3)];
    public static readonly string[] Qualities = ["Cơ bản", "Tiện nghi", "Cao cấp"];

    /// <summary>The kinds on one floor, from door 1 on. The higher, the larger; the best are under the roof.</summary>
    public static string[] On(bool hotel, int floor, int floors)
    {
        var top = floors - 1; if (hotel) return floor == top && top > 2 ? ["president", "vip"] : floor >= top - 1 && top > 4 ? ["vip", "family", "deluxe", "vip"] : ["standard", "deluxe", "family", "deluxe", "standard", "standard"];
        return floor == top && top > 5 ? ["penthouse", "penthouse"] : floor > top * 0.66 ? ["three", "two", "one", "two"] : ["two", "studio", "one", "one", "studio", "two"];
    }
    /// <summary>501 is the first door on the fifth floor. floor counts from 0, the lobby.</summary>
    public static int Code(int floor, int door) => (floor + 1) * 100 + door;
    public static (int Floor, int Door) Split(int code) => (code / 100 - 1, code % 100);
    /// <summary>What a buyer pays: by size, and a little more for every floor of view.</summary>
    public static long Price(SuiteKind k, int floor) => (long)Math.Round(k.Area * k.Price * (1 + floor * 0.012) / 1000.0) * 1000;
    public static long RentADay(SuiteKind k, int floor) => (long)Math.Round(Price(k, floor) * 0.01 / 50.0) * 50;
    /// <summary>For a whole term; longer ones are cheaper by the day.</summary>
    public static long Rent(long day, int days) => day * days * (days >= 30 ? 80 : days >= 7 ? 90 : 100) / 100;
    /// <summary>Electricity, water and the caretaker, for the owner of a flat, by the real day.</summary>
    public static long Fees(SuiteKind k) => 50 + k.Area * 2;
    public static long Upgrade(SuiteKind k, int quality) => k.Area * (quality == 2 ? 180L : 420L); public static long Restyle(SuiteKind k) => k.Area * 60L;

    public const int MostItems = 60, ResalePercent = 50;
    /// <summary>Why a flat cannot be furnished like this, in words for the player; null when it can.</summary>
    public static string? Problem(SuiteLayout flat, IReadOnlyList<PlacedItem> items)
    {
        if (items.Count > MostItems) return $"Một căn đặt được nhiều nhất {MostItems} món."; Area room = new(-flat.X, -flat.Z, flat.X, flat.Z), hall = new(-0.6, -flat.Z, 0.6, -flat.Z + 1.45); var (walls, doors) = HomePlan.Cut(flat.Plan); List<Area> placed = [];
        foreach (var i in items)
        {
            if (!HomePlan.Sizes.TryGetValue(i.Kind, out var size) || i.Turn is < 0 or > 3 || !double.IsFinite(i.X) || !double.IsFinite(i.Z)) return "Món đồ không hợp lệ."; var s = HomePlan.Space(i); if (s.X0 < room.X0 - 0.03 || s.Z0 < room.Z0 - 0.03 || s.X1 > room.X1 + 0.03 || s.Z1 > room.Z1 + 0.03) return "Có món đồ nằm ngoài căn hộ.";
            if (size.W == 0) { if (i.Kind == "picture" && !HomePlan.Hangs(i, room, walls)) return "Tranh phải treo sát tường."; continue; } if (hall.Overlaps(s)) return "Phải chừa lối đi trước cửa chính."; if (walls.Any(w => w.Overlaps(s))) return "Có món đồ chạm vào tường."; if (doors.Any(o => o.Overlaps(s))) return "Có món đồ chắn cửa phòng."; if (placed.Any(p => p.Overlaps(s))) return "Có hai món đồ chồng lên nhau."; placed.Add(s);
        }
        // Everything that can be stood on has to be reached from the door, apart from a corner.
        const double grid = 0.1, body = 0.3, pocket = 1.6; int nx = (int)Math.Round(2 * flat.X / grid), nz = (int)Math.Round(2 * flat.Z / grid); var free = new bool[nx, nz]; var left = 0; List<Area> solid = [.. walls, .. placed];
        for (var i = 0; i < nx; i++) for (var k = 0; k < nz; k++) { double x = room.X0 + (i + 0.5) * grid, z = room.Z0 + (k + 0.5) * grid; if (free[i, k] = x > room.X0 + body && x < room.X1 - body && z > room.Z0 + body && z < room.Z1 - body && !solid.Any(s => x > s.X0 - body && x < s.X1 + body && z > s.Z0 - body && z < s.Z1 + body)) left++; }
        var start = (I: nx / 2, K: (int)(0.95 / grid)); if (!free[start.I, start.K]) return "Phải chừa lối đi trước cửa chính."; var queue = new Queue<(int I, int K)>([start]); free[start.I, start.K] = false; left--;
        while (queue.TryDequeue(out var c)) foreach (var (di, dk) in new[] { (1, 0), (-1, 0), (0, 1), (0, -1) }) { var (i, k) = (c.I + di, c.K + dk); if (i < 0 || k < 0 || i >= nx || k >= nz || !free[i, k]) continue; free[i, k] = false; left--; queue.Enqueue((i, k)); }
        return left * grid * grid > pocket ? "Có chỗ bị bịt kín, không đi vào được. Hãy dời bớt đồ." : null;
    }

    public static SuiteLayout Layout(SuiteKind k, int quality)
    {
        double X = k.X, Z = k.Z, b = -Z + 2.5, g = Z - 1.7; List<double[]> walls = [[-X, b, -1.1, b], [-1.1, -Z, -1.1, b], [-X, g, X, g]], doors = [[-1.1, -Z + 1.35], [0, g]]; var items = new List<PlacedItem>(); var taken = new List<Area>();
        double? left = k.Code is "studio" or "standard" or "deluxe" or "family" ? null : k.Code is "one" or "vip" ? -0.5 : k.Code == "two" ? -2.1 : -X + 4, right = k.Code == "two" ? 2.3 : k.Code is "three" or "penthouse" or "president" ? X - 4 : null; var split = k.Code is "three" or "penthouse" or "president";
        var middle = (b + g) / 2;
        if (left is { } l) { walls.Add([l, b, l, g]); if (l > -1.1) walls.Add([-1.1, b, l, b]); if (split) { walls.Add([-X, middle, l, middle]); doors.Add([l, b + 0.8]); doors.Add([l, g - 0.8]); } else doors.Add([l, b + 0.8]); }
        if (right is { } r) { walls.Add([r, b, r, g]); walls.Add([r, b, X, b]); doors.Add([r, g - 0.8]); }
        var plan = new RoomPlan([.. walls], [.. doors]); var (solid, open) = HomePlan.Cut(plan); taken.AddRange(solid); foreach (var o in open) taken.Add(o.X1 - o.X0 > o.Z1 - o.Z0 ? new(o.X0, o.Z0 - 0.62, o.X1, o.Z1 + 0.62) : new(o.X0 - 0.62, o.Z0, o.X1 + 0.62, o.Z1)); taken.Add(new(-0.62, -Z, 0.62, -Z + 1.5));
        // Leaves out what would stand in something else or in a doorway, so every kind can share one list.
        void Put(string kind, double x, double z, int turn = 0) { var i = new PlacedItem(kind, Math.Round(x, 2), Math.Round(z, 2), turn); if (kind is not ("rug" or "picture")) { var a = HomePlan.Space(i); if (a.X0 < -X - 0.01 || a.X1 > X + 0.01 || a.Z0 < -Z - 0.01 || a.Z1 > Z + 0.01 || taken.Any(t => t.Overlaps(a))) return; taken.Add(a); } items.Add(i); }
        void Bedroom(double x0, double x1, double z0, double z1, bool west, bool main)
        {
            var wall = west ? x0 : x1; var face = west ? 1 : 3; var s = west ? 1 : -1; var mid = (z0 + z1) / 2; Put(main ? "bed" : "singlebed", wall + s * 1.12, main ? mid + 0.1 : z1 - 0.7, face); Put("rug", wall + s * 2, mid + 0.2, 1); Put("wardrobe", wall + s * 0.36, z0 + 0.85, face); if (quality > 1) { Put("floorlamp", wall + s * 0.3, z1 - 0.3); Put("vanity", (x0 + x1) / 2 + s * 0.2, z1 - 0.32, 2); } else Put("cabinet", (x0 + x1) / 2, z1 - 0.32, 2); if (!main) Put("gamedesk", (x0 + x1) / 2 + s * 0.4, z0 + 0.46); Put("picture", wall + s * 0.05, mid + 0.1, face); if (quality > 2 && !split) Put("armchair", x0 + (x1 - x0) * 0.72, z0 + 0.55); if (quality > 2) Put("plant", west ? x1 - 0.35 : x0 + 0.35, z1 - 0.35);
        }
        // The bathroom: washing, bathing and the toilet behind a door of their own.
        Put(quality > 1 && X > 4 ? "bathtub" : "shower", quality > 1 && X > 4 ? -X + 0.9 : -X + 0.52, -Z + (quality > 1 && X > 4 ? 0.46 : 0.52)); Put("toilet", -X + 0.42, b - 0.42, 1); Put("basin", -1.95, -Z + 0.32); if (k.Hotel == false) Put("washer", -X + 1.9, b - 0.42, 2);
        // The kitchen, or in a small hotel room a luxury minibar espresso console with fridge.
        if (k.Code is "standard" or "deluxe" or "family") { Put("fridge", X - 0.42, -Z + 0.42, 3); Put("minibar", X - 0.32, -Z + 1.45, 3); Put("wardrobe", X - 0.36, -Z + 2.8, 3); } else { Put("kitchen", X - 1.62, -Z + 0.36); Put("fridge", X - 0.42, -Z + 1.25, 3); if (k.Hotel) { if (right is null) Put("minibar", X - 0.32, -Z + 2.18, 3); else Put("minibar", X - 3.42, -Z + 0.3, 0); } if (X > 5) { Put("dining", 1.6, -Z + 2.0); Put("chair", 1.2, -Z + 1.28); Put("chair", 2.0, -Z + 1.28); } }
        if (left is null)
        {
            Put("bed", -X + 1.12, b + 1.15, 1); Put("rug", -X + 2.4, b + 1.3, 1); if (k.Code == "family") { Put("singlebed", X - 1.1, b + 2.6, 3); Put("singlebed", X - 1.1, b + 1.35, 3); Put("tv", -X + 0.25, g - 0.95, 1); }
            else { if (!k.Hotel) Put("wardrobe", -X + 0.36, b + 2.8, 1); Put("tv", -X + 0.25, g - 0.95, 1); Put("sofa", X - 0.52, g - 1.15, 3); Put("coffeetable", X - 1.6, g - 1.15, 1); if (k.Hotel) Put("loungechair", X - 0.65, b + 1.15, 3); else Put("gamedesk", X - 0.46, b + 1.1, 3); }
        }
        else
        {
            if (split) { Bedroom(-X, left.Value, b, middle, true, false); Bedroom(-X, left.Value, middle, g, true, true); } else Bedroom(-X, left.Value, b, g, true, true); if (right is { } q) Bedroom(q, X, b, g, false, !split || k.Code != "three");
            double w0 = left.Value, w1 = right ?? X, cz = right is null ? g - 1.6 : middle + 0.2; Put("tv", w0 + 0.26, cz, 1); Put("sofa", w1 - 0.52, cz, 3); Put("coffeetable", w1 - 1.65, cz, 1); Put("rug", (w0 + w1) / 2 + 0.3, cz, 1); if (quality > 1) { if (right is not null) Put(k.Hotel ? "loungechair" : "armchair", (w0 + w1) / 2 + 0.6, cz - 1.55); Put("floorlamp", w1 - 0.3, cz + 1.4); } if (right is null) Put(k.Hotel ? "loungechair" : "gamedesk", w1 - 0.46, b + 1.05, 3);
            if (k.Hotel) { Put("chandelier", (w0 + w1) / 2, cz); if (X > 7) Put("sculpture", w0 + 0.55, g - 0.65); }
            if (X > 7) { Put("piano", w1 - 1.1, g - 0.4, 2); Put("fireplace", w0 + 0.3, b + 1.9, 1); Put("aquarium", w1 - 0.28, b + 1.2, 3); }
        }
        if (quality > 1) { Put("bookcase", X - 0.24, b + 0.5, 3); Put("plant", 0.95, b + 0.4); } if (quality > 2) { Put("aquarium", X - 0.28, g - 0.8, 3); Put("plant", 0.95, g - 0.4); Put("picture", 0.9, -Z + 0.04); }
        // The balcony, open to the air.
        Put("table", X - 1.3, Z - 0.9); Put("chair", X - 2.15, Z - 0.9, 1); Put("chair", X - 0.42, Z - 0.9, 3); Put("plant", -X + 0.4, Z - 0.42); Put("plant", -X + 1.1, Z - 0.42); if (quality > 1) Put("bench", -X + 2.6, Z - 0.4, 2);
        return new(X, Z, plan, items);
    }
}
