using Realm.Domain;

namespace Realm.UnitTests;

/// <summary>Fists, tempers, fines, accidents and pets: the rules without a server.</summary>
public sealed class StreetLifeTests
{
    [Fact]
    public void A_fist_reaches_only_what_is_close_and_in_front()
    {
        Assert.True(Fists.Hits(0, 0, 0, 0, 1.2)); Assert.False(Fists.Hits(0, 0, 0, 0, 1.6)); Assert.False(Fists.Hits(0, 0, 0, 0, -0.8)); Assert.False(Fists.Hits(0, 0, 0, 1, 0)); Assert.True(Fists.Hits(0, 0, Math.PI / 2, 1, 0));
        Assert.False(Fists.Clear(0, 0, 0, 1.2, (_, z) => z is < 0.4 or > 0.6)); Assert.True(Fists.Clear(0, 0, 0, 1.2, (_, _) => true));
    }

    [Fact]
    public void People_differ_and_nobody_calls_the_police_for_nothing()
    {
        Assert.Equal(4, Enumerable.Range(0, 150).Select(Temper.Of).Distinct().Count());
        foreach (var n in Enum.GetValues<Nature>())
        {
            double v = 0; Assert.NotEqual(Answer.Call, Temper.Next(Temper.Nudge, n, false)); var called = false; for (var blow = 0; blow < 5; blow++) { v = Temper.Struck(v, blow, blow > 0); called |= v >= Temper.CallsAt(n); } Assert.True(called, n.ToString()); Assert.InRange(v, 95, 100); Assert.NotEqual(Answer.Call, Temper.Next(v, n, true));
        }
        Assert.Equal(Answer.Fight, Temper.Next(Temper.Struck(0, 0, false), Nature.Proud, false)); Assert.Equal(Answer.Flee, Temper.Next(Temper.Struck(0, 0, false), Nature.Timid, false)); Assert.Equal(Answer.Call, Temper.Next(Temper.Struck(0, 0, false), Nature.Dutiful, false)); Assert.Equal(0, Temper.Cooled(20, 1000));
    }

    [Fact]
    public void Fines_grow_with_what_was_done_and_stay_within_the_law()
    {
        var (law, least) = Penalty.For(1, 1, 0, 0); Assert.Equal((Penalty.Disorder, 10_000L), (law, least)); Assert.True(Penalty.For(1, 1, 0, 1).Amount > least); Assert.Equal(Penalty.Assault, Penalty.For(3, 1, 0, 0).Law); Assert.Equal(Penalty.Assault, Penalty.For(1, 1, 1, 0).Law);
        for (var blows = 1; blows < 60; blows += 7) for (var fled = 0; fled < 9; fled += 4) { var (l, a) = Penalty.For(blows, 1 + blows / 3, fled / 4, fled); Assert.InRange(a, l == Penalty.Assault ? 50_000 : 10_000, l == Penalty.Assault ? 500_000 : 80_000); Assert.InRange(Penalty.Seconds(a), Penalty.LeastSeconds, Penalty.MostSeconds); }
    }

    [Fact]
    public void Officers_find_a_way_around_a_wall_and_none_through_it()
    {
        bool Free(double x, double z) => !(z is > 4 and < 6 && x is > -8 and < 8); var way = FootSearch.Find(0, 0, 0, 10, Free)!; Assert.Equal((0d, 10d), way[^1]); var at = (X: 0d, Z: 0d);
        foreach (var p in way) { for (var t = 0d; t <= 1; t += 0.05) Assert.True(Free(at.X + (p.X - at.X) * t, at.Z + (p.Z - at.Z) * t)); at = p; } Assert.Null(FootSearch.Find(0, 0, 0, 30, (x, z) => Math.Abs(x) < 6 && Math.Abs(z) < 6));
    }

