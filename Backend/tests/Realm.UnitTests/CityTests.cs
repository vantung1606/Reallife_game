using Realm.Domain;

namespace Realm.UnitTests;

public class CityTests
{
    private static readonly Plot Plot = new(new(0, 0, 40, 60), 1, 14);
    private static string? Try(string type, Ground g, int floors, string zone = "R1", int height = 4, int coverage = 60, Plot? plot = null) => LandRules.Problem(plot ?? Plot, new(zone, height, coverage), BuildingType.Of(type)!, g, floors);

    [Fact]
    public void A_plan_must_respect_plot_street_and_zone()
    {
        var fine = new Ground(10, 40, 28, 54); Assert.Null(Try("house", fine, 3));
        Assert.Equal("zone", Try("office", fine, 6)); Assert.Equal("floors", Try("house", fine, 1)); Assert.Equal("height", Try("townhouses", fine, 5)); Assert.Equal("size", Try("house", new(10, 40, 20, 54), 3));
        Assert.Equal("bounds", Try("house", fine with { X0 = 1 }, 3)); Assert.Equal("bounds", Try("house", fine with { Z1 = 58 }, 3)); Assert.Equal("street", Try("house", new(10, 20, 28, 34), 3));
        Assert.Null(Try("house", new(10, 6, 28, 20), 3, plot: Plot with { Facing = -1 })); Assert.Equal("coverage", Try("townhouses", new(2, 5, 38, 56), 3)); Assert.Equal("size", Try("house", new(double.NaN, 40, 28, 54), 3));
        Assert.Equal("road", Try("apartments", new(3, 20, 37, 54), 10, "R2", 25, 70, Plot with { StreetWidth = 7 })); Assert.Null(Try("apartments", new(3, 20, 37, 54), 10, "R2", 25, 70));
    }

    [Fact]
    public void Every_zone_has_something_to_build_and_every_type_a_sensible_price()
    {
        foreach (var zone in new[] { "R1", "RM", "R2", "C1", "O1", "I1", "S1", "E1", "G1", "P1", "A1" }) Assert.Contains(BuildingType.All, t => t.Zones.Contains(zone));
        var g = new Ground(0, 0, 20, 15); Assert.Equal(300 * 3 * 130, LandRules.Cost(BuildingType.Of("house")!, g, 3)); Assert.InRange(LandRules.Minutes(g, 3), 5, 10); Assert.Equal(75, LandRules.Minutes(new(0, 0, 60, 60), 40));
    }

    [Fact]
    public void Better_networks_and_parks_make_a_better_ward()
    {
        var stock = new WardStock(3000, 1500, 9000, 400, 0); WardReport At(int level) => WardModel.Report(2500, stock, WardModel.Services.ToDictionary(s => s, _ => level), 0.8);
        var (poor, good) = (At(2), At(6)); Assert.True(good.Quality > poor.Quality + 0.2); Assert.True(good.Value > poor.Value); Assert.True(WardModel.Rent(1_000_000, good) > WardModel.Rent(1_000_000, poor));
        Assert.True(WardModel.Next(good, 1) > 2500); Assert.True(WardModel.Next(poor, 0.2) < 2500); Assert.InRange(good.Quality, 0, 1);
        var park = WardModel.Report(2500, stock with { Parks = 0 }, WardModel.Services.ToDictionary(s => s, _ => 6), 0.8); Assert.True(park.Quality < good.Quality); Assert.InRange(WardModel.Survey(1), 11, 20); Assert.InRange(WardModel.Survey(0), 0, 9);
    }

    [Fact]
    public void A_year_of_days_neither_empties_nor_overfills_a_ward()
    {
        var people = 100; var stock = new WardStock(3000, 1500, 9000, 400, 0); for (var day = 0; day < 365; day++) { people = WardModel.Next(WardModel.Report(people, stock, WardModel.Services.ToDictionary(s => s, _ => 5), 1), 0.9); Assert.InRange(people, 1, 3000); }
        Assert.InRange(people, 2000, 3000);
    }
}
