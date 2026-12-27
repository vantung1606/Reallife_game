using System.Numerics;

namespace Realm.Domain.Football;

// What feet, heads and hands do with the ball.
public sealed partial class Match
{
    private static Vector3 Hands(Kicker k) => (k.At + Pitch.Heading(k.Yaw) * 0.34f).Up(0.72f);

    /// <summary>Somebody at the controls wants something. power 0..1; aim in pitch metres or zero for straight ahead; curl -1..1.</summary>
    public void Command(int index, Order what, float power, Vector2 aim, float curl)
    {
        if (index < 0 || index >= all.Length || Phase is Phase.Over or Phase.Goal || !float.IsFinite(power + aim.X + aim.Y + curl)) return; var k = all[index]; if (!k.Free) return;
        power = Math.Clamp(power, 0, 1); curl = Math.Clamp(curl, -1, 1); if (aim.LengthSquared() > 1) aim = aim.Unit();
        if (Phase == Phase.Ready) { if (index == Taker && what is Order.Pass or Order.Long or Order.Shoot) pending = new(index, what, power, aim.LengthSquared() < 0.04f ? Pitch.Heading(k.Yaw) : aim, curl); return; }
        if (Carrier == index) { if (what == Order.Skill) Feint(k, aim); else if (what != Order.Switch && pending is null) Begin(k, what, power, aim, curl); return; }
        if (what == Order.Skill) { if (k.Keeper && Pitch.InArea(k.Team, k.At)) Dive(k, aim.LengthSquared() < 0.04f ? Math.Sign(Ball.At.Z - k.At.Y) : Math.Sign(aim.Y)); else Slide(k, aim); return; }
        if (pending is null && Reachable(k)) { Volley(k, what, power, aim, curl); return; } if (pending?.Who == index) return;
        if (what is Order.Pass or Order.Long && Carrier >= 0 && all[Carrier].Team == k.Team) { k.Mind.Asked = 1.6f; return; }
        Tackle(k);
    }

    /// <summary>The last time a foot or a head was at the ball: how many times so far, who, which foot, and for what (0 leading or stopping it, 1 a pass, 2 a shot, 3 a header).</summary>
    public (int Count, int Who, int Foot, int What) Contact { get; private set; } = (0, -1, -1, 0);
    private void Note(Kicker k, int foot, int what) => Contact = (Contact.Count + 1, k.Index, foot, what);

    /// <summary>Somebody decides to kick: from now on the leg swings. The ball knows nothing of it yet.</summary>
    private void Begin(Kicker k, Order what, float power, Vector2 aim, float curl, bool indirect = false, float? meets = null)
    {
        var s = pending = new(k.Index, what, power, aim, curl) { Indirect = indirect, In = Held ? Swing.ForHands : meets ?? (what == Order.Shoot ? Swing.ForShot : Swing.ForPass) }; if (Held) { k.Do(Act.Throw, s.In + 0.2f); return; }
        s.Head = Ball.Soon(s.In).Y > 0.75f; s.Foot = Feet.Side(k.At, Ball.Soon(s.In).Flat(), Aimed(k, s), k.Feet.Foot); k.DiveSide = s.Foot; k.Do(s.Head ? Act.Header : what == Order.Shoot ? Act.Shoot : Act.Pass, s.In + 0.34f);
    }
    private static Vector2 Aimed(Kicker k, Swing s) => s.Aim.LengthSquared() < 0.04f ? Pitch.Heading(k.Yaw) : s.Aim.Unit();
    private Vector2 kept;
    /// <summary>Whoever is about to kick a ball that is out of reach steps up to it; everybody else runs as they like.</summary>
    private void Stance(Kicker k)
    {
        kept = k.Aim; if (Kick is not { } s || s.Who != k.Index || Held) return; var d = Ball.At.Flat() - k.At; if (d.Length() <= Feet.Reach - 0.04f || Carrier != k.Index && Ball.Speed.Length() > 3) return; k.Aim = Feet.StepUp(k.At, Ball, Aimed(k, s)); k.Fast |= d.Length() > Feet.Reach && Ball.Speed.Length() > 3;
    }
    private (Vector2 Keep, Vector2 Aim)? Swinging(Kicker k) => Kick is { } s && s.Who == k.Index && !Held ? (kept, Aimed(k, s)) : null;

