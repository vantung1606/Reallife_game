using Realm.Domain.Badminton;
using Xunit;

namespace Realm.UnitTests;

public class BadmintonTests
{
    [Fact]
    public void Security_invalid_inputs_and_out_of_range_values_are_contained()
    {
        var m = new Match(new(0), new(1), new(11, 1), new Random(1));
        while (m.Phase != Phase.Serve) m.Step(0.05);

        // Invalid sides must be silently ignored (never throw or corrupt state).
        m.Swing(-1, Stroke.Clear, 0, 0);
        m.Swing(2, Stroke.Smash, 0, 0);
        m.Swing(99, Stroke.Drop, 0, 0);
        Assert.Equal(Phase.Serve, m.Phase);

        // NaN, Infinity, and extreme aim values must clamp safely to valid flights inside finite coordinates.
        m.Swing(m.Score.Server, Stroke.Clear, double.NaN, double.PositiveInfinity);
        Assert.Equal(Phase.Rally, m.Phase);
        Assert.NotNull(m.Flight);
        Assert.True(double.IsFinite(m.Flight!.Lands.X) && double.IsFinite(m.Flight.Lands.Z));
        Assert.True(double.IsFinite(m.Flight.Speed.X) && double.IsFinite(m.Flight.Speed.Y) && double.IsFinite(m.Flight.Speed.Z));

        // Cannot pause mid-rally; pause only allowed between points/serve.
        Assert.False(m.Pause(true));
        Assert.Equal(Phase.Rally, m.Phase);
    }

    [Fact]
    public void Security_swing_spam_is_rate_limited_per_tick()
    {
        var m = new Match(new(0), new(1), new(11, 1), new Random(2));
        while (m.Phase != Phase.Serve) m.Step(0.05);
        m.Swing(m.Score.Server, Stroke.Clear, 0, 0);
        m.News.Clear();

        var receiver = 1 - m.Score.Server;
        for (var i = 0; i < 50; i++) m.Swing(receiver, (Stroke)(i % 3), 0, 0);

        Assert.Equal(1, m.News.Count(e => e.What == "swing"));
    }

    [Fact]
    public void Security_player_cannot_hit_shuttle_on_opponent_side_or_far_away()
    {
        var m = new Match(new(0), new(1), new(11, 1), new Random(3));
        m.Score.Server = 0;
        while (m.Phase != Phase.Serve) m.Step(0.05);
        m.Place(0, 0, -4);
        m.Place(1, 0, 7.5);
        m.Swing(0, Stroke.Drop, 0, 0);
        m.News.Clear();

        // Side 1 stands far back (7.5m) while drop lands near net (~2.65m): swinging must not teleport-hit the shuttle.
        for (var i = 0; i < 60 && m.Phase == Phase.Rally; i++)
        {
            m.Swing(1, Stroke.Clear, 0, 0);
            m.Step(0.05);
        }
        Assert.Equal(0, m.Players[1].Hits);
        Assert.Equal(1, m.Score.Points[0]);
    }

    [Fact]
    public void Online_pvp_with_150ms_latency_completes_rallies_smoothly()
    {
        var m = new Match(new(0), new(1), new(11, 1), new Random(7));
        var queue = new List<(double At, int Side, Stroke Stroke, double X, double Z)>();
        var t = 0.0;
        var hits = 0;
        const double lag = 0.15;

        for (var step = 0; step < 20 * 120 && m.Phase != Phase.Over; step++, t += 0.05)
        {
            // Deliver delayed player commands.
            for (var i = queue.Count - 1; i >= 0; i--)
            {
                if (queue[i].At > t) continue;
                var cmd = queue[i];
                queue.RemoveAt(i);
                m.Swing(cmd.Side, cmd.Stroke, cmd.X, cmd.Z);
            }

            if (m.Phase == Phase.Serve && !queue.Any(q => q.Side == m.Score.Server))
            {
                var s = m.Score.Server;
                m.Place(s, m.Stand(s).X, m.Stand(s).Z);
                queue.Add((t + lag, s, Stroke.Clear, 0, 0));
            }
            else if (m.Phase == Phase.Rally && m.Flight is { } f)
            {
                var side = 1 - m.Last;
                var landZ = Math.Clamp(f.Lands.Z, m.Ground(side).Z0, m.Ground(side).Z1);
                // Simulate 2D play: auto-aligned X, player stands at landing Z.
                m.Place(side, Math.Clamp(f.At(m.Flown).X, -Court.Single, Court.Single), landZ);
                var dist = Math.Abs(m.Shuttle.Z - landZ);
                if (dist <= Match.Reach * 0.9 && m.Shuttle.Y <= Match.Highest && m.Shuttle.Z * Court.Way(side) < 0 && !queue.Any(q => q.Side == side))
                {
                    queue.Add((t + lag, side, step % 3 == 0 ? Stroke.Drop : Stroke.Clear, 0, 0));
                }
            }

            m.Step(0.05);
            hits += m.News.Count(e => e.What == "hit");
            m.News.Clear();
            // Simulate player scoring to end cleanly after testing sustained rallies.
            if (hits >= 16) m.GiveUp(0);
        }

        Assert.True(hits >= 16, $"Expected sustained PvP rally with 150ms latency, got {hits} hits");
        Assert.Equal(Phase.Over, m.Phase);
    }

    [Fact]
    public void Pause_and_resume_preserve_phase_and_score()
    {
        var m = new Match(new(0), new(1), new(11, 1), new Random(11));
        while (m.Phase != Phase.Serve) m.Step(0.05);
        Assert.True(m.Pause(true));
        Assert.Equal(Phase.Paused, m.Phase);
        // Double pause rejected.
        Assert.False(m.Pause(true));
        Assert.True(m.Pause(false));
        Assert.Equal(Phase.Serve, m.Phase);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(1)]
    [InlineData(2)]
    public void Bot_returns_serves_reliably_in_2d_side_view(int level)
    {
        var m = new Match(new(0, level), new(1), new(11, 1), new Random(20 + level));
        var returns = 0;
        for (var serve = 0; serve < 8; serve++)
        {
            m.Score.Server = 1;
            while (m.Phase != Phase.Serve) m.Step(0.05);
            m.Place(1, m.Stand(1).X, m.Stand(1).Z);
            m.Swing(1, serve % 2 == 0 ? Stroke.Clear : Stroke.Drop, 0, 0);
            m.News.Clear();
            var botHit = false;
            for (var i = 0; i < 200 && m.Phase == Phase.Rally; i++)
            {
                m.Step(0.05);
                if (m.News.Any(e => e.What == "hit" && e.Side == 0)) { botHit = true; break; }
                m.News.Clear();
            }
            if (botHit) returns++;
            while (m.Phase == Phase.Rally) { m.Step(0.05); m.News.Clear(); }
            if (m.Phase == Phase.Over) break;
        }
        Assert.True(returns >= 5, $"Bot level {level} only returned {returns}/8 serves!");
    }
}

