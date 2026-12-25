using Realm.Domain;

namespace Realm.UnitTests;

public sealed class ShiftPayTests
{
    [Theory]
    [InlineData(6000, 6, 6, false, 1000, 6000, 600)]
    [InlineData(6000, 3, 6, false, 1000, 3000, 300)]
    [InlineData(6000, 6, 6, true, 1000, 3600, 360)]
    [InlineData(6000, 0, 6, false, 1000, 0, 0)]
    [InlineData(6000, 99, 6, false, 1000, 6000, 600)]
    [InlineData(6000, -1, 6, false, 1000, 0, 0)]
    [InlineData(101, 1, 3, false, 1000, 33, 3)]
    public void Pays_for_finished_work_only(long wage, int done, int total, bool tired, int tax, long gross, long expectedTax) => Assert.Equal((gross, expectedTax), ShiftPay.For(wage, done, total, tired, tax));

    [Fact]
    public void Levels_rise_with_experience_and_stop_at_the_top()
    {
        Assert.Equal(1, ShiftPay.Level(0)); Assert.Equal(2, ShiftPay.Level(50)); Assert.Equal(50, ShiftPay.Level(9_999_999));
        Assert.Equal(6000, ShiftPay.Wage(6000, 1)); Assert.Equal(6240, ShiftPay.Wage(6000, 2)); Assert.Equal(ShiftPay.Wage(6000, 50), ShiftPay.Wage(6000, 500));
    }
}
