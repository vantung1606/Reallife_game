namespace Realm.Domain;

/// <summary>What may stand on a plot. People and Jobs are per 1000 m² of floor; Cost is cents per m² of floor.</summary>
public sealed record BuildingType(string Code, string Name, string About, string Style, string Kind, string[] Zones, int MinFloors, int MaxFloors, double MinWidth, double MinDepth, long Cost, int People, int Jobs, bool Public = false)
{
    // Kept in this order by WebClient/src/city/rules.ts; both read WebClient/tests/land.json.
    public static readonly BuildingType[] All =
    [
        new("house", "Nhà vườn", "Nhà riêng có sân, hai đến bốn tầng.", "house", "lot", ["R1", "A1"], 2, 4, 14, 12, 130, 9, 0),
        new("townhouses", "Dãy nhà phố", "Nhà liền kề, tầng trệt là cửa hàng.", "shophouse", "lot", ["R1", "RM", "C1", "S1", "E1"], 3, 6, 14, 10, 150, 12, 4),
        new("apartments", "Chung cư", "Nhiều căn hộ, sảnh chung ở tầng trệt.", "apartment", "lot", ["RM", "R2"], 5, 25, 22, 14, 170, 25, 1),
        new("office", "Tòa văn phòng", "Văn phòng cho thuê, sảnh ốp đá.", "tower", "lot", ["O1", "C1"], 5, 40, 22, 18, 210, 0, 11),
        new("market", "Siêu thị nhỏ", "Bán đồ hằng ngày cho cả khu.", "shophouse", "shop", ["RM", "R2", "C1", "S1", "E1"], 2, 3, 18, 14, 160, 0, 10),
        new("mall", "Trung tâm thương mại", "Nhiều cửa hàng dưới một mái nhà.", "mall", "mall", ["C1", "E1"], 3, 6, 34, 26, 230, 0, 12),
        new("hotel", "Khách sạn", "Phòng cho thuê theo đêm, tiền phòng về tay chủ.", "hotel", "hotel", ["C1", "O1", "E1"], 5, 20, 26, 18, 240, 0, 6),
        new("factory", "Nhà xưởng", "Sản xuất và kho bãi.", "industrial", "lot", ["I1"], 1, 2, 20, 18, 90, 0, 8),
        new("park", "Công viên", "Bãi cỏ, lối dạo, ghế đá và cây bóng mát.", "garden", "garden", ["R1", "RM", "R2", "G1", "P1", "E1"], 0, 0, 20, 20, 25, 0, 0, true),
        new("school", "Trường học", "Mỗi tầng thêm chỗ cho khoảng 150 học sinh.", "school", "school", ["RM", "R2", "R1", "P1"], 2, 5, 34, 16, 190, 0, 7, true),
        new("clinic", "Bệnh viện khu vực", "Khám và điều trị cho cư dân quanh đó.", "hospital", "hospital", ["P1", "S1", "R2", "RM"], 3, 8, 34, 18, 260, 0, 10, true)
    ];
    /// <summary>Half of a new street, laid out by the city on its own land. It follows rules of its own, so it is not on the list players choose from.</summary>
    public static readonly BuildingType Lane = new("lane", "Đường nội khu", "Đường chung cho xe chạy chậm và người đi bộ.", "lane", "lane", [], 0, 0, 12, 12, 0, 0, 0, true);
    public static BuildingType? Of(string code) => code == Lane.Code ? Lane : Array.Find(All, t => t.Code == code);
}

/// <summary>What a zone allows. Coverage: percent of the plot that buildings may take.</summary>
public sealed record ZoneRule(string Code, int MaxFloors, int Coverage);
/// <summary>A rectangle in metres, city coordinates.</summary>
public readonly record struct Ground(double X0, double Z0, double X1, double Z1)
{
    public double Width => X1 - X0;
    public double Depth => Z1 - Z0;
    public double Size => Width * Depth;
}
/// <summary>The plot as the rules see it. Facing: 1 when the street is on the high-Z side, otherwise -1.</summary>
public sealed record Plot(Ground Bounds, int Facing, double StreetWidth);

/// <summary>The building rules of the city. The same as WebClient/src/city/rules.ts, which shows them while a player plans.</summary>
public static class LandRules
{
    public const double Side = 2, Front = 3, Back = 2, MaxFront = 16, WideStreet = 10;
    /// <summary>Buildings with this much floor bring lorries and crowds and need a proper street.</summary>
    public const double Large = 6000;

    public static double Floor(Ground f, int floors) => f.Size * Math.Max(1, floors);
    public static long Cost(BuildingType type, Ground f, int floors) => (long)Math.Round(Floor(f, floors)) * type.Cost;
    public static int Minutes(Ground f, int floors) => (int)Math.Clamp(Math.Round(4 + Floor(f, floors) / 300), 4, 75);
    public static int People(BuildingType type, Ground f, int floors) => (int)Math.Round(Floor(f, floors) * type.People / 1000);
    public static int Jobs(BuildingType type, Ground f, int floors) => (int)Math.Round(Floor(f, floors) * type.Jobs / 1000);

    /// <summary>The first rule a plan breaks, or null when it may be built.</summary>
    public static string? Problem(Plot plot, ZoneRule zone, BuildingType type, Ground f, int floors)
    {
        const double e = 0.005; var b = plot.Bounds;
        if (new[] { f.X0, f.Z0, f.X1, f.Z1 }.Any(v => !double.IsFinite(v)) || f.Width <= 0 || f.Depth <= 0) return "size";
        if (!type.Zones.Contains(zone.Code)) return "zone";
        if (floors < type.MinFloors || floors > type.MaxFloors) return "floors";
        if (floors > zone.MaxFloors) return "height";
        if (f.Width < type.MinWidth - e || f.Depth < type.MinDepth - e) return "size";
        double front = plot.Facing > 0 ? b.Z1 - f.Z1 : f.Z0 - b.Z0, back = plot.Facing > 0 ? f.Z0 - b.Z0 : b.Z1 - f.Z1;
        if (f.X0 - b.X0 < Side - e || b.X1 - f.X1 < Side - e || front < Front - e || back < Back - e) return "bounds";
        // People and goods must reach the door from the street.
        if (front > MaxFront + e) return "street";
        if (type.Style != "garden" && f.Size > b.Size * zone.Coverage / 100 + e) return "coverage";
        if (Floor(f, floors) > Large && plot.StreetWidth < WideStreet) return "road";
        return null;
    }
}
