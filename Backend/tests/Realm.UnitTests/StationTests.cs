using Realm.Domain;
using Xunit;

namespace Realm.UnitTests;

/// <summary>The petrol station and the bus station: room for cars and people, petrol, and the timetable.</summary>
public class StationTests
{
    private static readonly Patch[] petrol = [.. PetrolGround.Walls()], bus = [.. BusGround.Walls()];
    private static bool Blocked(Patch[] walls, double x, double z, double r) => walls.Any(w => { double dx = Math.Max(Math.Max(w.X0 - x, 0), x - w.X1), dz = Math.Max(Math.Max(w.Z0 - z, 0), z - w.Z1); return dx * dx + dz * dz < r * r; });
    private static HashSet<(int, int)> Reached(Patch[] walls, Patch b, double fromX, double fromZ, double r)
    {
        var seen = new HashSet<(int, int)>(); var next = new Queue<(int, int)>(); var first = ((int)Math.Round(fromX * 2), (int)Math.Round(fromZ * 2)); next.Enqueue(first); seen.Add(first);
        while (next.TryDequeue(out var c)) foreach (var (dx, dz) in new[] { (1, 0), (-1, 0), (0, 1), (0, -1) }) { var n = (c.Item1 + dx, c.Item2 + dz); double x = n.Item1 / 2.0, z = n.Item2 / 2.0; if (x < b.X0 || x > b.X1 || z < b.Z0 - 12 || z > b.Z1 + 12 || Blocked(walls, x, z, r) || !seen.Add(n)) continue; next.Enqueue(n); } return seen;
    }
    private static bool Near(HashSet<(int, int)> seen, double x, double z, double r) => seen.Any(c => Math.Pow(c.Item1 / 2.0 - x, 2) + Math.Pow(c.Item2 / 2.0 - z, 2) < r * r);

    [Fact] public void Both_sides_of_every_pump_can_be_reached_by_the_widest_car()
    {
        var wide = Traffic.Kinds[2].Width / 2; foreach (var drive in PetrolGround.Drives)
        {
            var seen = Reached(petrol, PetrolGround.Bounds, drive, PetrolGround.Kerb, wide + 0.1);
            foreach (var (x, z) in PetrolGround.Pumps) foreach (var side in new[] { -2.1, 2.1 }) { Assert.True(Near(seen, x, z + side, 0.6), $"pump {x} {z} from {drive}"); Assert.True(PetrolGround.AtPump(x, z + side)); }
        }
        Assert.False(PetrolGround.AtPump(PetrolGround.Drives[0], PetrolGround.Bounds.Z1));
    }
    [Fact] public void A_car_drives_from_the_street_through_the_pumps_and_out_again()
    {
        var car = new DrivenCar(CarModel.Of("van")) { X = PetrolGround.Drives[0], Z = 106, Yaw = Math.PI };
        (double, double) Resolve(double x, double z, double r) { foreach (var w in petrol) { double px = Math.Clamp(x, w.X0, w.X1), pz = Math.Clamp(z, w.Z0, w.Z1), dx = x - px, dz = z - pz, d = Math.Sqrt(dx * dx + dz * dz); if (d > 0 && d < r) (x, z) = (px + dx / d * r, pz + dz / d * r); } return (x, z); }
        // Steers for one point after another, as somebody would.
        var way = new[] { (488.5, 90d), (490, 81), (498, 76.4), (509, 76), (525, 76), (536, 76.4), (544, 82), (545.5, 92), (545.5, 104) }; var stopped = false;
        foreach (var (x, z) in way) for (var t = 0; t < 600 && Math.Sqrt(Math.Pow(car.X - x, 2) + Math.Pow(car.Z - z, 2)) > 1.8; t++) { var off = Math.Atan2(x - car.X, z - car.Z) - car.Yaw; off = Math.Atan2(Math.Sin(off), Math.Cos(off)); car.Step(Math.Clamp(-off * 2, -1, 1), car.Speed < 3.5 ? 0.6 : 0, false, 1000, Resolve); Assert.True(car.Blow.Speed < 1.5, $"hit something at {car.X:0.0} {car.Z:0.0}"); stopped |= PetrolGround.AtPump(car.X, car.Z); }
        Assert.True(stopped); Assert.True(car.Z > 101, $"{car.X} {car.Z}");
    }
    [Fact] public void Everybody_gets_to_the_shop_the_counter_the_bays_and_the_benches()
    {
        var shop = Reached(petrol, PetrolGround.Bounds, 517, PetrolGround.Bounds.Z1 + 2, 0.35); foreach (var s in PetrolGround.Stations) Assert.True(Near(shop, s.X, s.Z, 0.8), s.Label);
        var hall = Reached(bus, BusGround.Bounds, 517, BusGround.Bounds.Z0 - 2, 0.35); foreach (var s in BusGround.Stations) Assert.True(Near(hall, s.X, s.Z, 0.8), $"{s.Label} at {s.X}"); foreach (var b in BusGround.Benches) Assert.True(Near(hall, b.X + Math.Sin(b.Yaw) * 0.8, b.Z + Math.Cos(b.Yaw) * 0.8, 0.8), $"bench {b.X} {b.Z}");
    }
    [Fact] public void Petrol_costs_little_and_lasts_long()
    {
        foreach (var m in CarModel.All) { Assert.InRange(PetrolGround.Cost(100, m), 1500, 4000); Assert.InRange(m.Range, 8000, 20000); Assert.InRange(m.Range / m.Tank, 150, 400); } Assert.Equal(0, PetrolGround.Cost(-3, CarModel.All[0]));
    }
    [Fact] public void Buses_leave_on_time_at_both_ends_and_never_two_together()
    {
        for (var i = 0; i < BusGround.Lines.Count; i++) for (var t = 1_800_000_000.25; t < 1_800_000_090; t += 0.7) { var w = BusGround.Wait(i, t); Assert.InRange(w, 0.0001, BusGround.Every); Assert.Equal(BusGround.Lines[i].Offset, (t + w) % BusGround.Every, 3); }
        Assert.Equal(BusGround.Lines.Count, BusGround.Lines.Select(l => l.Offset).Distinct().Count()); Assert.Equal(-2, BusGround.StopAt(517, 160, 2)); Assert.Equal(1, BusGround.StopAt(BusGround.Lines[1].X + 1, BusGround.Lines[1].Z, 2)); Assert.Equal(-1, BusGround.StopAt(0, 0, 2));
    }
}
