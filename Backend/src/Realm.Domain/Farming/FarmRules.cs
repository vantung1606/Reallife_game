namespace Realm.Domain.Farming;

/// <summary>Ground of one square: as nature left it, cleared, dug over, or full of what was left of the harvest.</summary>
public enum FarmSoil { Wild = 0, Bare = 1, Tilled = 2, Stubble = 3 }

/// <summary>Something that can be built on a farm. Wide and Deep are squares; 0 for what belongs to the farmstead as a whole. Only: how many of a kind a farm may have.</summary>
public sealed record FarmWork(string Kind, string Name, string About, int Wide, int Deep, int Levels, int Only, bool Solid, bool Decor = false)
{
    public static readonly IReadOnlyList<FarmWork> All =
    [
        new("nha_kho", "Nhà kho", "Mỗi cấp chứa thêm 400 nông sản.", 3, 2, 3, 1, true), new("gieng", "Giếng nước", "Mỗi cấp giữ ẩm lâu hơn 20%.", 1, 1, 3, 1, true), new("be_nuoc", "Bể chứa nước", "Tưới một lần được vùng rộng hơn một ô mỗi chiều.", 1, 1, 1, 1, true),
        new("nha_kinh", "Nhà kính", "Trồng bên trong: cây lớn nhanh hơn 15% mỗi cấp, không sợ bão và sâu bệnh.", 4, 4, 2, 2, false), new("quay_ban", "Khu bán nông sản", "Bán ngay tại nông trại, mỗi cấp thêm 5% giá.", 2, 1, 3, 1, true),
        new("hang_rao", "Hàng rào", "Rào đẹp quanh nông trại, mỗi cấp bớt một phần tư sâu bệnh.", 0, 0, 2, 1, false), new("cong", "Cổng nông trại", "Cổng lớn trước lối vào, mỗi cấp thêm 3% kinh nghiệm thu hoạch.", 0, 0, 2, 1, false), new("nghi_ngoi", "Khu nghỉ ngơi", "Chòi mát và bàn ghế, mỗi cấp việc đồng tốn ít hơn 15% thể lực.", 2, 2, 2, 1, true),
        new("bu_nhin", "Bù nhìn rơm", "Đứng canh ruộng cho vui.", 1, 1, 1, 6, false, true), new("bon_hoa", "Bồn hoa", "Một bồn hoa rực rỡ.", 1, 1, 1, 12, false, true)
    ];
    public static FarmWork? Of(string kind) => All.FirstOrDefault(w => w.Kind == kind);
}
/// <summary>What a finished building does for its farm.</summary>
public sealed record FarmPowers(int Store, double Moist, int Water, int Stall, int Fence, int Gate, int Rest)
{
    /// <summary>levels: the level of every finished building by kind; 0 or missing when there is none.</summary>
    public static FarmPowers Of(IReadOnlyDictionary<string, int> levels) { int L(string k) => levels.GetValueOrDefault(k); return new(FarmRules.Storage + 400 * L("nha_kho"), 1 + 0.2 * L("gieng"), L("be_nuoc"), L("quay_ban"), L("hang_rao"), L("cong"), L("nghi_ngoi")); }
}
/// <summary>A task of the farm. Key: the counter it looks at, or "level". Rewards: cents, experience and things.</summary>
public sealed record FarmQuest(string Code, string Title, string Key, int Target, long Money, int Xp, string? Item = null, int Items = 0)
{
    public static readonly IReadOnlyList<FarmQuest> All =
    [
        new("gieo_rau_muong", "Trồng 5 ô rau muống", "sow:rau_muong", 5, 3_000, 15, "phan_bon", 5), new("tuoi_nuoc", "Tưới nước 20 ô", "water", 20, 2_000, 15), new("thu_dau_tien", "Thu hoạch 10 nông sản", "pick", 10, 3_000, 20, "seed:cai_xanh", 6),
        new("thu_ca_rot", "Thu hoạch 10 củ cà rốt", "pick:ca_rot", 10, 6_000, 40, "thuoc_sinh_hoc", 5), new("ban_20", "Bán 20 nông sản", "sold", 20, 5_000, 40, "seed:xa_lach", 6), new("lam_co", "Làm cỏ 15 ô", "weed", 15, 5_000, 50, "bu_nhin", 1),
        new("mo_dat", "Mở rộng thêm một khu đất", "land", 1, 15_000, 120, "phan_bon", 10), new("cap_5", "Đạt cấp nông nghiệp 5", "level", 5, 20_000, 0, "seed:ca_chua", 10), new("xay_kho", "Xây nhà kho", "build:nha_kho", 1, 20_000, 150, "bon_hoa", 2),
        new("cay_an_qua", "Trồng cây ăn quả đầu tiên", "sow:qua", 1, 10_000, 100, "phan_bon", 10), new("tru_sau", "Trừ sâu 20 ô", "cure", 20, 15_000, 150, "thuoc_sinh_hoc", 15), new("thu_500", "Thu hoạch 500 nông sản", "pick", 500, 40_000, 400, "bon_hoa", 3),
        new("hao_hang", "Thu hoạch 100 nông sản hảo hạng", "fine", 100, 40_000, 400, "phan_bon", 20), new("cap_10", "Đạt cấp nông nghiệp 10", "level", 10, 60_000, 0, "seed:chuoi", 5), new("nha_kinh", "Xây nhà kính", "build:nha_kinh", 1, 60_000, 500, "seed:dau_tay", 10),
        new("ba_khu", "Mua thêm ba khu đất", "land", 3, 60_000, 500, "bu_nhin", 2), new("cong_nghiep", "Trồng 20 ô cây công nghiệp", "sow:congnghiep", 20, 150_000, 1_500, "phan_bon", 30), new("cap_20", "Đạt cấp nông nghiệp 20", "level", 20, 200_000, 0, "seed:ca_phe", 6), new("cap_30", "Đạt cấp nông nghiệp 30", "level", 30, 500_000, 0, "seed:nhan_sam", 2)
    ];
}
/// <summary>Fertilizer and the like. Price is cents for one square.</summary>
public sealed record FarmSupply(string Code, string Name, string About, long Price)
{
    public static readonly IReadOnlyList<FarmSupply> All = [new("phan_bon", "Phân hữu cơ", "Cây lớn nhanh hơn 25% trong nửa thời gian sinh trưởng.", 80), new("thuoc_sinh_hoc", "Thuốc sinh học", "Trừ sâu bệnh cho một ô.", 120)];
}

