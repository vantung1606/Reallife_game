namespace Realm.Domain;

/// <summary>Something worth remembering in a life in the city. It is reached when the figure called <see cref="Fact"/> has come to <see cref="Goal"/>, and never lost again.</summary>
/// <param name="Title">What the player may be called from then on.</param>
/// <param name="Clothes">Outfits given as a reward, one for men and one for women.</param>
/// <param name="Piece">A piece of furniture, put into the player's storage.</param>
public sealed record Feat(string Code, string Group, string Name, string About, string Fact, long Goal, int Xp, string? Title = null, string[]? Clothes = null, string? Piece = null);

public static class Feats
{
    public static readonly Feat[] All =
    [
        new("first_day", "start", "Ngày đầu tiên", "Xong bài hướng dẫn đầu tiên", "missions", 1, 20, "Người mới đến"),
        new("settled", "start", "Quen đường quen phố", "Xong mọi bài hướng dẫn", "missions", 7, 60, "Dân phố Nova", Piece: "plant"),
        new("first_shift", "work", "Công việc đầu tiên", "Làm xong một ca", "shifts", 1, 20),
        new("shifts_10", "work", "Chăm chỉ", "Làm xong 10 ca", "shifts", 10, 60, "Người chăm chỉ", ["fit_m18", "fit_f18"]),
        new("shifts_50", "work", "Trụ cột", "Làm xong 50 ca", "shifts", 50, 200, "Trụ cột của phố"),
        new("trades_4", "work", "Đa tài", "Làm bốn nghề khác nhau", "trades", 4, 80, "Người đa tài"),
        new("courier_10", "work", "Không trễ hẹn", "Làm xong 10 ca giao hàng", "deliveries", 10, 80, "Tay giao hàng"),
        new("career_10", "work", "Thợ lành nghề", "Lên bậc nghề 10", "career", 10, 150, "Thợ lành nghề", ["fit_m17", "fit_f15"]),
        new("first_coin", "money", "Đồng tiền đầu tiên", "Nhận tiền lương từ việc mình làm", "earned", 1, 10),
        new("saver", "money", "Biết để dành", "Có 5.000 RC trong ngân hàng", "bank", 500_000, 60, "Người tiết kiệm"),
        new("wealth", "money", "Của ăn của để", "Tổng tài sản đạt 100.000 RC", "wealth", 10_000_000, 200, "Nhà giàu mới"),
        new("first_piece", "home", "Món nội thất đầu tiên", "Mua một món đồ cho nhà mình", "pieces", 1, 20),
        new("kinds_16", "home", "Người sưu tầm", "Có 16 loại đồ đạc khác nhau", "kinds", 16, 80, "Người sưu tầm", Piece: "picture"),
        new("home_2", "home", "Cải tạo căn nhà", "Nâng nhà lên cấp 2", "home", 2, 60),
        new("home_5", "home", "Căn nhà mơ ước", "Nâng nhà lên cấp 5", "home", 5, 250, "Chủ nhà đẹp", Piece: "rug"),
        new("first_car", "home", "Có xe rồi", "Mua chiếc xe đầu tiên", "cars", 1, 60, "Tay lái mới"),
        new("land_2", "land", "Chủ đất", "Có thêm một mảnh đất ngoài đất nhà", "lots", 2, 80, "Chủ đất"),
        new("builder", "land", "Người xây phố", "Xây một công trình trên đất của mình", "built", 1, 150, "Người xây phố"),
        new("first_shop", "business", "Khai trương", "Mở cửa hàng hoặc quán đầu tiên", "shops", 1, 100, "Chủ tiệm"),
        new("sales", "business", "Đắt khách", "Bán được 1.000 RC trong cửa hàng của mình", "sales", 100_000, 200, "Doanh nhân", ["fit_m02", "fit_f14"]),
        new("friend", "people", "Người bạn đầu tiên", "Kết bạn với một người chơi khác", "friends", 1, 30),
        new("friends_5", "people", "Đông vui", "Có năm người bạn", "friends", 5, 100, "Bạn của mọi nhà"),
        new("neighbours_10", "people", "Hàng xóm thân thiện", "Trò chuyện với 10 cư dân khác nhau", "neighbours", 10, 60, "Hàng xóm thân thiện", ["fit_m23", "fit_f17"]),
        new("vote", "city", "Tiếng nói của phố", "Bỏ phiếu cho một đề xuất", "votes", 1, 30),
        new("votes_5", "city", "Công dân tích cực", "Bỏ phiếu cho năm đề xuất", "votes", 5, 80, "Công dân tích cực"),
        new("proposal", "city", "Người đề xướng", "Gửi một đề xuất cho thành phố", "proposals", 1, 60),
        new("event", "city", "Đi hội", "Tham gia một sự kiện của thành phố", "events", 1, 30),
        new("events_5", "city", "Có mặt mọi cuộc vui", "Tham gia năm sự kiện", "events", 5, 100, "Người mê hội", ["fit_m10", "fit_f16"]),
        new("architect", "city", "Kiến trúc sư trưởng", "Đi hết lộ trình 10 chương", "chapters", 10, 400, "Kiến trúc sư trưởng"),
    ];

    /// <summary>Whether an outfit is cut for somebody; everything that is no outfit fits everybody.</summary>
    public static bool Fits(string item, string gender) => !item.StartsWith("fit_", StringComparison.Ordinal) || item[4] == (gender == "male" ? 'm' : 'f');

    /// <summary>What has been reached now and was not before.</summary>
    public static IEnumerable<Feat> Reached(IReadOnlyDictionary<string, long> figures, IReadOnlySet<string> earned) => All.Where(f => !earned.Contains(f.Code) && figures.GetValueOrDefault(f.Fact) >= f.Goal);
}

/// <summary>How far somebody has come in the city as a whole. Derived from what is stored elsewhere, so it can never disagree with it.</summary>
public static class LifeLevel
{
    public const int Max = 60, XpPerMission = 15;
    /// <summary>Experience with which a level begins: every level takes 40 more than the one before.</summary>
    public static int Start(int level) => 20 * level * (level - 1);
    public static int Level(int xp) { var level = 1; while (level < Max && xp >= Start(level + 1)) level++; return level; }
    public static int Xp(IEnumerable<string> earned, int missions, decimal careerXp) { var codes = earned.ToHashSet(); return Feats.All.Where(f => codes.Contains(f.Code)).Sum(f => f.Xp) + missions * XpPerMission + (int)careerXp; }
}
