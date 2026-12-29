using Realm.Api.Homes;
using Realm.Domain;

namespace Realm.Api.World;

/// <summary>A piece of furniture in world coordinates; Turn counts quarter turns.</summary>
public sealed record Furniture(string Kind, double X, double Z, int Turn, int Color = 0);
/// <summary>A spot where a player can do something. Action: work, eat, rest, sit, light, wardrobe, wash, drink, cook, watch, read, up or down.</summary>
public sealed record Station(int Id, string Action, double X, double Z, double Yaw, string Label);

/// <summary>Stairs one walks on: height 0 at Foot, Rise at Head, along x or z. By is +1 on the floor they leave and -1 on the floor above, where they come out of a hole.</summary>
public sealed record Flight(Rect Area, bool AlongX, double Foot, double Head, double Rise, int By)
{
    /// <summary>How far along somebody is, from 0 at the foot to 1 at the head; null beside the stairs.</summary>
    public double? At(double x, double z) => x > Area.X0 && x < Area.X1 && z > Area.Z0 && z < Area.Z1 ? Math.Clamp(((AlongX ? x : z) - Foot) / (Head - Foot), 0, 1) : null;
}

/// <summary>One floor of a building. The server owns the layout, uses it for collision and sends it to the player who enters.</summary>
public sealed class Interior(string style, string name, string? job, bool isPrivate, Rect bounds, double height, int front, double doorX, double? middle = null)
{
    public static IReadOnlyDictionary<string, (double W, double D)> Sizes => HomePlan.Sizes;
    private readonly List<Furniture> items = [];
    private readonly List<Rect> solids = [];
    private readonly List<Station> stations = [];
    private readonly List<Rect> partitions = [], doorways = []; private readonly List<Flight> flights = []; private readonly List<PlacedItem> placed = [];
    public string Style { get; } = style;
    public string Name { get; } = name;
    public string? Job { get; } = job;
    public bool IsPrivate { get; } = isPrivate;
    public Rect Bounds { get; } = bounds;
    public double Height { get; } = height;
    /// <summary>+1 when the street side is towards higher z.</summary>
    public int Front { get; } = front;
    public double DoorX { get; } = doorX;
    public double DoorZ => Front > 0 ? Bounds.Z1 : Bounds.Z0;
    /// <summary>Which floor of a home this is, and what the owner chose for it.</summary>
    public int Floor { get; init; }
    public HomeDesign? Design { get; init; }
    /// <summary>The number of this flat or hotel room, or 0; and its paint and floor.</summary>
    public int Suite { get; init; } public (string Name, int Wall, int Floor) Finish { get; init; }
    /// <summary>Height of this floor above the ground floor, and the names of all floors a lift stops at.</summary>
    public double Above { get; init; }
    public IReadOnlyList<string> Storeys { get; init; } = [];
    public IReadOnlyList<Flight> Flights => flights;
    /// <summary>In front of the lift, in local coordinates.</summary>
    internal (double X, double Z)? Landing { get; set; }
    /// <summary>Moves what is put into the room sideways, to leave a strip free.</summary>
    internal double Aside { get; set; }
    /// <summary>Where someone stands who has just come in, by the door, the lift or up the stairs.</summary>
    public (double X, double Z) Inside => Floor > 0 ? World((Landing ?? HomePlan.Head).X, (Landing ?? HomePlan.Head).Z) : (DoorX, DoorZ - Front * 1.3);
    public IReadOnlyList<Furniture> Items => items;
    public IReadOnlyList<Station> Stations => stations;
    public (double X, double Z, double Yaw)? Staff { get; private set; }

