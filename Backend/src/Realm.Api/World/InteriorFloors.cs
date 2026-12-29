using Realm.Domain;

namespace Realm.Api.World;

/// <summary>What is on the upper floors of the bigger buildings, and the stairs and lifts between them. Local coordinates: 0,0 is the middle of the room and +z points to the street.</summary>
public static partial class InteriorPlan
{
    /// <summary>Thickness of a ceiling, height of an upper floor, width and length of a flight of stairs, and what the stairs and the lounge opposite take from the width.</summary>
    private const double Slab = 0.2, Upper = 3.2, Lane = 1.35, Run = 5, Side = 4.3;
    private const int MostFloors = 22;

    /// <summary>The floors above the ground floor: what each is for and what it is called.</summary>
    private static List<(string Theme, string Name)> Storeys(string style, Building b, double width, double depth)
    {
        (string, string)[] cycle = style switch
        {
            "office" => [("open", "Văn phòng"), ("meeting", "Phòng họp"), ("canteen", "Căng tin"), ("open", "Văn phòng"), ("library", "Thư viện"), ("lounge", "Phòng nghỉ")],
            "cafe" => [("seats", "Chỗ ngồi trên lầu"), ("lounge", "Phòng sinh hoạt"), ("library", "Góc đọc sách")],
            "bar" => [("billiards", "Khu Phổ Thông"), ("billiards", "Khu Đấu Hạng"), ("billiards_vip", "VIP Penthouse Bi-a")],
            "lobby" => [("corridor", "Căn hộ")], "hotel" => [("canteen", "Nhà hàng"), .. Enumerable.Repeat(("corridor", "Phòng nghỉ"), 60)], "casino" => [("lounge", "Khu VIP"), ("canteen", "Nhà hàng"), ("lounge", "Phòng nghỉ")],
            "mall" => [("furniture", "Đồ nội thất"), ("canteen", "Khu ăn uống"), ("lounge", "Khu giải trí")],
            "school" => [("class", "Lớp học"), ("library", "Thư viện"), ("class", "Lớp học")],
            "hospital" => [("ward", "Phòng bệnh"), ("ward", "Phòng bệnh"), ("canteen", "Nhà ăn")],
            "civic" or "post" => [("open", "Phòng làm việc"), ("meeting", "Phòng họp"), ("library", "Phòng lưu trữ")],
            "hall" => [("canteen", "Nhà ăn"), ("lounge", "Phòng nghỉ")],
            "factory" => [("open", "Văn phòng xưởng")],
            _ => [("bedrooms", "Phòng ngủ"), ("lounge", "Phòng sinh hoạt")]
        };
        // Stairs need a room that is deep enough; the smallest houses keep one floor.
        var floors = depth < 9.4 || width < 9.5 ? 1 : Math.Min(b.Floors, style == "home" ? 3 : MostFloors); var list = new List<(string, string)> { ("", style switch { "home" => "Phòng khách", "cafe" => "Quán cà phê", "bar" => "Sảnh Bi-a & Bar", "mall" => "Siêu thị", "factory" => "Xưởng", "lobby" => "Sảnh và quầy quản lý", "hotel" => "Sảnh lễ tân", "casino" => "Sảnh trò chơi", _ => "Sảnh" }) };
        for (var f = 1; f < floors; f++) list.Add(cycle[(f - 1) % cycle.Length]);
        if (b.Style == "tower") list.Add(("roof", "Sân thượng")); return list;
    }

    /// <summary>Two flights side by side in the rear corner: one leads up, the other is where the one from below comes out, so that climbing on means turning round. The lift is next to them.</summary>
    private static void Core(Interior r, double x, double z, int floor, int floors, double ground)
    {
        double a1 = x - 0.1, a0 = a1 - Lane, b1 = a0 - 0.15, b0 = b1 - Lane, back = -z + 1.4, front = back + Run;
        foreach (var (from, by) in new[] { (floor, 1), (floor - 1, -1) })
        {
            if (from < 0 || from + 1 >= floors) continue; var even = from % 2 == 0;
            r.Stair(new(even ? a0 : b0, back, even ? a1 : b1, front), false, even ? front : back, even ? back : front, (from == 0 ? ground : Upper) + Slab, by);
        }
        if (floors > 2) r.Spot("lift", x - 0.8, front + 2.3, 1, "Gọi thang máy"); r.Landing = (x - 1.7, front + (floors > 2 ? 2.3 : 1));
    }