    private void Kicking(float dt)
    {
        if (pending is not { } p) return; var k = all[p.Who]; if (Carrier >= 0 && Carrier != p.Who || !k.Free) { pending = null; return; }
        if (Held) { if ((p.In -= dt) <= 1e-4f) { pending = null; Release(k, p); } return; }
        if (Feet.Strike(p, k.At - k.Speed * dt, Ball.At, Aimed(k, p), dt)) { pending = null; if (Carrier < 0) Touched(k); Release(k, p); return; }
        k.ActTime = Math.Max(k.ActTime, p.In + 0.3f); if (p.Waited > Swing.Longest) { pending = null; k.Do(Act.Run, 0); }
    }

    /// <summary>The foot, the head or the hands are at the ball: it leaves from where it is.</summary>
    private void Release(Kicker k, Swing p)
    {
        var thrown = Held; var head = !thrown && Ball.At.Y > 0.75f; Carrier = -1; Held = false; sinceKick = 0; passer = -1; before = last == k.Index ? before : last; last = k.Index; indirect = p.Indirect; k.Do(thrown ? Act.Throw : head ? Act.Header : p.What == Order.Shoot ? Act.Shoot : Act.Pass, 0.34f);
        var aim = Aimed(k, p); if (thrown) Ball.At = Hands(k); if (!thrown) Note(k, p.Foot, head ? 3 : p.What == Order.Shoot ? 2 : 1); var power = head ? p.Power * 0.55f : p.Power;
        if (p.What == Order.Shoot) Shoot(k, aim, p.Aim, power, head ? 0 : p.Curl); else Pass(k, aim, power, p.What == Order.Long, thrown); Ball.Strikes.Add(new(head ? Touch.Header : Touch.Kick, Ball.Speed.Length(), Ball.At));
    }

    private float Skill(Kicker k) => k.Driver is not null ? 0.5f : setup.Level switch { 0 => 1.9f, 1 => 1.15f, _ => 0.65f };
    private float Wobble(float much) => (dice.NextSingle() + dice.NextSingle() - 1) * much;

    private void Pass(Kicker k, Vector2 aim, float power, bool high, bool thrown)
    {
        Kicker? to = null; var best = 9f; foreach (var m in all) { if (m.Team != k.Team || m == k) continue; var d = m.At - k.At; var l = d.Length(); if (l < 1.2f) continue; var angle = MathF.Acos(Math.Clamp(Vector2.Dot(d / l, aim), -1, 1)); var s = angle + (high ? Math.Max(0, 9 - l) * 0.05f : l * 0.012f); if (angle < 0.75f && s < best) (best, to) = (s, m); }
        k.Tally.Passes++; passer = k.Index; passAge = 0; var from = Ball.At.Flat(); Vector2 goal;
        if (to is not null) { goal = to.At; for (var i = 0; i < 2; i++) goal = to.At + to.Speed * Math.Min(1.1f, Vector2.Distance(from, goal) / (high ? 9 : 9.5f)); } else goal = from + aim * (high ? 10 + 14 * power : 5 + 11 * power);
        goal = Vector2.Clamp(goal, new(-Pitch.Length + 0.6f, -Pitch.Width + 0.6f), new(Pitch.Length - 0.6f, Pitch.Width - 0.6f)); var way = goal - from; var far = Math.Max(1.5f, way.Length()); var off = Wobble(0.09f * Skill(k)); way = way.Unit(); way = new(way.X * MathF.Cos(off) - way.Y * MathF.Sin(off), way.X * MathF.Sin(off) + way.Y * MathF.Cos(off));
        if (high || thrown && far > 7) { var up = high ? 0.72f : 0.45f; var v = MathF.Sqrt(far * Ball.Gravity / MathF.Sin(2 * up)) * (1 + far * 0.0042f); Ball.Hit((way * v * MathF.Cos(up)).Up(v * MathF.Sin(up)), new Vector3(way.Y, 0, -way.X) * -9); }
        else { var v = MathF.Sqrt(30 + 6.5f * far) + 2.2f * power; Ball.Hit((way * v).Up(thrown ? 0.6f : 0.35f), new Vector3(way.Y, 0, -way.X) * (v / Ball.Radius * 0.6f)); }
    }

