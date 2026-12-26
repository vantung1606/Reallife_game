using Dapper;
using Npgsql;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.City;

/// <summary>What the city knows about its wards. Buildings are counted from the map, so the numbers always describe what really stands there.</summary>
public sealed class CityState(NpgsqlDataSource source, WorldMap map, IConfiguration settings)
{
    /// <summary>Seconds of real time in one city day.</summary>
    public double DaySeconds => settings.GetValue<double?>("Realm:CityDaySeconds") ?? 1440 / CityClock.Rate;
    /// <summary>Networks laid in advance where the city means to build.</summary>
    private const int LaidAhead = 10;
    private const double Slack = 1.12, LaneReach = 120, LaneWorth = 1.06;
    private Guid[] ids = []; private int[] population = []; private Dictionary<string, int>[] levels = [];
    private Dictionary<string, int> value = [];
    public int Day { get; private set; }
    public Guid WardId(int ward) => ids[ward];
    public int WardOf(Guid id) => Array.IndexOf(ids, id);
    public int Population => population.Sum();
    public IReadOnlyDictionary<string, int> Levels(int ward) => levels[ward];

    public async Task LoadAsync()
    {
        await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync();
        ids = [.. await db.QueryAsync<Guid>("SELECT id FROM wards ORDER BY code")]; Day = await db.ExecuteScalarAsync<int>("SELECT coalesce(max(day), 0) FROM city_days"); value = (await db.QueryAsync<(string, int)>("SELECT code, value_pct::int FROM zoning_rules")).ToDictionary(p => p.Item1, p => p.Item2);
        population = new int[ids.Length]; levels = [.. ids.Select(_ => new Dictionary<string, int>())];
        for (var w = 0; w < ids.Length; w++)
        {
            // The first time, people already live in most homes, and the networks are just large enough; some wards were promised more than they got.
            var stock = Stock(w); var start = (int)(stock.Housing * 0.84); population[w] = await db.ExecuteScalarAsync<int>("INSERT INTO ward_states(ward_id, population) VALUES (@id, @start) ON CONFLICT (ward_id) DO NOTHING; SELECT population FROM ward_states WHERE ward_id = @id", new { id = ids[w], start });
            for (var k = 0; k < WardModel.Services.Length; k++)
            {
                var needed = (int)Math.Ceiling(WardModel.Users(start, stock.Jobs) * Slack / WardModel.UsersPerLevel); var level = Math.Clamp((w * 5 + k * 3) % 11 == 0 ? needed - 1 : needed, map.Wards[w].Look is "new" or "works" ? LaidAhead : 1, WardModel.MaxLevel);
                levels[w][WardModel.Services[k]] = await db.ExecuteScalarAsync<int>("INSERT INTO ward_services(ward_id, service, level) VALUES (@id, @service, @level) ON CONFLICT (ward_id, service) DO NOTHING; SELECT level::int FROM ward_services WHERE ward_id = @id AND service = @service", new { id = ids[w], service = WardModel.Services[k], level });
            }
        }
        await tx.CommitAsync();
    }

    /// <summary>People who can live and work in a building, and what it cost to build. Buildings from the founding are judged by the type they resemble.</summary>
    public static (double People, double Jobs, long Worth) Use(Building? b, string kind)
    {
        if (b is null) return default; double size = b.Footprint.Width * b.Footprint.Depth, floor = size * Math.Max(1, b.Floors);
        if (b.Style == "cottage") return (4, 0, (long)floor * 250);
        var type = BuildingType.Of(b.Style switch { "house" => "house", "shophouse" => kind == "shop" ? "market" : "townhouses", "apartment" => "apartments", "tower" => "office", "mall" => "mall", "industrial" => "factory", "school" => "school", "hospital" => "clinic", "garden" => "park", _ => "" });
        return type is null ? (0, floor * 9 / 1000, (long)floor * 200) : (floor * type.People / 1000, floor * type.Jobs / 1000, (long)floor * type.Cost);
    }
    private static double SchoolPlaces(Lot l) => l.Building is { Style: "school" } b ? b.Footprint.Width * b.Footprint.Depth * b.Floors * 0.22 : 0;
    private static double Patients(Lot l) => l.Building is { Style: "hospital" } b ? b.Footprint.Width * b.Footprint.Depth * b.Floors * 1.5 : 0;

