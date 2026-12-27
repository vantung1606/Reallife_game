using System.Numerics;
using Realm.Domain.Football;
using Xunit.Abstractions;

namespace Realm.UnitTests;

public sealed class FootballTests(ITestOutputHelper output)
{
    private const float Dt = 0.05f;
    private static Match New(int seed, int level = 1, int minutes = 5, bool decide = true) => new([.. Enumerable.Range(0, 10).Select(i => new Kicker(i, i / 5, (Role)(i % 5), $"K{i}"))], new(minutes, level, decide), new Random(seed));

    [Theory, InlineData(0), InlineData(1), InlineData(2)]
    public void The_computer_plays_real_matches(int level)
    {
        var goals = 0; for (var seed = 0; seed < 12; seed++)
        {
            var m = New(seed * 7 + level, level); var kinds = new Dictionary<string, int>(); var steps = 0; var still = new float[10]; var was = m.Ball.At;
            while (m.Phase != Phase.Over && steps++ < 20 * 60 * 20)
            {
                var before = m.Kickers.Select(k => k.At).ToArray(); m.Step(Dt); foreach (var n in m.News) kinds[n.What] = kinds.GetValueOrDefault(n.What) + 1; m.News.Clear(); m.Ball.Strikes.Clear();
                Assert.True(Vector3.Distance(m.Ball.At, was) < 2.4f, $"the ball jumped {Vector3.Distance(m.Ball.At, was)} in {m.Phase} {m.Next}"); was = m.Ball.At; Assert.True(Math.Abs(m.Ball.At.X) <= Pitch.FenceX && Math.Abs(m.Ball.At.Z) <= Pitch.FenceZ && m.Ball.At.Y is > 0 and < Pitch.Roof);
                for (var i = 0; i < 10; i++) { var moved = Vector2.Distance(before[i], m.Kickers[i].At); if (moved > 0.65f && m.Since < 7.9f) Assert.Fail($"{i} jumped {moved} doing {m.Kickers[i].Act}"); if (moved < 0.004f && m.Phase == Phase.Play && i % 5 != 0) still[i] += Dt; }
            }
            Assert.Equal(Phase.Over, m.Phase); Assert.Equal(m.Score[0] + m.Score[1], m.Goals.Count); Assert.Equal(m.Score[0] + m.Score[1], m.Kickers.Sum(k => k.Tally.Goals + k.Tally.Own)); Assert.Equal(kinds.GetValueOrDefault("goal") + kinds.GetValueOrDefault("own"), m.Goals.Count); Assert.NotEqual(-1, m.Winner);
            goals += m.Goals.Count; int S(Func<Tally, int> f) => m.Kickers.Sum(k => f(k.Tally)); Assert.True(S(t => t.Accurate) <= S(t => t.Passes) && S(t => t.OnTarget) <= S(t => t.Shots));
            output.WriteLine($"{level}: {m.Score[0]}-{m.Score[1]} ({m.Spots[0]}-{m.Spots[1]}) {m.Played:0}s shots {S(t => t.Shots)}/{S(t => t.OnTarget)} saves {S(t => t.Saves)} passes {S(t => t.Passes)}/{S(t => t.Accurate)} tackles {S(t => t.Tackles)} blocks {S(t => t.Blocks)} still {still.Max():0} | {string.Join(' ', kinds.OrderBy(k => k.Key).Select(k => k.Key + k.Value))}");
        }
        Assert.InRange(goals / 12.0, 1, 14);
    }

    private static Ball Shot(Vector3 from, Vector3 speed, float seconds, Vector3 spin = default) { var b = new Ball { At = from }; b.Hit(speed, spin); for (var t = 0f; t < seconds; t += Dt) b.Step(Dt); return b; }

    [Fact]
    public void A_ball_bounces_rolls_and_comes_to_rest()
    {
        var b = new Ball { At = new(0, 3, 0) }; var top = 0f; var hit = false; for (var t = 0f; t < 1.7f; t += Dt) { b.Step(Dt); hit |= b.Strikes.Any(s => s.What == Touch.Turf); if (hit && b.Speed.Y > 0) top = Math.Max(top, b.At.Y); }
        Assert.InRange(top, 0.6f, 1.6f); var rolled = Shot(new(-15, Ball.Radius, 0), new(9, 0, 0), 12); Assert.Equal(Vector3.Zero, rolled.Speed); Assert.InRange(rolled.At.X, 0, 14); Assert.Equal(Ball.Radius, rolled.At.Y, 3);
    }

