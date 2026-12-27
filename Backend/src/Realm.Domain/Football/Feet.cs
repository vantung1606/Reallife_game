using System.Numerics;

namespace Realm.Domain.Football;

/// <summary>A kick that has been decided on: the leg swings, and the ball leaves when the foot is there. 'In' counts down to that moment.</summary>
public sealed class Swing(int who, Order what, float power, Vector2 aim, float curl)
{
    /// <summary>Seconds from the decision to the touch: the backswing. A foot that has to wait for the ball stays Hang before it.</summary>
    public const float ForPass = 0.15f, ForShot = 0.2f, ForHands = 0.18f, Hang = 0.1f, Longest = 0.76f;
    public int Who { get; } = who; public Order What { get; } = what; public float Power { get; set; } = power; public Vector2 Aim { get; } = aim; public float Curl { get; } = curl;
    public float In, Waited; public int Foot = -1; public bool Indirect, Head;
}

/// <summary>
/// The feet of whoever has the ball. The ball always rolls by itself; only a touch changes its way, and only when a foot can reach it. Each touch sends it
/// to where the other foot will be a few steps later. WebClient/src/football/feet.ts is the same rule for the own footballer; a test compares both.
/// </summary>
public sealed class Feet
{
    /// <summary>How far from the middle of the body a foot reaches the ball, how near the legs let it come, and the most a touch changes its speed.</summary>
    public const float Reach = 0.66f, Legs = 0.3f, Most = 14, React = 0.05f, Apart = 0.1f, Wide = 1.2f;
    /// <summary>Seconds until the next touch, and since the last one.</summary>
    public float Due, Since = 9;
    /// <summary>The foot that comes next: 1 the left, -1 the right.</summary>
    public int Foot = -1;
    /// <summary>The way of running that the last touch was made for.</summary>
    public Vector2 Want;

    /// <summary>Metres from one step of a foot to the next step of the same foot; like the movements walk, jog and sprint on the page.</summary>
    public static float Cycle(float speed) => speed > 5.1f ? 2.07f : speed > 2.3f ? 1.39f : 0.71f;
    /// <summary>How far somebody gets who changes from one way of running to another.</summary>
    public static Vector2 Way(Vector2 speed, Vector2 want, float t)
    {
        var gap = want - speed; var l = gap.Length(); if (l < 1e-4f) return speed * t; var a = Vector2.Dot(want, speed) < 0 || want.LengthSquared() < speed.LengthSquared() ? Kicker.Brake : Kicker.Gain;
        var u = Math.Min(t, l / a); return speed * u + gap / l * (a * u * u / 2) + want * (t - u);
    }

    /// <summary>One tick with the ball. 'towards' is where it should lie in front of the player. True when a foot has touched it.</summary>
    public bool Lead(Kicker k, Ball ball, Vector2 towards, bool free, float dt)
    {
        // The player has moved in this tick and the ball has not yet: both are looked at as they were when it began.
        Since += dt; Due -= dt; var me = k.At - k.Speed * dt; Shins(k, me, ball);
        // Another way of running: the foot goes there at once, but it has to get there.
        if (Due > React + 1e-3f && (k.Want - Want).Length() > 1.2f) { Due = Math.Max(React, Apart - Since); Foot = Side(me, ball.At.Flat(), Pitch.Heading(k.Yaw), Foot); Want = k.Want; }
        // A ball that is about to roll out of reach is taken along in time.
        if (Due > 1e-4f && Leaves(k, ball, dt)) Due = 0;
        if (Due > 1e-4f || (ball.At.Flat() - me).Length() > Reach || ball.At.Y > 0.75f) return false;
        Touch(k, me, ball, towards, free); return true;
    }

    /// <summary>Whether a ball that nobody touches now is out of reach in the next tick.</summary>
    public static bool Leaves(Kicker k, Ball ball, float dt) { var next = (ball.At.Flat() + ball.Speed.Flat() * dt - k.At).Length(); return next > Reach - 0.02f && next > (ball.At.Flat() - k.At + k.Speed * dt).Length(); }

