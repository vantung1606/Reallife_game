using Realm.Domain;

namespace Realm.UnitTests;

/// <summary>What the traffic tests share. Each long run is a class of its own, so that xUnit runs them side by side.</summary>
public abstract class CityTraffic
{
    protected const double Dt = 0.05;
    protected static readonly double[] Columns = [-20, 580, 1180, 1780, 2380];
    /// <summary>The road layout of NOVA CITY.</summary>
    protected static List<TrafficRoad> City()
    {
        var roads = new List<TrafficRoad>(); double[] rows = [-345, -115, 115, 345, 615, 845];
        foreach (var z in rows) for (var c = 0; c < 4; c++) roads.Add(new(c * 600 - 40, z, c * 600 + 600, z, z is > 0 and < 400 && c < 2 ? 24 : 14));
        roads.AddRange(Columns.Select(x => new TrafficRoad(x, -400, x, 996, 16))); return roads;
    }
    protected static double Minute(double seconds) => seconds * CityClock.Rate % 1440;

    /// <summary>Overlap of two vehicle bodies by the separating axis test, with a little tolerance.</summary>
    protected static bool Touch(Vehicle a, Vehicle b)
    {
        double dx = b.X - a.X, dz = b.Z - a.Z; if (dx * dx + dz * dz > 121) return false;
        foreach (var yaw in new[] { a.Yaw, a.Yaw + Math.PI / 2, b.Yaw, b.Yaw + Math.PI / 2 })
        {
            double ax = Math.Sin(yaw), az = Math.Cos(yaw); double Half(Vehicle v) => Math.Abs(Math.Sin(v.Yaw) * ax + Math.Cos(v.Yaw) * az) * v.Kind.Length / 2 + Math.Abs(Math.Cos(v.Yaw) * ax - Math.Sin(v.Yaw) * az) * v.Kind.Width / 2;
            if (Math.Abs(dx * ax + dz * az) > Half(a) + Half(b) - 0.1) return false;
        }
        return true;
    }
}

public sealed class TrafficTests : CityTraffic
{
    [Fact]
    public void Lights_never_show_green_both_ways() { for (double m = 0; m < 1440; m += 0.1) foreach (var x in Columns) Assert.True(Signals.At(m, x, 345, true) == Signals.Light.Red || Signals.At(m, x, 345, false) == Signals.Light.Red); }

    [Fact]
    public void Every_lane_leads_somewhere_and_every_way_joins_smoothly()
    {
        var lanes = TrafficNetwork.Build(City()); Assert.All(lanes, l => Assert.NotEmpty(l.Turns)); var reached = lanes.SelectMany(l => l.Turns).Select(t => t.To).ToHashSet(); Assert.All(lanes, l => Assert.Contains(l, reached));
        Assert.All(lanes.SelectMany(l => l.Turns), t => { Assert.Equal(t.From!.End, t.Start); Assert.Equal(t.To!.Start, t.End); });
    }
}

public sealed class TrafficFlowTests : CityTraffic
{
    [Fact]
    public void The_flow_counts_every_vehicle_once_and_notices_a_jam()
    {
        var traffic = new Traffic(City(), 230, 2026); var flow = new TrafficFlow(traffic.Lanes);
        flow.Watch(1); var all = flow.Report(); Assert.Equal(230, all.Sum(s => s.Vehicles), 6); Assert.All(all, s => Assert.InRange(Math.Max(s.X1 - s.X0, s.Z1 - s.Z0), 40, 600)); Assert.Equal(all.Count, all.Select(s => (s.X0, s.Z0, s.X1, s.Z1)).Distinct().Count());
        // Somebody stands in the road: the road behind gets slower than it was.
        for (double t = 0; t < 60; t += Dt) { traffic.Step(Dt, Minute(t), []); flow.Watch(Dt); } var busy = traffic.Vehicles.First(v => v.Piece.From is null && v.Piece.EastWest && v.S < v.Piece.Length - 120); var (x, z) = busy.Piece.At(v(busy) + 60); static double v(Vehicle a) => a.S;
        Stretch Road() => flow.Report().Single(s => x > s.X0 && x < s.X1 && Math.Abs(z - (s.Z0 + s.Z1) / 2) < 12); var before = Road(); Walker[] crowd = [.. Enumerable.Range(-6, 13).Select(k => new Walker(x, z + k * 1.2, 0, 0))];
        for (double t = 60; t < 100; t += Dt) { traffic.Step(Dt, Minute(t), crowd); flow.Watch(Dt); } Assert.True(Road().Speed < before.Speed, $"{before} {Road()}");
    }
}

