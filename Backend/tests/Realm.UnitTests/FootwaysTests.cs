using Realm.Domain;

namespace Realm.UnitTests;

public sealed class FootwaysTests : CityTraffic
{
    /// <summary>The same roads with the lanes of the northern quarter.</summary>
    internal static List<TrafficRoad> WithLanes() { var roads = City(); foreach (var z in new[] { -265d, -195 }) for (var c = 0; c < 4; c++) roads.Add(new(c * 600 - 40, z, c * 600 + 600, z, 7)); return roads; }
    internal static Doorstep SomeDoor(Footways ways, Random random)
    {
        double[] rows = [-345, -265, -195, -115, 115, 345, 615, 845]; var row = rows[random.Next(rows.Length)]; var column = random.Next(4); var side = random.Next(2) == 0 ? 1 : -1;
        return ways.At(column * 600 + 20 + random.NextDouble() * 520, row + side * 24, -side);
    }
    private static bool OnCarriageway(IEnumerable<TrafficRoad> roads, double x, double z) => roads.Any(r => r.Width >= 10 && (r.X0 == r.X1 ? Math.Abs(x - r.X0) < r.Width / 2 : x > r.X0 + 20 && x < r.X1 - 20 && Math.Abs(z - r.Z0) < r.Width / 2));

    [Fact]
    public void Ways_stay_on_the_pavement_and_cross_roads_only_at_crossings()
    {
        var roads = WithLanes(); var ways = new Footways(roads); var random = new Random(5);
        for (var n = 0; n < 1500; n++)
        {
            var (from, to) = (SomeDoor(ways, random), SomeDoor(ways, random)); var way = Footways.KeepRight(ways.Route(from, to), 0.6);
            Assert.Equal((from.X, from.Z), (way[0].X, way[0].Z)); Assert.Equal((to.X, to.Z), (way[^1].X, way[^1].Z));
            for (var i = 1; i < way.Count; i++)
            {
                var (a, b) = (way[i - 1], way[i]); var length = Math.Sqrt(Math.Pow(b.X - a.X, 2) + Math.Pow(b.Z - a.Z, 2));
                if (b.Over is { } over) { Assert.InRange(length, over.Width, over.Width + 16); continue; }
                for (var s = 0d; s < length; s += 0.5) Assert.False(OnCarriageway(roads, a.X + (b.X - a.X) * s / length, a.Z + (b.Z - a.Z) * s / length), $"{a} -> {b}");
            }
            // No detour around half the city: at most the sides of the blocks more than the straight distance along the streets.
            Assert.True(Stroll.Length(way) < Math.Abs(from.X - to.X) + Math.Abs(from.Z - to.Z) + 1250);
        }
    }

    [Fact]
    public void A_new_lane_shortens_the_way_and_changes_nothing_else()
    {
        var roads = WithLanes(); var old = new Footways(roads); var ways = new Footways(roads, [new(300, 115, 345), new(420, 115, 345)]); var random = new Random(7); var shorter = 0;
        // From the middle of one street to the middle of the next: through the lane instead of around the block.
        var (from, to) = (ways.At(300, 140, -1), ways.At(310, 320, 1)); var way = Footways.KeepRight(ways.Route(from, to), 0.6); Assert.InRange(Stroll.Length(way), 225, 235); Assert.True(Stroll.Length(old.Route(from, to)) > 500);
        for (var i = 1; i < way.Count; i++) if (Math.Abs(way[i].Z - way[i - 1].Z) > 100) Assert.InRange(way[i].X, 300 + 3.6, 300 + 6);   // on its pavement
        for (var n = 0; n < 800; n++) { var (a, b) = (SomeDoor(old, random), SomeDoor(old, random)); double was = Length(old, a, b), now = Length(ways, a, b); Assert.True(now < was + 0.01); if (now < was - 1) shorter++; }
        Assert.InRange(shorter, 5, 500); static double Length(Footways w, Doorstep a, Doorstep b) { var r = w.Route(a, b); return Stroll.Length(r) + r.Count(p => p.Over is not null) * 12; }
    }

    [Fact]
    public void People_wait_for_the_light_and_reach_the_other_side_before_it_changes()
    {
        var roads = WithLanes(); var ways = new Footways(roads); var random = new Random(9); var crossings = 0;
        for (var n = 0; n < 60; n++)
        {
            var from = ways.At(560 - random.NextDouble() * 60, n % 2 == 0 ? 100 : 130, n % 2 == 0 ? 1 : -1); var to = ways.At(n % 3 == 0 ? 640 : 520, n % 2 == 0 ? 130 : 100, n % 2 == 0 ? -1 : 1);
            var walk = new Stroll(n, Footways.KeepRight(ways.Route(from, to), 0.4), 1.2 + n % 4 * 0.1); var crowd = new Crowd(); var t = random.NextDouble() * 400; var on = false;
            for (var tick = 0; tick < 6000 && !walk.Done; tick++, t += Dt)
            {
                walk.Advance(Dt, Minute(t), null, crowd); var over = roads.FirstOrDefault(r => r.Width >= 10 && r.X0 != r.X1 && walk.X > r.X0 && walk.X < r.X1 && Math.Abs(walk.Z - r.Z0) < r.Width / 2 - 0.1);
                if (over != default) { Assert.Equal(Signals.Light.Red, Signals.At(Minute(t), 580, over.Z0, true)); if (!on) crossings++; } on = over != default;
            }
            Assert.True(walk.Done);
        }
        Assert.True(crossings >= 60);
    }

    [Fact]
    public void People_walk_around_each_other()
    {
        Footstep[] east = [new(0, 0), new(60, 0)], west = [new(60, 0), new(0, 0)]; var random = new Random(3); var worst = 9d;
        for (var round = 0; round < 40; round++)
        {
            // Towards each other, one overtaking another, and someone who simply stands there.
            var walks = new[] { new Stroll(1, east, 1.4), new Stroll(2, west, 1.2 + random.NextDouble() * 0.3), new Stroll(3, west, 1.5) }; walks[2].Skip(4 + random.NextDouble() * 6); var still = new Passer(9, 20 + random.NextDouble() * 20, random.NextDouble() * 0.5 - 0.25, 0, 0); var crowd = new Crowd();
            for (var tick = 0; tick < 2400 && walks.Any(w => !w.Done); tick++)
            {
                crowd.Clear(); crowd.Add(still); foreach (var (w, i) in walks.Select((w, i) => (w, i))) if (!w.Done) crowd.Add(new(i + 1, w.X, w.Z, w.Walking ? Math.Sin(w.Yaw) * w.Speed : 0, w.Walking ? Math.Cos(w.Yaw) * w.Speed : 0));
                foreach (var w in walks) w.Advance(Dt, 0, null, crowd);
                var all = walks.Where(w => !w.Done).Select(w => (w.X, w.Z)).Append((still.X, still.Z)).ToArray(); for (var a = 0; a < all.Length; a++) for (var b = a + 1; b < all.Length; b++) if (all[a].X is > 1 and < 59 && all[b].X is > 1 and < 59) worst = Math.Min(worst, Math.Sqrt(Math.Pow(all[a].X - all[b].X, 2) + Math.Pow(all[a].Item2 - all[b].Item2, 2)));
            }
            Assert.All(walks, w => Assert.True(w.Done));
        }
        Assert.True(worst > 0.38, $"{worst:0.00} m apart");
    }
}