    internal (double X, double Z) World(double x, double z) => ((Bounds.X0 + Bounds.X1) / 2 + (x + Aside) * Front, (middle ?? (Bounds.Z0 + Bounds.Z1) / 2) + z * Front);
    /// <summary>Local coordinates: the room's centre, or that of the first house, is 0,0 and +z points to the street.</summary>
    internal void Put(string kind, double x, double z, int turn = 0, int color = 0)
    {
        placed.Add(new(kind, x + Aside, z, turn)); var (wx, wz) = World(x, z); var t = (turn + (Front > 0 ? 0 : 2)) % 4; items.Add(new(kind, Math.Round(wx, 3), Math.Round(wz, 3), t, color));
        var (w, d) = Sizes[kind]; if (w == 0) return; if (t % 2 == 1) (w, d) = (d, w);
        solids.Add(new(wx - w / 2, wz - d / 2, wx + w / 2, wz + d / 2));
    }
    private Rect Turned(Area r) { var (a, b) = (World(r.X0, r.Z0), World(r.X1, r.Z1)); return new(Math.Round(Math.Min(a.X, b.X), 3), Math.Round(Math.Min(a.Z, b.Z), 3), Math.Round(Math.Max(a.X, b.X), 3), Math.Round(Math.Max(a.Z, b.Z), 3)); }
    internal void Solid(Area r) => solids.Add(Turned(r));
    internal void Wall(Area r) { var w = Turned(r); partitions.Add(w); solids.Add(w); }
    internal void Doorway(Area r) => doorways.Add(Turned(r));
    /// <summary>Stairs with railings on both sides; when by is 0 (middle floors), both ends stay open so players can walk up or down.</summary>
    internal void Stair(Area a, bool alongX, double foot, double head, double rise, int by)
    {
        const double t = 0.06; var (fx, fz) = World(alongX ? foot : 0, alongX ? 0 : foot); var (hx, hz) = World(alongX ? head : 0, alongX ? 0 : head); flights.Add(new(Turned(a), alongX, Math.Round(alongX ? fx : fz, 3), Math.Round(alongX ? hx : hz, 3), rise, by));
        if (alongX) { Solid(new(a.X0, a.Z0 - t, a.X1, a.Z0)); Solid(new(a.X0, a.Z1, a.X1, a.Z1 + t)); if (by != 0) { var end = by > 0 ? head : foot; Solid(new(end - t, a.Z0, end + t, a.Z1)); } }
        else { Solid(new(a.X0 - t, a.Z0, a.X0, a.Z1)); Solid(new(a.X1, a.Z0, a.X1 + t, a.Z1)); if (by != 0) { var end = by > 0 ? head : foot; Solid(new(a.X0, end - t, a.X1, end + t)); } }
    }
    /// <summary>+1 or -1 when somebody on the stairs belongs to the next floor by now, otherwise 0.</summary>
    public int Passing(double x, double z) { foreach (var f in flights) if (f.At(x, z) is { } t && f.By != 0 && (f.By > 0 ? t > 0.5 : t < 0.38)) return f.By; return 0; }
    /// <summary>Direction-aware crossing check supporting two-way middle-floor flights (By == 0).</summary>
    public int Passing(double x, double z, double fromX, double fromZ, ref int stairFrom)
    {
        foreach (var f in flights)
        {
            var cur = f.At(x, z);
            if (cur is not { } t) continue;
            if (f.By != 0) { stairFrom = 0; if (f.By > 0 ? t > 0.5 : t < 0.38) return f.By; return 0; }
            if (f.At(fromX, fromZ) is null || stairFrom == 0) stairFrom = t > 0.5 ? -1 : 1;
            if (stairFrom > 0 && t > 0.55) { stairFrom = 0; return 1; }
            if (stairFrom < 0 && t < 0.45) { stairFrom = 0; return -1; }
            return 0;
        }
        stairFrom = 0;
        return 0;
    }
    /// <summary>Lets everybody use the seats, and upstairs also books and screens. On the ground floor the chairs belong to the people who live and work here.</summary>
    internal void UseSeats() { Aside = 0; UseFurniture([.. placed.Where(p => p.Kind is "sofa" or "bench" || Floor > 0 && p.Kind is "chair" or "tv" or "shelf").Where(p => { var (px, pz) = World(p.X, p.Z); return !Held.Any(h => Math.Abs(h.X - px) + Math.Abs(h.Z - pz) < 1.2); })], true); }
    /// <summary>Adds the spots from which a person can use the furniture of a home; call when everything is in place.</summary>
    /// <param name="apart">Leave out a spot that somebody at the next piece would stand on.</param>
    internal void UseFurniture(IReadOnlyList<PlacedItem> list, bool apart = false)
    {
        foreach (var i in list)
        {
            var (action, label) = i.Kind switch { "singlebed" or "bed" => ("rest", "Nằm nghỉ"), "chair" or "sofa" or "bench" or "armchair" => ("sit", "Ngồi xuống"), "wardrobe" => ("wardrobe", "Mở tủ quần áo"), "vanity" => ("wardrobe", "Soi gương, thay đồ"), "shower" => ("wash", "Tắm"), "bathtub" => ("wash", "Ngâm bồn"), "fridge" => ("drink", "Uống nước"), "kitchen" => ("cook", "Nấu ăn"), "tv" => ("watch", "Xem tivi"), "aquarium" => ("watch", "Ngắm cá"), "fireplace" => ("watch", "Sưởi ấm"), "gamedesk" => ("watch", "Chơi điện tử"), "piano" => ("watch", "Chơi đàn"), "shelf" or "bookcase" => ("read", "Đọc sách"), _ => ("", "") }; if (action == "") continue;
            var (w, d) = Sizes[i.Kind]; const double reach = 0.42;
            // In front of the piece where possible, otherwise beside it: whichever place is free.
            (double U, double V, int Look)[] spots = action == "rest" ? [(w / 2 + reach, 0.1, 3), (-w / 2 - reach, 0.1, 1), (0, d / 2 + reach, 2)] : [(0, d / 2 + reach, 2), (w / 2 + reach, 0, 3), (-w / 2 - reach, 0, 1)];
            foreach (var (u, v, look) in spots)
            {
                var (dx, dz) = i.Turn switch { 1 => (v, -u), 2 => (-u, -v), 3 => (-v, u), _ => (u, v) }; var (x, z) = World(i.X + dx, i.Z + dz); var (rx, rz) = Resolve(x, z);
                if (Math.Abs(rx - x) > 1e-6 || Math.Abs(rz - z) > 1e-6 || apart && stations.Any(q => Math.Abs(q.X - x) < 0.4 && Math.Abs(q.Z - z) < 0.4)) continue;
                Spot(action, i.X + dx, i.Z + dz, (look + i.Turn) % 4, label); if (action == "sit") { var (sx, sz) = World(i.X, i.Z); seats[stations[^1].Id] = (sx, sz, (i.Turn + (Front > 0 ? 0 : 2)) * Math.PI / 2); } break;
            }
        }
    }
    private readonly Dictionary<int, (double X, double Z, double Yaw)> seats = [];
    public (double X, double Z, double Yaw) Seat(Station s) => seats[s.Id];
    /// <param name="look">Direction to face, in quarter turns from +z.</param>
    internal void Spot(string action, double x, double z, int look, string label) { var (wx, wz) = World(x, z); stations.Add(new(stations.Count + Floor * 1000, action, Math.Round(wx, 3), Math.Round(wz, 3), (look + (Front > 0 ? 0 : 2)) * Math.PI / 2, label)); }
    /// <summary>People of the hospital who stand at their own places: the stop they serve, and where.</summary>
    public IReadOnlyList<(string Role, double X, double Z, double Yaw)> Medics => medics; private readonly List<(string, double, double, double)> medics = [];
    internal void Medic(string role, double x, double z) { var (wx, wz) = World(x, z); medics.Add((role, wx, wz, Front > 0 ? 0 : Math.PI)); }
    /// <summary>Places where people are who stay for a while: in a bed of the hospital, or behind bars. Yaw as they look.</summary>
    public IReadOnlyList<(double X, double Z, double Yaw, string Motion)> Held => held; private readonly List<(double, double, double, string)> held = [];
    internal void Patient(Furniture bed) => held.Add((bed.X, bed.Z, bed.Turn * Math.PI / 2, "lie"));
    internal void Hold(double x, double z, string motion, int look) { var (wx, wz) = World(x, z); held.Add((wx, wz, (look + (Front > 0 ? 0 : 2)) * Math.PI / 2, motion)); }
    internal void Clerk(double x, double z) { var (wx, wz) = World(x, z); Staff = (wx, wz, Front > 0 ? 0 : Math.PI); }

