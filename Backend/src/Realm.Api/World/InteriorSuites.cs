using Realm.Api.Homes;
using Realm.Domain;

namespace Realm.Api.World;

/// <summary>Tall houses and hotels: the lobby, the corridors with their numbered doors, and what is behind each door; and the halls of the casino.</summary>
public static partial class InteriorPlan
{
    public static bool HasSuites(Lot l) => l.Building is { } b && (b.Style == "apartment" || l.Kind == "hotel") && b.Footprint.Width > 15 && b.Footprint.Depth > 13;
    public static int FloorsOf(Lot l) { var (style, _, _, w, d, _) = Shape(l, HomeDesign.Starter); var f = l.Building!.Footprint; return Storeys(style, l.Building!, Math.Min(w, f.Width - 0.6), Math.Min(d, f.Depth - 0.6)).Count; }
    /// <summary>In a hotel the first floor is for eating.</summary>
    public static bool HasDoors(Lot l, int floor) => floor >= (l.Kind == "hotel" ? 2 : 1);

    /// <summary>Walls along both sides of a corridor. Behind them are the flats; stairs and lift open into it on the right.</summary>
    private static (double Back, double Front, double Right) Hallway(double x, double z) { var back = -z + 1.4 + Run + 0.95; return (back, back + 3.1, x - 2 * Lane - 1.25); }
    /// <summary>Where the doors of one floor are: the middle of each along the corridor, and whether it leads to the side of the street.</summary>
    private static IEnumerable<(int Door, double At, bool Street)> Doors(double x, double z, int count)
    {
        var right = Hallway(x, z).Right; var street = (count + 1) / 2; for (var d = 1; d <= count; d++) { var front = d <= street; var many = front ? street : count - street; var k = front ? d - 1 : d - 1 - street; var from = -x + 0.4; var to = front ? x - 3.6 : right; yield return (d, from + (k + 0.5) * (to - from) / many, front); }
    }
    private static void FurnishCorridor(Interior r, Lot lot, double x, double z, int floor, int floors)
    {
        var (back, front, right) = Hallway(x, z); var hotel = lot.Kind == "hotel"; var kinds = Suites.On(hotel, floor, floors);
        r.Wall(new(-x, back - 0.06, right, back + 0.06)); r.Wall(new(right - 0.06, -z, right + 0.06, back - 0.06)); r.Wall(new(-x, front - 0.06, x - 3.4, front + 0.06)); r.Wall(new(x - 3.46, front + 0.06, x - 3.34, z));
        foreach (var (d, at, street) in Doors(x, z, kinds.Length)) { var code = Suites.Code(floor, d); r.Put("unitdoor", at, street ? front - 0.07 : back + 0.07, street ? 2 : 0, hotel ? 1 : 0); r.Spot("unit", at, street ? front - 0.62 : back + 0.62, street ? 0 : 2, $"{(hotel ? "Phòng" : "Căn")} {code:0000}"); }
        // Between the doors: pictures, plants and a runner down the middle.
        var free = Doors(x, z, kinds.Length).ToArray(); for (var at = -x + 1.4; at < right - 0.6; at += 2.5) r.Put("runner", at, (back + front) / 2);
        foreach (var side in new[] { true, false }) { var mine = free.Where(q => q.Street == side).Select(q => q.At).ToArray(); for (var k = 0; k + 1 < mine.Length; k++) { var at = (mine[k] + mine[k + 1]) / 2; r.Put("picture", at, side ? front - 0.09 : back + 0.09, side ? 2 : 0); if (k == 0) r.Put("plant", at + 1.0, side ? front - 0.4 : back + 0.4); } }
        r.Put("bench", x - 1.7, z - 0.5, 2); r.Put("plant", x - 0.5, z - 0.6); r.Put("plant", x - 2.9, z - 0.6); r.Put("floorlamp", x - 0.4, front + 0.6);
        if (hotel) { for (var at = -x + 2.4; at < right - 1.2; at += 5.2) r.Put("chandelier", at, (back + front) / 2); r.Put("sculpture", x - 2.8, front + 0.7); }
    }
    /// <summary>The entrance hall: a desk with somebody behind it, seats to wait on, boutique shopping & luggage cart (for hotels), letter boxes (for apartments), and a table for the guard by the door.</summary>
    private static void FurnishLobby(Interior r, bool hotel, double x, double z)
    {
        for (var at = -x + 1.6; at < -x + (hotel ? 7.6 : 5.8); at += 2) r.Put("counter", at, -z + 2.7);
        r.Medic("reception", -x + 2.6, -z + 1.7); if (hotel) r.Medic("reception", -x + 4.6, -z + 1.7);
        r.Put("shelf", -x + 2.2, -z + 0.3); r.Put("shelf", -x + 4.4, -z + 0.3);
        r.Spot("suites", -x + 2.6, -z + 3.75, 2, hotel ? "Nhận phòng, đặt phòng" : "Quầy quản lý chung cư");
        r.Put("desk", x - 1.6, z - 1.7, 3); r.Medic("guard", x - 3.0, z - 1.6);
        var spread = hotel ? Math.Min(3.1, x * 0.4) : 2.6;
        var shift = hotel ? 0 : -1.8;
        foreach (var s in new[] { -1, 1 })
        {
            var cx = s * spread + shift;
            r.Put("rug", cx, 1.5); r.Put("sofa", cx, 0.35); r.Put("coffeetable", cx, 1.5); r.Put("sofa", cx, 2.75, 2);
            if (hotel && x > 9.5) r.Put("loungechair", cx + s * 1.7, 1.5, s > 0 ? 3 : 1);
        }
        r.Put("plant", -2.2, z - 0.55); r.Put("plant", 2.2, z - 0.55); r.Put("picture", 0.4, -z + 0.03);
        r.Put("camera", -x + 0.12, z - 0.4, 1); r.Put("camera", x - 0.12, z - 0.4, 3);
        if (hotel)
        {
            // Grand centerpiece chandelier, twin travertine sculptures & luggage trolley by the desk.
            r.Put("chandelier", 0, 1.4);
            if (x > 10.5) { r.Put("chandelier", -5.4, 1.4); r.Put("chandelier", 5.4, 1.4); }
            r.Put("sculpture", -3.4, z - 1.0); r.Put("sculpture", 3.4, z - 1.0);
            r.Put("luggagecart", Math.Min(-1.0, -x + 9.2), -z + 2.3, 1);
            // Luxury Boutique & Espresso Bar corner on the left with real in-hotel buying/selling.
            r.Put("minibar", -x + 1.5, z - 3.6, 1);
            r.Put("displaycase", -x + 1.5, z - 2.0, 1);
            if (z > 8) r.Put("displaycase", -x + 1.5, z - 5.4, 1);
            r.Medic("reception", -x + 0.65, z - 2.2);
            r.Spot("menu", -x + 2.55, z - 2.4, 3, "Mua sắm Boutique khách sạn");
            if (x > 9.5) { r.Put("piano", 2.2, -z + 0.55); r.Put("floorlamp", 0.7, -z + 0.55); r.Put("floorlamp", 3.7, -z + 0.55); }
            else { r.Put("piano", 1.2, -z + 0.55); r.Put("floorlamp", -0.2, -z + 0.55); }
            if (x > 10.5) r.Put("sculpture", -x + 6.8, -z + 0.7);
        }
        else { r.Put("mailbox", 0.6, -z + 0.2); r.Put("cabinet", 2.2, -z + 0.35); }
    }

