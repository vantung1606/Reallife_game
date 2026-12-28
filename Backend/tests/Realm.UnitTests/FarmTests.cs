using System.Text.Json;
using Realm.Domain.Farming;
using Realm.Domain;

namespace Realm.UnitTests;

public sealed class FarmTests
{
    private static readonly FarmCrop Carrot = new() { Code = "ca_rot", Name = "Cà rốt", Family = "rau", Seconds = 1000, Moist = 400, Least = 3, Most = 5, Xp = 6, Bugs = 100 }, Tomato = Carrot with { Code = "ca_chua", Harvests = 3, Again = 400, Bugs = 0 };
    private static readonly DateTimeOffset T0 = new(2026, 12, 28, 0, 0, 0, TimeSpan.Zero);
    private static bool Touch(Patch a, Patch b) => a.X0 < b.X1 - 1e-6 && a.X1 > b.X0 + 1e-6 && a.Z0 < b.Z1 - 1e-6 && a.Z1 > b.Z0 + 1e-6;

    [Fact]
    public void Land_does_not_overlap_and_lies_inside_the_farm_ground()
    {
        var plots = FarmGround.Plots; Assert.Equal(plots.Count, plots.Select(p => p.Id).Distinct().Count()); Assert.Equal(56 * 5 + 32, plots.Count); var b = FarmGround.Bounds;
        for (var i = 0; i < plots.Count; i++)
        {
            var p = plots[i]; Assert.True(p.Area.X0 > b.X0 && p.Area.X1 < b.X1 && p.Area.Z0 > b.Z0 && p.Area.Z1 < b.Z1, $"{p}"); Assert.Equal(p.Size, p.Cells * FarmGround.Cell * FarmGround.Cell, 6); for (var j = i + 1; j < plots.Count; j++) Assert.False(Touch(p.Area, plots[j].Area), $"{p} {plots[j]}");
            foreach (var l in FarmGround.Lanes) Assert.False(Touch(p.Area, l), $"{p} on {l}"); foreach (var w in FarmGround.Walls()) Assert.False(Touch(p.Area, w), $"{p} under {w}");
        }
        Assert.Equal([100, 150, 200, 300, 500], plots.Where(p => p.Estate == 0).Select(p => p.Size)); foreach (var e in FarmGround.Estates) { Assert.Equal(e.Number, FarmGround.Estates[e.Number].Number); foreach (var l in FarmGround.Lanes) Assert.False(Touch(e.Area, l)); foreach (var o in FarmGround.Estates) if (o != e) Assert.False(Touch(e.Area, o.Area)); }
    }
    [Fact]
    public void Roads_are_free_and_every_counter_can_be_reached()
    {
        var walls = FarmGround.Walls().ToArray(); foreach (var l in FarmGround.Lanes) foreach (var w in walls) Assert.False(Touch(l, w) && w.X0 < -42, $"{w} on {l}"); foreach (var s in FarmGround.Stations) Assert.DoesNotContain(walls, w => s.X > w.X0 - 0.4 && s.X < w.X1 + 0.4 && s.Z > w.Z0 - 0.4 && s.Z < w.Z1 + 0.4);
    }
    [Fact]
    public void A_square_is_found_again_from_its_middle()
    {
        foreach (var p in FarmGround.Plots.Take(12).Concat(FarmGround.Plots.TakeLast(3))) for (var k = 0; k < p.Cells; k++) { var (x, z) = p.Middle(k); Assert.Equal(k, p.At(x, z)); Assert.Equal(p, FarmGround.PlotAt(x, z)); Assert.Equal((p, k), FarmGround.Before(x, z - FarmGround.Reach, 0)); }
        var land = FarmGround.Starter(3); Assert.Null(land.Block(3, 2, 1)); Assert.Equal([5, 6, 9, 10], land.Block(5, 2, 2)!); Assert.Equal(9, land.Around(5, 3).Length); Assert.Equal(5, land.Around(5, 3)[0]); Assert.Equal(16, land.Around(0, 6).Length); Assert.Equal(4, land.Around(15, 2).Distinct().Count());
    }

