namespace Realm.Domain.Farming;

/// <summary>Something that grows on a farm. Seconds: growing time from the seed under good care. Moist: seconds the soil stays moist after watering. Again: seconds until it can be picked once more; Harvests: how often one seed is picked at most. Bugs: how many of a hundred plants get insects. Prices are cents.</summary>
public sealed record FarmCrop
{
    public string Code { get; init; } = ""; public string Name { get; init; } = ""; public string About { get; init; } = ""; public string Family { get; init; } = ""; public int Rarity { get; init; } public int MinLevel { get; init; }
    public long SeedPrice { get; init; } public long Price { get; init; } public double Seconds { get; init; } public double Moist { get; init; } public int Least { get; init; } public int Most { get; init; } public int Xp { get; init; } public int Harvests { get; init; } = 1; public double Again { get; init; } public int Bugs { get; init; }
    /// <summary>How far a plant falls back when it is picked and grows on.</summary>
    public double Back => Seconds <= 0 ? 0 : 1 - Again / Seconds;
}
/// <summary>What was done against weeds and insects in this round of growing.</summary>
[Flags] public enum FarmCare { None = 0, Weeded = 1, Cured = 2 }

/// <summary>A plant as it was at Since: Grown seconds reached, Health 30 to 100, soil moist until WetUntil, fertilizer until FedUntil. Seed draws what will befall it. From here everything follows from the time alone, so plants grow while nobody plays. The browser has the same rules in farm/plant.ts.</summary>
public sealed record FarmPlant(string Crop, double Grown, double Health, DateTimeOffset Since, DateTimeOffset WetUntil, DateTimeOffset FedUntil, FarmCare Care, int Harvest, int Seed, double Pace)
{
    public const double Weakest = 30, Fresh = 80, DryPace = 0.4, TroublePace = 0.85, FedPace = 1.25;
    /// <summary>Changes of health over the whole growing time: in moist soil without trouble, in dry soil, with weeds, with insects, and with fertilizer.</summary>
    public const double Thrive = 40, Thirst = -45, Weedy = -25, Eaten = -60, Fed = 15;
    /// <summary>Eight stages; the last one is ripe.</summary>
    public static readonly double[] Stages = [0, 0.06, 0.18, 0.36, 0.54, 0.68, 0.82, 1];

    public static FarmPlant Sown(FarmCrop crop, DateTimeOffset now, int seed, double pace) => new(crop.Code, 0, Fresh, now, now, now, FarmCare.None, 0, seed, pace);
    /// <summary>The part of growing at which weeds come up, and at which insects come, if they do.</summary>
    public double WeedsAt(FarmCrop crop) => From(crop) + (1 - From(crop)) * (0.25 + Seed % 10 * 0.01);
    public double BugsAt(FarmCrop crop) => Seed / 10 % 100 < crop.Bugs ? From(crop) + (1 - From(crop)) * 0.55 : 2;
    private double From(FarmCrop crop) => Harvest == 0 ? 0 : crop.Back;
    public double Part(FarmCrop crop) => Math.Min(1, Grown / crop.Seconds);
    public bool Ripe(FarmCrop crop) => Grown >= crop.Seconds - 1e-6;
    public bool Weeds(FarmCrop crop) => !Ripe(crop) && !Care.HasFlag(FarmCare.Weeded) && Part(crop) >= WeedsAt(crop) - 1e-9;
    public bool Bugs(FarmCrop crop) => !Ripe(crop) && !Care.HasFlag(FarmCare.Cured) && Part(crop) >= BugsAt(crop) - 1e-9;
    public static int StageOf(double part) { var n = 0; while (n < Stages.Length - 1 && part >= Stages[n + 1] - 1e-9) n++; return n; }

    /// <summary>The same plant at a later moment.</summary>
    public FarmPlant At(FarmCrop crop, DateTimeOffset now)
    {
        var p = this; if (now <= Since) return this;
        for (var guard = 0; guard < 24 && p.Since < now; guard++)
        {
            if (p.Ripe(crop)) return p with { Grown = crop.Seconds, Since = now };
            bool wet = p.WetUntil > p.Since, fed = p.FedUntil > p.Since, weeds = p.Weeds(crop), bugs = p.Bugs(crop);
            var rate = p.Pace * (wet ? 1 : DryPace) * (fed ? FedPace : 1) * (weeds ? TroublePace : 1) * (bugs ? TroublePace : 1);
            var feel = ((wet ? weeds || bugs ? 0 : Thrive : Thirst) + (weeds ? Weedy : 0) + (bugs ? Eaten : 0) + (fed ? Fed : 0)) / crop.Seconds;
            // On to whatever comes first: now, dry soil, used up fertilizer, trouble, or a ripe plant.
            var goal = crop.Seconds; var part = p.Part(crop); foreach (var at in (double[])[p.WeedsAt(crop), p.BugsAt(crop)]) if (at < 1 && part < at - 1e-9) goal = Math.Min(goal, at * crop.Seconds);
            var left = (now - p.Since).TotalSeconds; if (wet) left = Math.Min(left, (p.WetUntil - p.Since).TotalSeconds); if (fed) left = Math.Min(left, (p.FedUntil - p.Since).TotalSeconds); var need = (goal - p.Grown) / rate; var reached = need <= left; if (reached) left = need;
            p = p with { Grown = reached ? goal : p.Grown + rate * left, Health = Math.Clamp(p.Health + feel * left, Weakest, 100), Since = p.Since.AddSeconds(Math.Max(left, 0.001)) };
        }
        return p with { Since = now };
    }
    /// <summary>Watering helps when more than half of the last water is gone and the plant is not ripe.</summary>
    public bool Thirsty(FarmCrop crop, DateTimeOffset now) => !Ripe(crop) && (WetUntil - now).TotalSeconds < crop.Moist / 2;
    /// <summary>Fertilizer lasts for half of the growing time; more of it does nothing.</summary>
    public bool Hungry(FarmCrop crop, DateTimeOffset now) => !Ripe(crop) && FedUntil <= now;
    public int Yield(FarmCrop crop) => crop.Least + (int)Math.Round((crop.Most - crop.Least) * Math.Clamp((Health - 40) / 50, 0, 1), MidpointRounding.AwayFromZero);
    /// <summary>1 ordinary, 2 good, 3 excellent.</summary>
    public int Quality => Health >= 88 ? 3 : Health >= 62 ? 2 : 1;
    /// <summary>What is left when it was picked: the plant grows on, or null.</summary>
    public FarmPlant? Picked(FarmCrop crop, DateTimeOffset now, int seed) => Harvest + 1 >= crop.Harvests ? null : this with { Grown = crop.Seconds - crop.Again, Harvest = Harvest + 1, Care = FarmCare.None, Seed = seed, Since = now, Health = Math.Max(Weakest, Health - 8) };
}
