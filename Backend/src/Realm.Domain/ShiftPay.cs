namespace Realm.Domain;

public static class ShiftPay
{
    public const int MaxLevel = 50, XpPerLevel = 50, XpPerShift = 10;
    /// <summary>Below this energy people cannot sprint and work less productively.</summary>
    public const double Tired = 20;

    public static int Level(decimal careerXp) => (int)Math.Min(MaxLevel, 1 + Math.Floor(careerXp / XpPerLevel));
    /// <summary>Wage of one full shift: 4% more per level.</summary>
    public static long Wage(long baseWage, int level) => checked(baseWage * (100 + 4 * (Math.Clamp(level, 1, MaxLevel) - 1)) / 100);
    /// <summary>Pay for the finished part of a shift, and the income tax inside it. Rounded down, never negative.</summary>
    public static (long Gross, long Tax) For(long wage, int done, int total, bool tired, int taxBps)
    {
        if (wage <= 0 || total <= 0 || done <= 0) return (0, 0);
        var gross = checked(wage * Math.Min(done, total) / total * (tired ? 60 : 100) / 100);
        return (gross, gross * Math.Clamp(taxBps, 0, 10_000) / 10_000);
    }
}