    private void Shoot(Kicker k, Vector2 aim, Vector2 stick, float power, float curl)
    {
        var goal = new Vector2(Pitch.Way(k.Team) * Pitch.Length, 0); var from = Ball.At.Flat(); var there = goal - from; var toGoal = Vector2.Dot(aim, there.Unit());
        if (toGoal < 0.35f || there.Length() > 26) { var v = 9 + 15 * power; var up = 0.12f + 0.4f * power; Ball.Hit((aim * v * MathF.Cos(up)).Up(v * MathF.Sin(up))); return; }
        // Somewhere in the goal: the stick chooses the corner, more power goes higher, too much goes over.
        var side = stick.LengthSquared() < 0.04f ? Wobble(0.9f) : Math.Clamp((aim.Y - there.Unit().Y) * 2.6f + Math.Sign(stick.Y) * Math.Min(0.75f, Math.Abs(stick.Y)), -0.92f, 0.92f); var speed = 12.5f + 13.5f * power; var far = there.Length(); var pressed = all.Any(o => o.Team != k.Team && Vector2.Distance(o.At, k.At) < 1.3f) ? 1.35f : 1;
        var wild = Skill(k) * pressed * (0.35f + 0.028f * far + 0.35f * power * power); var z = side * (Pitch.Goal - 0.2f) + Wobble(wild); var y = 0.25f + 2.05f * MathF.Pow(power, 2.1f) + Math.Max(0, Wobble(wild * 0.55f));
        var target = new Vector2(goal.X, z); var way = target - from; far = way.Length(); var t = far / speed * (1 + far * 0.0068f); var spin = curl * 42; var bend = 0.5f * 0.0055f * spin * speed * t * t; way = way.Unit(); way = (way * far - new Vector2(way.Y, -way.X) * bend).Unit();
        Ball.Hit((way * speed).Up((y - Ball.At.Y) / t + Ball.Gravity / 2 * t), new Vector3(-way.Y * -6, spin, way.X * -6)); k.Tally.Shots++; shooter = k.Index; shotAge = 0; shotSeen = false; News.Add(new("shot", k.Team, k.Index)); foreach (var g in all) if (g.Keeper && g.Team != k.Team) { g.Mind.Seen = Shootout ? 0.05f : 0; g.Mind.Mark = Shootout && dice.NextSingle() > 0.45f ? 0 : 1; } // from the spot a keeper has to guess
    }

    private bool Reachable(Kicker k) => Carrier < 0 && k.Free && sinceKick > 0.25f && (Vector2.Distance(Ball.At.Flat(), k.At) < (Ball.At.Y > 0.7f ? 0.85f : 1.05f)) && Ball.At.Y < 2;
    /// <summary>Straight from the air or the ground, without stopping the ball: a header when it is high. The leg swings so that it meets the ball.</summary>
    private void Volley(Kicker k, Order what, float power, Vector2 aim, float curl)
    {
        var slow = Ball.Speed.Length() < 3; if (Feet.Meets(k.At, k.Speed, Ball.At, Ball.Speed) is not { } t && !slow) return; Begin(k, what, power, aim, curl, false, slow ? null : Math.Clamp((Feet.Meets(k.At, k.Speed, Ball.At, Ball.Speed) ?? 0.1f), 0.1f, 0.3f));
    }

