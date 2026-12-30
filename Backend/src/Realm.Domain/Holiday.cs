namespace Realm.Domain;

/// <summary>A feast of the real calendar, by the clock of Vietnam. To: the first day after it.</summary>
/// <param name="Wish">What people in the street say.</param>
public sealed record Holiday(string Code, string Name, string Wish, DateOnly From, DateOnly To, long Gift)
{
    /// <summary>First day of the year by the moon, and the full moon of the eighth month; both have to be looked up once for every year.</summary>
    private static readonly DateOnly[] tet =
    [
        new(2026, 2, 17), new(2027, 2, 6), new(2028, 1, 26), new(2029, 2, 13), new(2030, 2, 2),
        new(2031, 1, 23), new(2032, 2, 11), new(2033, 1, 31), new(2034, 2, 19), new(2035, 2, 8)
    ];
    private static readonly DateOnly[] moon =
    [
        new(2026, 9, 25), new(2027, 9, 15), new(2028, 10, 3), new(2029, 9, 22), new(2030, 9, 12),
        new(2031, 10, 1), new(2032, 9, 19), new(2033, 9, 8), new(2034, 9, 27), new(2035, 9, 16)
    ];
    /// <summary>The feast of this code all the time, or null; to try something out while developing.</summary>
    public static string? Fixed { get; set; }
    public static DateOnly Today(DateTimeOffset now) => DateOnly.FromDateTime(now.UtcDateTime.AddHours(7));
    private static IEnumerable<Holiday> All(int year)
    {
        yield return new("noel", "Giáng sinh", "Giáng sinh an lành nhé!", new(year, 12, 20), new(year, 12, 27), 3_000);
        yield return new("newyear", "Năm mới", "Chúc mừng năm mới!", new(year, 12, 29), new(year + 1, 1, 3), 5_000);
        foreach (var d in tet.Where(d => d.Year == year)) yield return new("tet", "Tết Nguyên đán", "Năm mới an khang, vạn sự như ý!", d.AddDays(-3), d.AddDays(6), 8_800);
        foreach (var d in moon.Where(d => d.Year == year)) yield return new("moon", "Trung thu", "Trung thu vui vẻ, nhớ ăn bánh nhé!", d.AddDays(-3), d.AddDays(2), 5_000);
    }
    public static Holiday? At(DateTimeOffset now)
    {
        var day = Today(now); if (Fixed is { } code) return new[] { 2027, 2028 }.SelectMany(All).FirstOrDefault(h => h.Code == code) is { } h ? h with { From = day, To = day.AddDays(2) } : null;
        return new[] { day.Year - 1, day.Year }.SelectMany(All).FirstOrDefault(h => day >= h.From && day < h.To);
    }
}
