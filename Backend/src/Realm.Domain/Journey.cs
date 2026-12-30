namespace Realm.Domain;

/// <summary>Something to do today, measured on what the city has recorded since midnight in Viet Nam.</summary>
/// <param name="Go">The page or place that helps with it.</param>
public sealed record DailyTask(string Code, string Name, string About, string Fact, long Goal, string Go);
/// <summary>One thing a chapter asks for. It is measured over the whole life, so nothing done early is lost.</summary>
public sealed record PathGoal(string Text, string Fact, long Need, string Go);
/// <param name="Story">What this part of the life is about.</param>
/// <param name="Opens">What the player can do from then on, or why it is worth it.</param>
/// <param name="Reward">Cents.</param>
public sealed record Chapter(string Code, string Name, string Story, string Opens, long Reward, PathGoal[] Goals);

/// <summary>What to do today and where a life in the city can lead: from a small house to planning Nova City.</summary>
public static class Journey
{
    public const long DailyReward = 8_000;
    public const int DailyGems = 3;
    /// <summary>These are there every day; one of the others joins them in turn.</summary>
    private const int Always = 2;
    public static readonly DailyTask[] Tasks =
    [
        new("shift", "Đi làm", "Làm xong 1 ca bất kỳ", "shifts", 1, "work"),
        new("talk", "Hỏi thăm bà con", "Trò chuyện với 3 người trong phố", "neighbours", 3, "talk"),
        new("delivery", "Giao một chuyến hàng", "Làm xong 1 ca giao hàng", "deliveries", 1, "work"),
        new("meal", "Ăn một bữa tử tế", "Mua 1 suất ăn ở quán hoặc cửa hàng", "meals", 1, "food"),
        new("saving", "Bỏ ống heo", "Gửi 100 RC vào ngân hàng", "saved", 10_000, "bank"),
        new("piece", "Thêm một món cho nhà", "Mua 1 món nội thất", "pieces", 1, "home"),
        new("wages", "Kiếm thêm chút nữa", "Nhận 250 RC tiền lương", "wages", 25_000, "work"),
    ];

