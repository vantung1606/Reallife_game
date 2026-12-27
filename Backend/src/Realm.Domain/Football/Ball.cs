using System.Numerics;

namespace Realm.Domain.Football;

public enum Touch { Turf, Post, Net, Fence, Kick, Header, Hands, Body }
/// <summary>Something the ball struck: heard and seen by the players.</summary>
public readonly record struct Strike(Touch What, float Force, Vector3 At);

/// <summary>A football that flies, spins, bounces and rolls. Steps are short enough that it can never pass through a post or a net.</summary>
public sealed class Ball
{
    public const float Radius = 0.15f, Gravity = 9.81f;
    private const float Drag = 0.0135f, Lift = 0.0055f, Turf = 0.58f, Grip = 0.55f, Longest = 0.07f, Fastest = 32;
    public Vector3 At = new(0, Radius, 0), Speed, Spin;
    /// <summary>What was struck since somebody last asked.</summary>
    public List<Strike> Strikes { get; } = [];

    public void Put(Vector2 at, float y = Radius) { At = at.Up(y); Speed = Spin = default; }
    public void Hit(Vector3 speed, Vector3 spin = default) { Speed = speed.Length() > Fastest ? Vector3.Normalize(speed) * Fastest : speed; Spin = spin; }

    /// <summary>Moves on. 'meet' is asked after each short step whether somebody stops the ball; true ends the step.</summary>
    public void Step(float dt, Func<bool>? meet = null)
    {
        var steps = Math.Max(3, (int)MathF.Ceiling(Speed.Length() * dt / Longest)); var h = dt / steps;
        for (var i = 0; i < steps; i++) { Short(h); if (meet?.Invoke() == true) return; }
    }

    private void Short(float h)
    {
        var was = At; Speed += (new Vector3(0, -Gravity, 0) - Speed * (Drag * Speed.Length()) + Vector3.Cross(Spin, Speed) * Lift) * h; At += Speed * h; Spin *= 1 - 0.25f * h;
        Ground(h); foreach (var s in (ReadOnlySpan<int>)[-1, 1]) Goal(s, was, h); Cage();
        if (!float.IsFinite(At.X + At.Y + At.Z + Speed.X + Speed.Y + Speed.Z)) Put(default(Vector2));
    }

    private void Ground(float h)
    {
        if (At.Y > Radius) return; At.Y = Radius; var fall = -Speed.Y; if (fall < 0) return;
        // The point of the ball that touches the turf is slowed by it; that also turns the ball.
        var slip = new Vector3(Speed.X + Spin.Z * Radius, 0, Speed.Z - Spin.X * Radius); var l = slip.Length(); var bounce = fall > 0.9f; var push = Grip * (bounce ? (1 + Turf) * fall : Gravity * h);
        if (l > 1e-3f) { var d = -slip * Math.Min(push / l, 0.4f); Speed += d; Spin += Vector3.Cross(new Vector3(0, -Radius, 0), d) * (1.5f / (Radius * Radius)); }
        if (bounce) { Speed.Y = fall * Turf; Strike(Touch.Turf, fall); return; }
        Speed.Y = 0; var v = new Vector2(Speed.X, Speed.Z); var speed = v.Length(); if (speed < 0.03f) { Speed = default; Spin = default; return; }
        v *= Math.Max(0, 1 - (1.05f + 0.13f * speed) * h / speed); Speed = v.Up(); Spin.Y *= 1 - 2 * h; Spin.X += (Speed.Z / Radius - Spin.X) * Math.Min(1, 12 * h); Spin.Z += (-Speed.X / Radius - Spin.Z) * Math.Min(1, 12 * h);
    }

    private void Goal(int side, Vector3 was, float h)
    {
        var line = side * Pitch.Length; if (At.X * side < Pitch.Length - 0.6f) return; const float w = Pitch.Goal + Pitch.Post, top = Pitch.High + Pitch.Post;
        Bar(new(line, 0, -w), new(line, top, -w)); Bar(new(line, 0, w), new(line, top, w)); Bar(new(line, top, -w), new(line, top, w));
        float d = At.X * side - Pitch.Length, before = was.X * side - Pitch.Length;
        if (Math.Abs(At.Z) < w && At.Y < top) Net(new(side, 0, 0), d - Pitch.Depth, before - Pitch.Depth);
        d = At.X * side - Pitch.Length; if (d < 0.02f || d > Pitch.Depth) return;
        if (At.Y < top) { Net(new(0, 0, 1), At.Z - w, was.Z - w); Net(new(0, 0, 1), At.Z + w, was.Z + w); }
        if (Math.Abs(At.Z) < w) { var on = was.Y >= top; Net(new(0, 1, 0), At.Y - top, was.Y - top); if (on) Speed.X += side * 3 * h; } // the roof of the net slopes backwards
    }

    private void Bar(Vector3 a, Vector3 b)
    {
        var ab = b - a; var p = a + ab * Math.Clamp(Vector3.Dot(At - a, ab) / ab.LengthSquared(), 0, 1); var n = At - p; var l = n.Length(); const float r = Radius + Pitch.Post; if (l >= r || l < 1e-5f) return;
        n /= l; At = p + n * r; var into = -Vector3.Dot(Speed, n); if (into <= 0) return; Speed += n * (into * 1.72f); Spin *= 0.6f; Strike(Touch.Post, into);
    }

    /// <summary>A net gives way: it takes nearly all of the speed.</summary>
    private void Net(Vector3 n, float now, float before)
    {
        var side = before >= 0 ? 1 : -1; if (now * side >= Radius) return; At += n * (side * Radius - now); var into = -Vector3.Dot(Speed, n) * side; if (into <= 0) return;
        Speed += n * (side * into * 1.1f); Speed *= 1 - Math.Min(0.6f, 0.05f * into); Spin *= 0.5f; if (into > 0.8f) Strike(Touch.Net, into);
    }

    private void Cage()
    {
        Wall(ref At.X, ref Speed.X, Pitch.FenceX - Radius); Wall(ref At.Z, ref Speed.Z, Pitch.FenceZ - Radius); if (At.Y > Pitch.Roof - Radius) { At.Y = Pitch.Roof - Radius; if (Speed.Y > 0) { Strike(Touch.Net, Speed.Y); Speed.Y *= -0.15f; Speed.X *= 0.7f; Speed.Z *= 0.7f; } }
        void Wall(ref float at, ref float v, float edge) { if (Math.Abs(at) <= edge) return; var s = Math.Sign(at); at = s * edge; if (v * s <= 0) return; Strike(Touch.Fence, Math.Abs(v)); v *= -0.42f; Speed *= 0.86f; }
    }
    public void Strike(Touch what, float force) { if (Strikes.Count < 12) Strikes.Add(new(what, force, At)); }

    /// <summary>Where the ball will be after some time if nobody touches it; good enough to run to.</summary>
    public Vector3 Soon(float t)
    {
        if (At.Y < 0.4f && Math.Abs(Speed.Y) < 2) { var v = new Vector2(Speed.X, Speed.Z); var s = v.Length(); if (s < 0.05f) return At; var stop = s / (1.05f + 0.09f * s); var u = Math.Min(t, stop); return At + (v * (u - u * u / (2 * stop))).Up(); }
        var k = 1 / (1 + Drag * Speed.Length() * t * 0.5f); var y = At.Y + Speed.Y * t - Gravity / 2 * t * t; return new(At.X + Speed.X * t * k, Math.Max(Radius, y), At.Z + Speed.Z * t * k);
    }
}