    /// <summary>The same rules as in the browser: slide out of furniture, then stay within the walls.</summary>
    public (double X, double Z) Resolve(double x, double z, double radius = 0.3)
    {
        foreach (var r in solids)
        {
            double left = x - (r.X0 - radius), right = r.X1 + radius - x, top = z - (r.Z0 - radius), bottom = r.Z1 + radius - z;
            if (left <= 0 || right <= 0 || top <= 0 || bottom <= 0) continue;
            var least = Math.Min(Math.Min(left, right), Math.Min(top, bottom));
            if (least == left) x -= left; else if (least == right) x += right; else if (least == top) z -= top; else z += bottom;
        }
        return (Math.Clamp(x, Bounds.X0 + radius, Bounds.X1 - radius), Math.Clamp(z, Bounds.Z0 + radius, Bounds.Z1 - radius));
    }
    public bool AtDoor(double x, double z) => Floor == 0 && Math.Abs(x - DoorX) < 1.3 && Math.Abs(z - DoorZ) < 1.5;
    public Station? StationAt(double x, double z) => stations.Where(s => Distance(s, x, z) < 1.1).MinBy(s => Distance(s, x, z));
    public static double Distance(Station s, double x, double z) => Math.Sqrt((s.X - x) * (s.X - x) + (s.Z - z) * (s.Z - z));

    public object View() => new { Style, Name, Job, Bounds.X0, Bounds.Z0, Bounds.X1, Bounds.Z1, Height, Front, DoorX, Floor, Above, Storeys, flights = flights.Select(f => new[] { f.Area.X0, f.Area.Z0, f.Area.X1, f.Area.Z1, f.AlongX ? 1 : 0, f.Foot, f.Head, f.Rise, f.By }), level = Design?.Level ?? 0, floors = Design is { } d ? HomePlan.Floors(d.Level) : 1, suite = Suite, floorStyle = Design?.FloorStyle ?? Finish.Floor, roomColor = Design?.RoomColor ?? Finish.Wall, items = Items.Select(i => new object[] { i.Kind, i.X, i.Z, i.Turn, i.Color }), Stations, partitions = partitions.Select(r => new[] { r.X0, r.Z0, r.X1, r.Z1 }), doorways = doorways.Select(r => new[] { r.X0, r.Z0, r.X1, r.Z1 }), solids = solids.Select(r => new[] { r.X0, r.Z0, r.X1, r.Z1 }) };
}

public static partial class InteriorPlan
{
    public const double DoorReach = 3.5;
    /// <summary>True when a person outside stands close to the front of the building.</summary>
    public static bool AtFront(Building b, double x, double z)
    {
        var f = b.Footprint; var out_ = b.Facing > 0 ? z - f.Z1 : f.Z0 - z;
        return out_ is >= 0 and <= DoorReach && x > f.X0 - 0.5 && x < f.X1 + 0.5;
    }