    [Fact]
    public void Soft_bumps_leave_no_mark_and_hard_ones_break_more()
    {
        Assert.All(Crash.Hurt(2, 1, 0.9), p => Assert.Equal(0, p)); Assert.Equal(0, Crash.Hurt(3.4, 1, 0.1).Sum()); double before = 0;
        foreach (var speed in new[] { 5.0, 8, 11, 14, 17 }) { var parts = Crash.Hurt(speed, 1, 0.7); Assert.All(parts, p => Assert.InRange(p, 0, 100)); Assert.True(parts.Sum() > before); before = parts.Sum(); Assert.Equal(0, parts[CarDamage.Back]); }
        Assert.InRange(Crash.Hurt(5, 1, 0.7)[CarDamage.Front], 1, 8); var side = Crash.Hurt(9, 0, 0.7); Assert.True(side[CarDamage.Sides] > 5 && side[CarDamage.Engine] == 0); Assert.True(Crash.Hurt(9, -1, 0.7)[CarDamage.Back] > 5);
        var whole = new CarDamage(); Assert.Equal((0, 1d, 1d, 0d, 0L), (whole.Level, whole.Top, whole.Pull, whole.Drift, whole.Cost(60_000))); var wreck = new CarDamage([90, 60, 90, 95, 100, 100]); Assert.Equal(4, wreck.Level); Assert.True(wreck.Top < 0.25 && wreck.Cost(60_000) < 60_000); Assert.InRange(new CarDamage([30, 0, 0, 10, 0, 0]).Level, 2, 2);
        double last = 1; for (var e = 0; e < 84; e += 7) { var d = new CarDamage([0, 0, 0, e, 0, 0]); Assert.True(d.Top <= last); last = d.Top; }
    }

    [Fact]
    public void Blame_follows_who_drove_into_whom()
    {
        Assert.Equal(1, Crash.Blame(0, 1, (0, 8), (0, 0))); Assert.Equal(0, Crash.Blame(0, 1, (0, 0), (0, -8))); Assert.InRange(Crash.Blame(0, 1, (0, 7), (0, -7)), 0.45, 0.55); Assert.InRange(Crash.Blame(0, 1, (0, 9), (0, -5)), 0.6, 0.7); Assert.Equal(1, Crash.Blame(0, 1, (0, 9), (0, 4)));
        // Standing in the lane for no reason is not innocent.
        Assert.Equal(0.5, Crash.Blame(0, 1, (0, 0), (0, -8), 30));
    }

    [Fact]
    public void Damage_slows_a_car_and_a_blow_is_measured_against_the_wall()
    {
        double Reach(CarDamage d) { var c = new DrivenCar(CarModel.Of("sedan")) { TopLeft = d.Top, PullLeft = d.Pull }; for (var i = 0; i < 600; i++) c.Step(0, 1, false, 1000, (x, z, _) => (x, z)); return c.Speed; }
        Assert.True(Reach(new()) > 16); Assert.InRange(Reach(new([0, 0, 0, 60, 0, 0])), 12, 15); Assert.InRange(Reach(new([90, 90, 90, 90, 0, 0])), 1, 4);
        var car = new DrivenCar(CarModel.Of("sedan")) { Speed = 12 }; var most = 0d; for (var i = 0; i < 40; i++) { car.Step(0, 0, false, 1000, (x, z, r) => (x, Math.Min(z, 8 - r))); most = Math.Max(most, car.Blow.Speed); } Assert.InRange(most, 10, 12); Assert.Equal(0, car.Speed); Assert.True(car.Blow.Speed < 0.1);
    }

