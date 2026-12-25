namespace Realm.Domain;

/// <summary>How a person feels, from 0 to 100; 100 is best. Time passes only while somebody plays, and nothing falls to zero: being away is never punished.</summary>
public readonly record struct Needs(double Satiety, double Hydration, double Hygiene, double Mood)
{
    public static readonly string[] Keys = ["satiety", "hydration", "hygiene", "mood"];
    public static Needs Fresh => new(80, 80, 85, 70);
    /// <summary>Below this somebody is hungry or thirsty enough to work slower.</summary>
    public const double Low = 20;
    private const double Floor = 8, SatietyPerHour = 38, HydrationPerHour = 48, HygienePerHour = 24, MoodPerHour = 16;

    public Needs After(double hours) => new(Fall(Satiety, SatietyPerHour * hours), Fall(Hydration, HydrationPerHour * hours), Fall(Hygiene, HygienePerHour * hours), Fall(Mood, MoodPerHour * hours * (Satiety < Low || Hydration < Low || Hygiene < Low ? 2 : 1)));
    private static double Fall(double value, double by) => value <= Floor ? value : Math.Max(Floor, value - by);
    public Needs Plus(double satiety = 0, double hydration = 0, double hygiene = 0, double mood = 0) => new(Bound(Satiety + satiety), Bound(Hydration + hydration), Bound(Hygiene + hygiene), Bound(Mood + mood));
    private static double Bound(double v) => Math.Clamp(v, 0, 100);

    /// <summary>What it does to the pay of a shift, in percent: a little less when hungry, thirsty or unwashed, a little more in a good mood.</summary>
    public int PayPercent => (Satiety < Low || Hydration < Low ? -15 : 0) + (Hygiene < Low ? -5 : 0) + (Mood >= 75 && Satiety >= Low && Hydration >= Low ? 5 : 0);
    public double[] Values => [Satiety, Hydration, Hygiene, Mood];
}