    [Fact]
    public void Posts_nets_and_the_fence_stop_every_ball()
    {
        var post = new Ball { At = new(18, 0.6f, Pitch.Goal + Pitch.Post) }; post.Hit(new(30, 0, 0)); post.Step(Dt); post.Step(Dt); Assert.Contains(post.Strikes, s => s.What == Touch.Post); Assert.True(post.Speed.X < 0);
        var dice = new Random(4); for (var i = 0; i < 400; i++)
        {
            var way = i % 2 == 0 ? 1 : -1; var z = (dice.NextSingle() - 0.5f) * 3; var into = Shot(new(way * 17, 0.5f, z), new(way * (14 + 18 * dice.NextSingle()), dice.NextSingle() * 3, 0), 3); if (into.Strikes.Any(s => s.What == Touch.Post)) continue;
            Assert.InRange(into.At.X * way, Pitch.Length - 0.8f, Pitch.Length + Pitch.Depth); Assert.True(Math.Abs(into.At.Z) < Pitch.Goal + Pitch.Post); Assert.True(into.Speed.Length() < 3); Assert.Contains(into.Strikes, s => s.What == Touch.Net);
            var wild = Shot(new(dice.Next(-15, 15), 1, dice.Next(-8, 8)), new(dice.Next(-32, 32), dice.Next(0, 14), dice.Next(-32, 32)), 5, new(dice.Next(-60, 60), dice.Next(-60, 60), 0)); Assert.True(Math.Abs(wild.At.X) <= Pitch.FenceX && Math.Abs(wild.At.Z) <= Pitch.FenceZ && wild.At.Y <= Pitch.Roof);
        }
    }

    [Fact]
    public void A_spinning_ball_bends()
    {
        var plain = Shot(new(0, 0.3f, 0), new(16, 4, 0), 0.8f); var bent = Shot(new(0, 0.3f, 0), new(16, 4, 0), 0.8f, new(0, 42, 0)); Assert.InRange(Math.Abs(plain.At.Z), 0, 0.01f); Assert.InRange(Math.Abs(bent.At.Z), 0.5f, 2.5f);
    }

    [Fact]
    public void Somebody_who_steers_scores_from_the_middle_and_the_goal_counts_once()
    {
        var goals = 0; for (var seed = 0; seed < 30; seed++)
        {
            var m = New(seed, 0); var me = m.Kickers[4]; me.Driver = Guid.NewGuid(); var before = 0; for (var i = 0; i < 20 * 60 && m.Goals.Count == 0; i++)
            {
                var goal = new Vector2(Pitch.Length, 0) - me.At; if (m.Carrier == 4) { me.Aim = goal.Unit(); if (goal.Length() < 9) m.Command(4, Order.Shoot, 0.4f, new Vector2(goal.X, seed % 2 == 0 ? 1.4f : -1.4f).Unit(), 0); } else { me.Aim = (m.Ball.At.Flat() - me.At).Unit(); if (m.Phase == Phase.Ready) m.Command(4, Order.Pass, 0.3f, default, 0); } me.Fast = true; m.Step(Dt);
            }
            if (m.Goals.Count == 0) continue; before = m.Score[0] + m.Score[1]; for (var i = 0; i < 60; i++) m.Step(Dt); Assert.Equal(before, m.Score[0] + m.Score[1]); if (me.Tally.Goals > 0) goals++;
        }
        output.WriteLine($"{goals} of 30"); Assert.InRange(goals, 6, 30);
    }

    /// <summary>One player alone with the ball: what every tick looks like. steer: the way to run at a moment, 1 long when running; a kick may be ordered on the way.</summary>
    private static List<(float T, Vector2 Me, Vector2 Speed, Vector3 Ball, Vector3 Roll, bool Touched, int Foot, bool Has)> Solo(float seconds, Func<float, (Vector2 Aim, bool Fast)> steer, Action<Match, float>? order = null)
    {
        var m = new Match([new Kicker(0, 0, Role.Front, "K") { Driver = Guid.NewGuid() }], new(5, 1, false, true), new Random(1)); var k = m.Kickers[0]; k.At = new(-12, 0); m.Ball.Put(new(-11.5f, 0)); var list = new List<(float, Vector2, Vector2, Vector3, Vector3, bool, int, bool)>();
        for (var t = 0f; t < seconds; t += Dt) { (k.Aim, k.Fast) = steer(t); k.Breath = 1; order?.Invoke(m, t); m.Step(Dt); list.Add((t, k.At, k.Speed, m.Ball.At, m.Ball.Speed, k.Feet.Since == 0 && m.Carrier == 0, -k.Feet.Foot, m.Carrier == 0)); }
        return list;
    }
    private static Vector2 Along(float a) => new(MathF.Cos(a), MathF.Sin(a));

