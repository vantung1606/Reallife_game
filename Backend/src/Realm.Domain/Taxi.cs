namespace Realm.Domain;

/// <summary>What a taxi costs. The client shows the same sum before the ride; the server decides it.</summary>
public static class Taxi
{
    /// <summary>Cents for getting in, for every hundred metres, and for a car that has to come to the player first.</summary>
    public const long Start = 200, PerHundred = 80, PickUp = 200;
    /// <summary>Metres: how close to a stand no call is needed, and the shortest ride.</summary>
    public const double AtStand = 12, Shortest = 40;

    /// <summary>Along the streets, which cross at right angles.</summary>
    public static double Distance(double x0, double z0, double x1, double z1) => Math.Abs(x1 - x0) + Math.Abs(z1 - z0);
    public static long Fare(double metres, bool atStand) => Start + PerHundred * (long)Math.Ceiling(metres / 100) + (atStand ? 0 : PickUp);
}
