namespace Realm.Domain;

/// <summary>One kind of animal that can be caught. Build: kilograms of one that is a metre long. Force: how hard a large one pulls; a bamboo rod holds 1.</summary>
public sealed record FishKind
{
    public string Code { get; init; } = ""; public string Name { get; init; } = ""; public string About { get; init; } = ""; public string[] Waters { get; init; } = []; public int Rarity { get; init; }
    public int MinCm { get; init; } public int MaxCm { get; init; } public double Build { get; init; } public double Force { get; init; } public long Price { get; init; }
    public int FromHour { get; init; } public int ToHour { get; init; } public string[] Seasons { get; init; } = []; public string[] Baits { get; init; } = []; public int Xp { get; init; }
    public bool Feeds(double hour) => FromHour < ToHour ? hour >= FromHour && hour < ToHour : hour >= FromHour || hour < ToHour;
}
/// <summary>What a rod can do. Reach: metres the line flies at most. Luck: how much more often rare fish come.</summary>
public sealed record Rod(string Code, double Strength, double Reel, double Reach, double Luck);
/// <summary>Everything that decides what bites.</summary>
public sealed record Waters(string Kind, double Hour, string Season, bool Rains);
public sealed record Bite(FishKind Kind, double Cm);

/// <summary>What bites, how large it is and what it is worth. Only the server asks these questions.</summary>
public static class Fishing
{
    public static readonly string[] Seasons = ["spring", "summer", "autumn", "winter"];
    public const int Basket = 30, MaxLevel = 30, XpPerLevel = 40, FirstBonus = 3;
    /// <summary>Cents the fish stalls pay one person in a day at most, about what five shifts earn.</summary>
    public const long DailyMarket = 30_000;
    /// <summary>How many of each rarity come along, from common to legendary.</summary>
    private static readonly double[] Common = [0, 100, 42, 14, 3.4, 0.6];
    /// <summary>Metres around a stall within which it buys.</summary>
    public const double AtStall = 45;

    /// <summary>The season in Vietnam: spring begins with February.</summary>
    public static string Season(DateTimeOffset now) => Seasons[(now.ToOffset(TimeSpan.FromHours(7)).Month + 10) % 12 / 3];
    public static int Level(double xp) => (int)Math.Min(MaxLevel, 1 + Math.Floor(Math.Max(0, xp) / XpPerLevel));

    /// <summary>How likely a kind bites compared with others. Outside its hours or season it is seldom, and with bait it does not like seldom too; nothing is ever impossible except in the wrong water.</summary>
    public static double Weight(FishKind f, Waters w, string bait, double luck)
    {
        if (!f.Waters.Contains(w.Kind)) return 0;
        return Common[f.Rarity] * (f.Rarity >= 3 ? luck : 1) * (f.Feeds(w.Hour) ? 1 : 0.12) * (f.Seasons.Contains(w.Season) ? 1 : 0.3) * (f.Baits.Contains(bait) ? 1.6 : 0.25);
    }
    public static Bite? Draw(Random random, IReadOnlyList<FishKind> kinds, Waters w, string bait, double luck)
    {
        var weights = kinds.Select(k => Weight(k, w, bait, luck)).ToArray(); var at = random.NextDouble() * weights.Sum(); if (at <= 0) return null; var i = 0; while (i < weights.Length - 1 && (at -= weights[i]) >= 0) i++;
        while (weights[i] == 0) i--; return new(kinds[i], Length(kinds[i], random.NextDouble()));
    }
    /// <summary>Most are small; a draw near 1 is one to tell stories about.</summary>
    public static double Length(FishKind f, double draw) => f.MinCm + (f.MaxCm - f.MinCm) * Math.Pow(draw, 2.2);
    /// <summary>From 0 for the smallest to 1 for the largest.</summary>
    public static double Size(FishKind f, double cm) => Math.Clamp((cm - f.MinCm) / (f.MaxCm - f.MinCm), 0, 1);
    public static int Grams(FishKind f, double cm) => Math.Max(1, (int)Math.Round(f.Build * Math.Pow(cm / 100, 3) * 1000));
    /// <summary>Cents: six tenths of the usual price for the smallest, more than double for the largest.</summary>
    public static long Price(FishKind f, double cm) => (long)Math.Round(f.Price * (0.6 + 1.6 * Size(f, cm)));
    /// <summary>How hard this one pulls on this rod. Above 1 it is stronger than the rod.</summary>
    public static double Strain(FishKind f, double cm, Rod rod) => f.Force * (0.55 + 0.45 * Size(f, cm)) / rod.Strength;
    /// <summary>Seconds until something is at the bait.</summary>
    public static double Wait(Random random, bool rains) => (3.5 + 6.5 * random.NextDouble()) * (rains ? 0.75 : 1);
    /// <summary>Seconds the float stays under. Rare fish are quicker.</summary>
    public static double Window(FishKind f) => 1.55 - 0.13 * f.Rarity;
}

/// <summary>A fish on the hook. Reeling brings it closer and tightens the line; letting go eases the line and gives the fish room.</summary>
public sealed class Fight(double distance, double strain, double reel, Random random)
{
    public const double Snap = 0.45, Slip = 2.6, Landed = 1.0;
    private readonly double farthest = distance + 9; private double over, slack, left = 0.7, goal = 0.35;
    /// <summary>Metres of line still out.</summary>
    public double Distance { get; private set; } = distance;
    /// <summary>0 is loose, 1 is as much as the line holds.</summary>
    public double Tension { get; private set; } = 0.35;
    /// <summary>What the fish does: near 0 it rests, near 1 it runs.</summary>
    public double Pull { get; private set; } = 0.35;
    public bool Reeling { get; set; }

    /// <summary>Null while it goes on; otherwise "landed", "snapped", "slipped" or "ran".</summary>
    public string? Step(double dt)
    {
        if ((left -= dt) <= 0) { var runs = goal < 0.5; goal = runs ? 0.75 + 0.25 * random.NextDouble() : 0.08 + 0.17 * random.NextDouble(); left = runs ? 0.8 + 1.1 * random.NextDouble() : 1.0 + 1.1 * random.NextDouble(); }
        Pull += (goal - Pull) * (1 - Math.Exp(-dt * 5)); var held = Math.Min(1, strain);
        if (Reeling) { Tension += (0.32 + 0.95 * Pull * strain) * dt; Distance -= reel * 1.7 * (1 - 0.6 * Pull * held) * dt; }
        else { Tension -= (0.85 - 0.4 * Pull * held) * dt; Distance += 0.6 * Pull * Math.Min(1.4, strain) * dt; }
        Tension = Math.Clamp(Tension, 0, 1.05); over = Tension >= 1 ? over + dt : Math.Max(0, over - dt * 0.5); slack = Tension <= 0.03 ? slack + dt : 0;
        return over >= Snap ? "snapped" : slack >= Slip ? "slipped" : Distance >= farthest ? "ran" : Distance <= Landed ? "landed" : null;
    }
}
