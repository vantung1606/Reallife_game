using Realm.Domain;

namespace Realm.UnitTests;

public class WeatherTests
{
    [Fact]
    public void Every_kind_comes_and_dry_days_are_the_most()
    {
        var many = Enumerable.Range(0, 20_000).Select(n => Weather.In(n)).ToArray(); foreach (var w in Weather.All) Assert.InRange(many.Count(m => m == w) / 20_000.0, 0.01, 0.5);
        Assert.InRange(many.Count(m => m.Rains) / 20_000.0, 0.2, 0.35); Assert.Equal(many[77], Weather.In(77));
    }

    [Fact]
    public void Fog_is_for_the_morning_and_storms_never_come_out_of_a_clear_sky()
    {
        for (long n = 1; n < 20_000; n++) { var hour = n * Weather.Spell % 1440 / 60.0; if (Weather.In(n) == Weather.Fog) Assert.InRange(hour, 3, 9); if (Weather.In(n) == Weather.Storm) Assert.NotEqual(Weather.Clear, Weather.In(n - 1)); }
    }

    [Fact]
    public void A_wet_street_makes_braking_longer_but_never_reaches_a_person()
    {
        static double Stop(double grip, double room) { var c = new DrivenCar(CarModel.Of("sedan")) { Speed = 14 }; for (var i = 0; i < 400 && c.Speed > 0; i++) c.Step(0, -1, false, room - c.Z, (x, z, _) => (x, z), grip); return c.Z; }
        Assert.True(Stop(Weather.Rain.Grip, 1000) > Stop(1, 1000) * 1.25); Assert.True(Stop(Weather.Storm.Grip, 12) <= 12.01);
    }
}