/// <summary>The rules of farms that are no matter of place or plant.</summary>
public static class FarmRules
{
    public const int MaxLevel = 30, Storage = 200, NameLeast = 3, NameMost = 28, MaxBuy = 200;
    /// <summary>A plot sold back brings this part of what was paid, less the fee for the papers; a building that is taken down brings its part, too.</summary>
    public const int ResalePercent = 65, FeePercent = 5, ScrapPercent = 40;
    /// <summary>Field of the kind that suits a crop: it grows faster.</summary>
    public const double ZonePace = 1.1;
    public static readonly double[] QualityPrice = [0, 1, 1.2, 1.5];
    private static readonly double[] Starts = [.. Enumerable.Range(0, MaxLevel + 1).Select(l => l < 1 ? 0 : Enumerable.Range(1, l - 1).Sum(k => Need(k)))];
    /// <summary>Experience from one level to the next.</summary>
    public static double Need(int level) => Math.Round(30 * Math.Pow(level, 1.7) / 5) * 5;
    public static int Start(int level) => (int)Starts[Math.Clamp(level, 1, MaxLevel)];
    public static int Level(double xp) { var l = 1; while (l < MaxLevel && xp >= Starts[l + 1]) l++; return l; }
    public static string Title(int level) => level switch { <= 5 => "Người mới", <= 10 => "Nông dân", <= 15 => "Nông dân chuyên nghiệp", <= 20 => "Chủ trang trại", <= 25 => "Nhà nông giàu kinh nghiệm", _ => "Đại nông trại" };
    /// <summary>What reaching a level brings: cents, and bags of fertilizer.</summary>
    public static (long Money, int Feed) Reward(int level) => (level * 1_500L, 2 + level / 3);
    /// <summary>Squares along one side that are worked at once. Skill makes the work go faster.</summary>
    public static int Brush(int level) => level < 3 ? 1 : level < 8 ? 2 : level < 18 ? 3 : 4;
    /// <summary>Cents the market gives one farm in a day at most.</summary>
    public static long Market(int level) => 50_000 + 15_000L * level;
    public static long PriceOf(FarmCrop crop, int quality, int stall) => (long)Math.Round(crop.Price * QualityPrice[quality] * (1 + 0.05 * stall));
    public static long Resale(long paid) => paid * ResalePercent / 100 * (100 - FeePercent) / 100;
    /// <summary>Energy one piece of work costs, for so many squares.</summary>
    public static decimal Effort(int cells, int rest) => Math.Round((0.4m + 0.12m * cells) * (1 - 0.15m * rest), 2);
    /// <summary>Hot sun dries the soil sooner, clouds and fog keep it moist.</summary>
    public static double Keeps(string weather) => weather switch { "clear" => 0.8, "wind" => 0.85, "cloudy" => 1.1, "fog" => 1.2, _ => 1 };
    /// <summary>Seconds of moist soil that rain gives each time the fields drink, how much a storm takes, and the health below which it takes nothing.</summary>
    public const double RainMoist = 600, StormHarm = 2, StormFloor = 60;
    public static bool GoodName(string name) => name.Length is >= NameLeast and <= NameMost && name.All(c => char.IsLetterOrDigit(c) || c is ' ' or '-' or '\'' or '&');
}
