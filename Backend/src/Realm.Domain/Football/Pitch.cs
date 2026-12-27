using System.Numerics;

namespace Realm.Domain.Football;

/// <summary>Measures of a five-a-side pitch in metres. X runs along the pitch, Z across it, the middle is (0, 0). WebClient/src/football/field.ts holds the same numbers; a test compares them.</summary>
public static class Pitch
{
    public const float Length = 20, Width = 10, Goal = 1.8f, High = 2, Depth = 1.15f, Post = 0.06f, Area = 6, Spot = 6, Circle = 3, Corner = 0.6f;
    /// <summary>Where the wire fence stands, and how high the net over the pitch hangs.</summary>
    public const float FenceX = 23, FenceZ = 12.5f, Roof = 6;

    /// <summary>The first team plays towards larger X.</summary>
    public static int Way(int team) => team == 0 ? 1 : -1;
    public static Vector2 GoalOf(int team) => new(-Way(team) * Length, 0);
    public static bool InArea(int team, Vector2 at) { var d = at - GoalOf(team); return Math.Abs(at.X) <= Length && new Vector2(d.X, Math.Max(0, Math.Abs(d.Y) - Goal)).Length() <= Area; }
    public static Vector2 Flat(this Vector3 v) => new(v.X, v.Z);
    public static Vector3 Up(this Vector2 v, float y = 0) => new(v.X, y, v.Y);
    public static Vector2 Unit(this Vector2 v) { var l = v.Length(); return l < 1e-4f ? Vector2.Zero : v / l; }
    public static Vector2 Heading(float yaw) => new(MathF.Sin(yaw), MathF.Cos(yaw));
    public static float Yaw(this Vector2 v) => MathF.Atan2(v.X, v.Y);
    /// <summary>The shorter way round. Straight about is always to the left, so that the page and the server turn the same way.</summary>
    public static float Turn(float from, float to) { var t = MathF.IEEERemainder(to - from, MathF.Tau); return t < -3.09f ? t + MathF.Tau : t; }
    /// <summary>How far a point is from a stretch.</summary>
    public static float FromLane(Vector2 p, Vector2 a, Vector2 b) { var ab = b - a; var t = Math.Clamp(Vector2.Dot(p - a, ab) / Math.Max(1e-4f, ab.LengthSquared()), 0, 1); return (p - a - ab * t).Length(); }
}