    [Theory, InlineData("walk"), InlineData("jog"), InlineData("sprint"), InlineData("zigzag"), InlineData("circle"), InlineData("back"), InlineData("stop"), InlineData("jitter")]
    public void The_ball_rolls_by_itself_between_touches_of_both_feet(string way)
    {
        var s = Solo(5, t => way switch { "walk" => (Along(0) * 0.35f, false), "jog" => (Along(0), false), "sprint" => (t < 2.6f ? Along(0) : Along(MathF.PI), true), "zigzag" => (Along((int)(t / 0.6f) % 2 == 0 ? 0.8f : -0.8f), true), "circle" => (Along(t * 2.5f), true), "back" => (Along((int)(t / 0.9f) % 2 * MathF.PI), true), "stop" => (t % 1.6f < 1 ? Along(t < 2 ? 0 : MathF.PI) : default, true), _ => (Along((int)(t / 0.1f) * 2.4f), false) });
        var touches = s.Count(x => x.Touched); var both = s.Where(x => x.Touched).GroupBy(x => x.Foot).ToDictionary(g => g.Key, g => g.Count()); var far = s.Skip(6).Max(x => Vector2.Distance(x.Me, x.Ball.Flat())); var near = s.Skip(1).Min(x => Vector2.Distance(x.Me, x.Ball.Flat()));
        output.WriteLine($"dribble {way}: {touches} touches, left {both.GetValueOrDefault(1)} right {both.GetValueOrDefault(-1)}, {near:0.00}-{far:0.00} m");
        Assert.All(s.Skip(4), x => Assert.True(x.Has, $"lost it after {x.T:0.00}")); Assert.InRange(near, way == "jitter" ? 0.14f : 0.2f, 0.62f); Assert.InRange(far, 0.4f, 0.8f); Assert.True(touches >= 5); if (way is not ("walk" or "circle")) Assert.True(both.Count == 2 && both.Values.Min() >= touches / 5, "the feet take turns");
        for (var i = 1; i < s.Count; i++)
        {
            var (a, b) = (s[i - 1], s[i]); Assert.True(Vector3.Distance(a.Ball, b.Ball) < 0.6f, "the ball never jumps");
            // Without a touch it only slows down; the legs may stop it, but nothing drags it along.
            if (!b.Touched && Vector2.Distance(b.Me, b.Ball.Flat()) > Feet.Legs + 0.08f && Vector2.Distance(a.Me, a.Ball.Flat()) > Feet.Legs + 0.08f) Assert.True(Vector3.Distance(a.Roll, b.Roll) < 0.35f, $"{b.T:0.00}: {a.Roll} became {b.Roll} without a touch");
            if (b.Touched) Assert.True(Vector2.Distance(b.Me, a.Ball.Flat()) <= Feet.Reach + 0.01f, "touched from too far away");
        }
        Assert.Contains(s, x => x.Has && Math.Abs((x.Roll.Flat() - x.Speed).Length()) > 0.3f);
    }

    [Theory, InlineData(0, 0f), InlineData(1, 0f), InlineData(1, 0.7f), InlineData(1, -0.7f), InlineData(2, 0f), InlineData(2, 1.2f), InlineData(0, 3f)]
    public void The_ball_leaves_only_when_the_swinging_foot_is_there(int run, float aside)
    {
        foreach (var what in new[] { Order.Shoot, Order.Pass })
        {
            Match? seen = null; var ordered = -1f; var left = -1f; var before = 0f; Vector3 was = default; var foot = 0; var s = Solo(2.4f, t => (run == 0 ? default : Along(0), run == 2), (m, t) => { seen = m; if (ordered < 0 && t > 1.3f && m.Carrier == 0) { m.Command(0, what, 0.6f, Along(aside), 0); Assert.NotNull(m.Kick); ordered = t; } else if (ordered >= 0 && left < 0) { if (m.Carrier == 0) { Assert.NotNull(m.Kick); Assert.Equal(what == Order.Shoot ? Act.Shoot : Act.Pass, m.Kickers[0].Act); before = Vector2.Distance(m.Kickers[0].At, m.Ball.At.Flat()); was = m.Ball.At; foot = m.Kick!.Foot; } else left = t - Dt; } });
            Assert.True(left > 0, "kicked"); output.WriteLine($"dribble kick {what} run {run} aside {aside}: {left - ordered:0.00} s, {before:0.00} m, foot {foot}"); Assert.InRange(left - ordered, 0.09f, Math.Abs(aside) < 1 ? 0.31f : 0.7f); Assert.InRange(before, 0.2f, Feet.Reach + 0.1f); Assert.Contains(foot, new[] { 1, -1 });
            var i = s.FindIndex(x => x.T >= left - 0.001f); Assert.True(Vector3.Distance(was, s[i].Ball) < 1.4f); Assert.True(s[i].Roll.Length() > 5); Assert.True(Vector2.Dot(s[i].Roll.Flat().Unit(), Along(aside)) > (what == Order.Pass ? 0.9f : 0.3f), "goes where it was aimed");
        }
    }

