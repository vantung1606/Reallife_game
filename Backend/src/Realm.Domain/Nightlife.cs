namespace Realm.Domain;

/// <summary>The bar is always open; from dusk until early morning there is a DJ, louder music and people on the dance floor. Minutes of the city clock, the same as PARTY in the browser.</summary>
public static class Nightlife
{
    public const int Opens = 18 * 60, Closes = 4 * 60;
    /// <summary>What a dance does for the mood, with the party going on and without.</summary>
    public const int Joy = 14, Alone = 7;
    public const double DanceSeconds = 6;
    public static bool On(double minute) => minute is >= Opens or < Closes;
}