    public WardStock Stock(int ward)
    {
        double people = 0, jobs = 0, parks = 0, school = 0, hospital = 0;
        for (var i = 0; i < map.Lots.Count; i++)
        {
            var l = map.Lots[i]; if (l.Ward != ward) continue; if (l.Kind is "park" or "garden" && l.Site is null) parks += l.Bounds.Width * l.Bounds.Depth; if (l.Building is null || !map.Stands(i)) continue;
            var use = Use(l.Building, l.Kind); people += use.People; jobs += use.Jobs; school += SchoolPlaces(l); hospital += Patients(l);
        }
        return new(people, jobs, parks, school, hospital);
    }
    public WardReport[] Reports()
    {
        var stocks = ids.Select((_, w) => Stock(w)).ToArray(); var all = Math.Max(1, Population); var hospital = stocks.Sum(s => s.Hospital) / all;
        // A school also serves the ward next door, so half of its places are open to the whole city.
        var open = stocks.Sum(s => s.School) / 2; return [.. stocks.Select((s, w) => WardModel.Report(population[w], s with { School = s.School / 2 + open * population[w] / all }, levels[w], hospital))];
    }
    public double Employment(WardReport[] reports) => WardModel.Employment(reports.Sum(r => r.Stock.Jobs), Population);
    /// <summary>Price of the bare land today, in cents. A lane close by makes a plot easier to reach.</summary>
    public long LandValue(long reference, Lot lot, string foundedAs, WardReport r) => (long)(reference * r.Value * (map.Passages().Any(p => lot.Bounds.Z1 > p.Z0 && lot.Bounds.Z0 < p.Z1 && Math.Abs((lot.Bounds.X0 + lot.Bounds.X1) / 2 - p.X) < LaneReach) ? LaneWorth : 1) * value.GetValueOrDefault(lot.Zone, 100) / Math.Max(1, value.GetValueOrDefault(foundedAs, 100)));

    /// <summary>Which networks of the ward cannot carry another building; null when all can.</summary>
    public string? Shortage(Lot lot, BuildingType type, Ground area, int floors)
    {
        var stock = Stock(lot.Ward); var now = Use(lot.Building, lot.Kind); var more = LandRules.People(type, area, floors) + LandRules.Jobs(type, area, floors) * 0.5 - (now.People + now.Jobs * 0.5); if (more <= 0) return null;
        var users = WardModel.Users(population[lot.Ward], stock.Jobs) + more; var missing = WardModel.Services.Where(s => levels[lot.Ward][s] * WardModel.UsersPerLevel < users).Select(Name).ToArray();
        return missing.Length == 0 ? null : $"{map.Wards[lot.Ward].Name} chưa đủ {string.Join(", ", missing)} cho công trình này. Hãy đề xuất nâng cấp hạ tầng của phường trước.";
    }
    public static string Name(string service) => service switch { "power" => "điện", "water" => "nước sạch", "drainage" => "thoát nước", "waste" => "thu gom rác", "internet" => "internet", _ => "chiếu sáng" };

    public async Task RaiseServiceAsync(NpgsqlConnection db, int ward, string service)
    {
        var level = await db.ExecuteScalarAsync<int>("UPDATE ward_services SET level = least(level + 1, @MaxLevel) WHERE ward_id = @id AND service = @service RETURNING level::int", new { WardModel.MaxLevel, id = ids[ward], service }); levels[ward][service] = level;
    }
    /// <summary>One city day passes: people move in or out, and taxes are paid.</summary>
    public async Task<WardReport[]> PassDayAsync(NpgsqlConnection db)
    {
        var before = Reports(); var employment = Employment(before); int[] next = [.. before.Select(r => WardModel.Next(r, employment))]; var day = Day + 1;
        await using var tx = await db.BeginTransactionAsync(); for (var w = 0; w < next.Length; w++) await db.ExecuteAsync("UPDATE ward_states SET population = @p, updated_at = now() WHERE ward_id = @id", new { p = next[w], id = ids[w] });
        await CityLedger.MoveAsync(db, WardModel.Taxes(Population, employment), "tax", $"city-day:{day}", $"Thuế ngày {day}");
        await db.ExecuteAsync("INSERT INTO city_days(day, population, housing, jobs, quality, treasury) VALUES (@day, @population, @housing, @jobs, @quality, @treasury)", new { day, population = next.Sum(), housing = (int)before.Sum(r => r.Stock.Housing), jobs = (int)before.Sum(r => r.Stock.Jobs), quality = Math.Round(Quality(before), 3), treasury = await CityLedger.TreasuryAsync(db) });
        await tx.CommitAsync(); (population, Day) = (next, day); return Reports();
    }
    /// <summary>Quality of life for the average person.</summary>
    public static double Quality(WardReport[] reports) => reports.Sum(r => r.Quality * r.Population) / Math.Max(1, reports.Sum(r => r.Population));
}