    /// <summary>One flat or hotel room. The door to the corridor is at its back; windows and balcony look to the street, or to the yard behind the building.</summary>
    public static Interior Suite(Lot lot, int code, Homes.SuiteState state)
    {
        var (floor, door) = Suites.Split(code); var b = lot.Building!; var f = b.Footprint; var (style, _, _, w, d, h) = Shape(lot, HomeDesign.Starter); double rw = Math.Min(w, f.Width - 0.6), rd = Math.Min(d, f.Depth - 0.6); var floors = Storeys(style, b, rw, rd).Count; var hotel = lot.Kind == "hotel"; var kinds = Suites.On(hotel, floor, floors); var kind = Suites.Kind(kinds[door - 1]);
        var plan = Suites.Layout(kind, hotel ? kind.Code is "standard" ? 1 : kind.Code is "deluxe" or "family" ? 2 : 3 : state.Quality); var (_, at, street) = Doors(rw / 2, rd / 2, kinds.Length).ElementAt(door - 1); var facing = street ? b.Facing : -b.Facing; var mid = (f.X0 + f.X1) / 2;
        double X = plan.X, Z = plan.Z, cx = Math.Clamp(mid + at * b.Facing, f.X0 + 0.3 + X, Math.Max(f.X0 + 0.3 + X, f.X1 - 0.3 - X)); var line = facing > 0 ? f.Z1 - 0.3 : f.Z0 + 0.3; var bounds = facing > 0 ? new Rect(cx - X, line - 2 * Z, cx + X, line) : new Rect(cx - X, line, cx + X, line + 2 * Z);
        var name = $"{(hotel ? "Phòng" : "Căn")} {code:0000}, {lot.Name ?? $"{lot.Number} {lot.Street}"}"; var look = hotel ? Math.Min(3, kind.Rooms + 1) : state.Style; var room = new Interior(hotel ? "hotelroom" : "flat", name, null, true, bounds, Upper, facing, cx) { Floor = floor, Above = h + Slab + (floor - 1) * (Upper + Slab), Suite = code, Finish = Suites.Styles[Math.Clamp(look, 0, Suites.Styles.Length - 1)] };
        var (walls, gaps) = HomePlan.Cut(plan.Plan); foreach (var p in walls) room.Wall(p); foreach (var g in gaps) room.Doorway(g); var things = !hotel && state.Items is { } own ? own : plan.Items; foreach (var i in things) room.Put(i.Kind, i.X, i.Z, i.Turn); room.Put("unitdoor", 0, -Z + 0.02, 0, hotel ? 1 : 0);
        room.Landing = (0, -Z + 0.95); room.Spot("out", 0, -Z + 0.6, 2, "Ra hành lang"); room.Spot("light", 0.3, -Z + 1.4, 2, "Bật hoặc tắt đèn"); room.Spot("door", -0.75, -Z + 0.55, 2, "Khóa cửa, chìa và hợp đồng");
        if (hotel && things.FirstOrDefault(i => i.Kind == "minibar") is { } bar)
        {
            var (mx, mz, mlook) = bar.Turn switch { 3 => (bar.X - 0.72, bar.Z, 1), 1 => (bar.X + 0.72, bar.Z, 3), 2 => (bar.X, bar.Z - 0.72, 0), _ => (bar.X, bar.Z + 0.72, 2) };
            room.Spot("menu", mx, mz, mlook, "Minibar & Dịch vụ phòng");
        }
        room.UseFurniture(things); return room;
    }
    /// <summary>In front of a door in the corridor, where somebody stands who comes out of it.</summary>
    public static Station? DoorOf(Interior corridor, int code) => corridor.Stations.FirstOrDefault(s => s.Action == "unit" && s.Label.EndsWith(code.ToString("0000")));
    public static int CodeOf(Station s) => int.Parse(s.Label[^4..]);

