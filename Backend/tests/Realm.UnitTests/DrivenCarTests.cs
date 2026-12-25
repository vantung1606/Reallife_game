using Realm.Domain;

namespace Realm.UnitTests;

public sealed class DrivenCarTests
{
    private static (double X, double Z) Open(double x, double z, double r) => (x, z);
    private static DrivenCar Sedan() => new(CarModel.Of("sedan"));
    private static void Drive(DrivenCar c, double seconds, double steer, double pedal, bool handbrake = false, double room = 1000, Func<double, double, double, (double X, double Z)>? solid = null) { for (var t = 0; t < seconds / DrivenCar.Dt; t++) c.Step(steer, pedal, handbrake, room, solid ?? Open); }

    [Fact]
    public void Accelerates_to_its_top_speed_brakes_and_then_reverses_slowly()
    {
        var c = Sedan(); Drive(c, 4, 0, 1); Assert.InRange(c.Speed, 8, 12); Drive(c, 40, 0, 1); Assert.InRange(c.Speed, 16.5, 17); Assert.Equal(0, c.X, 9);
        var from = c.Z; Drive(c, 2.2, 0, -1); Assert.InRange(c.Z - from, 14, 22); Drive(c, 6, 0, -1); Assert.InRange(c.Speed, -DrivenCar.ReverseTop, -3); Drive(c, 1, 0, 0, true); Assert.Equal(0, c.Speed);
    }

    [Fact]
    public void Steering_right_turns_right_and_a_standing_car_does_not_turn()
    {
        var c = Sedan(); Drive(c, 2, 1, 0); Assert.Equal(0, c.Yaw); Drive(c, 2, 1, 0.5);
        Assert.True(c.X < -0.3, $"x {c.X}");   // heading +z, the right-hand side is -x
        var tight = Sedan(); double left = 0, right = 0; for (var t = 0; t < 400; t++) { tight.Step(1, tight.Speed < 2 ? 0.6 : 0, false, 1000, Open); left = Math.Max(left, tight.X); right = Math.Min(right, tight.X); } Assert.InRange(left - right, 6, 12);   // turning circle
    }

    [Fact]
    public void A_wall_stops_the_car_and_a_shallow_angle_slides_along_it()
    {
        static (double, double) Wall(double x, double z, double r) => (x, Math.Min(z, 20 - r)); var c = Sedan(); Drive(c, 8, 0, 1, solid: Wall); Assert.Equal(0, c.Speed, 6); Assert.InRange(c.Z + c.Model.Body.Length / 2, 19.9, 20.01);
        var s = Sedan(); s.Yaw = Math.PI / 2 - 0.25; s.Z = 17; Drive(s, 6, 0, 1, solid: Wall); Assert.True(s.X > 25, $"x {s.X}"); Assert.True(s.Speed > 6, $"speed {s.Speed}"); Assert.True(s.Z < 20);
    }

    [Fact]
    public void Nobody_is_ever_run_over()
    {
        foreach (var model in CarModel.All) foreach (var lateral in new[] { -0.9, 0, 0.8 })
        {
            var c = new DrivenCar(model); Walker[] people = [new(lateral, 60, 0, 0)]; for (var t = 0; t < 600; t++) { c.Step(0, 1, false, c.RoomFor(people, c.Speed < 0), Open); Assert.False(c.Covers(lateral, 60, 0.3)); }
            Assert.Equal(0, c.Speed, 1); Assert.InRange(60 - c.Z - model.Body.Length / 2, 0.4, 1.5);
        }
    }

    [Fact]
    public void City_traffic_stops_behind_a_players_car_and_goes_on_when_it_leaves()
    {
        List<TrafficRoad> roads = []; foreach (var z in new[] { 115d, 345 }) for (var c = 0; c < 2; c++) roads.Add(new(c * 600 - 40, z, c * 600 + 600, z, 14)); roads.AddRange(new[] { -20d, 580, 1180 }.Select(x => new TrafficRoad(x, 60, x, 400, 16)));
        var traffic = new Traffic(roads, 40, 3); var lane = traffic.Lanes.First(l => l.EastWest && l.Length > 500); var (x0, z0) = lane.At(300); var body = new Body(1000, Traffic.Kinds[0], x0, z0, Math.PI / 2, 0, true); traffic.Others = [body]; var waited = 0;
        for (var t = 0; t < 2400; t++)
        {
            traffic.Step(0.05, t * 0.05 * CityClock.Rate % 1440, []); foreach (var v in lane.Vehicles) { if (v.S > 297 - 2 && v.S < 303) Assert.Fail($"{v.Kind.Name} touches the car after {t * 0.05:0} s at {v.S:0.0}"); if (v.S > 270 && v.S < 298 && v.Speed < 0.1) waited++; }
        }
        Assert.True(waited > 0); traffic.Others = []; var passed = false; for (var t = 0; t < 1200; t++) { traffic.Step(0.05, (120 + t * 0.05) * CityClock.Rate % 1440, []); passed |= lane.Vehicles.Any(v => v.S > 320 && v.S < 330); } Assert.True(passed);
        // The same car at the kerb is in nobody's way, not even a bus's.
        traffic.Others = [body with { Z = lane.At(300).Z - 3.4 + 6.2 }]; passed = false; var stood = 0; for (var t = 0; t < 1600; t++) { traffic.Step(0.05, (180 + t * 0.05) * CityClock.Rate % 1440, []); stood += lane.Vehicles.Count(v => v.S > 280 && v.S < 298 && v.Speed < 0.1); passed |= lane.Vehicles.Any(v => v.S > 320 && v.S < 330); } Assert.True(passed); Assert.Equal(0, stood);
    }
}
