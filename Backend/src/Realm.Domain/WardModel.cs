namespace Realm.Domain;

/// <summary>What stands in a ward, added up. Parks in m², School and Hospital in people served.</summary>
public sealed record WardStock(double Housing, double Jobs, double Parks, double School, double Hospital);
/// <summary>Everything the model says about a ward. Coverage goes from 0 to 1 for every service.</summary>
public sealed record WardReport(int Population, WardStock Stock, IReadOnlyDictionary<string, double> Coverage, double Quality, double Occupancy, double Value);

/// <summary>How people, work, services and land prices of a ward hang together. Pure arithmetic, so every number on the screen can be explained.</summary>
public static class WardModel
{
    /// <summary>Networks a ward has. Each level carries this many users.</summary>
    public static readonly string[] Services = ["power", "water", "drainage", "waste", "internet", "lighting"];
    public const int UsersPerLevel = 800, MaxLevel = 20;
    public const long LevelCost = 250_000;
    private const double JobUse = 0.5, ParkPerPerson = 4, Pace = 0.12;

    /// <summary>People at work use the networks too, but less than people at home.</summary>
    public static double Users(double population, double jobs) => population + jobs * JobUse;
    private static double Share(double have, double need) => need <= 0 ? 1 : Math.Clamp(have / need, 0, 1);

    public static WardReport Report(int population, WardStock s, IReadOnlyDictionary<string, int> levels, double cityHospital)
    {
        var users = Users(population, s.Jobs); var c = Services.ToDictionary(k => k, k => Share(levels.GetValueOrDefault(k) * UsersPerLevel, users));
        c["park"] = Share(s.Parks, population * ParkPerPerson); c["school"] = Share(s.School, population * 0.18); c["hospital"] = Math.Clamp(cityHospital, 0, 1);
        // The worst network counts extra: a ward without water is not saved by fast internet.
        var nets = Services.Select(k => c[k]).ToArray(); var quality = 0.35 * nets.Average() + 0.25 * nets.Min() + 0.16 * c["park"] + 0.14 * c["school"] + 0.10 * c["hospital"];
        var occupancy = Share(population, s.Housing); return new(population, s, c, quality, s.Housing <= 0 ? 0 : occupancy, 0.55 + 0.55 * quality + 0.25 * (s.Housing <= 0 ? 0.6 : occupancy));
    }
    /// <summary>Population one city day later: people come to good wards in a city with work, and leave poor ones.</summary>
    public static int Next(WardReport r, double employment) { var aim = r.Stock.Housing * Math.Clamp(0.30 + 0.55 * r.Quality + 0.20 * employment, 0, 0.98); return (int)Math.Round(r.Population + (aim - r.Population) * Pace); }
    /// <summary>Work for everybody who wants it, from 0 to 1. Half of the people work.</summary>
    public static double Employment(double jobs, double population) => Share(jobs, population * 0.5);

    /// <summary>What a building earns its owner in one city day, in cents: part of what it cost, more in a good and busy ward.</summary>
    public static long Rent(long worth, WardReport r) => (long)(worth * 0.012 * (0.4 + 0.6 * r.Quality) * (0.5 + 0.5 * Math.Max(0.4, r.Occupancy)));
    /// <summary>Taxes of one city day, in cents.</summary>
    public static long Taxes(double population, double employment) => (long)(population * 6 * employment);

    /// <summary>How many of twenty asked residents are for it. need: 0 when nobody misses it, 1 when it is badly missing.</summary>
    public static int Survey(double need) => (int)Math.Round(20 * Math.Clamp(0.25 + 0.65 * need, 0, 0.95));
    public const int Asked = 20;
}
