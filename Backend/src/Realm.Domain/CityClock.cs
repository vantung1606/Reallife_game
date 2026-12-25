namespace Realm.Domain;

/// <summary>One time of day for the whole city, derived from real time so that restarts and several servers agree.</summary>
public static class CityClock
{
    /// <summary>City minutes per real second: a day lasts 48 real minutes.</summary>
    public const double Rate = 0.5;
    /// <summary>City minutes added to the real time of day, to try out another hour while developing. Zero in production.</summary>
    public static double Shift { get; set; }
    public static double Minute(DateTimeOffset now) => (now.ToUnixTimeMilliseconds() / 1000.0 * Rate + Shift) % 1440;
}
