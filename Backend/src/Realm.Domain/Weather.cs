namespace Realm.Domain;

/// <summary>The weather of the whole city. It follows from the time alone, like the clock, so restarts and several servers agree.</summary>
/// <param name="Pace">How fast traffic goes compared with a dry day.</param>
/// <param name="Grip">How well tyres hold compared with a dry street.</param>
public sealed record Weather(string Kind, bool Rains, double Pace, double Grip)
{
    /// <summary>City minutes one kind of weather lasts at least: five real minutes.</summary>
    public const int Spell = 150;
    public static readonly Weather Clear = new("clear", false, 1, 1), Cloudy = new("cloudy", false, 1, 1), Wind = new("wind", false, 0.95, 1), Fog = new("fog", false, 0.72, 0.95), Rain = new("rain", true, 0.82, 0.75), Storm = new("storm", true, 0.68, 0.62);
    public static readonly Weather[] All = [Clear, Cloudy, Wind, Fog, Rain, Storm];
    /// <summary>Always this kind, to try something out while developing. Null in production.</summary>
    public static Weather? Fixed { get; set; }
    public static Weather Of(string kind) => Array.Find(All, w => w.Kind == kind) ?? throw new ArgumentException($"Unknown weather '{kind}'.");

    public static Weather At(DateTimeOffset now) => Fixed ?? In((long)Math.Floor((now.ToUnixTimeMilliseconds() / 1000.0 * CityClock.Rate + CityClock.Shift) / Spell));
    /// <summary>The weather of one spell, counted from the beginning of time.</summary>
    public static Weather In(long spell)
    {
        var hour = (spell * Spell % 1440 + 1440) % 1440 / 60.0; var draw = Draw(spell);
        // Fog belongs to the early morning; a storm needs clouds or rain before it.
        if (hour is >= 3 and < 9 && draw is >= 0.40 and < 0.62) return Fog;
        return draw switch { < 0.40 => Clear, < 0.62 => Cloudy, < 0.72 => Wind, < 0.92 => Rain, _ => Draw(spell - 1) >= 0.40 ? Storm : Rain };
    }
    private static double Draw(long n) { var x = (ulong)n * 0x9E3779B97F4A7C15UL; x = (x ^ (x >> 30)) * 0xBF58476D1CE4E5B9UL; x = (x ^ (x >> 27)) * 0x94D049BB133111EBUL; return ((x ^ (x >> 31)) >> 11) / (double)(1UL << 53); }
}