    /// <summary>The work there is in a building.</summary>
    public static string? JobAt(Lot lot) => Shape(lot, HomeDesign.Starter).Job;
    private static (string Style, string Name, string? Job, double W, double D, double H) Shape(Lot lot, HomeDesign home)
    {
        var b = lot.Building ?? throw new ArgumentException("The lot has no building.");
        return lot.Kind switch
        {
            "hospital" => ("hospital", "Khoa nội trú", "nurse_aide", 28d, 22d, 4d), "school" => ("school", "Phòng học", "tutor", 26, 19, 4), "mall" or "shop" => ("mall", "Siêu thị", "stocker", lot.Kind == "shop" ? 24 : 28, lot.Kind == "shop" ? 16 : 22, lot.Kind == "shop" ? 4 : 4.4),
            "post_office" => ("post", "Sảnh bưu điện", "mail_sorter", 24, 18, 4), "city_hall" or "court" or "land_registry" or "police" => ("civic", "Phòng tiếp dân", "clerk", 24, 18, 4), "bank" => ("office", "Sàn giao dịch", "office", 26, 20, 4),
            "hotel" => ("hotel", "Khách sạn", null, 28, 20, 4.4), "casino" => ("casino", "Casino", null, 30, 22, 5), "garage" => ("factory", "Gara sửa xe", null, 28, 16, 5.2), "pet_center" => ("hall", "Trung tâm thú cưng", null, 24, 17, 4), "bar" => ("bar", "CLB Bi-a & Bar", "bartender", 30, 22, 4.8), "utility" => ("factory", "Xưởng kỹ thuật", "packer", 30, 22, 5.2), "bus_station" or "fire_station" or "military" => ("hall", "Sảnh chờ", null, 24, 17, 4),
            _ => b.Style switch
            {
                "cottage" => ("cottage", "Nhà", null, StarterHome.Width, StarterHome.Depth + HomePlan.Back(home.Level), HomePlan.Floors(home.Level) > 1 ? HomeStorey : StarterHome.Height), "tower" => ("office", "Văn phòng", "office", 26, 20, 4), "shophouse" => ("cafe", "Quán cà phê", "barista", 22, 15, 4), "industrial" => ("factory", "Nhà xưởng", "packer", 30, 22, 5.2), "apartment" => ("lobby", "Chung cư", null, 26, 19, 4),
                _ => ("home", "Nhà ở", (string?)null, 13, 11, 3.2)
            }
        };
    }

    public static Interior For(Lot lot, HomeDesign? home = null, int floor = 0)
    {
        home ??= HomeDesign.Starter; var b = lot.Building ?? throw new ArgumentException("The lot has no building."); var (style, name, job, w, d, h) = Shape(lot, home);
        var f = b.Footprint; double rw = Math.Min(w, f.Width - 0.6), rd = Math.Min(d, f.Depth - 0.6), cx = (f.X0 + f.X1) / 2;
        // The room sits behind the front wall of the building.
        var bounds = b.Facing > 0 ? new Rect(cx - rw / 2, f.Z1 - 0.3 - rd, cx + rw / 2, f.Z1 - 0.3) : new Rect(cx - rw / 2, f.Z0 + 0.3, cx + rw / 2, f.Z0 + 0.3 + rd);
        if (style != "cottage") return Storey(lot, b, style, lot.Name ?? $"{name}, {lot.Number} {lot.Street}", job, bounds, h, cx, floor);
        var room = new Interior(style, lot.Name is null ? $"{name}, {lot.Number} {lot.Street}" : lot.Name, job, style is "home" or "cottage", bounds, h, b.Facing, cx, (b.Facing > 0 ? bounds.Z1 : bounds.Z0) - b.Facing * HomePlan.Front) { Floor = floor, Above = floor * HomeStorey, Design = home };
        {
            var list = home.Items.Where(i => i.Floor == floor).ToArray(); var (walls, gaps) = HomePlan.Cut(home.Plan(floor)); foreach (var part in walls) room.Wall(part); foreach (var gap in gaps) room.Doorway(gap);
            var floors = HomePlan.Floors(home.Level); if (floors > 1) room.Stair(HomePlan.Stairs, true, HomePlan.Stairs.X1, HomePlan.Stairs.X0, HomeStorey, floor == 0 ? 1 : floor + 1 < floors ? 0 : -1); foreach (var i in list) room.Put(i.Kind, i.X, i.Z, i.Turn, i.Color);
            if (floor == 0) room.Spot("light", -1.45, 3.2, 0, "Bật hoặc tắt đèn"); else room.Spot("light", HomePlan.Head.X, -3.6, 0, "Bật hoặc tắt đèn");
            if (floor + 1 < floors) room.Spot("up", HomePlan.Foot.X, HomePlan.Foot.Z, 3, $"Lên tầng {floor + 2}"); if (floor > 0) room.Spot("down", HomePlan.Head.X, HomePlan.Head.Z, 1, floor == 1 ? "Xuống tầng trệt" : $"Xuống tầng {floor}");
            room.UseFurniture(list);
        }
        return room;
    }
    /// <summary>From one floor of a player's house to the next; the same as STOREY in the browser.</summary>
    private const double HomeStorey = 3.1;