    [Fact]
    public void Dry_soil_makes_a_plant_slow_and_weak_but_does_not_kill_it()
    {
        var p = FarmPlant.Sown(Carrot, T0, 0, 1); Assert.Equal(40, p.At(Carrot, T0.AddSeconds(100)).Grown, 6); var wet = p with { WetUntil = T0.AddSeconds(100) }; Assert.Equal(140, wet.At(Carrot, T0.AddSeconds(200)).Grown, 6);
        var left = p.At(Carrot, T0.AddDays(30)); Assert.True(left.Ripe(Carrot)); Assert.InRange(left.Health, 30, 60); Assert.Equal(1, left.Quality); Assert.True(left.Yield(Carrot) >= Carrot.Least);
    }
    [Fact]
    public void Looking_often_or_seldom_gives_the_same_plant()
    {
        var p = FarmPlant.Sown(Carrot, T0, 347, 1.15) with { WetUntil = T0.AddSeconds(333), FedUntil = T0.AddSeconds(444) }; var once = p.At(Carrot, T0.AddSeconds(900)); var often = p; for (var s = 7; s < 900; s += 7) often = often.At(Carrot, T0.AddSeconds(s)); often = often.At(Carrot, T0.AddSeconds(900)); Assert.Equal(once.Grown, often.Grown, 1); Assert.Equal(once.Health, often.Health, 1);
    }
    [Fact]
    public void Care_brings_the_best_harvest_and_trouble_comes_in_its_time()
    {
        var p = FarmPlant.Sown(Carrot, T0, 0, 1) with { WetUntil = T0.AddHours(1) }; Assert.False(p.At(Carrot, T0.AddSeconds(240)).Weeds(Carrot)); var weedy = p.At(Carrot, T0.AddSeconds(260)); Assert.True(weedy.Weeds(Carrot)); p = weedy with { Care = FarmCare.Weeded };
        var eaten = p.At(Carrot, T0.AddSeconds(560)); Assert.True(eaten.Bugs(Carrot)); p = eaten with { Care = FarmCare.Weeded | FarmCare.Cured }; var ripe = p.At(Carrot, T0.AddSeconds(1100)); Assert.True(ripe.Ripe(Carrot)); Assert.Equal(3, ripe.Quality); Assert.Equal(5, ripe.Yield(Carrot)); Assert.Null(ripe.Picked(Carrot, T0, 1));
    }
    [Fact]
    public void Some_plants_are_picked_more_than_once()
    {
        var p = FarmPlant.Sown(Tomato, T0, 5, 1) with { WetUntil = T0.AddDays(1) }; for (var n = 1; n <= 2; n++) { p = p.At(Tomato, T0.AddHours(n)); Assert.True(p.Ripe(Tomato)); p = p.Picked(Tomato, T0.AddHours(n), 5)!; Assert.Equal(n, p.Harvest); Assert.False(p.Ripe(Tomato)); Assert.InRange(FarmPlant.StageOf(p.Part(Tomato)), 4, 5); Assert.False(p.Weeds(Tomato)); }
        Assert.Null(p.At(Tomato, T0.AddHours(3)).Picked(Tomato, T0.AddHours(3), 5));
    }
    [Fact]
    public void All_eight_stages_are_passed_one_after_the_other()
    {
        var p = FarmPlant.Sown(Carrot, T0, 0, 1) with { WetUntil = T0.AddHours(1), Care = FarmCare.Weeded | FarmCare.Cured }; var seen = Enumerable.Range(0, 1001).Select(s => FarmPlant.StageOf(p.At(Carrot, T0.AddSeconds(s)).Part(Carrot))).Distinct().ToArray(); Assert.Equal([0, 1, 2, 3, 4, 5, 6, 7], seen);
    }