    public static readonly Chapter[] Path =
    [
        new("arrive", "Người mới đến", "Bạn có một căn nhà nhỏ, ít tiền và cả thành phố trước mặt. Làm quen đường phố, nhận việc đầu tiên, chào hỏi vài người.", "Biết kiếm tiền và tìm đường", 20_000,
            [new("Xong 3 bài hướng dẫn", "missions", 3, "guide"), new("Làm xong 1 ca", "shifts", 1, "work"), new("Trò chuyện với 2 người", "neighbours", 2, "talk")]),
        new("footing", "Đứng vững", "Có lương đều thì mới tính được chuyện lớn. Đi làm, để dành, sắm vài món cho căn nhà bớt trống.", "Có vốn để sửa nhà", 30_000,
            [new("Làm xong 5 ca", "shifts", 5, "work"), new("Mua 2 món nội thất", "pieces", 2, "home"), new("Có 500 RC trong ngân hàng", "bank", 50_000, "bank")]),
        new("house", "Căn nhà của mình", "Nới rộng căn nhà, trang trí theo ý bạn. Hàng xóm bắt đầu nhớ mặt nhau.", "Nhà rộng hơn, xây được nhiều phòng hơn", 50_000,
            [new("Nâng nhà lên cấp 2", "home", 2, "home"), new("Trò chuyện với 6 người", "neighbours", 6, "talk")]),
        new("craft", "Vững tay nghề", "Thử nhiều nghề để biết mình hợp việc gì. Bậc nghề càng cao, lương càng khá.", "Mở thêm thành tựu và tăng lương mỗi ca", 80_000,
            [new("Lên bậc nghề 5", "career", 5, "work"), new("Làm 3 nghề khác nhau", "trades", 3, "work"), new("Giao 3 chuyến hàng", "deliveries", 3, "work")]),
        new("wheels", "Đi xa hơn", "Mua chiếc xe đầu tiên, chạy khắp Nova City, ra tận sông và vùng quê, ghé một buổi hội.", "Đi đâu cũng nhanh, giao hàng khỏe hơn", 100_000,
            [new("Mua 1 chiếc xe", "cars", 1, "cars"), new("Dự 1 sự kiện", "events", 1, "events")]),
        new("shop", "Mở tiệm", "Từ người làm thuê thành ông chủ, bà chủ. Chọn mặt bằng, nhập hàng, đặt giá, giữ khách.", "Có tiền vào cả khi bạn nghỉ", 150_000,
            [new("Mở 1 cửa hàng hoặc quán", "shops", 1, "business"), new("Bán được 500 RC", "sales", 50_000, "business")]),
        new("land", "Có đất trong phố", "Mua một lô đất và xây công trình đầu tiên. Dãy phố đổi khác vì bạn.", "Được gửi đề xuất quy hoạch cho đất của mình", 200_000,
            [new("Có 2 mảnh đất, tính cả đất nhà", "lots", 2, "city"), new("Xây xong 1 công trình", "built", 1, "city")]),
        new("voice", "Tiếng nói của phường", "Thành phố hỏi ý dân trước khi đổi khác. Bỏ phiếu, rồi tự gửi đề xuất: công viên, trường học, con đường mới.", "Người dân biết tên bạn", 250_000,
            [new("Bỏ phiếu 5 đề xuất", "votes", 5, "city"), new("Gửi 1 đề xuất", "proposals", 1, "city"), new("Trò chuyện với 15 người", "neighbours", 15, "talk")]),
        new("developer", "Nhà phát triển đô thị", "Bạn xây cả khu, lo cả điện, nước, trường học cho người đến ở.", "Được đề xuất cho cả đất công của thành phố", 300_000,
            [new("Xây xong 2 công trình", "built", 2, "city"), new("Đầu tư 5.000 RC vào xây dựng", "invested", 500_000, "city"), new("Có 1 đề xuất được thông qua", "passed", 1, "city")]),
        new("architect", "Kiến trúc sư trưởng", "Đích đến của con đường này: người đứng lên quy hoạch Nova City.", "Mỗi ngày được ký duyệt ngay một đề xuất, không cần chờ bỏ phiếu", 500_000,
            [new("Xây xong 4 công trình", "built", 4, "city"), new("Có 3 đề xuất được thông qua", "passed", 3, "city"), new("Tổng tài sản đạt 50.000 RC", "wealth", 5_000_000, "bank")]),
    ];
    /// <summary>Whoever finished this chapter may sign plans of the city.</summary>
    public const string Architect = "architect";

    private static readonly TimeSpan Here = TimeSpan.FromHours(7);
    /// <summary>The day of a moment, from midnight to midnight as people in Viet Nam count it.</summary>
    public static (DateTimeOffset From, DateTimeOffset To, string Key) Day(DateTimeOffset now)
    {
        var day = now.ToOffset(Here).Date; var from = new DateTimeOffset(day, Here); return (from, from.AddDays(1), $"{day:yyyy-MM-dd}");
    }
    public static DailyTask[] Today(DateTimeOffset now)
    {
        var others = Tasks.Length - Always; return [.. Tasks.Take(Always), Tasks[Always + (int)(Day(now).From.ToUnixTimeSeconds() / 86_400 % others)]];
    }
    public static bool Reached(Chapter c, IReadOnlyDictionary<string, long> figures) => c.Goals.All(g => figures.GetValueOrDefault(g.Fact) >= g.Need);
    /// <summary>Chapters are finished one after the other; the first one that is not is where the player stands now.</summary>
    public static int Now(IReadOnlySet<string> finished) { var n = 0; while (n < Path.Length && finished.Contains(Path[n].Code)) n++; return n; }
}