    /// <summary>The gaming hall: a desk for chips, tables, machines along the walls, and a bar.</summary>
    private static void FurnishCasino(Interior r, double x, double z)
    {
        for (var at = -x + 1.6; at < -x + 6; at += 2) r.Put("counter", at, -z + 2.4); r.Medic("cashier", -x + 2.6, -z + 1.5); r.Spot("chips", -x + 2.6, -z + 3.4, 2, "Quầy nhận chip"); r.Medic("guard", -2.2, z - 1.2); r.Medic("guard", 2.2, z - 1.2);
        void Table(string kind, string action, double tx, double tz, string label) { r.Put("carpet", tx, tz); r.Put(kind, tx, tz); r.Medic("dealer", tx, tz - 1.15); r.Spot(action, tx, tz + 1.2, 2, label); r.Put("stool", tx - 1.35, tz + 0.95, 2); r.Put("stool", tx + 1.35, tz + 0.95, 2); }
        Table("roulette", "roulette", -x * 0.5, -0.6, "Bàn roulette"); Table("cardtable", "blackjack", 0, -0.6, "Bàn blackjack"); Table("cardtable", "poker", -x * 0.5, z - 5, "Bàn poker"); Table("dicetable", "dice", 0, z - 5, "Bàn xúc xắc");
        foreach (var k in new[] { 0, 1, 2, 3, 4 }) { var at = -1.6 + k * 1.05; r.Put("slot", at, -z + 0.45); if (k % 2 == 0) r.Spot("slot", at, -z + 1.35, 2, "Máy quay biểu tượng"); } r.Put("bar", x - 2, z - 4.4, 3); r.Medic("bartender", x - 1.1, z - 4.4); r.Spot("eat", x - 3.1, z - 4.4, 1, "Mua đồ uống và món nhẹ"); foreach (var s in new[] { -1, 1 }) { r.Put("plant", s * (x - 0.5), z - 0.5); r.Put("camera", s * (x - 0.12), z - 0.5, s > 0 ? 3 : 1); r.Put("sofa", s * (x - 1.6), z - 0.7, 2); }
    }
    /// <summary>Behind bars: benches and a bed, seen from the hall of the station but with no way in.</summary>
    private static void Cell(Interior r, double x, double z)
    {
        double x1 = -x + 4, z1 = -z + 6.2; r.Put("bars", -x + 2, z1); r.Solid(new(-x, z1 - 0.05, x1, z1 + 0.05)); r.Wall(new(x1 - 0.06, -z, x1 + 0.06, z1)); r.Put("bench", -x + 0.4, -z + 3.6, 1); r.Put("singlebed", -x + 2.4, -z + 0.65, 1); r.Put("toilet", x1 - 0.6, z1 - 0.7, 3); r.Put("camera", x1 - 0.08, -z + 0.3, 3);
        r.Hold(-x + 0.4, -z + 3.2, "sit", 1); r.Hold(-x + 0.4, -z + 4.0, "sit", 1); r.Hold(-x + 2.4, -z + 0.65, "lie", 1); r.Hold(-x + 2.6, -z + 4.6, "idle2", 0);
    }
}
