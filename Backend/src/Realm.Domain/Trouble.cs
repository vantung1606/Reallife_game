namespace Realm.Domain;

/// <summary>Something that goes wrong in the street and that somebody has to come for.</summary>
/// <param name="Service">police (113), fire (114) or ambulance (115).</param>
/// <param name="Record">How the city files it.</param>
/// <param name="Cries">What the people there call out.</param>
/// <param name="Solved">What the player is told when it is over.</param>
public sealed record Trouble(string Code, string Service, string Record, int Severity, string Title, string[] Cries, string Solved)
{
    /// <summary>Cents for the one who called help.</summary>
    public const long Thanks = 6_000;
    /// <summary>Cents for calling without a reason again, after one warning a day.</summary>
    public const long FalseCall = 10_000;
    /// <summary>Metres within which somebody can report what happens.</summary>
    public const double Sight = 60;

    public static readonly Trouble[] All =
    [
        new("theft", "police", "crime", 3, "Có người bị giật túi", ["Cướp! Nó giật túi của tôi rồi!", "Ai gọi công an giúp tôi với!", "Nó chạy hướng kia kìa!"], "Công an đã ghi lời khai và lần ra kẻ giật túi. Nhờ có bạn báo kịp."),
        new("quarrel", "police", "crime", 2, "Hai người đang cãi nhau to", ["Anh va vào tôi trước!", "Tôi không đi đâu hết, gọi công an ra đây!", "Nói chuyện cho đàng hoàng coi!"], "Công an đã hòa giải xong, hai bên bắt tay ra về."),
        new("faint", "ambulance", "medical", 4, "Có người ngất bên đường", ["Tôi... chóng mặt quá...", "Ai đó gọi cấp cứu giúp tôi..."], "Bác sĩ nói người bệnh đã tỉnh. Gọi chậm chút nữa là nguy."),
        new("fire", "fire", "fire", 3, "Thùng rác đang cháy", ["Cháy! Có ai gọi 114 chưa?", "Mọi người tránh ra, lửa đang lớn đấy!"], "Lửa đã tắt, không lan vào nhà nào. Đội cứu hỏa cảm ơn bạn."),
    ];
    public static Trouble Of(string code) => All.First(t => t.Code == code);
    public static readonly string[] Services = ["police", "fire", "ambulance"];
    public static string Number(string service) => service switch { "police" => "113", "fire" => "114", _ => "115" };
    public static string Name(string service) => service switch { "police" => "Công an", "fire" => "Đội cứu hỏa", _ => "Xe cấp cứu" };
}
