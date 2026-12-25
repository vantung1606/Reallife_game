namespace Realm.Domain;

/// <summary>One good on the shelf. Reference is what the city's own shops ask for it.</summary>
public sealed record Offer(string Code, long Price, long Reference, int Stock);
/// <summary>What happened in one hour behind the counter.</summary>
public sealed record TradeHour(int Customers, int Missed, long Revenue, IReadOnlyDictionary<string, int> Sold);

/// <summary>How a small shop earns: who comes by, whether they buy, and how many the people behind the counter can serve.</summary>
public static class Trade
{
    public const int Opens = 7, Closes = 22, MaxStaff = 4, PerStaff = 3, PerOwner = 4, WholesalePercent = 55, MaxPricePercent = 300;
    /// <summary>Cents for one member of staff in one open hour, and the one-time fee for opening.</summary>
    public const long StaffWage = 220, Licence = 15_000;

    public static bool IsOpen(int hour) => hour is >= Opens and < Closes;
    public static long Wholesale(long reference) => Math.Max(1, reference * WholesalePercent / 100);
    /// <summary>What the city asks for a ground floor for one day: more where life is good.</summary>
    public static long Lease(double quality) => 400 + (long)Math.Round(600 * Math.Clamp(quality, 0, 1.5));
    private static double Peak(int hour) => hour switch { >= 7 and < 9 => 1.4, >= 11 and < 13 => 1.5, >= 17 and < 20 => 1.3, _ => 0.8 };
    /// <summary>People who look in during one hour.</summary>
    public static double Visitors(int population, double quality, int rivals, int kinds, int hour) => !IsOpen(hour) || kinds == 0 ? 0 : Math.Clamp(1.5 + population / 400.0, 1.5, 6) * (0.6 + 0.6 * Math.Clamp(quality, 0, 1)) * Peak(hour) * (0.5 + 0.1 * Math.Min(5, kinds)) / (1 + 0.4 * rivals);
    /// <summary>How likely somebody pays this price: four of five at the usual one, nobody at double.</summary>
    public static double Chance(long price, long reference) => Math.Clamp(1.6 - 0.8 * price / Math.Max(1, reference), 0, 0.97);
    public static int Capacity(int staff, bool ownerServes) => staff * PerStaff + (ownerServes ? PerOwner : 0);

    public static TradeHour Hour(Random random, double expected, int capacity, IReadOnlyList<Offer> offers)
    {
        var stock = offers.ToDictionary(o => o.Code, o => o.Stock); var sold = new Dictionary<string, int>(); int served = 0, missed = 0; long revenue = 0;
        for (var n = Poisson(random, expected); n > 0 && offers.Count > 0; n--)
        {
            var o = offers[random.Next(offers.Count)];
            if (served >= capacity || stock[o.Code] == 0 || random.NextDouble() >= Chance(o.Price, o.Reference)) { missed++; continue; }
            stock[o.Code]--; served++; revenue += o.Price; sold[o.Code] = sold.GetValueOrDefault(o.Code) + 1;
        }
        return new(served, missed, revenue, sold);
    }
    private static int Poisson(Random random, double mean) { if (mean <= 0) return 0; double limit = Math.Exp(-mean), p = random.NextDouble(); var k = 0; while (p > limit) { k++; p *= random.NextDouble(); } return k; }
}