    /// <summary>A ball from any side that has been stopped stays at the feet, wherever the player runs next.</summary>
    [Fact]
    public void A_ball_that_was_stopped_is_not_lost_again()
    {
        var kept = 0; var all = 0; for (var i = 0; i < 24; i++) for (var j = 0; j < 8; j++) foreach (var fast in new[] { 2f, 5f, 9f })
        {
            var m = new Match([new Kicker(0, 0, Role.Front, "K") { Driver = Guid.NewGuid() }], new(5, 1, false, true), new Random(1)); var k = m.Kickers[0]; k.At = new(0, 0); var from = Along(i * 0.262f) * 3; m.Ball.Put(from); m.Ball.Hit((-from.Unit() * (fast + 2)).Up()); var after = 0; var has = true;
            for (var t = 0; t < 60 && after < 24; t++) { if (m.Carrier == 0) after++; if (after > 0) { k.Aim = Along(j * 0.785f); k.Fast = true; if (m.Carrier != 0) has = false; } m.Step(Dt); } if (after == 0) continue; all++; if (has) kept++;
        }
        output.WriteLine($"dribble kept {kept} of {all}"); Assert.True(all > 400); Assert.True(kept >= all * 0.98, $"{kept} of {all}");
    }

    /// <summary>Slowing down, turning or getting tired just when the leg swings must not leave the ball behind.</summary>
    [Fact]
    public void A_kick_is_made_whatever_the_player_does_meanwhile()
    {
        var made = 0; var tries = 0; for (var start = 0; start < 30; start++) foreach (var after in new[] { default, Along(0) * 0.4f, Along(0), Along(1.5f), Along(MathF.PI) })
        {
            tries++; var kicked = false; Solo(3, t => t < 1 + start * Dt ? (Along(0), true) : (after, false), (m, t) => { if (Math.Abs(t - 1 - start * Dt) < 0.01f) m.Command(0, start % 2 == 0 ? Order.Shoot : Order.Pass, 0.5f, Along(0), 0); kicked |= m.Contact.What > 0; }); if (kicked) made++;
        }
        output.WriteLine($"dribble {made} of {tries} kicks"); Assert.True(made >= tries * 0.97, $"{made} of {tries}");
    }

    [Fact]
    public void A_ball_that_runs_away_is_caught_again()
    {
        var m = new Match([new Kicker(0, 0, Role.Front, "K") { Driver = Guid.NewGuid() }], new(5, 1, false, true), new Random(1)); var k = m.Kickers[0]; k.At = new(-8, 0); m.Ball.Put(new(-6, 0)); m.Ball.Hit(new(6, 0, 0)); var had = false;
        for (var i = 0; i < 120; i++) { k.Aim = (m.Ball.At.Flat() - k.At).Unit(); k.Fast = true; k.Breath = 1; var free = m.Ball.Speed; m.Step(Dt); if (m.Carrier < 0) Assert.True(m.Ball.Speed.Length() <= free.Length() + 0.01f); had |= m.Carrier == 0; if (had) Assert.True(Vector2.Distance(k.At, m.Ball.At.Flat()) < 0.9f); } Assert.True(had);
    }

    [Fact]
    public void Nonsense_from_outside_changes_nothing()
    {
        var m = New(3); m.Command(-1, Order.Shoot, 1, default, 0); m.Command(99, Order.Pass, 1, default, 0); m.Command(4, Order.Shoot, float.NaN, default, 0); m.Command(9, Order.Shoot, 1e9f, new(1e9f, 1e9f), 1e9f); for (var i = 0; i < 400; i++) { m.Command(i % 10, (Order)(i % 5), 9, new(i, -i), 7); m.Step(Dt); } Assert.True(m.Ball.Speed.Length() <= 33);
    }