    /// <summary>A floor of any other building. The ground floor is what the building is for; stairs and a lift lead on.</summary>
    private static Interior Storey(Lot lot, Building b, string style, string name, string? job, Rect bounds, double height, double door, int floor)
    {
        var floors = Storeys(style, b, bounds.Width, bounds.Depth); if (floor < 0 || floor >= floors.Count) throw new ArgumentOutOfRangeException(nameof(floor)); var (theme, title) = floors[floor]; double x = bounds.Width / 2, z = bounds.Depth / 2;
        var room = new Interior(floor == 0 ? style : theme, floor == 0 ? name : $"{title}, tầng {floor + 1}, {lot.Name ?? $"{lot.Number} {lot.Street}"}", floor == 0 ? job : null, style == "home", bounds, floor == 0 ? height : Upper, b.Facing, door) { Floor = floor, Above = floor == 0 ? 0 : height + Slab + (floor - 1) * (Upper + Slab), Storeys = [.. floors.Select(s => s.Name)] };
        var climb = floors.Count > 1; if (climb) Core(room, x, z, floor, floors.Count, height);
        // Small buildings have their stairs on one side, big ones a lounge opposite so that the main room stays in the middle.
        if (style == "bar") { FurnishBilliardsHall(room, floor, x, z, climb); room.UseSeats(); return room; }
        var small = x < 9.5; var inner = small ? climb ? x - Side / 2 : x : x - Side; room.Aside = small && climb ? -Side / 2 : 0;
        if (floor == 0 && lot.Kind == "police") FurnishPolice(room, inner, z); else if (floor == 0 && lot.Kind == "garage") FurnishGarage(room, inner, z); else if (floor == 0 && lot.Kind == "pet_center") FurnishPets(room, inner, z); else if (floor == 0 && style is "lobby" or "hotel" && floor == 0) FurnishLobby(room, style == "hotel", x, z); else if (floor == 0 && style == "casino") FurnishCasino(room, x, z); else if (theme == "corridor") FurnishCorridor(room, lot, x, z, floor, floors.Count); else if (floor == 0) Furnish(room, style, inner, z); else { FurnishUpper(room, theme, inner, z); if (style == "hotel" && theme == "canteen" && inner > 6) { room.Put("chandelier", -inner * 0.42, 1.0); room.Put("chandelier", inner * 0.42, 1.0); room.Put("minibar", 3.3, -z + 1.4, 2); room.Put("sculpture", -inner + 0.85, z - 0.85); } }
        if (theme == "ward" || floor == 0 && style == "hospital") foreach (var i in room.Items.Where(i => i.Kind == "hospitalbed").ToArray()) room.Patient(i); room.Aside = 0; if (!small && theme is not ("roof" or "corridor") && !(floor == 0 && (style is "lobby" or "hotel" or "casino" || lot.Kind == "police"))) Lounge(room, x, z, climb, style); room.UseSeats(); return room;
    }

