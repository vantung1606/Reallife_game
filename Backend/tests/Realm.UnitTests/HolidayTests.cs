using Realm.Domain;
using Xunit;

namespace Realm.UnitTests;

public class HolidayTests
{
    private static string? On(int y, int m, int d, int hour = 12) => Holiday.At(new DateTimeOffset(y, m, d, hour, 0, 0, TimeSpan.FromHours(7)))?.Code;
    [Fact]
    public void Feasts_follow_the_calendar_of_Vietnam()
    {
        Assert.Equal("noel", On(2026, 12, 24)); Assert.Equal("newyear", On(2026, 12, 31)); Assert.Equal("newyear", On(2027, 1, 1)); Assert.Null(On(2027, 1, 3)); Assert.Equal("tet", On(2027, 2, 6)); Assert.Equal("tet", On(2028, 1, 26)); Assert.Equal("moon", On(2027, 9, 15)); Assert.Null(On(2027, 6, 1));
        // The day begins at midnight in Vietnam, not in Greenwich.
        Assert.Null(On(2026, 12, 19, 23)); Assert.Equal("noel", On(2026, 12, 20, 0));
    }
}