public sealed class TrafficForTwentyMinutesTests : CityTraffic
{
    [Fact]
    public void Twenty_minutes_of_traffic_have_no_crash_no_red_light_run_and_no_standstill()
    {
        var traffic = new Traffic(City(), 230, 7); Assert.True(traffic.Vehicles.Count >= 150); var pieces = traffic.Vehicles.Select(v => v.Piece).ToArray(); var driven = new double[pieces.Length]; var still = new double[pieces.Length]; var crashes = new List<string>(); var ran = 0;
        for (var tick = 0; tick < 24_000; tick++)
        {
            var minute = Minute(tick * Dt); traffic.Step(Dt, minute, []);
            foreach (var (v, i) in traffic.Vehicles.Select((v, i) => (v, i)))
            {
                driven[i] += v.Speed * Dt; still[i] = v.Speed < 0.1 ? still[i] + Dt : 0; Assert.True(still[i] < 200, $"vehicle {i} {v.Kind.Name} stands for {still[i]:0} s at {v.X:0},{v.Z:0}");
                if (v.Piece != pieces[i]) { if (v.Piece.From is { } from && Signals.At(minute, from.NodeX, from.NodeZ, from.EastWest) == Signals.Light.Red) ran++; pieces[i] = v.Piece; }
            }
            if (tick % 4 == 0) for (var a = 0; a < traffic.Vehicles.Count; a++) for (var b = a + 1; b < traffic.Vehicles.Count; b++) if (Touch(traffic.Vehicles[a], traffic.Vehicles[b])) crashes.Add($"{tick * Dt:0.0}s {a}+{b} at {traffic.Vehicles[a].X:0},{traffic.Vehicles[a].Z:0} {traffic.Vehicles[a].Kind.Name}/{traffic.Vehicles[b].Kind.Name}");
        }
        Assert.True(crashes.Count == 0, $"{crashes.Count}: " + string.Join("; ", crashes.Take(6))); Assert.Equal(0, ran); Assert.True(driven.Average() / 1200 > 4, $"average {driven.Average() / 1200:0.0} m/s");
    }
}

public sealed class TrafficAndPeopleTests : CityTraffic
{
    [Theory, InlineData(3), InlineData(4), InlineData(11)]
    public void A_person_in_the_road_is_never_hit_and_is_passed_after_a_while(int seed)
    {
        var traffic = new Traffic(City(), 230, seed); var lane = traffic.Lanes.First(l => l.Length > 500 && l.Start.Z > 600 && l.EastWest); var (x, z) = lane.At(300); var passed = new HashSet<int>(); var horns = 0;
        for (var tick = 0; tick < 6000; tick++)
        {
            traffic.Step(Dt, Minute(tick * Dt), [new(x, z, 0, 0)]); horns += traffic.Horns.Count; var (px, pz) = traffic.PushOut(x, z, 0.2); Assert.True(Math.Abs(px - x) + Math.Abs(pz - z) < 1e-9, $"hit after {tick * Dt:0.0} s");
            foreach (var v in lane.Vehicles) if (v.S > 330 && v.S < 340) passed.Add(v.Id);
        }
        Assert.True(horns > 0); Assert.True(passed.Count >= 2, $"{passed.Count} passed");
    }

