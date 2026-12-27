using System.Numerics;

namespace Realm.Domain.Football;

/// <summary>What a foot, a head or a hand did to the ball: 0 a push while running, 1 a trap, 2 a pass, 3 a shot, 4 a header.</summary>
public enum Contact { Push, Trap, Pass, Shot, Header }

/// <summary>
/// Running with the ball. The ball rolls on its own; it changes its way only when a foot reaches it, and every push is aimed at where
/// a foot will be a stride or two later. WebClient/src/football/dribble.ts does the same for the own player; a test compares both.
/// </summary>
public static class Dribble
{
    /// <summary>How far a foot gets to the ball, from the middle of the body; from where the ball is lost; and how close it can come to the legs.</summary>
    public const float Reach = 0.86f, Lost = 1.35f, Legs = 0.3f;
    private const float Quick = 0.12f, Beat = 0.24f, Hardest = 9;

    /// <summary>
    /// The new speed of the ball if a foot touches it now, or null while it rolls. at, speed: the runner; want: the speed asked for; ahead: where the runner looks;
    /// since: seconds since the last touch; foot: 1 left, -1 right; calm: a kick is coming, so the ball is left alone if it lies well.
    /// </summary>
    public static Vector2? Touch(Vector2 at, Vector2 speed, Vector2 want, Vector2 ahead, Vector2 ball, Vector2 roll, float since, int foot, bool calm, float edgeX, float edgeZ)
    {
        var r = ball - at; var l = r.Length(); if (l > Reach || since < Quick) return null;
        var pace = want.Length(); var moving = pace > 0.5f; var dir = moving ? want / pace : ahead; var left = new Vector2(dir.Y, -dir.X); float a = Vector2.Dot(r, dir), s = Vector2.Dot(r, left); if (calm && a > 0.2f && l < 0.62f && Math.Abs(s) < 0.4f) return null;
        var lead = calm ? 0.42f : 0.42f + 0.008f * pace; var rel = roll - want; float along = Vector2.Dot(rel, dir), drift = Vector2.Dot(rel, left);
        var caught = a < lead && along < 0.1f && since >= Beat; var astray = Math.Abs(s + drift * 0.25f) > 0.3f || a < 0.12f || l > 0.6f && Vector2.Dot(rel, r) / l is > 0.05f and var off && l + off * 0.2f > 0.76f;
        if (!moving) { if (roll.Length() < 0.12f && a > 0.2f && l < 0.65f && Math.Abs(s) < 0.3f) return null; } else if (!caught && !astray) return null;
        // Aim at the place in front of the feet some strides from now.
        var gain = want - speed; var change = gain.Length(); var push = Vector2.Dot(want, speed) < 0 || pace < speed.Length() - 0.05f ? Kicker.Brake : Kicker.Gain; var time = !moving || l > 0.62f || change > 2 ? 0.32f : 0.3f + 0.07f * pace;
        var way = change > push * time ? speed * time + gain * (push * time * time / (2 * change)) : want * time - gain * (change / (2 * push)); var goal = dir * lead + left * (0.05f * foot);
        // A ball beside or behind goes round the legs, not through them.
        if (a < 0.15f) { var side = Math.Abs(s) < 0.02f ? foot : Math.Sign(s); goal = dir * 0.2f + left * (0.46f * side); }
        var to = at + way + goal; to = new(Math.Clamp(to.X, -edgeX, edgeX), Math.Clamp(to.Y, -edgeZ, edgeZ)); var v = (to - ball) / time; var fast = v.Length(); if (fast < 0.05f) return Vector2.Zero;
        var more = Math.Min(Hardest, fast + (moving ? Slowing(fast) * time / 2 : 0)); return v * (more / fast);
    }
    /// <summary>What turf and air take from a rolling ball, in metres per second every second.</summary>
    public static float Slowing(float speed) => 1.05f + 0.13f * speed + 0.0135f * speed * speed;

    /// <summary>The legs are solid: the ball stays outside of them and loses the speed that leads into them.</summary>
    public static (Vector2 Ball, Vector2 Roll) Solid(Vector2 at, Vector2 speed, Vector2 ahead, Vector2 ball, Vector2 roll)
    {
        var r = ball - at; var l = r.Length(); if (l >= Legs) return (ball, roll); var n = l < 1e-3f ? ahead : r / l; var into = -Vector2.Dot(roll - speed, n); return (at + n * Legs, into > 0 ? roll + n * into : roll);
    }
}
