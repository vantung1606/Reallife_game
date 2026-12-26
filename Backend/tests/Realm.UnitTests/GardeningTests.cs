using Realm.Domain;

namespace Realm.UnitTests;

public sealed class GardeningTests
{
    private static readonly DateTimeOffset Noon = new(2026, 12, 27, 5, 0, 0, TimeSpan.Zero);
    private static readonly Crop Carrot = new() { Code = "ca_rot", Name = "Cà rốt", Seconds = 720, Moist = 480, Least = 3, Most = 5, Xp = 7, MinLevel = 1, Price = 300 };

    [Fact]
    public void A_plant_grows_in_moist_soil_and_waits_in_dry_soil()
    {
        var dry = new Plant("ca_rot", 0, Noon, Noon); Assert.Equal(0, dry.At(Noon.AddHours(9))); Assert.Equal(0, dry.Moisture(Noon.AddHours(9))); Assert.True(Gardening.Thirsty(Carrot, dry, Noon));
        var wet = dry with { WetUntil = Noon.AddSeconds(480) }; Assert.Equal(100, wet.At(Noon.AddSeconds(100))); Assert.Equal(480, wet.At(Noon.AddDays(3))); Assert.False(Gardening.Ripe(Carrot, wet, Noon.AddDays(3))); Assert.True(Gardening.Thirsty(Carrot, wet, Noon.AddDays(3)));
        var again = new Plant("ca_rot", 480, Noon.AddDays(3), Noon.AddDays(3).AddSeconds(480)); Assert.False(Gardening.Ripe(Carrot, again, Noon.AddDays(3).AddSeconds(239))); Assert.True(Gardening.Ripe(Carrot, again, Noon.AddDays(3).AddSeconds(240)));
        // A clock that goes back a little takes nothing away.
        Assert.Equal(480, again.At(Noon.AddDays(3).AddSeconds(-5)));
    }

    [Fact]
    public void Water_is_only_wanted_when_it_helps()
    {
        var fresh = new Plant("ca_rot", 0, Noon, Noon.AddSeconds(480)); Assert.False(Gardening.Thirsty(Carrot, fresh, Noon.AddSeconds(200))); Assert.True(Gardening.Thirsty(Carrot, fresh, Noon.AddSeconds(241)));
        // The water that is left is enough until it is ripe.
        var last = new Plant("ca_rot", 600, Noon, Noon.AddSeconds(130)); Assert.False(Gardening.Thirsty(Carrot, last, Noon)); Assert.False(Gardening.Thirsty(Carrot, last, Noon.AddHours(1))); Assert.True(Gardening.Ripe(Carrot, last, Noon.AddHours(1)));
    }

    [Fact]
    public void Harvests_and_levels_stay_inside_their_limits()
    {
        var random = new Random(4); var seen = Enumerable.Range(0, 400).Select(_ => Gardening.Yield(Carrot, random)).Distinct().Order().ToArray(); Assert.Equal([3, 4, 5], seen);
        Assert.Equal(1, Gardening.Level(0)); Assert.Equal(1, Gardening.Level(39)); Assert.Equal(2, Gardening.Level(40)); Assert.Equal(Gardening.MaxLevel, Gardening.Level(1_000_000)); Assert.Equal(1, Gardening.Level(-5));
    }
}
