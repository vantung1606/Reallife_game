using System.Numerics;
using Realm.Domain.Football;
using Xunit.Abstractions;

namespace Realm.UnitTests;

/// <summary>Feet and ball: the ball rolls by itself, and only what touches it changes its way.</summary>
public sealed class DribbleTests(ITestOutputHelper output)
{
    private const float Dt = 0.05f;
    /// <summary>One footballer with the ball on an empty pitch, far from the four keepers of the ball.</summary>
    private static (Match M, Kicker K) Alone()
    {
        var m = new Match([.. Enumerable.Range(0, 10).Select(i => new Kicker(i, i / 5, (Role)(i % 5), $"K{i}"))], new(5, 1, false, true), new Random(3)); var k = m.Kickers[4]; k.Driver = Guid.NewGuid();
        foreach (var o in m.Kickers) if (o != k) o.At = new(o.Team == 0 ? -21 : 21, 11 - o.Index); k.At = new(-12, 0); k.Yaw = MathF.PI / 2; m.Ball.Put(new Vector2(-11.4f, 0)); for (var i = 0; i < 20 && m.Carrier != 4; i++) m.Step(Dt); Assert.Equal(4, m.Carrier); return (m, k);
    }
    private static Vector2 Zigzag(float t) => ((int)(t / 0.7f) % 4) switch { 0 => new(1, 0), 1 => new(0, 1), 2 => new(1, 0), _ => new(0, -1) };
    private static Vector2 Back(float t) => (int)(t / 1.1f) % 2 == 0 ? new(1, 0) : new(-1, 0);
    private static Vector2 Curve(float t) => new(MathF.Cos(t * 1.8f), MathF.Sin(t * 1.8f));
    private static Vector2 StopGo(float t) => (int)(t / 0.9f) % 2 == 0 ? new(1, 0) : default;

    [Theory]
    [InlineData("straight", false, 5f), InlineData("straight", true, 4f), InlineData("slow", false, 6f), InlineData("zigzag", false, 6f), InlineData("zigzag", true, 5f), InlineData("back", false, 8f), InlineData("back", true, 8f), InlineData("curve", false, 8f), InlineData("curve", true, 8f), InlineData("stops", true, 7f)]
    public void The_ball_rolls_freely_between_touches(string way, bool fast, float seconds)
    {
        var (m, k) = Alone(); var left = 0; var right = 0; var lost = 0; var seen = m.LastTouch.Count; float far = 0, near = 9, loose = 0; var log = new List<string>();
        for (var t = 0f; t < seconds; t += Dt)
        {
            k.Aim = way switch { "straight" => new(1, 0), "slow" => new(0.4f, 0), "zigzag" => Zigzag(t), "back" => Back(t), "curve" => Curve(t), _ => StopGo(t) }; k.Fast = fast; if (m.Carrier != 4) k.Aim = (m.Ball.At.Flat() - k.At).Unit();
            var ball = m.Ball.At.Flat(); var roll = m.Ball.Speed.Flat(); m.Step(Dt); var moved = m.Ball.At.Flat() - ball; var touched = m.LastTouch.Count != seen; var r = m.Ball.At.Flat() - k.At;
            if (touched) { seen = m.LastTouch.Count; Assert.Equal(4, m.LastTouch.Who); if (m.LastTouch.Foot > 0) left++; else right++; Assert.True(Vector2.Distance(m.LastTouch.At.Flat(), k.At - k.Speed * Dt) <= Dribble.Reach + 0.31f, "touched out of reach"); }
            else { Assert.True(Math.Abs(ball.Y) > 12 || (m.Ball.Speed.Flat() - roll).Length() < 0.45f + (r.Length() < Dribble.Legs + 0.02f ? 9 : 0), $"{t:0.00}: the ball changed its way from {roll} to {m.Ball.Speed.Flat()} without a touch at {m.Ball.At}, runner {k.At}, {r.Length()} away, carrier {m.Carrier}"); }
            Assert.True(moved.Length() < 9.6f * Dt + 0.05f, $"{t:0.00}: the ball jumped {moved.Length()}"); Assert.True(r.Length() > Dribble.Legs - 0.01f, "the ball went through the legs");
            if (m.Carrier != 4) { lost++; loose += Dt; } far = Math.Max(far, r.Length()); near = Math.Min(near, r.Length()); log.Add($"{r.Length():0.00}{(touched ? "*" : "")}");
        }
        output.WriteLine($"{way} {(fast ? "fast" : "jog")}: touches {left}+{right} in {seconds} s, distance {near:0.00} to {far:0.00}, loose {loose:0.00} s | {string.Join(' ', log.Take(70))}");
        Assert.True(left > 0 && right > 0 && Math.Abs(left - right) <= 1 + (left + right) / 3); Assert.True(loose < 0.8f, $"the ball was lost for {loose} s"); Assert.True(far < 1.5f);
    }

    [Theory, InlineData(false, 0.2f), InlineData(true, 0.5f), InlineData(true, 1f), InlineData(false, 1f)]
    public void The_ball_leaves_only_when_the_foot_is_there(bool running, float power)
    {
        for (var wait = 0; wait < 14; wait++)
        {
            var (m, k) = Alone(); k.Fast = running; for (var i = 0; i < 12 + wait; i++) { k.Aim = running ? new(1, 0) : default; m.Step(Dt); } Assert.Equal(4, m.Carrier); m.Command(4, Order.Shoot, power, new(1, 0), 0); var count = m.LastTouch.Count; var steps = 0;
            while (m.LastTouch.Kind != Contact.Shot && steps++ < 20) { Assert.True(m.Ball.Speed.Length() < 9.5f, "away before the kick"); m.Step(Dt); }
            Assert.InRange(steps, 3, 9); Assert.True(m.LastTouch.Count > count); Assert.Equal(-1, m.Carrier); Assert.Equal(Act.Shoot, k.Act); Assert.Equal(Dt, m.TouchAge, 3); Assert.InRange(Vector2.Distance(m.LastTouch.At.Flat(), k.At - k.Speed * Dt), 0.28f, 0.81f); Assert.True(m.Ball.Speed.Length() > 9 + 8 * power); Assert.True(m.Ball.Speed.X > 0);
        }
    }

    [Fact]
    public void A_ball_that_got_away_is_caught_up_with()
    {
        var (m, k) = Alone(); m.Command(4, Order.Skill, 0, new(1, 0), 0); for (var i = 0; i < 5; i++) m.Step(Dt); m.Ball.Hit(new(12, 0, 0.6f)); var free = false; var steps = 0; do { k.Aim = (m.Ball.At.Flat() - k.At).Unit(); k.Fast = true; m.Step(Dt); free |= m.Carrier != 4; } while ((m.Carrier != 4 || !free) && steps++ < 120); Assert.True(free); Assert.Equal(4, m.Carrier);
    }
}