    /// <summary>The page draws the own footballer before the server answers. WebClient/tests/football.test.ts reads the same file.</summary>
    [Fact]
    public void The_browser_knows_the_same_pitch_words_and_steps()
    {
        var j = System.Text.Json.JsonDocument.Parse(File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "../../../../../../WebClient/tests/football.json"))).RootElement;
        float N(string of, string name) => j.GetProperty(of).GetProperty(name).GetSingle(); string[] W(string of) => [.. j.GetProperty(of).EnumerateArray().Select(e => e.GetString()!)];
        foreach (var p in j.GetProperty("pitch").EnumerateObject()) Assert.Equal((float)typeof(Pitch).GetField(p.Name)!.GetRawConstantValue()!, N("pitch", p.Name));
        foreach (var p in j.GetProperty("run").EnumerateObject()) Assert.Equal((float)typeof(Kicker).GetField(p.Name)!.GetRawConstantValue()!, N("run", p.Name));
        Assert.Equal(Ball.Radius, j.GetProperty("ball").GetSingle()); Assert.Equal(Enum.GetNames<Act>(), W("act")); Assert.Equal(Enum.GetNames<Touch>(), W("touch")); Assert.Equal(Enum.GetNames<Phase>(), W("phase")); Assert.Equal(Enum.GetNames<Restart>(), W("restart"));
        foreach (var p in j.GetProperty("feet").EnumerateObject()) Assert.Equal((float)typeof(Feet).GetField(p.Name)!.GetRawConstantValue()!, N("feet", p.Name)); foreach (var p in j.GetProperty("swing").EnumerateObject()) Assert.Equal((float)typeof(Swing).GetField(p.Name)!.GetRawConstantValue()!, N("swing", p.Name));
        var n = 0; foreach (var d in j.GetProperty("drills").EnumerateArray())
        {
            float[] F(System.Text.Json.JsonElement e) => [.. e.EnumerateArray().Select(v => v.GetSingle())]; var runs = d.GetProperty("runs").EnumerateArray().Select(F).ToArray(); var order = F(d.GetProperty("order")); var seen = d.GetProperty("seen").EnumerateArray().Select(F).ToArray(); var left = F(d.GetProperty("left")); n++;
            var m = new Match([new Kicker(0, 0, Role.Front, "K") { Driver = Guid.NewGuid() }], new(5, 1, false, true), new Random(1)); var k = m.Kickers[0]; k.At = new(-6, 0); k.Yaw = MathF.PI / 2; m.Ball.Put(new(-5.4f, 0.1f)); var gone = -1;
            for (var i = 0; i < runs.Length * 5 && gone < 0; i++)
            {
                if (i == (int)order[0]) m.Command(0, (Order)(int)order[1], 0.5f, new(order[2], order[3]), 0); var run = runs[i / 5]; k.Aim = new(run[0], run[1]); k.Fast = run[2] > 0; m.Step(Dt); if (m.Contact.What > 0) { gone = i; break; } if (i % 5 != 4) continue;
                float[] got = [k.At.X, k.At.Y, m.Ball.At.X, m.Ball.At.Z, m.Contact.Count]; for (var c = 0; c < 5; c++) Assert.True(Math.Abs(got[c] - seen[i / 5][c]) < 0.02f, $"drill {n}, tick {i}: {string.Join(' ', got)} instead of {string.Join(' ', seen[i / 5])}");
            }
            Assert.True((int)left[0] == gone, $"drill {n}: left in tick {gone} instead of {left[0]}, ordered in {order[0]}"); Assert.Equal((int)left[1], m.Contact.Foot);
        }
        Assert.Equal(24, n);
        foreach (var w in j.GetProperty("ways").EnumerateArray())
        {
            float[] F(int i) => [.. w[i].EnumerateArray().Select(e => e.GetSingle())]; var (s, a, end) = (F(0), F(1), F(5)); var k = new Kicker(0, 0, Role.Back, "") { At = new(s[0], s[1]), Speed = new(s[2], s[3]), Yaw = s[4], Breath = s[5], Aim = new(a[0], a[1]), Fast = w[2].GetBoolean() };
            for (var i = 0; i < 30; i++) k.Run(0.05f, w[3].GetSingle(), w[4].GetBoolean()); float[] got = [k.At.X, k.At.Y, k.Speed.X, k.Speed.Y, 0, k.Breath]; for (var i = 0; i < 6; i++) Assert.InRange(i == 4 ? Pitch.Turn(end[4], k.Yaw) : got[i] - end[i], -0.003f, 0.003f);
        }
    }
}
