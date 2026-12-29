using Realm.Domain;
using Realm.Domain.Billiards;
using Xunit;

namespace Realm.UnitTests;

public sealed class BilliardsTests
{
    [Fact]
    public void Rack_has_16_non_overlapping_balls_inside_table()
    {
        var balls = PoolTable.Rack(new Random(42));
        Assert.Equal(16, balls.Length);
        Assert.Equal(8, balls[8].Id);
        for (var i = 0; i < balls.Length; i++)
        {
            Assert.InRange(balls[i].X, -PoolTable.HalfW + PoolTable.BallR, PoolTable.HalfW - PoolTable.BallR);
            Assert.InRange(balls[i].Z, -PoolTable.HalfH + PoolTable.BallR, PoolTable.HalfH - PoolTable.BallR);
            for (var j = i + 1; j < balls.Length; j++)
            {
                var d = Math.Sqrt(Math.Pow(balls[i].X - balls[j].X, 2) + Math.Pow(balls[i].Z - balls[j].Z, 2));
                Assert.True(d >= PoolTable.BallR * 2 - 1e-4, $"Balls {i} and {j} overlap: {d}");
            }
        }
    }

    [Fact]
    public void Hard_break_stays_finite_stops_cleanly_and_records_frames()
    {
        var match = new PoolMatch(new Random(7));
        var rep = match.Shoot(0, 0.01, 1.0, 0, 0.3);
        Assert.NotNull(rep);
        Assert.True(rep!.Frames.Count >= 5);
        Assert.True(rep.FirstHit > 0);
        foreach (var b in match.Balls)
        {
            Assert.True(double.IsFinite(b.X) && double.IsFinite(b.Z));
            Assert.Equal(0, b.Vx);
            Assert.Equal(0, b.Vz);
        }
    }

    [Fact]
    public void Early_eight_ball_loses_and_legal_eight_ball_wins()
    {
        var m = new PoolMatch(new Random(1));
        m.Shoot(0, 0, 0.9);
        // Set up an early 8-ball straight into the top-right corner pocket by player whose turn it is.
        var s = m.Turn;
        foreach (var b in m.Balls) { b.Sunk = true; b.Vx = b.Vz = 0; }
        m.Balls[0].Sunk = false; m.Balls[0].X = 0.85; m.Balls[0].Z = -0.35;
        m.Balls[1].Sunk = false; m.Balls[1].X = -0.8; m.Balls[1].Z = 0.3;
        m.Balls[8].Sunk = false; m.Balls[8].X = 1.08; m.Balls[8].Z = -0.49;
        var ang = Math.Atan2(m.Balls[8].Z - m.Balls[0].Z, m.Balls[8].X - m.Balls[0].X);
        var early = m.Shoot(s, ang, 0.65);
        Assert.NotNull(early);
        Assert.True(m.Over);
        Assert.Equal(1 - s, m.Winner);

        // Now test legal 8-ball win after clearing own group.
        var m2 = new PoolMatch(new Random(2));
        // Clear solids 1..7 and leave one stripe so pocketing ball 1 assigns solids then wins 8 next shot.
        foreach (var b in m2.Balls) { b.Sunk = true; b.Vx = b.Vz = 0; }
        m2.Balls[0].Sunk = false; m2.Balls[0].X = 0.85; m2.Balls[0].Z = -0.35;
        m2.Balls[1].Sunk = false; m2.Balls[1].X = 1.08; m2.Balls[1].Z = -0.49;
        m2.Balls[9].Sunk = false; m2.Balls[9].X = -0.8; m2.Balls[9].Z = 0.3;
        m2.Balls[8].Sunk = false; m2.Balls[8].X = -0.3; m2.Balls[8].Z = -0.3;
        // First shot as break clears ball 1 cleanly; assign via second shot scenario.
        var b1 = m2.Shoot(0, Math.Atan2(m2.Balls[1].Z - m2.Balls[0].Z, m2.Balls[1].X - m2.Balls[0].X), 0.55);
        Assert.NotNull(b1);
        Assert.False(m2.Over);

        // Assign solids to side 0 cleanly by sinking solid 2 on non-break shot.
        var m3 = new PoolMatch(new Random(3));
        m3.Shoot(0, 0, 0.7);
        var p = m3.Turn;
        foreach (var b in m3.Balls) { b.Sunk = true; b.Vx = b.Vz = 0; }
        m3.Balls[0].Sunk = false; m3.Balls[0].X = 0.85; m3.Balls[0].Z = -0.35;
        m3.Balls[2].Sunk = false; m3.Balls[2].X = 1.08; m3.Balls[2].Z = -0.49;
        m3.Balls[10].Sunk = false; m3.Balls[10].X = -0.8; m3.Balls[10].Z = 0.3;
        m3.Balls[8].Sunk = false; m3.Balls[8].X = -0.9; m3.Balls[8].Z = -0.3;
        var assign = m3.Shoot(p, Math.Atan2(m3.Balls[2].Z - m3.Balls[0].Z, m3.Balls[2].X - m3.Balls[0].X), 0.6);
        Assert.NotNull(assign);
        Assert.Equal("solid", m3.Groups[p]);
        Assert.Equal(0, m3.Remaining(p));
        Assert.True(assign!.KeptTurn);

        // Line up cue ball straight behind 8-ball toward top-left pocket.
        m3.Balls[0].X = -0.85; m3.Balls[0].Z = -0.35;
        m3.Balls[8].X = -1.08; m3.Balls[8].Z = -0.49;
        var win = m3.Shoot(p, Math.Atan2(m3.Balls[8].Z - m3.Balls[0].Z, m3.Balls[8].X - m3.Balls[0].X), 0.6);
        Assert.NotNull(win);
        Assert.True(m3.Over);
        Assert.Equal(p, m3.Winner);
    }

