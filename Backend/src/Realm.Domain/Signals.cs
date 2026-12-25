namespace Realm.Domain;

/// <summary>Traffic lights derived from the city clock, so every server and browser shows the same light without messages.</summary>
public static class Signals
{
    public enum Light { Green, Amber, Red }
    /// <summary>Seconds: each direction has 15 green, 3 amber, then 2 with everything red. 40 s is 20 city minutes, which divides a day.</summary>
    public const double Cycle = 40, Green = 15, Amber = 3;
    public static double Offset(double x, double z) => (Math.Floor((x + 20) / 600) * 13 + Math.Floor(z / 230) * 7) % Cycle;
    /// <summary>The same rule as signalAt in the client's traffic.ts.</summary>
    public static Light At(double cityMinute, double x, double z, bool eastWest)
    {
        var t = (cityMinute / CityClock.Rate + Offset(x, z) + (eastWest ? 0 : Cycle / 2)) % Cycle;
        return t < Green ? Light.Green : t < Green + Amber ? Light.Amber : Light.Red;
    }
    /// <summary>Seconds for which a direction stays red from now on; 0 when it is not red.</summary>
    public static double RedFor(double cityMinute, double x, double z, bool eastWest)
    {
        var t = (cityMinute / CityClock.Rate + Offset(x, z) + (eastWest ? 0 : Cycle / 2)) % Cycle; return t < Green + Amber ? 0 : Cycle - t;
    }
}
