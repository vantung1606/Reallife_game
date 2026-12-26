namespace Realm.Domain;

/// <summary>Something that grows in a bed. Seconds: time in moist soil until it is ripe. Moist: seconds the soil stays moist after watering. Price: cents for one piece.</summary>
public sealed record Crop
{
    public string Code { get; init; } = ""; public string Name { get; init; } = ""; public string About { get; init; } = ""; public long SeedPrice { get; init; } public double Seconds { get; init; } public double Moist { get; init; }
    public int Least { get; init; } public int Most { get; init; } public int Xp { get; init; } public int MinLevel { get; init; } public long Price { get; init; }
}
/// <summary>What stands in a bed: Grown seconds had been reached at Since, and it goes on growing until WetUntil. Dry soil only stops it; nothing withers.</summary>
public sealed record Plant(string Crop, double Grown, DateTimeOffset Since, DateTimeOffset WetUntil)
{
    /// <summary>Seconds of growth reached by now.</summary>
    public double At(DateTimeOffset now) => Grown + Math.Max(0, ((now < WetUntil ? now : WetUntil) - Since).TotalSeconds);
    /// <summary>Seconds the soil stays moist from now.</summary>
    public double Moisture(DateTimeOffset now) => Math.Max(0, (WetUntil - now).TotalSeconds);
}

/// <summary>The rules of the gardens behind the houses.</summary>
public static class Gardening
{
    public const int Beds = 6, MaxLevel = 30, XpPerLevel = 40;
    /// <summary>How many pieces of one kind somebody carries.</summary>
    public const int Carry = 50;
    /// <summary>Cents one person gets for produce in a day at most, as much as for fish.</summary>
    public const long DailyMarket = 30_000;
    /// <summary>Energy one bed costs to sow or to pick, and to water.</summary>
    public const decimal Work = 1m, Sprinkle = 0.5m;
    /// <summary>Seconds rain keeps the soil moist: longer than one kind of weather lasts.</summary>
    public const int Rain = 600;

    public static int Level(double xp) => (int)Math.Min(MaxLevel, 1 + Math.Floor(Math.Max(0, xp) / XpPerLevel));
    public static bool Ripe(Crop crop, Plant plant, DateTimeOffset now) => plant.At(now) >= crop.Seconds;
    /// <summary>Watering helps when the soil dries out before the plant is ripe, and more than half of the last water is gone.</summary>
    public static bool Thirsty(Crop crop, Plant plant, DateTimeOffset now) { var moist = plant.Moisture(now); return moist < crop.Moist / 2 && crop.Seconds - plant.At(now) > moist; }
    /// <summary>How many pieces one bed gives.</summary>
    public static int Yield(Crop crop, Random random) => random.Next(crop.Least, crop.Most + 1);
}