    /// <summary>Multi-floor Billiards &amp; Bar Club: every floor hosts real playable pool tables (13 total across floors 1–4).</summary>
    private static void FurnishBilliardsHall(Interior r, int floor, double x, double z, bool climb)
    {
        var innerRight = climb ? x - Side : x - 0.6;
        void AddPoolTable(int id, double tx, double tz, int turn, int cloth)
        {
            r.Put("pooltable", tx, tz, turn, cloth);
            var label = $"Bàn bi-a #{id}";
            if (turn % 2 == 0)
            {
                r.Spot("billiard", tx, tz + 1.18, 2, label);
                r.Spot("billiard", tx, tz - 1.18, 0, label);
            }
            else
            {
                r.Spot("billiard", tx - 1.72, tz, 1, label);
                r.Spot("billiard", tx + 1.72, tz, 3, label);
            }
        }
        if (floor == 0)
        {
            // Floor 1: Cocktail bar along back-left, lounge seating, DJ corner, and 3 grand emerald tables (1–3).
            double left = -x + 2.4, back = -z;
            for (var k = 0; k < 2; k++) { r.Put("cocktailbar", left + k * 2.4, back + 2.3); r.Put("bottles", left + k * 2.4, back + 0.25); }
            var till = left + 1.2;
            r.Clerk(till, back + 1.3);
            r.Spot("menu", till, back + 3.1, 2, "Gọi đồ uống");
            r.Spot("work", left + 3.2, back + 1.25, 0, "Pha đồ uống");
            foreach (var at in new[] { -1.2, -0.3, 0.6, 1.5 }) r.Put("stool", till + at, back + 3.2, 2);
            r.Put("djbooth", -x + 7.8, back + 1.6);
            r.Medic("dj", -x + 7.8, back + 0.75);
            r.Put("speaker", -x + 5.7, back + 0.9);
            r.Put("speaker", -x + 9.9, back + 0.9);
            var cx = Math.Min(0.8, (innerRight - x) * 0.5 + 1.2);
            double[] cols = x >= 11 ? [-x + 3.6, cx, Math.Min(innerRight - 2.3, cx + 4.8)] : [-x + 3.2, Math.Min(innerRight - 2.1, -x + 7.6)];
            for (var i = 0; i < Math.Min(3, cols.Length); i++) AddPoolTable(i + 1, cols[i], Math.Min(z - 3.6, 1.6), 0, 0);
            r.Put("sofa", -x + 0.65, z - 2.0, 1);
            r.Put("coffeetable", -x + 1.8, z - 2.0, 1);
            r.Put("plant", -x + 0.5, z - 0.5);
            r.Put("plant", innerRight - 0.4, z - 0.5);
            r.Put("camera", -x + 0.12, z - 0.4, 1);
            return;
        }

        if (floor is 1 or 2)
        {
            // Floors 2 & 3: 4 tournament-spaced pool tables per floor (4–7 emerald, 8–11 tournament blue).
            var firstId = floor == 1 ? 4 : 8;
            var cloth = floor == 1 ? 0 : 1;
            var xSpan = innerRight + x - 2.4;
            var xMid = (-x + innerRight) * 0.5;
            var dx = Math.Max(2.2, Math.Min(4.0, xSpan * 0.27));
            var zBack = -z + Math.Max(2.8, z * 0.52);
            var zFront = z - Math.Max(2.8, z * 0.48);
            AddPoolTable(firstId, xMid - dx, zBack, 0, cloth);
            AddPoolTable(firstId + 1, xMid + dx, zBack, 0, cloth);
            AddPoolTable(firstId + 2, xMid - dx, zFront, 0, cloth);
            AddPoolTable(firstId + 3, xMid + dx, zFront, 0, cloth);
            r.Put("sofa", -x + 0.65, -1.6, 1);
            r.Put("sofa", -x + 0.65, 2.2, 1);
            r.Put("floorlamp", -x + 0.5, -3.5);
            r.Put("floorlamp", -x + 0.5, 4.1);
            r.Put("plant", -x + 0.5, z - 0.55);
            r.Put("plant", innerRight - 0.45, z - 0.55);
            r.Put("picture", xMid, -z + 0.04);
            r.Put("chandelier", xMid, 0);
            return;
        }

        // Floor 4: VIP Penthouse Bi-a — 2 royal burgundy tables (12–13), minibar, velvet lounge, chandelier.
        var mid = (-x + innerRight) * 0.5;
        var spread = Math.Max(2.4, Math.Min(3.9, (innerRight + x) * 0.24));
        AddPoolTable(12, mid - spread, -0.4, 0, 2);
        AddPoolTable(13, mid + spread, -0.4, 0, 2);
        r.Put("chandelier", mid - spread, -0.4);
        r.Put("chandelier", mid + spread, -0.4);
        r.Put("minibar", mid, -z + 0.85);
        r.Medic("bartender", mid, -z + 1.65);
        r.Spot("menu", mid, -z + 2.35, 2, "Gọi đồ uống VIP");
        r.Put("rug", mid, z - 2.3);
        r.Put("sofa", mid - 1.5, z - 1.1, 2);
        r.Put("sofa", mid + 1.5, z - 1.1, 2);
        r.Put("coffeetable", mid, z - 2.1, 0);
        r.Put("displaycase", -x + 0.7, -z + 3.0, 1);
        r.Put("sculpture", -x + 0.85, z - 0.9);
        r.Put("plant", innerRight - 0.55, z - 0.6);
    }

