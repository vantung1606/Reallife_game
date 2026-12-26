using Realm.Domain;

namespace Realm.UnitTests;

public sealed class FestivalTests
{
    private static DateTimeOffset AtMinute(double total) => DateTimeOffset.FromUnixTimeMilliseconds((long)Math.Round((total - CityClock.Shift) / CityClock.Rate * 1000));

    [Fact]
    public void Every_day_has_one_festival_by_day_and_music_in_the_evening()
    {
        Assert.Equal(Festival.Market, Festival.At(AtMinute(20 * 1440 + 600))!.Kind); Assert.Equal(Festival.Cleanup, Festival.At(AtMinute(21 * 1440 + 600))!.Kind); Assert.Equal(Festival.Music, Festival.At(AtMinute(21 * 1440 + 1200))!.Kind);
        Assert.Null(Festival.At(AtMinute(21 * 1440 + 900))); Assert.Null(Festival.At(AtMinute(20 * 1440 + 1320)));
        var next = Festival.After(AtMinute(20 * 1440 + 600), 4).ToArray(); Assert.Equal([Festival.Music, Festival.Cleanup, Festival.Music, Festival.Market], next.Select(f => f.Kind)); Assert.True(next.Zip(next.Skip(1)).All(p => p.First.End <= p.Second.Start));
    }

    [Fact]
    public void Only_the_market_lowers_prices()
    {
        Assert.Equal(720, Festival.Sale(900, new(Festival.Market, 1, 0, 1))); Assert.Equal(900, Festival.Sale(900, new(Festival.Music, 1, 0, 1))); Assert.Equal(900, Festival.Sale(900, null)); Assert.Equal(1, Festival.Sale(1, new(Festival.Market, 1, 0, 1)));
    }

    [Theory]
    [InlineData(1), InlineData(-1)]
    public void The_ground_has_room_for_everything(int north)
    {
        var park = new Area(100, 200, 140, 240); var (x, z, yaw) = FestivalGround.Stage(park, north); Assert.True(x > park.X0 + FestivalGround.Radius && z > park.Z0 + FestivalGround.Radius && z < park.Z1 - FestivalGround.Radius);
        Assert.All(FestivalGround.Audience(park, north), p => { Assert.Equal(p, FestivalGround.PushOut(p.X, p.Z, (x, z))); Assert.True((p.Z - z) * Math.Cos(yaw) > 3); Assert.True(p.Z > park.Z0 && p.Z < park.Z1); });
        for (var day = 0; day < 40; day++) { var litter = FestivalGround.Litter(park, day); Assert.Equal(FestivalGround.Pieces, litter.Length); Assert.All(litter, p => Assert.True(p.X > park.X0 && p.X < park.X1 && p.Z > park.Z0 && p.Z < park.Z1)); }
        Assert.Equal(FestivalGround.Litter(park, 7), FestivalGround.Litter(park, 7));
    }

    [Fact]
    public void Nobody_stands_in_the_stage()
    {
        var (x, z) = FestivalGround.PushOut(10.5, 5, (10, 5)); Assert.Equal(12.3, x, 6); Assert.Equal(5, z, 6); Assert.Equal((20, 5), FestivalGround.PushOut(20, 5, (10, 5))); Assert.Equal((10.5, 5), FestivalGround.PushOut(10.5, 5, null));
    }
}
