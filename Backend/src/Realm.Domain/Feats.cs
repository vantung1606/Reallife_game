namespace Realm.Domain;

/// <summary>Something worth remembering in a life in the city. It is reached when the figure called <see cref="Fact"/> has come to <see cref="Goal"/>, and never lost again.</summary>
/// <param name="Title">What the player may be called from then on.</param>
/// <param name="Clothes">Clothes given as a reward.</param>
/// <param name="Piece">A piece of furniture, put into the player's storage.</param>
public sealed record Feat(string Code, string Group, string Name, string About, string Fact, long Goal, int Xp, string? Title = null, string[]? Clothes = null, string? Piece = null);

public static class Feats
{
    public static readonly Feat[] All =
    [
        new("first_day", "start", "Ngày đầu tiên", "Xong bài hướng dẫn đầu tiên", "missions", 1, 20, "Người mới đến"),
        new("settled", "start", "Quen đường quen phố", "Xong mọi bài hướng dẫn", "missions", 7, 60, "Dân phố Nova", Piece: "plant"),
        new("first_shift", "work", "Công việc đầu tiên", "Làm xong một ca", "shifts", 1, 20),
        new("shifts_10", "work", "Chăm chỉ", "Làm xong 10 ca", "shifts", 10, 60, "Người chăm chỉ", ["cong_nhan-1", "mu_bao_ho-1"]),
        new("shifts_50", "work", "Trụ cột", "Làm xong 50 ca", "shifts", 50, 200, "Trụ cột của phố"),
        new("trades_4", "work", "Đa tài", "Làm bốn nghề khác nhau", "trades", 4, 80, "Người đa tài"),
        new("courier_10", "work", "Không trễ hẹn", "Làm xong 10 ca giao hàng", "deliveries", 10, 80, "Tay giao hàng"),
        new("career_10", "work", "Thợ lành nghề", "Lên bậc nghề 10", "career", 10, 150, "Thợ lành nghề", ["cuu_hoa-1", "mu_cuu_hoa-1"]),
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
        new("sales", "business", "Đắt khách", "Bán được 1.000 RC trong cửa hàng của mình", "sales", 100_000, 200, "Doanh nhân", ["dau_bep-1", "mu_dau_bep-1"]),
        new("friend", "people", "Người bạn đầu tiên", "Kết bạn với một người chơi khác", "friends", 1, 30),
        new("friends_5", "people", "Đông vui", "Có năm người bạn", "friends", 5, 100, "Bạn của mọi nhà"),
        new("neighbours_10", "people", "Hàng xóm thân thiện", "Trò chuyện với 10 cư dân khác nhau", "neighbours", 10, 60, "Hàng xóm thân thiện", ["balo_gau-1"]),
        new("vote", "city", "Tiếng nói của phố", "Bỏ phiếu cho một đề xuất", "votes", 1, 30),
        new("votes_5", "city", "Công dân tích cực", "Bỏ phiếu cho năm đề xuất", "votes", 5, 80, "Công dân tích cực"),
        new("proposal", "city", "Người đề xướng", "Gửi một đề xuất cho thành phố", "proposals", 1, 60),
        new("event", "city", "Đi hội", "Tham gia một sự kiện của thành phố", "events", 1, 30),
        new("events_5", "city", "Có mặt mọi cuộc vui", "Tham gia năm sự kiện", "events", 5, 100, "Người mê hội", ["tai_tho-1", "canh_tien-1"]),
        new("first_fish", "play", "Con cá đầu tiên", "Câu được một con cá", "fish", 1, 20),
        new("fish_100", "play", "Cần thủ", "Câu được 100 con", "fish", 100, 120, "Cần thủ", ["non_la-1"]),
        new("fish_kinds_10", "play", "Bạn của biển hồ", "Câu được 10 loài khác nhau", "fish_kinds", 10, 100, "Bạn của biển hồ", ["mu_rom-2"]),
        new("fish_kinds_24", "play", "Trọn bộ sưu tập", "Câu được cả 24 loài", "fish_kinds", 24, 400, "Bậc thầy câu cá"),
        new("fish_legend", "play", "Chuyện khó tin", "Câu được một con cá huyền thoại", "fish_legends", 1, 200, "Người gặp huyền thoại"),
        new("first_race", "play", "Đua xe đầu tiên", "Hoàn thành một chặng đua", "races", 1, 30, "Tay đua mới"),
        new("races_10", "play", "Vua đường đua", "Hoàn thành 10 chặng đua", "races", 10, 100, "Tay đua cừ khôi"),
        new("first_football", "play", "Ra sân bóng đá", "Tham gia một trận bóng đá", "football", 1, 30, "Cầu thủ sân phố"),
        new("first_badminton", "play", "Tay vợt mới", "Chơi một trận cầu lông", "badminton", 1, 30, "Tay vợt phố Nova"),
        new("first_billiards", "play", "Cơ thủ mới", "Chơi một ván bi-a", "pool", 1, 30, "Cơ thủ mới"),
        new("billiards_10", "play", "Cơ thủ phố Nova", "Chơi 10 ván bi-a", "pool", 10, 100, "Cơ thủ phố Nova"),
        new("first_pet", "home", "Người bạn bốn chân", "Nhận nuôi thú cưng đầu tiên", "pets", 1, 30, "Người yêu thú cưng"),
        new("first_harvest", "home", "Mùa gặt đầu tiên", "Thu hoạch cây trong vườn sau nhà", "harvests", 1, 30, "Người trồng vườn"),
        new("architect", "city", "Kiến trúc sư trưởng", "Đi hết lộ trình 10 chương", "chapters", 10, 400, "Kiến trúc sư trưởng"),
    ];

    /// <summary>What has been reached now and was not before.</summary>
    public static IEnumerable<Feat> Reached(IReadOnlyDictionary<string, long> figures, IReadOnlySet<string> earned) => All.Where(f => !earned.Contains(f.Code) && figures.GetValueOrDefault(f.Fact) >= f.Goal);
}

/// <summary>How far somebody has come in the city as a whole. Derived from what is stored elsewhere, so it can never disagree with it.</summary>
public static class LifeLevel
{
    public const int Max = 60, XpPerMission = 15, FishingShare = 5;
    // Fish come quicker than shifts, so only a part of what they teach counts for life as a whole.
    /// <summary>Experience with which a level begins: every level takes 40 more than the one before.</summary>
    public static int Start(int level) => 20 * level * (level - 1);
    public static int Level(int xp) { var level = 1; while (level < Max && xp >= Start(level + 1)) level++; return level; }
    public static int Xp(IEnumerable<string> earned, int missions, decimal careerXp, decimal fishingXp = 0) { var codes = earned.ToHashSet(); return Feats.All.Where(f => codes.Contains(f.Code)).Sum(f => f.Xp) + missions * XpPerMission + (int)careerXp + (int)(fishingXp / FishingShare); }
}