    /// <summary>Whoever has the ball drives it with one foot and the other. Between two touches it rolls on its own.</summary>
    private void Lead(float dt)
    {
        if (Carrier < 0) return; var k = all[Carrier]; if (Held) { Ball.At = Hands(k); Ball.Speed = Ball.Spin = default; if (holdAge > 6) { pending = null; Release(k, new(k.Index, Order.Pass, 0.5f, Pitch.Heading(k.Yaw), 0)); } return; }
        if (!k.Free || Vector2.Distance(k.At, Ball.At.Flat()) > 1.9f) { Carrier = -1; pending = null; return; }
        // During a swing the ball is left alone, unless it lies where it cannot be struck from or is about to roll away.
        var touched = false; if (pending is not { } s) touched = k.Feet.Lead(k, Ball, k.Want.LengthSquared() > 0.09f ? k.Want.Unit() : Pitch.Heading(k.Yaw), setup.Free, dt); else if (!Feet.Set(k.At - k.Speed * dt, Ball.At, Aimed(k, s), s.Waited) || Feet.Leaves(k, Ball, dt)) { k.Feet.Due = Math.Min(k.Feet.Due, Feet.React); touched = k.Feet.Lead(k, Ball, Aimed(k, s), setup.Free, dt); } if (touched) Note(k, -k.Feet.Foot, 0);
        foreach (var o in all) if (o.Team != k.Team && o.Free && o.Rest <= 0 && Vector2.Distance(o.At + Pitch.Heading(o.Yaw) * 0.25f, Ball.At.Flat()) < 0.42f && dice.NextSingle() < 0.03f) { Win(o, k); break; }
    }
    private void Win(Kicker o, Kicker from) { o.Tally.Tackles++; o.Rest = 0.4f; from.Rest = 0.7f; Take(o); News.Add(new("tackle", o.Team, o.Index, from.Index)); }
    private void Take(Kicker k) { Touched(k); Carrier = k.Index; holdAge = 0; pending = null; k.Mind.Held = 0; k.Feet.Foot = Feet.Side(k.At, Ball.At.Flat(), Pitch.Heading(k.Yaw), k.Feet.Foot); k.Feet.Touch(k, k.At, Ball, k.Want.LengthSquared() > 0.09f ? k.Want.Unit() : Pitch.Heading(k.Yaw), setup.Free); Note(k, -k.Feet.Foot, 0); }
    /// <summary>Somebody touched the ball: a pass has arrived or was lost.</summary>
    private void Touched(Kicker k)
    {
        if (passer >= 0 && passer != k.Index) { if (all[passer].Team == k.Team) { all[passer].Tally.Accurate++; } else if (passAge < 2.5f) k.Tally.Blocks++; passer = -1; }
        if (last != k.Index) { if (last >= 0 && all[last].Team == k.Team) before = last; else before = -1; indirect = false; } last = k.Index; if (shooter >= 0 && shooter != k.Index && shotAge > 0.1f) shooter = all[shooter].Team == k.Team ? -1 : shooter;
    }

