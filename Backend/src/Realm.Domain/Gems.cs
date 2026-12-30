using System.Globalization;
using System.Text;

namespace Realm.Domain;

/// <summary>Something to do within one week, measured on what the city has recorded since Monday.</summary>
public sealed record WeeklyQuest(string Code, string Name, string About, string Fact, long Goal, int Gems);
/// <param name="Price">Dong, paid by bank transfer.</param>
public sealed record GemPack(string Code, int Gems, int Price);

/// <summary>Diamonds: what they are worth, how they are earned and what they cost.</summary>
public static class Gems
{
    /// <summary>Cents of RC for one diamond. There is no way back, so wages cannot be turned into diamonds.</summary>
    public const long Rate = 2_000;
    public const int MostAtOnce = 1_000;
    public static readonly GemPack[] Packs = [new("g50", 50, 10_000), new("g130", 130, 25_000), new("g270", 270, 50_000), new("g560", 560, 100_000)];

    /// <summary>These are there every week; two of the others join them in turn.</summary>
    private const int Always = 3;
    public static readonly WeeklyQuest[] All =
    [
        new("shifts", "Chăm chỉ đi làm", "Làm xong 5 ca", "shifts", 5, 10),
        new("wages", "Kiếm tiền bằng sức mình", "Nhận 800 RC tiền lương", "wages", 80_000, 10),
        new("days", "Đều đặn", "Đi làm vào 3 ngày khác nhau", "days", 3, 12),
        new("neighbours", "Hỏi thăm hàng xóm", "Trò chuyện với 6 cư dân", "neighbours", 6, 8),
        new("deliveries", "Giao hàng tận nơi", "Làm xong 3 ca giao hàng", "deliveries", 3, 9),
        new("festival", "Đi hội", "Có mặt ở một sự kiện của thành phố", "festivals", 1, 9),
        new("trades", "Thử nghề mới", "Làm 2 nghề khác nhau", "trades", 2, 8),
        new("pieces", "Sửa sang nhà cửa", "Mua 2 món đồ cho nhà", "pieces", 2, 8),
        new("saving", "Biết để dành", "Gửi 500 RC vào ngân hàng", "saved", 50_000, 8),
        new("play_sport", "Chơi thể thao", "Đá 1 trận bóng hoặc đánh 1 trận cầu lông", "sports", 1, 9),
        new("race", "Đường đua sôi động", "Hoàn thành 2 chặng đua", "races", 2, 9),
    ];

    private static readonly TimeSpan Here = TimeSpan.FromHours(7);
    /// <summary>The week of a moment, from Monday to Monday as people in Viet Nam count it.</summary>
    public static (DateTimeOffset From, DateTimeOffset To, string Key) Week(DateTimeOffset now)
    {
        var day = now.ToOffset(Here).Date; var monday = day.AddDays(-(((int)day.DayOfWeek + 6) % 7)); var from = new DateTimeOffset(monday, Here);
        return (from, from.AddDays(7), $"{ISOWeek.GetYear(monday)}-W{ISOWeek.GetWeekOfYear(monday):00}");
    }
    public static WeeklyQuest[] Quests(DateTimeOffset now)
    {
        var turn = (int)(Week(now).From.ToUnixTimeSeconds() / (7 * 86_400)); var others = All.Length - Always;
        return [.. All.Take(Always), All[Always + 2 * turn % others], All[Always + (2 * turn + 1) % others]];
    }
    /// <summary>The shares of the remaining time that diamonds can take away; 100 finishes the work at once.</summary>
    public static readonly int[] Shares = [25, 50, 75, 100];
    private const double SecondsPerGem = 120, DearWork = 1_000_000;
    /// <summary>One diamond buys two minutes, and only one minute at the dearest buildings (10.000 RC and more). At least one diamond.</summary>
    public static int SpeedUp(double seconds, long price, int percent) => Math.Max(1, (int)Math.Ceiling(Math.Round(Math.Max(0, seconds) / SecondsPerGem * (1 + Math.Min(1, price / DearWork)) * percent / 100, 6)));

    /// <summary>What is taken off, in percent, when somebody buys everything that is missing of a collection at once.</summary>
    public const int SetDiscount = 15;
    /// <summary>What the missing pieces of a collection cost together. A single piece keeps its price.</summary>
    public static int ForSet(IReadOnlyCollection<int> missing) { var all = missing.Sum(); return missing.Count < 2 ? all : all - all * SetDiscount / 100; }
    /// <summary>The date in Viet Nam, as 2027-02-28.</summary>
    public static string Today(DateTimeOffset now) => now.ToOffset(Here).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

    /// <summary>What an outfit costs in diamonds.</summary>
    public static int For(long cents) => (int)((cents + Rate - 1) / Rate);
}

/// <summary>The picture code that Vietnamese banking apps read: receiver, amount and message of a transfer.</summary>
public static class VietQr
{
    public static string For(string bankNumber, string account, long amount, string message)
    {
        static string Part(string id, string value) => $"{id}{value.Length:00}{value}";
        var to = Part("00", "A000000727") + Part("01", Part("00", bankNumber) + Part("01", account)) + Part("02", "QRIBFTTA");
        var text = Part("00", "01") + Part("01", "12") + Part("38", to) + Part("53", "704") + Part("54", amount.ToString(CultureInfo.InvariantCulture)) + Part("58", "VN") + Part("62", Part("08", message)) + "6304";
        return text + Sum(text).ToString("X4", CultureInfo.InvariantCulture);
    }
    /// <summary>CRC-16 with the polynomial 1021 and the start value FFFF.</summary>
    public static ushort Sum(string text)
    {
        ushort crc = 0xFFFF;
        foreach (var b in Encoding.ASCII.GetBytes(text)) { crc ^= (ushort)(b << 8); for (var i = 0; i < 8; i++) crc = (ushort)((crc & 0x8000) != 0 ? (crc << 1) ^ 0x1021 : crc << 1); }
        return crc;
    }
}