    [Fact]
    public void Security_rejects_nan_out_of_turn_and_illegal_cue_placement()
    {
        var m = new PoolMatch(new Random(9));
        Assert.Null(m.Shoot(1, 0, 0.5)); // Out of turn
        Assert.Null(m.Shoot(0, double.NaN, 0.5));
        Assert.Null(m.Shoot(0, double.PositiveInfinity, 0.5));
        Assert.Null(m.Shoot(0, 0, double.NaN));

        // Force foul so ball-in-hand activates, then verify bad placements are rejected.
        var rep = m.Shoot(0, Math.PI, 0.25); // Misses all balls -> foul!
        Assert.NotNull(rep);
        Assert.True(rep!.Foul);
        Assert.True(m.BallInHand);
        Assert.False(m.PlaceCue(0, 0, 0)); // Wrong side
        Assert.False(m.PlaceCue(1, double.NaN, 0));
        Assert.False(m.PlaceCue(1, 99, 99)); // Outside table
        Assert.False(m.PlaceCue(1, m.Balls[1].X, m.Balls[1].Z)); // Overlapping ball 1
    }

    [Fact]
    public void Bots_finish_full_matches_and_stronger_bot_wins_more_often()
    {
        var rng = new Random(123);
        int hardWins = 0, matches = 10;
        for (var i = 0; i < matches; i++)
        {
            var m = new PoolMatch(rng, i % 2);
            var levels = new[] { 0, 2 };
            for (var turn = 0; turn < 120 && !m.Over; turn++)
            {
                var s = m.Turn;
                var plan = PoolBot.Choose(m, s, levels[s], rng);
                if (m.BallInHand && plan.PlaceX is { } px && plan.PlaceZ is { } pz) m.PlaceCue(s, px, pz);
                var rep = m.Shoot(s, plan.Angle, plan.Power, plan.SpinX, plan.SpinY);
                Assert.NotNull(rep);
            }
            Assert.True(m.Over, "Bot vs Bot match did not finish within 120 shots.");
            if (m.Winner == 1) hardWins++;
        }
        Assert.True(hardWins >= 5, $"Expected hard bot to win at least 5/10, won {hardWins}.");
    }

    [Fact]
    public void Pooltable_furniture_size_is_registered_in_home_plan()
    {
        Assert.True(HomePlan.Sizes.TryGetValue("pooltable", out var sz));
        Assert.Equal((2.6, 1.45), sz);
    }
}