    /// <summary>Sofas, books and plants along the walls beside the main room.</summary>
    private static void Lounge(Interior r, double x, double z, bool core, string style)
    {
        foreach (var s in new[] { -1, 1 })
        {
            var turn = s < 0 ? 1 : 3; var k = 0;
            for (var at = s > 0 && core ? -z + 10.6 : -z + 1.7; at < z - 1.1; at += 2.6, k++)
            {
                if (style is "factory") { r.Put(k % 2 == 0 ? "crate" : "shelf", s * (x - (k % 2 == 0 ? 0.8 : 0.35)), at, k % 2 == 0 ? k : turn); continue; }
                switch (k % 3)
                {
                    case 0: r.Put("sofa", s * (x - 0.6), at, turn); r.Put("table", s * (x - 2), at); break;
                    case 1: r.Put("shelf", s * (x - 0.35), at, turn); break;
                    default: r.Put("sofa", s * (x - 0.6), at, turn); if (at + 1.3 < z - 0.4) r.Put("plant", s * (x - 0.45), at + 1.3); r.Put("floorlamp", s * (x - 0.45), at - 1.3); break;
                }
            }
        }
    }

    /// <summary>Rooms on both sides of a corridor, with a gallery along the windows to the street. fill gets the middle of each room, half its width and depth, and the side it is on.</summary>
    private static void Rooms(Interior r, double x, double z, Action<double, double, double, double, int> fill)
    {
        const double hall = 1.4; var end = z - 2.4; var middle = (end - z) / 2;
        double[][] walls = [[-hall, -z, -hall, end], [hall, -z, hall, end], [-x, -z, -x, end], [x, -z, x, end], [-x, middle, -hall, middle], [hall, middle, x, middle], [-x, end, -hall, end], [hall, end, x, end]];
        double quarter = (middle - z) / 2, far = (end + middle) / 2; double[][] doors = [[-hall, quarter], [hall, quarter], [-hall, far], [hall, far]];
        var (solid, open) = HomePlan.Cut(new(walls, doors)); foreach (var w in solid) r.Wall(w); foreach (var o in open) r.Doorway(o);
        foreach (var s in new[] { -1, 1 }) foreach (var (at, deep) in new[] { (quarter, (middle + z) / 2), (far, (end - middle) / 2) }) fill(s * (x + hall) / 2, at, (x - hall) / 2 - 0.1, deep - 0.1, s);
        for (var at = -x + 1.5; at < x - 1; at += 3.4) r.Put("bench", at, z - 0.5, 2);
        for (var at = -x + 1.3; at < x - 0.6; at += 2.2) if (Math.Abs(at) > hall + 0.7) r.Put("picture", at, end + 0.1);
        foreach (var s in new[] { -1, 1 }) foreach (var at in new[] { quarter - 1.6, quarter + 1.6, far - 1.6, far + 1.6 }) if (at > -z + 0.7 && at < end - 0.7 && Math.Abs(at - middle) > 0.7) { r.Put("picture", s * (hall - 0.1), at, s > 0 ? 3 : 1); r.Put("picture", s * (hall + 0.1), at, s > 0 ? 1 : 3); }
        foreach (var s in new[] { -1, 1 }) r.Put("plant", s * (hall + 0.55), end + 0.45);
    }