    private void Tackle(Kicker k)
    {
        if (k.Rest > 0 || !k.Free) return; k.Rest = 0.65f; k.Do(Act.Tackle, 0.35f); if (Carrier < 0 || Held) return; var o = all[Carrier]; if (o.Team == k.Team) return;
        var d = Ball.At.Flat() - k.At; if (d.Length() > 0.85f || Vector2.Dot(d.Unit(), Pitch.Heading(k.Yaw)) < 0.1f) return;
        // Whoever keeps the body between the ball and the other loses it less often.
        var covered = Vector2.Dot((o.At - k.At).Unit(), d.Unit()) > 0.75f && Vector2.Distance(o.At, k.At) < d.Length(); var chance = (covered ? 0.3f : 0.6f) * (k.Driver is not null ? 1.1f : setup.Level switch { 0 => 0.55f, 1 => 0.8f, _ => 1.05f }); if (o.Act == Act.Feint) chance *= 0.25f; if (dice.NextSingle() < chance) Win(k, o);
    }
    private void Slide(Kicker k, Vector2 aim)
    {
        if (k.Rest > 0 || Phase != Phase.Play) return; var way = aim.LengthSquared() < 0.04f ? Pitch.Heading(k.Yaw) : aim.Unit(); k.Yaw = way.Yaw(); k.Speed = way * Math.Max(6.4f, k.Speed.Length() + 1.2f); k.Rest = 2; k.Do(Act.Slide, 0.6f); News.Add(new("slide", k.Team, k.Index));
    }
    /// <summary>A quick step past somebody, with the ball.</summary>
    private void Feint(Kicker k, Vector2 aim)
    {
        if (k.Rest > 0 || Held) return; k.Rest = 1.6f; k.Do(Act.Feint, 0.45f); var way = aim.LengthSquared() < 0.04f ? Pitch.Heading(k.Yaw) : aim.Unit(); k.Yaw = way.Yaw(); k.Speed = way * 7.4f; k.Want = way * Kicker.Sprint; if (Vector2.Distance(k.At, Ball.At.Flat()) <= Feet.Reach) { k.Feet.Touch(k, k.At, Ball, way, setup.Free); Note(k, -k.Feet.Foot, 0); } News.Add(new("feint", k.Team, k.Index));
        foreach (var o in all) if (o.Team != k.Team && Vector2.Distance(o.At, k.At) < 1.6f) o.Rest = Math.Max(o.Rest, 0.55f);
    }
    private void Dive(Kicker k, int side)
    {
        if (!k.Free || k.Rest > 0 || Carrier == k.Index) return; k.DiveSide = side == 0 ? 1 : side; k.Speed = new(0, k.DiveSide * 5.6f); k.Yaw = new Vector2(Pitch.Way(k.Team), 0).Yaw(); k.Rest = 1.4f; k.Do(Act.Dive, 0.62f);
    }

    /// <summary>Bodies, feet and hands against the ball, after each of its short steps.</summary>
    private bool Touching()
    {
        if (Carrier >= 0) return Sliding(); var at = Ball.At; var flat = at.Flat(); var speed = Ball.Speed.Length();
        foreach (var k in all)
        {
            if (k.Index == last && sinceKick < 0.4f || pending?.Who == k.Index) continue; var d = flat - k.At; if (Math.Abs(d.X) > 1.6f || Math.Abs(d.Y) > 1.6f) continue; var l = d.Length();
            if (k.Keeper && Pitch.InArea(k.Team, k.At) && at.Y < 2.05f && Hand(k, l)) return Carrier >= 0;
            if (k.Act == Act.Slide) { if (at.Y < 0.6f && Vector2.Distance(flat, k.At + Pitch.Heading(k.Yaw) * 0.55f) < 0.6f) { Clear(k); return false; } continue; }
            if (!k.Free) continue;
            if (at.Y < 0.75f && l < (last >= 0 && all[last].Team != k.Team && k.Driver is null ? Feet.Reach - 0.06f : Feet.Reach) && k.Rest <= 0.9f)
            {
                var close = (Ball.Speed.Flat() - k.Speed).Length(); var able = k.Driver is not null ? 15.5f : setup.Level switch { 0 => 10f, 1 => 12.5f, _ => 15f }; var opponent = last >= 0 && all[last].Team != k.Team; if (opponent) able -= 2.5f;
                if (close < able) { var shot = shooter >= 0 && all[shooter].Team != k.Team && shotAge < 1.5f; Take(k); if (shot) { k.Tally.Blocks++; shooter = -1; } if (close > 3.5f) k.Do(Act.Trap, 0.25f); return true; }
            }
            if (l < Kicker.Body + Ball.Radius && at.Y < Kicker.Tall + Ball.Radius) { Bounce(k, l < 1e-3f ? new(1, 0) : d / l); return false; }
        }
        return false;
    }
    private void Bounce(Kicker k, Vector2 n)
    {
        var flat = k.At + n * (Kicker.Body + Ball.Radius + 0.01f); Ball.At = new(flat.X, Ball.At.Y, flat.Y); var into = -Vector2.Dot(Ball.Speed.Flat() - k.Speed, n); if (into <= 0) return; Ball.Speed += (n * into * 1.35f).Up(); Ball.Speed *= 0.8f; Ball.Spin *= 0.4f; Ball.Strike(Touch.Body, into);
        if (shooter >= 0 && all[shooter].Team != k.Team && into > 5) { k.Tally.Blocks++; shooter = -1; } Touched(k); sinceKick = 0.2f;
    }
    /// <summary>A sliding tackle: at the ball it knocks it away, at the legs it is a foul.</summary>
    private bool Sliding()
    {
        if (Held) return false; var o = all[Carrier]; foreach (var k in all)
        {
            if (k.Act != Act.Slide || k.Team == o.Team) continue; var foot = k.At + Pitch.Heading(k.Yaw) * 0.55f;
            if (Vector2.Distance(foot, Ball.At.Flat()) < 0.5f) { Carrier = -1; pending = null; k.Tally.Tackles++; o.Rest = 0.6f; News.Add(new("tackle", k.Team, k.Index, o.Index)); Clear(k); return false; }
            if (Vector2.Distance(foot, o.At) < Kicker.Body + 0.12f) { Carrier = -1; pending = null; last = o.Index; Foul(k, o); return Phase != Phase.Play; }
        }
        return false;
    }
    private void Clear(Kicker k) { Touched(k); sinceKick = 0; var way = Pitch.Heading(k.Yaw + Wobble(0.7f)); Ball.Hit((way * (7 + 3 * dice.NextSingle())).Up(1.2f)); Ball.Strike(Touch.Kick, 7); }

