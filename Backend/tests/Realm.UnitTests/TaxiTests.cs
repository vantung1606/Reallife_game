using Realm.Domain;

namespace Realm.UnitTests;

public class TaxiTests
{
    [Fact]
    public void The_fare_grows_with_the_way_and_with_the_call()
    {
        Assert.Equal(Taxi.Start + Taxi.PerHundred, Taxi.Fare(60, true)); Assert.Equal(Taxi.Start + 5 * Taxi.PerHundred, Taxi.Fare(500, true)); Assert.Equal(Taxi.Fare(501, true) + Taxi.PickUp, Taxi.Fare(501, false)); Assert.Equal(700, Taxi.Distance(0, 0, -300, 400));
        // Across the whole city it stays below what one shift earns after tax.
        Assert.True(Taxi.Fare(3800, false) < 4000);
    }
}