    /// <summary>Desks side by side in a classroom, with a way along both walls.</summary>
    private static int Desks(double x) => Math.Max(1, (int)((x - 3.4) / 2.5) + 1);
    /// <param name="x">Half the width of the main room.</param><param name="z">Half its depth.</param>
    private static void FurnishUpper(Interior r, string theme, double x, double z)
    {
        switch (theme)
        {
            case "open":
                for (var i = 0; i < Columns(x, 2.7); i++) for (var row = 0; row < 5 && -z + 1.4 + row * 2.8 < z - 3; row++) foreach (var s in new[] { -1, 1 }) { double at = s * (1.9 + i * 2.7), back = -z + 1.4 + row * 2.8; r.Put("desk", at, back); r.Put("chair", at, back + 0.75, 2); }
                foreach (var s in new[] { -1, 1 }) { r.Put("rug", s * x * 0.5, z - 1.8); r.Put("sofa", s * x * 0.5, z - 0.7, 2); r.Put("plant", s * (x * 0.5 + 1.6), z - 0.6); } r.Put("picture", -1.9, -z + 0.03); r.Put("picture", 1.9, -z + 0.03);
                break;
            case "meeting":
                Rooms(r, x, z, (cx, cz, w, d, s) =>
                {
                    var tables = Math.Max(1, (int)((d * 2 - 2.4) / 1.6)); for (var k = 0; k < tables; k++) { var at = cz + (k - (tables - 1) / 2d) * 1.6; r.Put("dining", cx, at, 1); r.Put("chair", cx - 0.85, at, 1); r.Put("chair", cx + 0.85, at, 3); }
                    r.Put("board", cx, cz - d + 0.04); r.Put("plant", cx + s * (w - 0.4), cz - d + 0.4); r.Put("cabinet", cx + s * (w - 0.35), cz + d - 0.8, s > 0 ? 3 : 1);
                });
                break;
            case "canteen" or "seats":
                if (theme == "canteen") { r.Put("bar", -1.3, -z + 2.3); r.Put("bar", 1.3, -z + 2.3); r.Put("kitchen", -1.4, -z + 0.4); r.Put("kitchen", 1.4, -z + 0.4); r.Put("fridge", 3.3, -z + 0.5); r.Put("shelf", -3.9, -z + 0.35); r.Spot("eat", 0, -z + 3.2, 2, "Mua suất ăn"); }
                for (var back = -z + (theme == "canteen" ? 5 : 1.8); back < z - 1; back += 2.5) for (var at = 1.9; at < x - 1; at += 3.1) foreach (var s in new[] { -1, 1 }) { r.Put("table", s * at, back); r.Put("chair", s * at + 0.8, back, 3); r.Put("chair", s * at - 0.8, back, 1); }
                foreach (var s in new[] { -1, 1 }) r.Put("plant", s * (x - 0.4), -z + 0.5);
                break;
            case "library":
                for (var at = 2.2; at < x - 0.6; at += 2.3) for (var k = 0; k < 3 && -z + 2.6 + k * 2.1 < 0.5; k++) foreach (var s in new[] { -1, 1 }) { var back = -z + 2.6 + k * 2.1; if (at + 0.46 > x - 1) continue; r.Put("shelf", s * at, back, s > 0 ? 3 : 1); r.Put("shelf", s * (at + 0.46), back, s > 0 ? 1 : 3); }
                for (var at = -x + 1.2; at < x - 1; at += 2.05) r.Put("shelf", at, -z + 0.3);
                foreach (var s in new[] { -1, 1 }) for (var back = 1.9; back < z - 1.2; back += 2.8) { r.Put("rug", s * x * 0.5, back); r.Put("dining", s * x * 0.5, back); foreach (var u in new[] { -0.45, 0.45 }) { r.Put("chair", s * x * 0.5 + u, back + 0.75, 2); r.Put("chair", s * x * 0.5 + u, back - 0.75); } r.Put("floorlamp", s * (x * 0.5 + 1.4), back); }
                break;
            case "class":
                foreach (var s in new[] { -1, 1 })
                {
                    var cx = s * x / 2; r.Put("board", cx, -z + 0.04); r.Put("desk", cx + 1.4, -z + 1.5, 2); r.Put("plant", s * (x - 0.5), -z + 0.5);
                    for (var row = 0; row < 5 && -z + 3.4 + row * 1.9 < z - 3.6; row++) for (var k = 0; k < Desks(x); k++) { double at = (k - (Desks(x) - 1) / 2d) * 2.5, back = -z + 3.4 + row * 1.9; r.Put("desk", cx + at, back); r.Put("chair", cx + at, back + 0.7, 2); }
                }
                { var end = z - 2.4; var (solid, open) = HomePlan.Cut(new([[0, -z, 0, end], [-x, end, x, end], [-x, -z, -x, end], [x, -z, x, end]], [[-x / 2, end], [x / 2, end]])); foreach (var w in solid) r.Wall(w); foreach (var o in open) r.Doorway(o); }
                for (var at = -x + 1.5; at < x - 1; at += 3.4) r.Put("bench", at, z - 0.5, 2);
                break;
            case "ward":
                Rooms(r, x, z, (cx, cz, w, d, s) => { for (var at = cz - d + 1.2; at < cz + d - 0.8; at += 2.5) { r.Put("hospitalbed", cx + s * (w - 1.1), at, s > 0 ? 3 : 1); r.Put("cabinet", cx + s * (w - 0.3), at + 1.25, s > 0 ? 3 : 1); } r.Put("chair", cx - s * (w - 1), cz + d - 0.5, 2); r.Put("plant", cx + s * (w - 0.4), cz - d + 0.3); r.Put("picture", cx, cz - d + 0.03); });
                break;
            case "furniture":
                { var k = 0; for (var back = -z + 2.2; back < z - 1.5; back += 4.2) for (var at = -x + 2.4; at < x - 1.5; at += 4.6, k++) if (Math.Abs(at) > 1.1 || back < 0) switch (k % 5)
                    {
                        case 0: r.Put("rug", at, back + 0.4); r.Put("bed", at, back); r.Put("wardrobe", at + 1.9, back - 0.6); break;
                        case 1: r.Put("rug", at, back + 0.6); r.Put("sofa", at, back - 0.6); r.Put("tv", at, back + 1.5, 2); r.Put("floorlamp", at + 1.4, back - 0.6); break;
                        case 2: r.Put("dining", at, back); r.Put("chair", at - 0.45, back + 0.75, 2); r.Put("chair", at + 0.45, back + 0.75, 2); r.Put("chair", at - 0.45, back - 0.75); r.Put("chair", at + 0.45, back - 0.75); break;
                        case 3: r.Put("kitchen", at, back - 0.6); r.Put("fridge", at + 1.8, back - 0.55); break;
                        default: r.Put("desk", at, back); r.Put("chair", at, back + 0.75, 2); r.Put("shelf", at, back - 1.2); r.Put("plant", at + 1.4, back - 1); break;
                    } }
                break;
            case "bedrooms":
                r.Put("bed", -x + 1.05, -z + 1.15); r.Put("wardrobe", -x + 0.35, -z + 3.3, 1); r.Put("rug", -x + 2.6, -z + 2.2); r.Put("floorlamp", -x + 2.3, -z + 0.4); r.Put("singlebed", -x + 0.65, z - 1.2); r.Put("desk", -x + 2.6, z - 0.6, 2); r.Put("chair", -x + 2.6, z - 1.35); r.Put("shelf", x - 1.4, -z + 0.35); r.Put("sofa", x - 1.4, z - 0.7, 2); r.Put("rug", x - 1.4, z - 2); r.Put("plant", x - 0.4, z - 0.5);
                break;
            case "roof":
                foreach (var s in new[] { -1, 1 }) for (var back = -z + 1.6; back < z - 1; back += 3.4) { r.Put("table", s * x * 0.5, back); r.Put("chair", s * x * 0.5 + 0.8, back, 3); r.Put("chair", s * x * 0.5 - 0.8, back, 1); if (back + 1.6 < z - 1) r.Put("plant", s * (x * 0.5 + 1.9), back + 1.6); }
                for (var at = -x + 0.8; at < x - 0.8; at += 3.2) { r.Put("bench", at, z - 0.5); r.Put("plant", at + 1.4, z - 0.45); }
                break;
            default:   // lounge
                foreach (var s in x < 6 ? new[] { 0 } : new[] { -1, 1 }) for (var back = -z + 1.8; back < z - 2.8; back += 4.4)
                { var cx = s * x * 0.5; r.Put("rug", cx, back + 0.9); r.Put("sofa", cx, back + 2.1, 2); r.Put("tv", cx, back - 0.4); r.Put("sofa", cx - 1.9, back + 0.9, 1); r.Put("floorlamp", cx + 1.5, back + 2.2); r.Put("table", cx + 2.1, back + 0.6); r.Put("chair", cx + 2.1, back + 1.4, 2); r.Put("chair", cx + 2.1, back - 0.2); }
                r.Put("shelf", x < 6 ? -x + 1.4 : 0, -z + 0.35); r.Put("plant", x < 6 ? x - 0.5 : 1.6, -z + 0.5); r.Put("plant", x < 6 ? x - 0.5 : -1.6, x < 6 ? z - 0.5 : -z + 0.5);
                break;
        }
    }
}