    [Fact]
    public void Ten_breeds_and_a_neglected_pet_is_sad_but_lives()
    {
        Assert.Equal(10, Breed.All.Select(b => b.Code).Distinct().Count()); Assert.Equal(["bird", "cat", "dog", "rabbit"], Breed.All.Select(b => b.Kind).Distinct().Order()); Assert.All(Breed.All, b => Assert.True(b.Pace > WorldPaceOfAJog && b.Price is > 5_000 and < 60_000));
        var alone = PetNeeds.Fresh.After(24 * 30); Assert.All(new[] { alone.Food, alone.Water, alone.Clean, alone.Mood }, v => Assert.Equal(PetNeeds.Floor, v)); Assert.Equal("đói", alone.State); Assert.True(alone.Bond >= 10);
        var n = alone; foreach (var care in new[] { "feed", "feed", "water", "water", "wash", "stroke", "play" }) { Assert.Null(n.Refuses(care)); n = n.Cared(care, 1, true); Assert.All(n.Values, v => Assert.InRange(v, 0, 100)); } Assert.True(n.Mood > 40 && n.Food > 60 && n.Bond > alone.Bond); Assert.NotNull(PetNeeds.Fresh.Cared("feed", 1, true).Refuses("feed")); Assert.Equal(PetNeeds.Fresh.Bond, PetNeeds.Fresh.Cared("stroke", 1, false).Bond);
    }
    private const double WorldPaceOfAJog = 3.4;
}

/// <summary>Police cars and drivers who look elsewhere among the city's traffic.</summary>
public sealed class PatrolTests : CityTraffic
{
    [Fact]
    public void A_police_car_finds_its_way_touches_nobody_and_goes_home()
    {
        var t = new Traffic(City(), 150, 5); t.AddPatrols(2); var car = t.Vehicles[^1]; Assert.True(car is { Patrol: true, Off: true }); var from = t.Nearest(26, 100); double time = 0; void Run(double seconds) { for (var end = time + seconds; time < end && !car.There; time += Dt) { t.Step(Dt, Minute(time), []); foreach (var o in t.Vehicles) if (o != car && !o.Off) Assert.False(Touch(car, o), $"{time:0} s"); } }
        for (var k = 0; k < 400 && car.Off; k++) { if (t.SendOut(car, from.Lane, from.S)) break; t.Step(Dt, Minute(time += Dt), []); } Assert.False(car.Off); car.Siren = true;
        foreach (var (x, z) in new[] { (900d, 350d), (300d, 620d) }) { var to = t.Nearest(x, z); t.Lead(car, to.Lane, to.S); var before = time; double lx = car.X, lz = car.Z; Run(300); Assert.True(car.There, $"{x},{z} not reached: {car.X:0},{car.Z:0}"); Assert.True(Math.Abs(car.X - x) + Math.Abs(car.Z - z) < 40); Assert.True(time - before > (Math.Abs(lx - x) + Math.Abs(lz - z)) / 22, "faster than a car can drive"); t.Lead(car, from.Lane, from.S); Run(1); }
        t.TakeOff(car); Assert.True(car.Off); for (var k = 0; k < 2000; k++) t.Step(Dt, Minute(time += Dt), []);
    }

    [Fact]
    public void Careless_drivers_run_into_a_car_that_stands_in_the_lane_and_careful_ones_never()
    {
        foreach (var careless in new[] { 0d, 1 })
        {
            var t = new Traffic(City(), 60, 9) { Careless = careless }; var lane = t.Lanes.Where(l => l.Vehicles.Count > 0 && l.Length > 200).First(l => l.Vehicles[0].S < l.Length * 0.7); var (x, z) = lane.At(lane.Length * 0.85); var yaw = Math.Atan2(lane.End.X - lane.Start.X, lane.End.Z - lane.Start.Z); t.Others = [new(1000, Traffic.Kinds[0], x, z, yaw, 0, true)]; var bumps = 0;
            for (double s = 0; s < 90; s += Dt) { t.Step(Dt, Minute(s), []); bumps += t.Bumps.Count; Assert.All(t.Bumps, b => Assert.InRange(b.Speed, 0.5, 14)); } if (careless == 0) Assert.Equal(0, bumps); else Assert.InRange(bumps, 1, 12);
        }
    }
}