    /// <summary>A desk where cases are settled, files behind it, a row of benches to wait on, and officers.</summary>
    private static void FurnishPolice(Interior r, double x, double z)
    {
        for (var at = -x + 1.2; at < x - 2.4; at += 2) r.Put("counter", at, -z + 3.6); for (var at = -x + 1.4; at < x - 1; at += 2.6) { r.Put("shelf", at, -z + 0.35); r.Spot("work", at, -z + 1.2, 2, "Xếp hồ sơ"); }
        r.Clerk(-1.2, -z + 2.7); r.Medic("desk", 1.6, -z + 2.7); r.Spot("police", 1.6, -z + 4.7, 2, "Xử lý vi phạm"); r.Medic("guard", x - 1, z - 1.4); Cell(r, x + Side, z);
        foreach (var s in new[] { -1, 1 }) { for (var k = 0; k < 3; k++) r.Put("bench", s * (x * 0.55), z - 1.5 - k * 1.5, 2); r.Put("plant", s * (x - 0.4), z - 0.5); r.Put("picture", s * x * 0.5, -z + 0.03); }
    }
    private static void FurnishGarage(Interior r, double x, double z)
    {
        r.Put("counter", -1, z - 4); r.Put("counter", 1, z - 4); r.Clerk(0, z - 4.9); r.Spot("garage", 0, z - 3, 2, "Sửa xe"); foreach (var s in new[] { -1, 1 }) { r.Put("shelf", s * (x - 0.3), -z + 2, s > 0 ? 3 : 1); r.Put("machine", s * x * 0.6, -z + 1.6); r.Put("crate", s * (x - 1), z - 1.4); r.Put("bench", s * x * 0.5, z - 0.6, 2); }
    }
    private static void FurnishPets(Interior r, double x, double z)
    {
        r.Put("counter", -1, -z + 2.4); r.Put("counter", 1, -z + 2.4); r.Clerk(0, -z + 1.5); r.Spot("pets", 0, -z + 3.5, 2, "Nhận nuôi thú cưng"); r.Put("shelf", -x * 0.5, -z + 0.3); r.Put("shelf", x * 0.5, -z + 0.3); r.Put("aquarium", x - 1.4, -z + 0.4);
        foreach (var s in new[] { -1, 1 }) { r.Put("rug", s * x * 0.55, 0.4); r.Put("bench", s * x * 0.55, z - 0.6, 2); r.Put("plant", s * (x - 0.4), z - 0.5); }
    }
    /// <param name="x">Half the width.</param><param name="z">Half the depth.</param>
    private static void Furnish(Interior r, string style, double x, double z)
    {
        switch (style)
        {
            case "office":
                r.Put("counter", -1, z - 3.6); r.Put("counter", 1, z - 3.6); r.Clerk(0, z - 4.5);
                for (var i = 0; i < Columns(x, 2.7); i++) for (var row = 0; row < 4 && -z + 1.2 + row * 2.5 < z - 6; row++) foreach (var s in new[] { -1, 1 })
                {
                    double at = s * (1.9 + i * 2.7), back = -z + 1.2 + row * 2.5; r.Put("desk", at, back);
                    if ((i + row + (s > 0 ? 1 : 0)) % 2 == 0) r.Spot("work", at, back + 0.85, 2, "Nhập số liệu"); else r.Put("chair", at, back + 0.75, 2);
                }
                foreach (var s in new[] { -1, 1 }) { r.Put("plant", s * (x - 0.4), z - 0.5); r.Put("sofa", s * (x - 0.6), z - 2.4, s > 0 ? 3 : 1); }
                break;
            case "civic" or "post":
                for (var at = -x + 1.2; at < x - 2.4; at += 2) r.Put("counter", at, -z + 3.6);
                for (var at = -x + 1.4; at < x - 1; at += 2.6) { r.Put(style == "post" ? "sorter" : "shelf", at, -z + 0.35); r.Spot("work", at, -z + 1.2, 2, style == "post" ? "Chia thư vào ô" : "Xếp hồ sơ"); }
                r.Clerk(-1.2, -z + 2.7);
                foreach (var s in new[] { -1, 1 }) { for (var k = 0; k < 2; k++) r.Put("bench", s * (x * 0.55), z - 1.5 - k * 1.6, 2); r.Put("plant", s * (x - 0.4), z - 0.5); r.Put("picture", s * x * 0.5, -z + 0.03); }
                break;
            case "hospital":
                foreach (var s in new[] { -1, 1 }) for (var k = 0; -z + 1 + k * 2.6 < z - 2.8; k++)
                {
                    var at = -z + 1 + k * 2.6; r.Put("hospitalbed", s * (x - 1.15), at, s > 0 ? 3 : 1); r.Put("cabinet", s * (x - 0.3), at + 1.25, s > 0 ? 3 : 1); r.Spot("work", s * (x - 2.75), at, s > 0 ? 1 : 3, "Chăm sóc giường bệnh");
                }
                r.Put("counter", -1, -0.5); r.Put("counter", 1, -0.5); r.Clerk(0, -1.4); r.Spot("register", 0, 0.45, 2, "Đăng ký khám"); r.Put("shelf", 0, -z + 0.3);
                r.Put("desk", -3.4, 3.6); r.Medic("measure", -3.4, 2.75); r.Spot("measure", -3.4, 4.55, 2, "Đo mạch và huyết áp"); r.Put("desk", 3.4, 3.6); r.Medic("doctor", 3.4, 2.75); r.Spot("doctor", 3.4, 4.55, 2, "Gặp bác sĩ"); r.Spot("work", 0, -z + 1.1, 2, "Soạn thuốc");
                foreach (var s in new[] { -1, 1 }) { r.Put("bench", s * 3.2, z - 0.5, 2); r.Put("plant", s * (x - 0.4), z - 0.5); }
                break;
            case "school":
                r.Put("board", 0, -z + 0.04); r.Put("desk", 2.6, -z + 1.6, 2); r.Clerk(1.2, -z + 1.2); r.Spot("work", -1.6, -z + 0.8, 2, "Viết bảng");
                for (var row = 0; row < 6 && -z + 3.4 + row * 1.9 < z - 1.8; row++) foreach (var at in new[] { -4.4, -1.9, 1.9, 4.4 }) if (Math.Abs(at) < x - 1)
                { var back = -z + 3.4 + row * 1.9; r.Put("desk", at, back); if (row % 2 == (at > 0 ? 0 : 1)) r.Spot("work", at, back + 0.8, 2, "Chấm bài"); else r.Put("chair", at, back + 0.7, 2); }
                r.Put("shelf", -x + 0.3, z - 3, 1); r.Put("plant", x - 0.4, -z + 0.5);
                break;
            case "mall":
                foreach (var at in Spread(x - 2.2, 3.6)) if (Math.Abs(at) > 1) for (var row = 0; row < 4 && -z + 2.4 + row * 2.7 < z - 4.4; row++) { var back = -z + 2.4 + row * 2.7; r.Put("gondola", at, back); if (row % 2 == 0) r.Spot("work", at, back + 0.9, 2, "Xếp hàng lên kệ"); }
                for (var at = -x + 1.2; at < x - 1; at += 2.05) r.Put("shelf", at, -z + 0.3);
                r.Put("counter", -3.6, z - 2.4, 1); r.Put("counter", -5.6, z - 2.4, 1); r.Clerk(-4.5, z - 2.8); r.Put("bar", 5, z - 3); r.Put("fridge", 7, z - 3); r.Spot("eat", 5, z - 2.15, 2, "Mua suất ăn"); r.Spot("work", 0, -z + 1.1, 2, "Kiểm kho");
                break;
            case "cafe":
                r.Put("bar", -1.5, -z + 2.2); r.Put("bar", 0.9, -z + 2.2); r.Put("kitchen", -1.4, -z + 0.4); r.Put("fridge", 0.6, -z + 0.4); r.Put("shelf", 2.6, -z + 0.3); r.Clerk(-1.5, -z + 1.35);
                r.Spot("work", 0.8, -z + 1.3, 0, "Pha cà phê"); r.Spot("eat", -1.4, -z + 3, 2, "Mua cà phê và bánh");
                foreach (var s in new[] { -1, 1 }) for (var k = 0; k < 3; k++)
                { var back = -z + 4.4 + k * 2; if (back > z - 0.9) break; var at = s * (x - 1.6); r.Put("table", at, back); r.Put("chair", at + 0.8, back, 3); r.Put("chair", at - 0.8, back, 1); r.Spot("work", s * (x - 3.1), back, s > 0 ? 1 : 3, "Dọn bàn"); if (x > 6 && k > 0) { r.Put("table", s * 1.9, back); r.Put("chair", s * 1.9 + 0.8, back, 3); r.Put("chair", s * 1.9 - 0.8, back, 1); } }
                r.Put("plant", x - 0.4, -z + 0.5); r.Put("picture", -x * 0.6, -z + 0.03);
                break;
            case "factory":
                foreach (var s in new[] { -1, 1 }) for (var k = 0; -z + 1.6 + k * 3.2 < z - 3; k++)
                { double at = s * x * 0.62, back = -z + 1.6 + k * 3.2; if (k % 2 == 0) { r.Put("machine", at, back); r.Spot("work", at, back + 1.15, 2, "Vận hành máy"); } else { r.Put("crate", at - 0.7, back); r.Put("crate", at + 0.7, back); r.Spot("work", at, back + 0.95, 2, "Đóng thùng"); } }
                r.Put("conveyor", 0, -z + 2); r.Spot("work", 0, -z + 2.9, 2, "Kiểm hàng trên băng chuyền"); r.Put("shelf", -x + 0.3, z - 1.6, 1); r.Put("shelf", x - 0.3, z - 1.6, 3); r.Clerk(1.8, 0.5);
                break;
            case "hall":
                r.Put("counter", -1, -z + 2.4); r.Put("counter", 1, -z + 2.4); r.Clerk(0, -z + 1.5); r.Put("shelf", 0, -z + 0.3);
                foreach (var s in new[] { -1, 1 }) for (var k = 0; k < 3; k++) r.Put("bench", s * x * 0.55, z - 1.6 - k * 1.7, 2);
                foreach (var s in new[] { -1, 1 }) r.Put("plant", s * (x - 0.4), -z + 0.5);
                break;
            default:   // home
                r.Put("bed", -x + 1, -z + 1.15); r.Spot("rest", -x + 2.35, -z + 1.3, 3, "Nghỉ ngơi"); r.Put("wardrobe", -x + 0.35, -z + 3.3, 1);
                r.Put("kitchen", x - 1.75, -z + 0.4); r.Put("fridge", x - 0.4, -z + 1.3, 3); r.Put("dining", x - 1.9, -z + 2.7); r.Put("chair", x - 1.9, -z + 3.45, 2); r.Put("chair", x - 3, -z + 2.7, 1);
                r.Put("rug", -x + 2.4, z - 1.9); r.Put("sofa", -x + 0.55, z - 1.9, 1); r.Put("tv", -x + 4.3, z - 1.9, 3); r.Put("plant", x - 0.4, z - 0.4); r.Put("picture", 0, -z + 0.03);
                break;
        }
    }
    private static int Columns(double half, double step) => Math.Max(1, (int)((half - 2.8) / step) + 1);
    private static IEnumerable<double> Spread(double half, double step) { for (var at = 0d; at <= half; at += step) { yield return at; if (at > 0) yield return -at; } }
}
