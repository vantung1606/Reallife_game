using Realm.Domain;

namespace Realm.UnitTests;

public class HomeRulesTests
{
    private static readonly BuildFacts good = new(5, 900, 4, 60, [20, 15, 15], 9, 2_000_000, 0, []);
    private static BuildCheck Of(int target, BuildFacts f, string code) => HomeRules.Checks(target, f, 5, 700_000).Single(c => c.Code == code);

    [Fact]
    public void A_tall_house_needs_land_walls_a_level_and_money()
    {
        Assert.All(HomeRules.Checks(6, good, 5, 700_000), c => { Assert.True(c.Ok, c.Text); Assert.Null(c.Fix); });
        Assert.True(Of(7, good, "floors").Ok); Assert.False(Of(7, good with { Area = 500 }, "floors").Ok); Assert.True(Of(6, good with { Area = 500 }, "floors").Ok);   // the fifth storey only on a wide plot
        Assert.False(Of(6, good with { Area = 180 }, "land").Ok); var weak = Of(6, good with { Walls = [20, 4.5, 15] }, "structure"); Assert.False(weak.Ok); Assert.Contains("Tầng 2", weak.Text); Assert.Contains("4,5", weak.Text);
        Assert.False(Of(6, good with { LifeLevel = 4 }, "life").Ok); Assert.False(Of(6, good with { Cash = 699_999 }, "money").Ok);
        Assert.All(new[] { good with { Area = 180 }, good with { Walls = [1] }, good with { LifeLevel = 1, Cash = 0 } }.SelectMany(f => HomeRules.Checks(6, f, 5, 700_000)).Where(c => !c.Ok), c => Assert.False(string.IsNullOrWhiteSpace(c.Fix)));   // whoever is refused is told what to do
        Assert.Contains("2 món", Of(6, good with { Stored = 2, Moved = [2] }, "keep").Text); Assert.DoesNotContain(HomeRules.Checks(3, good, 1, 0), c => c.Code is "structure" or "life");
    }

    [Fact]
    public void Materials_follow_the_floor_space()
    {
        for (var level = 2; level <= HomePlan.Levels; level++) Assert.All(HomeRules.Materials(level), m => Assert.True(m.Amount > 0));
        Assert.True(HomeRules.Materials(6)[0].Amount > HomeRules.Materials(2)[0].Amount); Assert.Equal((60_000, 12), HomeRules.Restyle(20_000, 4, 5));
    }

    [Fact]
    public void A_growing_house_keeps_what_its_owner_built()
    {
        // The top floor of a villa has no stairs up yet; the next storey needs their foot.
        RoomPlan mine = new([[-4.2, -3, 4.2, -3], [0, -3, 0, 3.7], [3.4, -6, 3.4, -3.06], [-2, 0, 0, 0]], [[-2.1, -3], [2.1, -3]]); PlacedItem[] items = [new("bed", -2, -6, 0, 2), new("chair", 3.8, -4.4, 0, 2), new("sofa", 2.4, 2, 0, 2)];
        Assert.Null(HomePlan.Problem(5, 2, mine, [items[0], items[2]])); var (plan, kept, moved) = HomePlan.Grow(6, 2, mine, items);
        Assert.True(moved); Assert.Equal(3, plan.Walls.Length); Assert.Equal([true, false, true], kept); Assert.Null(HomePlan.Problem(6, 2, plan, [items[0], items[2]]));
        var (same, all, untouched) = HomePlan.Grow(6, 1, mine with { Walls = [.. mine.Walls.Where(w => w[0] != 3.4)] }, [items[0]]); Assert.False(untouched); Assert.Equal(3, same.Walls.Length); Assert.True(all[0]);
        Assert.False(HomePlan.Grow(2, 0, HomePlan.Default(1, 0), []).Moved); Assert.Equal(3, HomePlan.Grow(2, 0, HomePlan.Default(1, 0), []).Plan.Walls.Length);
    }

    [Fact]
    public void Diamonds_follow_time_and_worth()
    {
        Assert.Equal(1, Gems.SpeedUp(0, 0, 25)); Assert.Equal(1, Gems.SpeedUp(120, 0, 100)); Assert.Equal(30, Gems.SpeedUp(3600, 0, 100)); Assert.Equal(60, Gems.SpeedUp(3600, 1_000_000, 100)); Assert.Equal(60, Gems.SpeedUp(3600, 9_000_000, 100));
        foreach (var price in new long[] { 0, 30_000, 450_000 }) for (var s = 30; s < 8000; s += 97) { var list = Gems.Shares.Select(p => Gems.SpeedUp(s, price, p)).ToArray(); Assert.Equal(list.Order(), list); Assert.True(Gems.SpeedUp(s + 60, price, 50) >= list[1]); }
    }
}

public sealed class SetPriceTests
{
    [Fact]
    public void A_set_is_cheaper_than_its_pieces_and_one_piece_keeps_its_price()
    {
        Assert.Equal(0, Realm.Domain.Gems.ForSet([])); Assert.Equal(110, Realm.Domain.Gems.ForSet([110])); Assert.Equal(170, Realm.Domain.Gems.ForSet([100, 100]));
        for (var n = 2; n < 6; n++) { int[] all = [.. Enumerable.Range(1, n).Select(k => k * 37)]; Assert.True(Realm.Domain.Gems.ForSet(all) < all.Sum()); Assert.True(Realm.Domain.Gems.ForSet(all) > Realm.Domain.Gems.ForSet(all[..^1]) * 0.8); }
    }
}