    [Fact]
    public void Thirty_levels_each_a_little_farther_than_the_one_before()
    {
        for (var l = 1; l < 30; l++) { Assert.True(FarmRules.Start(l + 1) > FarmRules.Start(l)); Assert.True(FarmRules.Need(l) <= FarmRules.Need(l + 1)); Assert.Equal(l, FarmRules.Level(FarmRules.Start(l))); Assert.Equal(l, FarmRules.Level(FarmRules.Start(l + 1) - 1)); }
        Assert.Equal(30, FarmRules.Level(1e9)); Assert.Equal(1, FarmRules.Level(0)); Assert.Equal(6, Enumerable.Range(1, 30).Select(FarmRules.Title).Distinct().Count());
    }
    [Fact]
    public void Selling_land_never_brings_a_gain()
    {
        foreach (var price in (long[])[50_000, 120_000, 1_300_000]) Assert.InRange(FarmRules.Resale(price), price / 2, price - 1); Assert.True(FarmRules.GoodName("Nông trại Xanh")); Assert.False(FarmRules.GoodName("<b>x</b>")); Assert.False(FarmRules.GoodName("ab"));
        Assert.Equal(FarmQuest.All.Count, FarmQuest.All.Select(q => q.Code).Distinct().Count());
    }

    /// <summary>The browser works out the same plants from the same numbers; WebClient/tests/farm.json holds the cases. Set REALM_WRITE_CASES to write it anew after a rule was changed.</summary>
    [Fact]
    public void The_browser_grows_the_same_plants()
    {
        var file = Path.Combine(AppContext.BaseDirectory, "../../../../../../WebClient/tests/farm.json"); static double Ms(DateTimeOffset t) => (t - T0).TotalMilliseconds;
        if (Environment.GetEnvironmentVariable("REALM_WRITE_CASES") is not null)
        {
            var random = new Random(9); var cases = Enumerable.Range(0, 80).Select(n =>
            {
                var c = n % 2 == 0 ? Carrot : Tomato with { Bugs = 50 }; var p = new FarmPlant(c.Code, random.Next(0, 900), random.Next(30, 101), T0, T0.AddSeconds(random.Next(0, 700)), T0.AddSeconds(random.Next(-100, 600)), (FarmCare)random.Next(4), n % 2 == 0 ? 0 : random.Next(3), random.Next(1000), 1 + random.Next(4) * 0.1); var at = random.Next(1, 1500); var q = p.At(c, T0.AddSeconds(at));
                return new { crop = c, plant = new object[] { 0, 2, p.Crop, p.Grown, p.Health, 0, Ms(p.WetUntil), Ms(p.FedUntil), (int)p.Care, p.Harvest, p.Seed, p.Pace }, at = at * 1000, grown = Math.Round(q.Grown, 3), health = Math.Round(q.Health, 3), weeds = q.Weeds(c), bugs = q.Bugs(c), stage = FarmPlant.StageOf(q.Part(c)), yield = q.Yield(c), quality = q.Quality };
            }); File.WriteAllText(file, JsonSerializer.Serialize(cases, JsonSerializerOptions.Web));
        }
        var all = JsonDocument.Parse(File.ReadAllText(file)).RootElement.EnumerateArray().ToArray(); Assert.Equal(80, all.Length);
        foreach (var k in all)
        {
            var c = k.GetProperty("crop").Deserialize<FarmCrop>(JsonSerializerOptions.Web)!; var v = k.GetProperty("plant"); double N(int i) => v[i].GetDouble(); var p = new FarmPlant(c.Code, N(3), N(4), T0, T0.AddMilliseconds(N(6)), T0.AddMilliseconds(N(7)), (FarmCare)(int)N(8), (int)N(9), (int)N(10), N(11)); var q = p.At(c, T0.AddMilliseconds(k.GetProperty("at").GetDouble()));
            Assert.InRange(q.Grown - k.GetProperty("grown").GetDouble(), -0.01, 0.01); Assert.InRange(q.Health - k.GetProperty("health").GetDouble(), -0.01, 0.01); Assert.Equal((k.GetProperty("weeds").GetBoolean(), k.GetProperty("bugs").GetBoolean(), k.GetProperty("stage").GetInt32(), k.GetProperty("yield").GetInt32(), k.GetProperty("quality").GetInt32()), (q.Weeds(c), q.Bugs(c), FarmPlant.StageOf(q.Part(c)), q.Yield(c), q.Quality));
        }
    }
}
