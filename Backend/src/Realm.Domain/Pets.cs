namespace Realm.Domain;

/// <param name="Kind">dog, cat, bird or rabbit.</param><param name="Pace">Metres per second at a run.</param>
public sealed record Breed(string Code, string Kind, string Name, string About, long Price, double Pace, double Play)
{
    public static readonly Breed[] All =
    [
        new("corgi", "dog", "Chó Corgi", "Chân ngắn, tai to, chạy lon ton và rất ham ăn.", 28_000, 5.6, 1.1), new("shiba", "dog", "Chó Shiba Inu", "Đuôi cuộn tròn, sạch sẽ, hơi bướng nhưng trung thành.", 36_000, 6.2, 1),
        new("golden", "dog", "Chó Golden Retriever", "To, hiền, thích người và thích nhặt đồ.", 42_000, 6.4, 1.25), new("poodle", "dog", "Chó Poodle", "Lông xoăn từng cụm, lanh lợi, học lệnh nhanh.", 34_000, 5.9, 1.15),
        new("husky", "dog", "Chó Husky", "Mặt nạ trắng, mắt xanh, chạy khỏe nhất trong năm giống chó.", 48_000, 6.8, 1.2), new("british", "cat", "Mèo Anh lông ngắn", "Mặt tròn, lông xám dày, điềm tĩnh, thích ngồi ngắm.", 32_000, 5.8, 0.8),
        new("tabby", "cat", "Mèo mướp", "Mảnh, nhanh, lông vằn, tò mò với mọi thứ.", 15_000, 6.4, 1), new("persian", "cat", "Mèo Ba Tư", "Lông dài, mũi ngắn, đi chậm rãi, cần chải và tắm đều.", 45_000, 5.6, 0.7),
        new("parrot", "bird", "Vẹt", "Đậu trên vai chủ, hay hót và bắt chước tiếng.", 26_000, 7, 0.9), new("rabbit", "rabbit", "Thỏ", "Tai dài, đi bằng những cú nhảy nhẹ, nhát tiếng động lớn.", 12_000, 5.8, 0.9)
    ];
    public static Breed? Of(string? code) => All.FirstOrDefault(b => b.Code == code);
}

/// <summary>How a pet is doing. All from 0 to 100, 100 is best. Time passes for it in real hours, also while its owner is away.</summary>
public readonly record struct PetNeeds(double Food, double Water, double Clean, double Rest, double Mood, double Bond)
{
    /// <summary>A neglected pet is sad and hungry, but nothing worse ever happens to it.</summary>
    public const double Floor = 5;
    public static readonly PetNeeds Fresh = new(80, 80, 90, 90, 75, 10);
    private static double Down(double v, double by) => v <= Floor ? v : Math.Max(Floor, v - by); private static double Up(double v, double by) => Math.Clamp(v + by, 0, 100);
    public PetNeeds After(double hours, bool walking = false)
    {
        if (hours <= 0) return this; var hungry = Food < 25 || Water < 25; var mood = Down(Mood, hours * (hungry ? 6 : 2.5));
        // Friendship fades only after long neglect, and never below what a stranger gets.
        return new(Down(Food, hours * 4.2), Down(Water, hours * 5.5), Down(Clean, hours * (walking ? 9 : 2)), walking ? Down(Rest, hours * 40) : Up(Rest, hours * 12), mood, hungry && Bond > 10 ? Math.Max(10, Bond - hours * 0.5) : Bond);
    }
    public static readonly string[] Cares = ["feed", "water", "wash", "play", "stroke", "rest"];
    public static long Price(string care) => care switch { "feed" => 600, "wash" => 500, _ => 0 };
    /// <summary>What is wrong with doing this now, or null.</summary>
    public string? Refuses(string care) => care switch { "feed" when Food > 92 => "đang no, chưa muốn ăn thêm.", "water" when Water > 92 => "chưa khát.", "wash" when Clean > 92 => "vẫn sạch, chưa cần tắm.", "play" when Rest < 15 => "mệt rồi, cho nghỉ một lát đã.", "play" when Food < 12 => "đói quá, không chơi nổi.", "rest" when Rest > 95 => "đang khỏe, không muốn ngủ.", _ => null };
    /// <param name="bonds">Whether this care still brings the two closer: not when it is repeated at once.</param>
    public PetNeeds Cared(string care, double play, bool bonds)
    {
        var n = care switch
        {
            "feed" => this with { Food = Up(Food, 45), Mood = Up(Mood, 6) }, "water" => this with { Water = Up(Water, 55), Mood = Up(Mood, 2) }, "wash" => this with { Clean = 100, Mood = Up(Mood, 3) },
            "play" => this with { Mood = Up(Mood, 22 * play), Rest = Down(Rest, 10), Food = Down(Food, 4), Water = Down(Water, 5) }, "stroke" => this with { Mood = Up(Mood, 9) }, "rest" => this with { Rest = Up(Rest, 45) }, _ => throw new ArgumentOutOfRangeException(nameof(care))
        };
        return bonds ? n with { Bond = Up(Bond, care switch { "play" => 2.5, "stroke" => 1.2, "feed" => 1.5, _ => 1 }) } : n;
    }
    /// <summary>One word for how it is, worst first.</summary>
    public string State => Food < 25 ? "đói" : Water < 25 ? "khát" : Rest < 20 ? "mệt" : Clean < 25 ? "lấm bẩn" : Mood < 30 ? "buồn" : Mood > 75 ? "vui vẻ" : "bình thường";
    public double[] Values => [Food, Water, Clean, Rest, Mood, Bond];
}