    /// <summary>The hands of a keeper: true when they had something to do with the ball.</summary>
    private bool Hand(Kicker k, float l)
    {
        var at = Ball.At; var diving = k.Act == Act.Dive; if (!diving && !k.Free) return false; float near;
        if (diving) { var a = new Vector3(k.At.X, 0.35f, k.At.Y); var reach = 0.62f - k.ActTime; var b = a + new Vector3(0, 0.55f, k.DiveSide * (0.55f + 0.9f * Math.Min(1, reach * 3))); var ab = b - a; var t = Math.Clamp(Vector3.Dot(at - a, ab) / ab.LengthSquared(), 0, 1); near = (at - a - ab * t).Length() - 0.12f; } else near = at.Y < 1.35f ? l : new Vector2(l, at.Y - 1.35f).Length();
        if (near > 0.5f) return false; var friend = last >= 0 && all[last].Team == k.Team; if (friend && passer >= 0) return false; var speed = Ball.Speed.Length(); var shot = shooter >= 0 && all[shooter].Team != k.Team;
        if (shot || speed > 9) { k.Tally.Saves++; if (shooter >= 0 && all[shooter].Team != k.Team) { all[shooter].Tally.OnTarget++; News.Add(new("save", k.Team, k.Index, shooter)); } shooter = -1; }
        Touched(k); Ball.Strike(Touch.Hands, speed);
        if (speed < (diving ? 15.5f : 21) + (setup.Level - 1) * 1.5f || Shootout && speed < 19) { Carrier = k.Index; Held = true; holdAge = 0; if (!diving) k.Do(Act.Hold, 0.4f); Ball.Speed = Ball.Spin = default; return true; }
        // Too hard to hold: pushed away to the side.
        var side = Math.Sign(at.Z - k.At.Y); if (side == 0) side = 1; Ball.Hit(new(Pitch.Way(k.Team) * (-3.5f + 6 * dice.NextSingle()), 1.5f + 1.6f * dice.NextSingle(), side * (4 + 3 * dice.NextSingle()))); sinceKick = 0; return true;
    }
}
