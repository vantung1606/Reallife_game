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

    [Theory]
    [InlineData(2026, 2, 17, 9, 25)]
    [InlineData(2030, 2, 2, 9, 12)]
    [InlineData(2031, 1, 23, 10, 1)]
    [InlineData(2032, 2, 11, 9, 19)]
    [InlineData(2033, 1, 31, 9, 8)]
    [InlineData(2034, 2, 19, 9, 27)]
    [InlineData(2035, 2, 8, 9, 16)]
    public void Tet_and_mid_autumn_match_seasons_through_2035(int year, int tetM, int tetD, int moonM, int moonD)
    {
        Assert.Equal("tet", On(year, tetM, tetD));
        Assert.Equal("moon", On(year, moonM, moonD));
        var tetDay = new DateTimeOffset(year, tetM, tetD, 12, 0, 0, TimeSpan.FromHours(7));
        Assert.Contains(Season.Around(tetDay), s => s.Code == $"tet{year}" && s.Open(tetDay));
    }
}
