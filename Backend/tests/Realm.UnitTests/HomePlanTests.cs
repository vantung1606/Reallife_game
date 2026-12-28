using Realm.Domain;

namespace Realm.UnitTests;

public class HomePlanTests
{
    /// <summary>The furniture of the first day, as StarterHome lists it.</summary>
    private static readonly PlacedItem[] starter =
    [
        new("singlebed", -3.6, -2.6, 0), new("wardrobe", -0.35, -3.38, 0), new("basin", 1.35, -3.42, 0), new("toilet", 2.35, -3.3, 0), new("shower", 3.7, -3.2, 0),
        new("fridge", 3.8, 0.35, 3), new("kitchen", 3.84, 2.15, 3), new("table", 2, 2.35, 0), new("chair", 2, 1.55, 0), new("chair", 1.2, 2.35, 1),
        new("chair", -3.7, 1.8, 1), new("floorlamp", -3.8, 3.3, 0), new("plant", -3.8, 0.25, 0), new("rug", -2.4, 1.8, 0)
    ];

    [Theory, InlineData(1), InlineData(2), InlineData(3), InlineData(4), InlineData(5), InlineData(6), InlineData(7)]
    public void The_first_furniture_still_fits_after_every_upgrade(int level)
    {
        Assert.Null(HomePlan.Problem(level, 0, HomePlan.Default(level, 0), starter));
        for (var floor = 1; floor < HomePlan.Floors(level); floor++) Assert.Null(HomePlan.Problem(level, floor, HomePlan.Default(level, floor), []));
        Assert.NotNull(HomePlan.Problem(level, HomePlan.Floors(level), HomePlan.Default(level, 1), []));
    }

    [Fact]
    public void Furniture_needs_a_free_place()
    {
        string? With(params PlacedItem[] more) => HomePlan.Problem(3, 0, HomePlan.Default(3, 0), [.. starter, .. more]);
        Assert.Null(With(new PlacedItem("bed", -3.2, -6, 0)));
        Assert.Contains("chồng", With(new PlacedItem("table", 2.2, 2.35, 0))); Assert.Contains("tường", With(new PlacedItem("plant", -2, -0.3, 0))); Assert.Contains("ngoài nhà", With(new PlacedItem("bed", -4, -6, 0)));
        Assert.Contains("cửa phòng", With(new PlacedItem("chair", -0.85, -0.2, 0))); Assert.Contains("lối đi", With(new PlacedItem("chair", 0, 3, 0))); Assert.Contains("lối đi", With(new PlacedItem("chair", 3.7, -4.5, 0)));
        Assert.Contains("cầu thang", With(new PlacedItem("chair", 2, -4.5, 0))); Assert.Contains("treo", With(new PlacedItem("picture", -2, 1, 0))); Assert.Null(With(new PlacedItem("picture", -2.8, -0.1, 0)));
        Assert.Contains("không hợp lệ", With(new PlacedItem("throne", 0, 0, 0))); Assert.Contains("không hợp lệ", With(new PlacedItem("chair", double.NaN, 0, 0)));
    }

    [Fact]
    public void Every_room_stays_reachable()
    {
        var plan = HomePlan.Default(2, 0); Assert.Null(HomePlan.Problem(2, 0, plan, []));
        Assert.Contains("bịt kín", HomePlan.Problem(2, 0, plan with { Doors = plan.Doors[..2] }, []));             // the new room behind the bedroom without its door
        Assert.Contains("bịt kín", HomePlan.Problem(2, 0, plan, [new("wardrobe", -1.85, -4.35, 0), new("plant", -2.9, -4.15, 0), new("plant", -0.9, -4.15, 0)]));
    }

    [Fact]
    public void Walls_are_checked()
    {
        string? Walls(double[][] walls, double[][] doors) => HomePlan.Problem(1, 0, new(walls, doors), []);
        Assert.Null(Walls([], [])); Assert.Null(Walls([[-4.2, 0, 1, 0]], [])); Assert.Contains("thẳng", Walls([[-4, 0, 1, 1]], [])); Assert.Contains("ngoài", Walls([[-5, 0, 1, 0]], [])); Assert.Contains("ngắn", Walls([[0, 0, 0.1, 0]], []));
        Assert.Contains("trên một bức tường", Walls([[-4.2, 0, 1, 0]], [[0.8, 0]])); Assert.Contains("sát nhau", Walls([[-4.2, 0, 4.2, 0]], [[0, 0], [0.6, 0]])); Assert.Contains("chắn cửa", Walls([[-1, 3, 1, 3]], [])); Assert.Contains("không hợp lệ", Walls([[1, 2]], []));
        var (solid, open) = HomePlan.Cut(HomePlan.Default(1, 0)); Assert.Equal(4, solid.Count); Assert.Equal(2, open.Count); Assert.Equal(-1.35, solid[0].X1, 6);
    }
}
