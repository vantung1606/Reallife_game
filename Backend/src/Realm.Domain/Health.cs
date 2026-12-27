namespace Realm.Domain;

/// <summary>What a doctor finds, and what helps against it.</summary>
public sealed record Finding(string Code, string Name, string Advice);

/// <summary>How healthy a person is, from 0 to 100. It changes only while somebody plays, slowly, and never falls so far that the game is over.</summary>
public static class Health
{
    public const string Key = "health";
    public const double Lowest = 20, Good = 80, Fair = 60, Weak = 40;
    /// <summary>An hour of each neglected need takes this much; an hour in which nothing is missing gives something back.</summary>
    private const double Harm = 12, Mend = 6, Content = 40;
    /// <summary>What a treatment gives back, and how often the city pays for a checkup.</summary>
    public const double Treatment = 45;
    public static readonly TimeSpan Every = TimeSpan.FromDays(3);
    public const long Price = 4000;

    public static double After(double value, Needs needs, double energy, double hours)
    {
        var bad = needs.Values.Count(v => v < Needs.Low) + (energy < ShiftPay.Tired ? 1 : 0);
        if (bad > 0) return value <= Lowest ? value : Math.Max(Lowest, value - bad * Harm * hours);
        return needs.Values.All(v => v >= Content) && energy >= Content ? Math.Min(100, value + Mend * hours) : value;
    }
    public static string State(double exact) => Math.Round(exact) is var value && value >= Good ? "Khỏe mạnh" : value >= Fair ? "Bình thường" : value >= Weak ? "Hơi yếu" : "Đang ốm";
    /// <summary>Somebody who is ill earns a little less.</summary>
    public static int PayPercent(double value) => value < Weak ? -10 : 0;
    public static double Treated(double value) => Math.Min(100, value + Treatment);

    public static readonly Finding[] All =
    [
        new("stomach", "Đau dạ dày vì bỏ bữa", "Ăn đủ bữa, đừng để bụng đói."), new("dry", "Thiếu nước", "Uống nước đều, nhất là lúc làm việc."), new("skin", "Dị ứng da", "Tắm rửa mỗi ngày."),
        new("stress", "Căng thẳng", "Nghỉ ngơi, nói chuyện, nghe nhạc trong công viên."), new("worn", "Kiệt sức", "Về nhà ngủ một giấc."), new("weak", "Sức đề kháng yếu", "Ăn uống, ngủ nghỉ đều trong vài ngày tới.")
    ];
    /// <summary>What can be seen on somebody now.</summary>
    public static Finding[] Look(double value, Needs n, double energy)
    {
        var list = new List<Finding>(); if (n.Satiety < Content) list.Add(All[0]); if (n.Hydration < Content) list.Add(All[1]); if (n.Hygiene < Content) list.Add(All[2]); if (n.Mood < Content) list.Add(All[3]); if (energy < Content) list.Add(All[4]);
        if (list.Count == 0 && value < Fair) list.Add(All[5]); return [.. list];
    }
    /// <summary>Pulse and blood pressure as the nurse reads them. draw: 0 to 1.</summary>
    public static (int Pulse, int Systolic, int Diastolic) Measure(double value, Needs n, double energy, double draw)
    {
        var off = (100 - value) / 100; return ((int)Math.Round(68 + 26 * off + (energy < Content ? 6 : 0) + draw * 8), (int)Math.Round(114 + 18 * off - (n.Hydration < Content ? 10 : 0) + draw * 8), (int)Math.Round(74 + 10 * off - (n.Hydration < Content ? 5 : 0) + draw * 6));
    }
}
