using Realm.Domain;

namespace Realm.UnitTests;

public sealed class ClockTests
{
    [Fact]
    public void A_city_day_lasts_48_real_minutes_and_uses_the_rule_the_client_uses()
    {
        var t = DateTimeOffset.FromUnixTimeMilliseconds(1_800_000_000_000);
        Assert.Equal(1_800_000_000 * 0.5 % 1440, CityClock.Minute(t), 6);
        Assert.Equal(CityClock.Minute(t), CityClock.Minute(t.AddMinutes(48)), 6);
    }
}
