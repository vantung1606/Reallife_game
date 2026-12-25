using Realm.Domain;

namespace Realm.UnitTests;

public class TradeTests
{
    private static readonly Offer[] Shelf = [new("a", 700, 700, 1000), new("b", 700, 700, 1000)];

    [Fact]
    public void Nobody_comes_at_night_or_to_empty_shelves()
    {
        Assert.Equal(0, Trade.Visitors(1000, 0.8, 0, 5, 3)); Assert.Equal(0, Trade.Visitors(1000, 0.8, 0, 0, 12)); Assert.Equal(0, Trade.Visitors(1000, 0.8, 0, 5, Trade.Closes)); Assert.True(Trade.Visitors(1000, 0.8, 0, 5, Trade.Opens) > 0);
    }

    [Fact]
    public void Rivals_take_customers_and_choice_brings_them() { Assert.True(Trade.Visitors(1000, 0.8, 2, 5, 12) < Trade.Visitors(1000, 0.8, 0, 5, 12)); Assert.True(Trade.Visitors(1000, 0.8, 0, 5, 12) > Trade.Visitors(1000, 0.8, 0, 1, 12)); }

    [Fact]
    public void Higher_prices_sell_less_and_double_sells_nothing() { Assert.True(Trade.Chance(500, 700) > Trade.Chance(700, 700)); Assert.Equal(0, Trade.Chance(1400, 700)); Assert.Equal(0.8, Trade.Chance(700, 700), 3); }

    [Fact]
    public void Nobody_sells_more_than_the_stock_or_the_hands_allow()
    {
        var random = new Random(4); var few = Trade.Hour(random, 50, 100, [new("a", 100, 700, 3)]); Assert.Equal(3, few.Sold["a"]); Assert.Equal(300, few.Revenue); Assert.True(few.Missed > 0);
        Assert.Equal(6, Trade.Hour(random, 80, Trade.Capacity(2, false), Shelf).Customers); var none = Trade.Hour(random, 80, 0, Shelf); Assert.Equal(0, none.Customers); Assert.Equal(0, none.Revenue); Assert.Equal(0, Trade.Hour(random, 80, 10, []).Customers);
    }

    [Theory]
    [InlineData(1, false)]
    [InlineData(2, false)]
    [InlineData(0, true)]
    public void A_fairly_run_shop_earns_a_modest_living(int staff, bool owner)
    {
        var random = new Random(7); double profit = 0; const int days = 200;
        for (var d = 0; d < days; d++) for (var h = 0; h < 24; h++) if (Trade.IsOpen(h)) { var r = Trade.Hour(random, Trade.Visitors(1000, 0.7, 1, 5, h), Trade.Capacity(staff, owner), Shelf); profit += r.Revenue - r.Customers * Trade.Wholesale(700) - staff * Trade.StaffWage; }
        profit = profit / days - Trade.Lease(0.7); Assert.InRange(profit / 100, 20, 160);
    }
}