    /// <summary>The foot gives the ball the speed that brings it to the next foot at the next touch.</summary>
    public void Touch(Kicker k, Vector2 me, Ball ball, Vector2 towards, bool free)
    {
        var from = ball.At.Flat(); var off = from - me; var bearing = off.LengthSquared() < 1e-6f ? towards.Yaw() : off.Yaw(); var turn = Pitch.Turn(bearing, towards.Yaw()); if (turn < -2.7f) turn += MathF.Tau; /* nearly straight about: always round the same side */ var pace = k.Want.Length(); var now = k.Speed.Length();
        // Three steps when running, so that the feet take turns; fewer when the ball would get out of reach or under the body on the way.
        var step = Cycle(pace) / 2 / Math.Max(0.5f, pace); var t = Math.Abs(turn) > 0.8f ? 0.22f : pace < 0.5f ? 0.35f : step * 3 < 0.62f ? step * 3 : Math.Min(0.5f, step);
        // The foot on whose side the ball lies does it; the other one is next.
        Foot = -Side(me, from, Pitch.Heading(k.Yaw), Foot); Vector2 speed; while (true)
        {
            var goal = Pitch.Heading(bearing + Math.Clamp(turn, -1.75f, 1.75f)) * (0.44f + 0.017f * pace); if (t > 0.25f && now > 1) goal += new Vector2(towards.Y, -towards.X) * (0.06f * Foot);
            var to = me + Way(k.Speed, k.Want, t) + goal; if (!free) to = Vector2.Clamp(to, new(-Pitch.Length + 0.15f, -Pitch.Width + 0.15f), new(Pitch.Length - 0.15f, Pitch.Width - 0.15f));
            speed = (to - from) / t; var l = speed.Length(); var slows = 1.05f + 0.13f * l; if (l > 0.05f) speed *= 1 + slows * t / 2 / l; else speed = default;
            if (t < 0.12f) break; var most = 0f; for (var i = 1; i < 4; i++) { var u = t * i / 4; most = Math.Max(most, (off + speed * u - (l > 0.05f ? speed / speed.Length() * (slows * u * u / 2) : default) - Way(k.Speed, k.Want, u)).Length()); }
            if (most <= Math.Max(Reach - 0.05f, off.Length() + 0.02f)) break; t = t > 0.25f ? 0.22f : t - 0.06f;
        }
        var push = speed - ball.Speed.Flat(); var p = push.Length(); if (p > Most) speed = ball.Speed.Flat() + push / p * Most;
        ball.Speed = speed.Up(ball.At.Y > Ball.Radius + 0.02f ? Math.Min(0, ball.Speed.Y) * 0.3f : 0); ball.Spin = new(speed.Y / Ball.Radius, 0, -speed.X / Ball.Radius); Due = t; Since = 0; Want = k.Want;
    }

    /// <summary>The ball does not roll through the legs of whoever has it.</summary>
    private static void Shins(Kicker k, Vector2 me, Ball ball)
    {
        var off = ball.At.Flat() - me; var l = off.Length(); if (l >= Legs || ball.At.Y > Kicker.Tall) return; var n = l < 1e-3f ? Pitch.Heading(k.Yaw) : off / l; ball.At += (n * (Legs - l)).Up(); var into = -Vector2.Dot(ball.Speed.Flat() - k.Speed, n); if (into > 0) ball.Speed += (n * into * 1.1f).Up();
    }

    /// <summary>The foot on whose side the ball lies; the one that was to come next when it lies in the middle.</summary>
    public static int Side(Vector2 at, Vector2 ball, Vector2 towards, int next) { var d = ball - at; var left = d.X * towards.Y - d.Y * towards.X; return left > 0.12f ? 1 : left < -0.12f ? -1 : next; }

    /// <summary>Whether the foot can strike the ball that way from here: it lies in reach, and not behind the back.</summary>
    public static bool Set(Vector2 at, Vector3 ball, Vector2 aim, float waited)
    {
        var d = ball.Flat() - at; var l = d.Length(); return l <= Reach && ball.Y < 2 && (l < 0.05f || waited > 0.41f || ball.Y > 0.75f || Math.Abs(Pitch.Turn(d.Yaw(), aim.Yaw())) < Wide);
    }
    /// <summary>The way to run to a place from which the ball can be struck; it goes along with a ball that rolls.</summary>
    public static Vector2 StepUp(Vector2 at, Ball ball, Vector2 aim) { var go = ball.Speed.Flat() + (ball.At.Flat() - aim * 0.42f - at) / 0.15f; return go / Math.Max(Kicker.Jog, go.Length()); }
    /// <summary>One tick of a swing. True at the moment in which the foot is at the ball.</summary>
    public static bool Strike(Swing s, Vector2 at, Vector3 ball, Vector2 aim, float dt)
    {
        s.Waited += dt; s.In -= dt; if (Set(at, ball, aim, s.Waited)) return s.In <= 1e-4f; s.In = Math.Max(s.In, Swing.Hang); return false;
    }
    /// <summary>Seconds until a loose ball is at the foot of somebody who waits for it, or null when it goes past.</summary>
    public static float? Meets(Vector2 at, Vector2 speed, Vector3 ball, Vector3 way)
    {
        for (var t = 0f; t <= 0.36f; t += 0.05f) if ((ball.Flat() + way.Flat() * t - at - speed * t).Length() < 0.52f) return t; return null;
    }
}
