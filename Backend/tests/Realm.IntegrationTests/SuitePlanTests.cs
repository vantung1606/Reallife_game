using Realm.Api.Homes;
using Realm.Api.World;
using Realm.Domain;
using Xunit;
using Xunit.Abstractions;

namespace Realm.IntegrationTests;

/// <summary>Flats and hotel rooms: every one can be walked through, has what a home needs, and its price makes sense.</summary>
public class SuitePlanTests(ITestOutputHelper log)
{
    private static Lot House(string kind, double w, double d, int floors, int facing = 1) { var f = new Rect(100, 100, 100 + w, 100 + d); return new(Guid.NewGuid(), "T", kind, kind == "hotel" ? "Khách sạn" : null, "1", "Phố", "R2", new(95, 90, 105 + w, 110 + d), 0, new Building(kind == "hotel" ? "hotel" : "apartment", f, floors, 7, facing)); }
    private static HashSet<(int, int)> Reached(Interior r)
    {
        var seen = new HashSet<(int, int)>(); var next = new Queue<(int, int)>(); (int, int) Cell(double x, double z) => ((int)Math.Round(x * 8), (int)Math.Round(z * 8)); bool Free((int, int) c) { double x = c.Item1 / 8.0, z = c.Item2 / 8.0; var (rx, rz) = r.Resolve(x, z); return Math.Abs(rx - x) + Math.Abs(rz - z) < 1e-6; }
        var start = Cell(r.Inside.X, r.Inside.Z); Assert.True(Free(start), r.Name + " entrance"); next.Enqueue(start); seen.Add(start); while (next.TryDequeue(out var c)) foreach (var (dx, dz) in new[] { (1, 0), (-1, 0), (0, 1), (0, -1) }) { var n = (c.Item1 + dx, c.Item2 + dz); if (!seen.Contains(n) && Free(n)) { seen.Add(n); next.Enqueue(n); } } return seen;
    }
    private static bool Near(HashSet<(int, int)> seen, double x, double z, double d) => seen.Any(c => Math.Pow(c.Item1 / 8.0 - x, 2) + Math.Pow(c.Item2 / 8.0 - z, 2) < d * d);

