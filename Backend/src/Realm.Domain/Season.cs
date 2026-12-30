namespace Realm.Domain;

/// <summary>Something to do for badges. Daily ones start anew every midnight; the others are measured since the season began.</summary>
public sealed record SeasonTask(string Code, string Name, string Fact, long Goal, int Badges, bool Daily, string Go);
/// <summary>What badges buy. Kind: wear, car, gems or cash; Codes: pieces of clothing or the model of a vehicle; Amount: diamonds or cents; Most: how often one character may take it.</summary>
public sealed record SeasonTrade(string Code, string Name, string Kind, string[] Codes, long Amount, int Badges, int Most);

/// <summary>A feast that lasts for weeks, with a badge of its own. The badge is worth nothing outside its season and is never sold.</summary>
/// <param name="To">The first day after it.</param>
public sealed record Season(string Code, string Name, string Badge, DateOnly From, DateOnly To, SeasonTask[] Tasks, SeasonTrade[] Trades)
{
    private static readonly SeasonTask[] daily =
    [
        new("d_shift", "Làm 1 ca", "shifts", 1, 10, true, "work"), new("d_talk", "Trò chuyện 3 người", "neighbours", 3, 8, true, "talk"), new("d_meal", "Ăn 1 bữa ở quán", "meals", 1, 6, true, "food"),
        new("d_wage", "Kiếm 250 RC lương", "wages", 25_000, 10, true, "work"), new("d_save", "Gửi 100 RC tiết kiệm", "saved", 10_000, 6, true, "bank"),
    ];
    private static readonly SeasonTask[] whole =
    [
        new("s_shift", "Làm 15 ca", "shifts", 15, 80, false, "work"), new("s_talk", "Quen 20 người", "neighbours", 20, 60, false, "talk"), new("s_deliver", "Giao 8 chuyến hàng", "deliveries", 8, 60, false, "work"),
        new("s_fest", "Đi 2 buổi hội", "festivals", 2, 50, false, "events"), new("s_piece", "Sắm 4 món nội thất", "pieces", 4, 50, false, "home"),
    ];
    private static readonly SeasonTrade[] extras = [new("gems", "15 kim cương", "gems", [], 15, 80, 3), new("cash", "500 RC", "cash", [], 50_000, 40, 5)];
    /// <summary>First day of the year by the moon; kept in sync with Holiday for 2026-2035.</summary>
    private static readonly DateOnly[] tet =
    [
        new(2026, 2, 17), new(2027, 2, 6), new(2028, 1, 26), new(2029, 2, 13), new(2030, 2, 2),
        new(2031, 1, 23), new(2032, 2, 11), new(2033, 1, 31), new(2034, 2, 19), new(2035, 2, 8)
    ];

    private static Season Snow(int year) => new("snow" + (year + 1), "Lễ hội mùa đông", "Bông tuyết", new(year, 12, 18), new(year + 1, 1, 18), [.. daily, .. whole],
    [
        new("suit", "Bộ Ông già Noel", "wear", ["le_noel_ao-1", "le_noel_quan-1", "le_noel_giay-1", "le_noel_mu-1"], 0, 260, 1), new("gown", "Đầm Băng Tuyết", "wear", ["le_noel_dam-1", "le_noel_giay-1"], 0, 260, 1),
        new("wings", "Cánh Băng", "wear", ["le_noel_canh-1"], 0, 180, 1), new("moto", "Xe máy thể thao", "car", ["moto_sport"], 0, 480, 1), new("car", "Siêu xe Siêu Kẹo", "car", ["apex0"], 0, 900, 1), .. extras,
    ]);
    private static Season Spring(DateOnly d) => new("tet" + d.Year, "Tết sum vầy", "Hoa đào", d.AddDays(-14), d.AddDays(15), [.. daily, .. whole],
    [
        new("suit", "Ngũ thân Mai Vàng", "wear", ["le_tet_ao-1", "le_tet_quan-1", "le_tet_mu-1"], 0, 260, 1), new("gown", "Áo dài Hoa Đào", "wear", ["le_tet_dai-1", "le_tet_mu-1"], 0, 260, 1),
        new("wings", "Cánh Hoa Đào", "wear", ["le_tet_canh-1"], 0, 180, 1), new("moto", "Xe máy thể thao", "car", ["moto_sport"], 0, 480, 1), new("car", "Siêu xe Siêu Kẹo", "car", ["apex0"], 0, 900, 1), .. extras,
    ]);
    public static DateOnly Today(DateTimeOffset now) => Holiday.Today(now);
    /// <summary>What goes on now, first, and what comes next.</summary>
    public static Season[] Around(DateTimeOffset now)
    {
        var day = Today(now); IEnumerable<Season> all = [Snow(day.Year - 1), Snow(day.Year), .. tet.Select(Spring)];
        return [.. all.Where(s => s.To > day && s.From.DayNumber - day.DayNumber < 60).OrderBy(s => s.From).Take(3)];
    }
    public bool Open(DateTimeOffset now) { var d = Today(now); return d >= From && d < To; }
    /// <summary>The moment it began, by the clock of Viet Nam.</summary>
    public DateTimeOffset Began => new(From.ToDateTime(TimeOnly.MinValue), TimeSpan.FromHours(7));
}

/// <summary>What the city gives for coming by: seven steps, one a day at most, then from the start again. Missing a day loses nothing.</summary>
public sealed record LoginGift(long Cash, int Gems)
{
    public static readonly LoginGift[] Steps = [new(10_000, 0), new(0, 2), new(15_000, 0), new(0, 3), new(20_000, 0), new(0, 4), new(50_000, 8)];
}

/// <summary>Things sold together for one transfer. Worth: what they cost one by one, worked out from the real prices, so that the crossed-out price is never made up.</summary>
public sealed record Bundle(string Code, string Name, string[] Wear, string? Car, int Gems, int Price)
{
    /// <summary>Dong for one diamond in the smallest pack, which is what somebody pays who buys one thing only.</summary>
    public static readonly int GemPrice = Realm.Domain.Gems.Packs[0].Price / Realm.Domain.Gems.Packs[0].Gems;
    /// <summary>No piece is in two of them: whoever has one bundle can still buy the other.</summary>
    public static readonly Bundle[] All =
    [
        new("b_star", "Gói Ngân Hà", ["vip_sao_ao-1", "vip_sao_quan-1", "vip_sao_giay-1", "vip_sao_canh-1"], "apex0", 0, 99_000),
        new("b_ride", "Gói Tay Lái", ["vip_kinh_phi_cong-1", "vip_sneaker-1"], "moto_sport", 200, 49_000),
    ];
    /// <param name="wear">Prices of the clothes in cents, as the VIP shop asks them.</param>
    /// <param name="car">The price of the vehicle in cents.</param>
    public int Worth(IEnumerable<long> wear, long car) => (wear.Sum(Realm.Domain.Gems.For) + (int)Math.Ceiling(car / (double)Realm.Domain.Gems.Rate) + Gems) * GemPrice;
}
