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
            var m = New(seed, 0); var me = m.Kickers[4]; me.Driver = Guid.NewGuid(); var before = 0; for (var i = 0; i < 20 * 40 && m.Goals.Count == 0; i++)
            {
                var goal = new Vector2(Pitch.Length, 0) - me.At; if (m.Carrier == 4) { me.Aim = goal.Unit(); if (goal.Length() < 9) m.Command(4, Order.Shoot, 0.4f, new Vector2(goal.X, seed % 2 == 0 ? 1.4f : -1.4f).Unit(), 0); } else { me.Aim = (m.Ball.At.Flat() - me.At).Unit(); if (m.Phase == Phase.Ready) m.Command(4, Order.Pass, 0.3f, default, 0); } me.Fast = true; m.Step(Dt);
            }
            before = m.Score[0] + m.Score[1]; for (var i = 0; i < 60; i++) m.Step(Dt); Assert.Equal(before, m.Score[0] + m.Score[1]); if (me.Tally.Goals > 0) goals++;
        }
        output.WriteLine($"{goals} of 30"); Assert.InRange(goals, 6, 30);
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
        Assert.Equal(Ball.Radius, j.GetProperty("ball").GetSingle()); Assert.Equal(Enum.GetNames<Act>(), W("act")); Assert.Equal(Enum.GetNames<Touch>(), W("touch")); Assert.Equal(Enum.GetNames<Contact>(), W("contact")); Assert.Equal(Enum.GetNames<Phase>(), W("phase")); Assert.Equal(Enum.GetNames<Restart>(), W("restart"));
        foreach (var w in j.GetProperty("pushes").EnumerateArray())
        {
            float[] v = [.. w[0].EnumerateArray().Select(e => e.GetSingle())]; Vector2 At(int i) => new(v[i * 2], v[i * 2 + 1]); var got = Dribble.Touch(At(0), At(1), At(2), At(3), At(4), At(5), w[1].GetSingle(), w[2].GetInt32(), w[3].GetBoolean(), Pitch.Length, Pitch.Width);
            if (w[4].ValueKind == System.Text.Json.JsonValueKind.Null) Assert.Null(got); else { Assert.NotNull(got); Assert.InRange(got.Value.X - w[4][0].GetSingle(), -0.004f, 0.004f); Assert.InRange(got.Value.Y - w[4][1].GetSingle(), -0.004f, 0.004f); }
        }
        foreach (var w in j.GetProperty("ways").EnumerateArray())
        {
            float[] F(int i) => [.. w[i].EnumerateArray().Select(e => e.GetSingle())]; var (s, a, end) = (F(0), F(1), F(5)); var k = new Kicker(0, 0, Role.Back, "") { At = new(s[0], s[1]), Speed = new(s[2], s[3]), Yaw = s[4], Breath = s[5], Aim = new(a[0], a[1]), Fast = w[2].GetBoolean() };
            for (var i = 0; i < 30; i++) k.Run(0.05f, w[3].GetSingle(), w[4].GetBoolean()); float[] got = [k.At.X, k.At.Y, k.Speed.X, k.Speed.Y, 0, k.Breath]; for (var i = 0; i < 6; i++) Assert.InRange(i == 4 ? Pitch.Turn(end[4], k.Yaw) : got[i] - end[i], -0.003f, 0.003f);
        }
    }
}