    [Theory] [InlineData("lot", 38, 29, 17, 1)] [InlineData("lot", 26, 21, 9, -1)] [InlineData("lot", 22, 14, 6, 1)] [InlineData("hotel", 40, 28, 12, -1)] [InlineData("hotel", 24, 18, 5, 1)]
    public void Every_floor_and_every_door_can_be_reached(string kind, double w, double d, int floors, int facing)
    {
        var lot = House(kind, w, d, floors, facing); Assert.True(InteriorPlan.HasSuites(lot)); var n = InteriorPlan.FloorsOf(lot); var codes = new HashSet<int>();
        for (var f = 0; f < n; f++)
        {
            var hall = InteriorPlan.For(lot, null, f); var seen = Reached(hall); foreach (var s in hall.Stations.Where(s => s.Action is "unit" or "lift" or "suites" or "eat")) Assert.True(Near(seen, s.X, s.Z, 0.7), $"floor {f}: {s.Label}"); foreach (var (role, x, z, _) in hall.Medics) Assert.InRange(x, hall.Bounds.X0, hall.Bounds.X1);
            if (!InteriorPlan.HasDoors(lot, f)) continue; var kinds = Suites.On(kind == "hotel", f, n); Assert.Equal(kinds.Length, hall.Stations.Count(s => s.Action == "unit"));
            for (var door = 1; door <= kinds.Length; door++)
            {
                var code = Suites.Code(f, door); Assert.True(codes.Add(code)); Assert.Equal((f, door), Suites.Split(code)); var at = InteriorPlan.DoorOf(hall, code)!; Assert.Equal(code, InteriorPlan.CodeOf(at)); var room = InteriorPlan.Suite(lot, code, new SuiteState()); Assert.True(room.Bounds.X0 >= 100 - 0.01 - Math.Max(0, 2 * Suites.Kind(kinds[door - 1]).X - w), room.Name);
            }
        }
        log.WriteLine($"{kind} {floors}: {n} floors, {codes.Count} doors");
    }
    [Fact] public void Every_kind_has_what_a_home_needs_and_all_of_it_can_be_used()
    {
        var bad = new List<string>(); void Want(bool ok, string text) { if (!ok) bad.Add(text); }
        foreach (var hotel in new[] { false, true }) { var lot = House(hotel ? "hotel" : "lot", 40, 30, 14); var n = InteriorPlan.FloorsOf(lot); foreach (var quality in hotel ? new[] { 1 } : [1, 2, 3]) foreach (var kind in Suites.Kinds.Where(k => k.Hotel == hotel))
        {
            var f = Enumerable.Range(hotel ? 2 : 1, n - (hotel ? 2 : 1)).First(i => Suites.On(hotel, i, n).Contains(kind.Code)); var room = InteriorPlan.Suite(lot, Suites.Code(f, Array.IndexOf(Suites.On(hotel, f, n), kind.Code) + 1), new SuiteState { Quality = quality }); var seen = Reached(room); var what = $"{kind.Code} quality {quality}";
            foreach (var s in room.Stations) Want(Near(seen, s.X, s.Z, 0.3), $"{what}: {s.Label} at {s.X - (room.Bounds.X0 + room.Bounds.X1) / 2:0.0} {s.Z - (room.Bounds.Z0 + room.Bounds.Z1) / 2:0.0}"); var can = room.Stations.Select(s => s.Action).ToHashSet(); log.WriteLine($"{what}: {room.Items.Count} things, {string.Join(' ', room.Stations.GroupBy(s => s.Action).Select(g => $"{g.Key}{g.Count()}"))}");
            foreach (var need in new[] { "rest", "wash", "drink", "wardrobe", "watch", "sit", "out", "light", "door" }) Want(can.Contains(need), $"{what} has no {need}"); if (!hotel || kind.Rooms > 1) Want(can.Contains("cook"), what + " kitchen"); Want(room.Items.Any(i => i.Kind == "toilet") && room.Items.Any(i => i.Kind == "basin"), what + " bathroom"); Want(room.Stations.Count(s => s.Action == "rest") >= Math.Max(1, Math.Min(3, kind.Rooms - 1)), what + " beds");
            // The balcony is part of the flat.
            var front = room.Front > 0 ? room.Bounds.Z1 - 0.8 : room.Bounds.Z0 + 0.8; Want(Near(seen, (room.Bounds.X0 + room.Bounds.X1) / 2, front, 0.4), what + " balcony");
        } }
        Assert.True(bad.Count == 0, string.Join('\n', bad));
    }
    [Fact] public void Prices_rise_with_size_and_height_and_rent_is_a_small_part_of_them()
    {
        var flats = Suites.Kinds.Where(k => !k.Hotel).ToArray(); for (var i = 1; i < flats.Length; i++) Assert.True(Suites.Price(flats[i], 3) > Suites.Price(flats[i - 1], 3)); foreach (var k in flats) { log.WriteLine($"{k.Name} {k.Area} m2: {Suites.Price(k, 2) / 100} RC, {Suites.RentADay(k, 2) / 100.0} RC/ngày, phí {Suites.Fees(k) / 100.0}"); Assert.True(Suites.Price(k, 12) > Suites.Price(k, 1)); Assert.InRange(Suites.RentADay(k, 5) * 100.0 / Suites.Price(k, 5), 0.8, 1.2); Assert.True(Suites.Fees(k) < Suites.RentADay(k, 1)); }
        Assert.InRange(Suites.Price(flats[0], 1), 50_000, 100_000); Assert.True(Suites.Rent(1000, 30) < 30 * Suites.Rent(1000, 1));
    }
}
