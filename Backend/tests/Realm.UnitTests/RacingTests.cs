using System.Text.Json;
using Realm.Domain.Racing;

namespace Realm.UnitTests;

public sealed class RacingTests
{
    private static RaceBody On(string track, string car, double along = 40, double off = 0) { var b = new RaceBody(RaceCar.Of(car)!); b.Place(RaceTrack.Of(track)!, along, off, true); return b; }
    private static void Run(RaceBody b, RaceInput i, double seconds, string track, double wet = 1) { for (var t = 0d; t < seconds; t += RaceBody.Dt) b.Step(i, RaceTrack.Of(track)!, wet); }
    private static readonly RaceInput Full = new(0, 1, 0, 0), Stop = new(0, 0, 1, 0);

    [Fact]
    public void Tracks_are_whole_and_their_stretches_keep_apart()
    {
        Assert.Equal(5, RaceTrack.All.Length); foreach (var t in RaceTrack.All)
        {
            for (var i = 1; i < t.Count; i++) Assert.InRange(Math.Sqrt(Math.Pow(t.X[i] - t.X[i - 1], 2) + Math.Pow(t.Z[i] - t.Z[i - 1], 2)), t.Step * 0.9, t.Step * 1.05);
            for (var i = 0; i < t.Count; i += 3) for (var j = 0; j < t.Count; j += 3) { var gap = Math.Abs(i - j); if (!t.Open) gap = Math.Min(gap, t.Count - gap); if (gap * t.Step > 60) Assert.True(Math.Pow(t.X[i] - t.X[j], 2) + Math.Pow(t.Z[i] - t.Z[j], 2) > Math.Pow(t.WallL[0] * 2 + 2, 2), t.Code); }
            for (var k = 0; k < t.Most; k++) { var (along, off) = t.Grid(k); Assert.True(Math.Abs(off) < t.Half); for (var j = 0; j < k; j++) { var (a, o) = t.Grid(j); Assert.True(Math.Abs(a - along) > 5 || Math.Abs(o - off) > 2.2); } }
        }
    }
    [Theory] [InlineData("kite", 4, 6, 45)] [InlineData("apex0", 1.5, 2.6, 35)] [InlineData("gt9", 2, 3.6, 32)] [InlineData("dune", 3, 5, 45)] [InlineData("saobang", 2, 4, 40)] [InlineData("bubble", 4.5, 7.5, 45)]
    public void Every_car_gains_speed_and_stops_in_its_own_way(string car, double from, double to, double metres)
    {
        var b = On("strip", car, 5); var t = 0d; var gears = new HashSet<int>(); while (b.Speed < 27.78) { var was = b.Speed; b.Step(Full, RaceTrack.Of("strip")!, 1); Assert.True(b.Speed - was < 0.25); gears.Add(b.Gear); t += RaceBody.Dt; Assert.True(t < 10); } Assert.InRange(t, from, to); Assert.True(gears.Count > 1 || car is "apex0" or "saobang");
        var x = b.X; while (b.Speed > 0.2) b.Step(Stop, RaceTrack.Of("strip")!, 1); Assert.InRange(Math.Abs(b.X - x), 15, metres); Assert.True(b.Ax < 0.5);
    }
    [Fact]
    public void Rain_and_earth_hold_less()
    {
        double Way(double wet, string track, string car) { var b = On(track, car, 60); var t = RaceTrack.Of(track)!; b.Vx = t.Tx[b.Near] * 20; b.Vz = t.Tz[b.Near] * 20; double x = b.X, z = b.Z; while (b.Speed > 0.3) b.Step(Stop, t, wet); return Math.Sqrt(Math.Pow(b.X - x, 2) + Math.Pow(b.Z - z, 2)); }
        Assert.True(Way(0.75, "strip", "kite") > Way(1, "strip", "kite") * 1.15); Assert.True(Way(1, "dune", "kite") > Way(1, "strip", "kite") * 1.3); Assert.True(Way(1, "dune", "dune") < Way(1, "dune", "kite"));
    }
    [Fact]
    public void The_handbrake_lets_the_tail_come_round_and_the_driver_can_catch_it()
    {
        var worst = new List<(string, double)>(); var t = RaceTrack.Of("strip")!; foreach (var car in RaceCar.All)
        {
            var b = On("strip", car.Code, 250, -6); b.Vx = -19; for (var k = 0; k < 56; k++) b.Step(new(1, 0, 0, RaceInput.Hand), t, 1); Assert.True(b.Drift < -0.22, $"{car.Code} {b.Drift}"); Assert.True(b.Slip[2] > 0.5);
            for (var k = 0; k < 80; k++) b.Step(new(k < 40 ? -0.6 : 0, 0.2, 0, 0), t, 1); worst.Add((car.Code, b.Drift));
        }
        Assert.True(worst.All(w => Math.Abs(w.Item2) < 0.12), string.Join(", ", worst));
    }
    [Fact]
    public void Built_in_parts_really_change_the_car()
    {
        var car = RaceCar.Of("vela")!; double To(RaceCar c, double v) { var b = new RaceBody(c); b.Place(RaceTrack.Of("strip")!, 5, 0, true); var t = 0d; while (b.Speed < v && t < 20) { b.Step(Full, RaceTrack.Of("strip")!, 1); t += RaceBody.Dt; } return t; }
        double Halt(RaceCar c) { var b = new RaceBody(c); b.Place(RaceTrack.Of("strip")!, 100, 0, true); b.Vx = -40; var x = b.X; while (b.Speed > 0.3) b.Step(Stop, RaceTrack.Of("strip")!, 1); return Math.Abs(b.X - x); }
        Assert.True(To(car.With(new(Engine: 3)), 50) < To(car, 50) - 0.2, $"{To(car.With(new(Engine: 3)), 50)} {To(car, 50)}"); Assert.True(To(car.With(new(Gearbox: 3)), 50) < To(car, 50)); Assert.True(Halt(car.With(new(Tyres: 3, Brakes: 3))) < Halt(car) - 1); Assert.True(RaceCar.Of("kite")!.With(new(Wing: 3)).Top < RaceCar.Of("kite")!.Top); Assert.True(car.With(new(Nitro: 2)).Nitro > 3);
    }
    [Fact]
    public void Every_racing_car_is_free_to_repair_and_open_at_level_one()
    {
        Assert.All(RaceCar.All, c =>
        {
            Assert.Equal(1, c.Level);
            Assert.Equal(0, c.Repair([0, 0, 0, 0]));
            Assert.Equal(0, c.Repair([0.5, 0.4, 0.3, 0.2]));
            Assert.Equal(0, c.Repair([1, 1, 1, 1]));
        });
    }
    [Theory] [InlineData(18, 0.0)] [InlineData(45, 0.4)] [InlineData(70, 0.9)] [InlineData(70, 1.57)]
    public void Nobody_gets_through_a_barrier(double speed, double angle)
    {
        foreach (var code in new[] { "ring", "street", "strip", "arena", "dune" }) { var t = RaceTrack.Of(code)!; var b = On(code, "apex0", 100); b.Yaw += angle; b.Vx = Math.Sin(b.Yaw) * speed; b.Vz = Math.Cos(b.Yaw) * speed; for (var k = 0; k < 800; k++) { var was = b.Speed; b.Step(Full, t, 1); var near = b.Near; t.Locate(b.X, b.Z, ref near, out _, out var off); Assert.True(Math.Abs(off) < t.WallL[0] + 0.1, $"{code} {off}"); Assert.True(b.Speed < was + 2, $"{code} {was} {b.Speed}"); Assert.True(b.Y < 9, $"{b.Y}"); } }
    }
    private static double Energy(RaceBody b) => b.Car.Mass * b.Speed * b.Speed / 2 + b.Car.Inertia * b.Spin * b.Spin / 2;
    [Theory] [InlineData(0, 3.6, Math.PI, 20)] [InlineData(0, 3.6, 0, 0)] [InlineData(1.4, 3.3, 0.5, 8)] [InlineData(1.9, 0.5, -0.3, 22)] [InlineData(0.8, 2.5, Math.PI / 2, 12)]
    public void Cars_that_touch_push_each_other_and_nobody_gains(double beside, double ahead, double turned, double speed)
    {
        var a = On("arena", "kite"); var b = On("arena", "bao68"); (a.X, a.Z, a.Yaw, a.Vx, a.Vz) = (0, 0, 0, 0, 25); (b.X, b.Z, b.Yaw) = (beside, ahead, turned); b.Vx = Math.Sin(turned) * speed; b.Vz = Math.Cos(turned) * speed;
        double energy = Energy(a) + Energy(b), px = a.Car.Mass * a.Vx + b.Car.Mass * b.Vx, pz = a.Car.Mass * a.Vz + b.Car.Mass * b.Vz; Assert.True(RaceBody.Clash(a, b)); Assert.True(Energy(a) + Energy(b) <= energy + 1); Assert.Equal(px, a.Car.Mass * a.Vx + b.Car.Mass * b.Vx, 3); Assert.Equal(pz, a.Car.Mass * a.Vz + b.Car.Mass * b.Vz, 3);
        for (var k = 0; k < 6; k++) RaceBody.Clash(a, b); Assert.False(Math.Abs(a.X - b.X) < 1 && Math.Abs(a.Z - b.Z) < 2); if (speed == 20) Assert.True(a.Damage[0] > 0 && b.Damage[0] > 0);
    }
    [Fact]
    public void Ramming_from_behind_does_not_make_anybody_faster_than_the_engine()
    {
        var race = new Race(RaceTrack.Of("strip")!, 1, "free"); var a = race.Add("a", RaceCar.Of("kite")!, Guid.NewGuid()); var b = race.Add("b", RaceCar.Of("kite")!, Guid.NewGuid()); b.Body.Place(race.Track, 12, a.Body.Off); race.Begin(); while (!race.Goes) race.Step(0.05); double top = 0; for (var k = 0; k < 160; k++) { race.Drive(a, Full); race.Drive(b, Full); race.Step(0.05); top = Math.Max(top, b.Body.Speed); }
        var alone = On("strip", "kite", 12, a.Body.Off); Run(alone, Full, 8, "strip"); Assert.True(top < alone.Speed + 1.5, $"{top} {alone.Speed}");
    }
    [Fact]
    public void A_pile_of_eight_cars_comes_apart_and_rests()
    {
        var race = new Race(RaceTrack.Of("arena")!, 1, "free"); for (var i = 0; i < 8; i++) { var r = race.Add($"{i}", RaceCar.All[i % RaceCar.All.Length], Guid.NewGuid()); r.Body.Place(race.Track, 60 + i % 4 * 1.4, i / 4 * 1.2 - 0.6); r.Body.Vx = i * 3 - 10; r.Body.Vz = 8 - i * 2; } race.Begin(); while (!race.Goes) race.Step(0.05);
        for (var k = 0; k < 200; k++) { foreach (var r in race.Cars) race.Drive(r, new(0, 0, 0, RaceInput.Hand)); race.Step(0.05); } for (var i = 0; i < 8; i++) { Assert.True(race.Cars[i].Body.Speed < 0.5, $"{i} {race.Cars[i].Body.Speed} {race.Cars[i].Body.Gear}"); Assert.True(Math.Abs(race.Cars[i].Body.Off) < 11.1); for (var j = i + 1; j < 8; j++) Assert.True(Deep(race.Cars[i].Body, race.Cars[j].Body) < 0.12, $"{i} {j} {Deep(race.Cars[i].Body, race.Cars[j].Body)}"); }
        static double Deep(RaceBody p, RaceBody q) { double x = p.X, z = p.Z, u = q.X, v = q.Z; RaceBody.Clash(p, q); var d = Math.Sqrt(Math.Pow(p.X - x, 2) + Math.Pow(p.Z - z, 2)) + Math.Sqrt(Math.Pow(q.X - u, 2) + Math.Pow(q.Z - v, 2)); (p.X, p.Z, q.X, q.Z) = (x, z, u, v); return d; }
    }
    [Theory] [InlineData("ring")] [InlineData("street")] [InlineData("arena")] [InlineData("dune")] [InlineData("strip")]
    public void The_computers_drivers_come_home_and_the_better_ones_first(string code)
    {
        var t = RaceTrack.Of(code)!; var race = new Race(t, 1, "race"); for (var i = 0; i < t.Most; i++) race.Add($"{i}", RaceCar.All[i % RaceCar.All.Length], null, 1 + i % 3, i * 5 + 3); race.Begin(); while (race.Phase != RacePhase.Over && race.Clock < 400) race.Step(0.05); Assert.Equal(RacePhase.Over, race.Phase); Assert.True(race.Cars.Count(c => c.Finished is not null) >= t.Most - 2); Assert.Equal(Enumerable.Range(1, t.Most), race.Cars.Select(c => c.Place).Order());
        double Lap(int level) { var r = new Race(t, 1, "race"); r.Add("x", RaceCar.Of("vela")!, null, level, 9); r.Begin(); while (r.Phase != RacePhase.Over) r.Step(0.05); return r.Cars[0].BestLap!.Value; } Assert.True(Lap(0) > Lap(2)); if (code != "dune") Assert.True(Lap(0) > Lap(3));
    }
    [Fact]
    public void Laps_count_only_when_they_are_driven()
    {
        var race = new Race(RaceTrack.Of("arena")!, 2, "time"); var r = race.Add("a", RaceCar.Of("kite")!, Guid.NewGuid()); race.Drive(r, Full); Assert.Equal(0, r.Body.Speed); race.Begin(); race.Drive(r, Full); Assert.Equal(0, r.Body.Speed); while (!race.Goes) race.Step(0.05);
        for (var k = 0; k < 200; k++) { race.Drive(r, new(0, 0, 1, 0)); race.Step(0.05); } Assert.Equal(0, r.Lap); Assert.True(r.Way < 0); Assert.True(r.Wrong); Assert.True(race.Back(r)); Assert.False(race.Back(r)); Assert.False(r.Wrong);
        r.Body.X += 60; race.Drive(r, default); Assert.Equal(0, r.Lap); Assert.Null(r.Finished);
        Assert.Equal(0, Race.Prize(race.Track, "time", 2, 1, 1, 3, 0)); Assert.Equal(0, Race.Prize(race.Track, "race", 2, 1, 1, 3, 0)); var ring = RaceTrack.Of("ring")!; Assert.True(Race.Prize(ring, "race", 2, 8, 1, 3, 0) > Race.Prize(ring, "race", 2, 8, 2, 3, 0)); Assert.True(Race.Prize(ring, "race", 2, 8, 1, 3, 0) < 9_000);
    }
    /// <summary>The browser drives by the same rules: racing.json holds what this side computes, racing.test.ts repeats it.</summary>
    [Fact]
    public void The_browser_drives_the_same_way()
    {
        var path = Path.Combine(AppContext.BaseDirectory, "../../../../../../WebClient/tests/racing.json"); var runs = new List<object>(); var random = new Random(7);
        for (var n = 0; n < 16; n++)
        {
            var t = RaceTrack.All[n % 5]; var car = RaceCar.All[n % 8].With(n % 3 == 0 ? new(1, 2, 3, 1, 2, 1, 2) : new()); var b = new RaceBody(car); b.Place(t, 30 + n * 17, n % 3 - 1, true); var wet = n % 4 == 3 ? 0.75 : 1; var inputs = new List<double[]>(); var states = new List<double[]>(); RaceInput i = default;
            for (var k = 0; k < 160; k++) { if (k % 12 == 0) i = new(Math.Round(random.NextDouble() * 2 - 1, 2), random.Next(4) > 0 ? 1 : 0, random.Next(5) == 0 ? 1 : 0, (random.Next(7) == 0 ? 1 : 0) + (random.Next(4) == 0 ? 2 : 0) + (n % 5 == 4 ? 16 + (random.Next(2) == 0 ? 4 : 0) : 0)); inputs.Add([i.Steer, i.Gas, i.Brake, i.Flags]); for (var s = 0; s < RaceBody.Steps; s++) { b.Step(s == 0 ? i : i with { Flags = i.Flags & ~12 }, t, wet); Array.Clear(b.Damage); } if (k % 16 == 15) states.Add([.. new[] { b.X, b.Z, b.Yaw, b.Vx, b.Vz, b.Spin, b.Steer, b.Y, b.Vy, b.Ax, b.Ay, b.Rpm, b.Shift, b.Boost, b.Gear }.Select(v => Math.Round(v, 6))]); }
            runs.Add(new { track = n % 5, car = car.View(), along = 30 + n * 17, off = n % 3 - 1, wet, inputs, states });
        }
        var (p, q) = (On("arena", "kite"), On("arena", "bao68")); (p.X, p.Z, p.Yaw, p.Vx, p.Vz, p.Spin) = (0, 0, 0.1, 2, 25, 0.3); (q.X, q.Z, q.Yaw, q.Vz) = (1.2, 3.3, 0.4, 9); RaceBody.Clash(p, q);
        var text = JsonSerializer.Serialize(new { tracks = RaceTrack.All.Select(t => t.View()), runs, clash = new[] { p, q }.Select(b => new[] { b.X, b.Z, b.Vx, b.Vz, b.Spin }.Select(v => Math.Round(v, 6))) }, JsonSerializerOptions.Web); if (Environment.GetEnvironmentVariable("WRITE_RACING") == "1") File.WriteAllText(path, text);
        using var expectedDoc = JsonDocument.Parse(File.ReadAllText(path));
        using var actualDoc = JsonDocument.Parse(text);
        AssertJsonClose(expectedDoc.RootElement, actualDoc.RootElement, "$");

        static void AssertJsonClose(JsonElement a, JsonElement b, string where)
        {
            Assert.Equal(a.ValueKind, b.ValueKind);
            switch (a.ValueKind)
            {
                case JsonValueKind.Number:
                    var da = a.GetDouble(); var db = b.GetDouble();
                    // Match racing.test.ts cross-platform libm tolerances (RPM index 11 allows 0.05 RPM; resting/other states 2e-3).
                    var tol = where.Contains(".states[") ? (where.EndsWith("[11]") ? 0.05 : 2e-3) : 1e-9 * Math.Max(1.0, Math.Abs(da));
                    Assert.True(Math.Abs(da - db) <= tol, $"{where}: expected {da} vs actual {db} (tol {tol})");
                    break;
                case JsonValueKind.String:
                    Assert.Equal(a.GetString(), b.GetString());
                    break;
                case JsonValueKind.Array:
                    Assert.Equal(a.GetArrayLength(), b.GetArrayLength());
                    for (var idx = 0; idx < a.GetArrayLength(); idx++) AssertJsonClose(a[idx], b[idx], $"{where}[{idx}]");
                    break;
                case JsonValueKind.Object:
                    var pa = a.EnumerateObject().ToDictionary(x => x.Name, x => x.Value);
                    var pb = b.EnumerateObject().ToDictionary(x => x.Name, x => x.Value);
                    Assert.Equal(pa.Count, pb.Count);
                    foreach (var (k, va) in pa) { Assert.True(pb.TryGetValue(k, out var vb), $"{where}.{k} missing"); AssertJsonClose(va, vb, $"{where}.{k}"); }
                    break;
            }
        }
    }
}