    [Fact]
    public void People_crossing_at_walking_speed_are_not_hit()
    {
        var traffic = new Traffic(City(), 230, 5); var hits = 0;
        // Sixteen people walk back and forth over the crossings beside the junctions, whatever the light shows.
        for (var tick = 0; tick < 12_000; tick++)
        {
            var people = Enumerable.Range(0, 16).Select(i => { var t = (tick * Dt * 1.3 + i * 7) % 56; var z = (i % 4 is 0 ? 115 : i % 4 is 1 ? 345 : i % 4 is 2 ? 615 : 845) + (t < 28 ? t - 14 : 42 - t); return new Walker(Columns[i / 4] + 11.8, z, 0, t < 28 ? 1.3 : -1.3); }).ToArray();
            traffic.Step(Dt, Minute(tick * Dt), people); foreach (var p in people) foreach (var v in traffic.Vehicles)
            {
                // Struck means: in front of the bumper of a vehicle that is still moving. Walking into the side of a passing one is the walker's doing.
                double dx = p.X - v.X, dz = p.Z - v.Z, along = dx * Math.Sin(v.Yaw) + dz * Math.Cos(v.Yaw), side = dz * Math.Sin(v.Yaw) - dx * Math.Cos(v.Yaw);
                if (v.Speed > 0.5 && along > v.Kind.Length * 0.4 && along < v.Kind.Length / 2 + 0.1 && Math.Abs(side) < v.Kind.Width / 2) hits++;
            }
        }
        Assert.Equal(0, hits);
    }
}

public abstract class LongTraffic : CityTraffic
{
    /// <summary>Residents on foot once locked the whole city within an hour: someone waited for a vehicle that waited for them.</summary>
    protected static void NinetyMinutes(bool someoneStandsOnAJunction)
    {
        var traffic = new Traffic(City(), 230, 2026); var ways = new Footways(City()); var random = new Random(11); var crowd = new Crowd(); double[] rows = [-345, -115, 115, 345, 615, 845];
        Doorstep Door() { var side = random.Next(2) * 2 - 1; return ways.At(random.Next(4) * 600 + 20 + random.NextDouble() * 520, rows[random.Next(6)] + side * 24, -side); }
        var at = Enumerable.Range(0, 120).Select(_ => Door()).ToArray(); var residents = new Stroll[at.Length]; void Next(int i) { var to = Door(); residents[i] = new(i, Footways.KeepRight(ways.Route(at[i], to), 0.2 + i % 5 * 0.1), 1.18 + i % 7 * 0.05); at[i] = to; } for (var i = 0; i < at.Length; i++) Next(i);
        Walker[] idle = someoneStandsOnAJunction ? [new(1176, 118.4, 0, 0)] : []; var still = new double[traffic.Vehicles.Count]; var (crashes, arrived) = (0, 0);
        for (var tick = 0; tick < 108_000; tick++)
        {
            crowd.Clear(); foreach (var (r, i) in residents.Select((r, i) => (r, i))) crowd.Add(new(i, r.X, r.Z, 0, 0)); for (var i = 0; i < residents.Length; i++) { residents[i].Advance(Dt, Minute(tick * Dt), traffic, crowd); if (residents[i].Done) { arrived++; Next(i); } }
            traffic.Step(Dt, Minute(tick * Dt), residents.Select(r => { var pace = r.Walking ? 1.5 : 0; return new Walker(r.X, r.Z, Math.Sin(r.Yaw) * pace, Math.Cos(r.Yaw) * pace); }).Concat(idle).ToArray());
            foreach (var v in traffic.Vehicles) still[v.Id] = v.Speed < 0.1 ? still[v.Id] + Dt : 0;
            if (tick % 40 == 0) for (var a = 0; a < traffic.Vehicles.Count; a++) for (var b = a + 1; b < traffic.Vehicles.Count; b++) if (Touch(traffic.Vehicles[a], traffic.Vehicles[b])) crashes++;
            if (tick % 6000 == 5999) Assert.True(still.Count(s => s > 200) <= (someoneStandsOnAJunction ? 12 : 0), $"{still.Count(s => s > 200)} vehicles stand after {tick * Dt / 60:0} min");
        }
        Assert.Equal(0, crashes); Assert.True(arrived > 300, $"{arrived} walks finished");
    }
}
public sealed class NinetyMinutesOfTrafficTests : LongTraffic
{
    [Fact]
    public void Residents_never_end_in_a_standstill() => NinetyMinutes(false);
}
public sealed class NinetyMinutesWithAPersonOnTheJunctionTests : LongTraffic
{
    [Fact]
    public void Residents_never_end_in_a_standstill() => NinetyMinutes(true);
}
