using System.Numerics;

namespace Realm.Domain.Football;

// What feet, heads and hands do with the ball.
public sealed partial class Match
{
    /// <summary>Seconds from the wish to the moment the foot is at the ball; the client swings the leg in this time.</summary>
    private static float Swing(Order what) => what == Order.Shoot ? 0.2f : 0.15f;
    private float clock, step, sinceTouch = 99, windup = -1; private int foot = 1; private (int Who, Order What, float Power, Vector2 Aim, float Curl, float In)? volley;
    /// <summary>The last time somebody touched the ball: how often so far, who, with which foot (1 left, -1 right), where, and when on the clock of the match.</summary>
    public (int Count, int Who, int Foot, Contact Kind, Vector3 At, float When) LastTouch { get; private set; } = (0, -1, 1, Contact.Push, default, -9);
    /// <summary>Seconds since that touch.</summary>
    public float TouchAge => clock - LastTouch.When;
    /// <summary>For the browser of whoever has the ball: seconds since the last push, the next foot, and whether a kick is coming.</summary>
    public (float Since, int Foot, bool Calm) Leading => (sinceTouch, foot, pending is not null);
    /// <summary>during: at the end of this step rather than at its beginning, before the ball has moved.</summary>
    private void Note(Kicker k, int side, Contact kind, bool during = false) => LastTouch = (LastTouch.Count + 1, k.Index, side, kind, Ball.At, during ? clock : clock - step);
    /// <summary>Where somebody was when this step began; the ball is still there.</summary>
    private Vector2 Was(Kicker k) => k.At - k.Speed * step;
    /// <summary>The foot nearer to the ball: 1 left, -1 right.</summary>
    private int Near(Kicker k) { var h = Pitch.Heading(k.Yaw); return Vector2.Dot(Ball.At.Flat() - Was(k), new(h.Y, -h.X)) > 0.05f ? 1 : -1; }
    private static Vector3 Hands(Kicker k) => (k.At + Pitch.Heading(k.Yaw) * 0.34f).Up(0.72f);

    /// <summary>Somebody at the controls wants something. power 0..1; aim in pitch metres or zero for straight ahead; curl -1..1.</summary>
    public void Command(int index, Order what, float power, Vector2 aim, float curl)
    {
        if (index < 0 || index >= all.Length || Phase is Phase.Over or Phase.Goal || !float.IsFinite(power + aim.X + aim.Y + curl)) return; var k = all[index]; if (!k.Free) return;
        power = Math.Clamp(power, 0, 1); curl = Math.Clamp(curl, -1, 1); if (aim.LengthSquared() > 1) aim = aim.Unit();
        if (Phase == Phase.Ready) { if (index == Taker && what is Order.Pass or Order.Long or Order.Shoot) pending = (what, power, aim.LengthSquared() < 0.04f ? Pitch.Heading(k.Yaw) : aim, curl, 0); return; }
        if (Carrier == index) { if (what == Order.Skill) Feint(k, aim); else if (what != Order.Switch && pending is null) { pending = (what, power, aim, curl, Held ? 0.18f : Swing(what)); k.Do(Held ? Act.Throw : what == Order.Shoot ? Act.Shoot : Act.Pass, 0.4f); } return; }
        if (what == Order.Skill) { if (k.Keeper && Pitch.InArea(k.Team, k.At)) Dive(k, aim.LengthSquared() < 0.04f ? Math.Sign(Ball.At.Z - k.At.Y) : Math.Sign(aim.Y)); else Slide(k, aim); return; }
        if (Reachable(k)) { Meet(k, what, power, aim, curl); return; }
        if (what is Order.Pass or Order.Long && Carrier >= 0 && all[Carrier].Team == k.Team) { k.Mind.Asked = 1.6f; return; }
        Tackle(k);
    }

    private void Kicking(float dt)
    {
        if (volley is { } v)
        {
            var who = all[v.Who]; if (Carrier == v.Who && !Held) { volley = null; pending ??= (v.What, v.Power, v.Aim, v.Curl, Math.Max(0, v.In)); }
            else if (Carrier >= 0 || !who.Free) volley = null; else if ((v.In -= dt) > 0) volley = v; else { volley = null; if (Reachable(who)) Volley(who, v.What, v.Power, v.Aim, v.Curl); }
        }
        if (pending is not { } p) return; if (Carrier < 0) { pending = null; return; } var k = all[Carrier]; p.In -= dt; if (Held) { if (p.In > 0) { pending = p; return; } pending = null; Release(k, p); return; }
        // The body turns to where the ball shall go, and the foot can only kick what it reaches.
        if (k.Driver is null && p.Aim.LengthSquared() > 0.04f) k.Face(k.At + p.Aim, dt); k.ActTime = Math.Max(k.ActTime, 0.1f); if (p.In > 0) { pending = p; return; }
        var r = Ball.At.Flat() - Was(k); var l = r.Length(); var front = Vector2.Dot(r, Pitch.Heading(k.Yaw)); if (l < 0.66f && front > 0.15f || p.In < -0.4f && l < Dribble.Reach) { pending = null; Release(k, p); } else if (p.In < -0.4f) { pending = null; k.Do(Act.Run, 0); } else pending = p;
    }

    private void Release(Kicker k, (Order What, float Power, Vector2 Aim, float Curl, float In) p)
    {
        var thrown = Held; Carrier = -1; Held = false; sinceKick = 0; passer = -1; before = last == k.Index ? before : last; last = k.Index; indirect = false; if (!thrown) { k.Do(p.What == Order.Shoot ? Act.Shoot : Act.Pass, 0.36f); Note(k, Near(k), p.What == Order.Shoot ? Contact.Shot : Contact.Pass); } else k.Do(Act.Throw, 0.35f);
        var aim = p.Aim.LengthSquared() < 0.04f ? Pitch.Heading(k.Yaw) : p.Aim.Unit(); if (thrown) Ball.At = Hands(k);
        if (p.What == Order.Shoot) Shoot(k, aim, p.Aim, p.Power, p.Curl); else Pass(k, aim, p.Power, p.What == Order.Long, thrown); Ball.Strikes.Add(new(Touch.Kick, Ball.Speed.Length(), Ball.At));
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
        // A run gives the ball more speed; a ball at the end of the leg, or beside the foot, is hit less well.
        var r = Ball.At.Flat() - Was(k); var clean = 1 - 0.3f * Math.Clamp((r.Length() - 0.5f) / 0.4f, 0, 1); var extra = Math.Clamp(0.25f * Vector2.Dot(k.Speed, aim), -0.6f, 1.6f); var aside = 0.18f * Math.Clamp(Vector2.Dot(r, new(aim.Y, -aim.X)), -0.5f, 0.5f);
        var goal = new Vector2(Pitch.Way(k.Team) * Pitch.Length, 0); var from = Ball.At.Flat(); var there = goal - from; var toGoal = Vector2.Dot(aim, there.Unit());
        if (toGoal < 0.35f || there.Length() > 26) { var v = (9 + 15 * power) * clean + extra; var up = 0.12f + 0.4f * power; aim = (aim + new Vector2(aim.Y, -aim.X) * aside).Unit(); Ball.Hit((aim * v * MathF.Cos(up)).Up(v * MathF.Sin(up))); return; }
        // Somewhere in the goal: the stick chooses the corner, more power goes higher, too much goes over.
        var side = stick.LengthSquared() < 0.04f ? Wobble(0.9f) : Math.Clamp((aim.Y - there.Unit().Y) * 2.6f + Math.Sign(stick.Y) * Math.Min(0.75f, Math.Abs(stick.Y)), -0.92f, 0.92f); var speed = (12.5f + 13.5f * power) * clean + extra; var far = there.Length(); var pressed = all.Any(o => o.Team != k.Team && Vector2.Distance(o.At, k.At) < 1.3f) ? 1.35f : 1;
        var wild = Skill(k) * pressed * (0.35f + 0.028f * far + 0.35f * power * power); var z = side * (Pitch.Goal - 0.2f) + aside * far * 0.25f * -Pitch.Way(k.Team) + Wobble(wild); var y = 0.25f + 2.05f * MathF.Pow(power, 2.1f) + Math.Max(0, Wobble(wild * 0.55f));
        var target = new Vector2(goal.X, z); var way = target - from; far = way.Length(); var t = far / speed * (1 + far * 0.0068f); var spin = curl * 42; var bend = 0.5f * 0.0055f * spin * speed * t * t; way = way.Unit(); way = (way * far - new Vector2(way.Y, -way.X) * bend).Unit();
        Ball.Hit((way * speed).Up((y - Ball.At.Y) / t + Ball.Gravity / 2 * t), new Vector3(-way.Y * -6, spin, way.X * -6)); k.Tally.Shots++; shooter = k.Index; shotAge = 0; shotSeen = false; News.Add(new("shot", k.Team, k.Index)); foreach (var g in all) if (g.Keeper && g.Team != k.Team) { g.Mind.Seen = 0; g.Mind.Mark = Shootout && dice.NextSingle() > 0.45f ? 0 : 1; } // from the spot a keeper has to guess
    }

    private bool Reachable(Kicker k) => Carrier < 0 && k.Free && sinceKick > 0.25f && (Vector2.Distance(Ball.At.Flat(), k.At) < (Ball.At.Y > 0.7f ? 0.85f : 1.05f)) && Ball.At.Y < 2;
    /// <summary>Swings the leg, or the head, so that it is there when the ball comes nearest.</summary>
    private void Meet(Kicker k, Order what, float power, Vector2 aim, float curl)
    {
        if (volley is not null) return; var r = Ball.At.Flat() - k.At; var v = Ball.Speed.Flat() - k.Speed; var fast = v.LengthSquared(); volley = (k.Index, what, power, aim, curl, fast < 4 ? 0.12f : Math.Clamp(-Vector2.Dot(r, v) / fast, 0.04f, 0.14f)); k.Do(Ball.At.Y > 0.75f ? Act.Header : what == Order.Shoot ? Act.Shoot : Act.Pass, 0.4f);
    }
    /// <summary>Straight from the air or the ground, without stopping the ball: a header when it is high.</summary>
    private void Volley(Kicker k, Order what, float power, Vector2 aim, float curl)
    {
        Touched(k); var head = Ball.At.Y > 0.75f; Carrier = k.Index; Release(k, (what, head ? power * 0.55f : power, aim, head ? 0 : curl, 0)); if (head) { k.Do(Act.Header, 0.5f); LastTouch = LastTouch with { Kind = Contact.Header }; Ball.Strikes[^1] = new(Touch.Header, Ball.Speed.Length(), Ball.At); }
    }

    /// <summary>Whoever has the ball pushes it along. Between the pushes it rolls by itself.</summary>
    private void Lead(float dt)
    {
        if (Carrier < 0) return; var k = all[Carrier]; if (Held) { Ball.At = Hands(k); Ball.Speed = Ball.Spin = default; if (holdAge > 6) Release(k, (Order.Pass, 0.5f, Pitch.Heading(k.Yaw), 0, 0)); return; }
        if (!k.Free) { Carrier = -1; pending = null; return; }
        if (Vector2.Distance(Ball.At.Flat(), Was(k)) > Dribble.Lost) { Carrier = -1; pending = null; sinceKick = Math.Max(sinceKick, 0.5f); return; } Guide(k, Contact.Push);
        foreach (var o in all) if (o.Team != k.Team && o.Free && o.Rest <= 0 && Vector2.Distance(o.At + Pitch.Heading(o.Yaw) * 0.25f, Ball.At.Flat()) < 0.42f && dice.NextSingle() < 0.07f) { Win(o, k); break; }
    }
    /// <summary>A push with the foot, if one is due and the foot gets there.</summary>
    private void Guide(Kicker k, Contact kind)
    {
        var first = kind == Contact.Trap; var at = first ? k.At : Was(k); if (Ball.At.Y > 0.8f || Dribble.Touch(at, k.Speed, k.Wanted(Pace(k), true), Pitch.Heading(k.Yaw), Ball.At.Flat(), Ball.Speed.Flat(), first ? 9 : sinceTouch, foot, pending is not null, setup.Free ? Pitch.FenceX - 0.3f : Pitch.Length, setup.Free ? Pitch.FenceZ - 0.3f : Pitch.Width) is not { } v) return;
        Note(k, foot, kind, first); Ball.Speed = v.Up(Math.Min(0, Ball.Speed.Y)); Ball.Spin = new(v.Y / Ball.Radius, 0, -v.X / Ball.Radius); foot = -foot; sinceTouch = 0;
    }
    private void Legs() { if (Carrier < 0 || Held || Ball.At.Y > 0.8f) return; var k = all[Carrier]; var (at, v) = Dribble.Solid(k.At, k.Speed, Pitch.Heading(k.Yaw), Ball.At.Flat(), Ball.Speed.Flat()); Ball.At = at.Up(Ball.At.Y); Ball.Speed = v.Up(Ball.Speed.Y); }
    private void Win(Kicker o, Kicker from) { o.Tally.Tackles++; o.Rest = 0.4f; from.Rest = 0.7f; Take(o); News.Add(new("tackle", o.Team, o.Index, from.Index)); }
    private void Take(Kicker k) { Touched(k); Carrier = k.Index; holdAge = 0; pending = null; k.Mind.Held = 0; sinceTouch = 9; foot = Near(k); }
    /// <summary>Somebody touched the ball: a pass has arrived or was lost.</summary>
    private void Touched(Kicker k)
    {
        if (passer >= 0 && passer != k.Index) { if (all[passer].Team == k.Team) { all[passer].Tally.Accurate++; } else if (passAge < 2.5f) k.Tally.Blocks++; passer = -1; }
        if (last != k.Index) { if (last >= 0 && all[last].Team == k.Team) before = last; else before = -1; indirect = false; } last = k.Index; if (shooter >= 0 && shooter != k.Index && shotAge > 0.1f) shooter = all[shooter].Team == k.Team ? -1 : shooter;
    }

    private void Tackle(Kicker k)
    {
        if (k.Rest > 0 || !k.Free) return; k.Rest = 0.65f; k.Do(Act.Tackle, 0.35f); if (Carrier < 0 || Held) return; var o = all[Carrier]; if (o.Team == k.Team) return;
        var d = Ball.At.Flat() - k.At; if (d.Length() > 1.15f || Vector2.Dot(d.Unit(), Pitch.Heading(k.Yaw)) < 0.1f) return;
        // Whoever keeps the body between the ball and the other loses it less often.
        var covered = Vector2.Dot((o.At - k.At).Unit(), d.Unit()) > 0.75f && Vector2.Distance(o.At, k.At) < d.Length(); var chance = (covered ? 0.32f : 0.68f) * (k.Driver is not null ? 1.1f : setup.Level switch { 0 => 0.55f, 1 => 0.8f, _ => 1.05f }); if (o.Act == Act.Feint) chance *= 0.25f; if (dice.NextSingle() < chance) Win(k, o);
    }
    private void Slide(Kicker k, Vector2 aim)
    {
        if (k.Rest > 0 || Phase != Phase.Play) return; var way = aim.LengthSquared() < 0.04f ? Pitch.Heading(k.Yaw) : aim.Unit(); k.Yaw = way.Yaw(); k.Speed = way * Math.Max(6.4f, k.Speed.Length() + 1.2f); k.Rest = 2; k.Do(Act.Slide, 0.6f); News.Add(new("slide", k.Team, k.Index));
    }
    /// <summary>A quick step past somebody, with the ball.</summary>
    private void Feint(Kicker k, Vector2 aim)
    {
        if (k.Rest > 0 || Held) return; k.Rest = 1.6f; k.Do(Act.Feint, 0.45f); var way = aim.LengthSquared() < 0.04f ? Pitch.Heading(k.Yaw) : aim.Unit(); k.Yaw = way.Yaw(); k.Speed = way * 7.4f; News.Add(new("feint", k.Team, k.Index));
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
            if (k.Index == last && sinceKick < 0.4f) continue; var d = flat - k.At; if (Math.Abs(d.X) > 1.6f || Math.Abs(d.Y) > 1.6f) continue; var l = d.Length();
            if (k.Keeper && Pitch.InArea(k.Team, k.At) && at.Y < 2.05f && Hand(k, l)) return Carrier >= 0;
            if (k.Act == Act.Slide) { if (at.Y < 0.6f && Vector2.Distance(flat, k.At + Pitch.Heading(k.Yaw) * 0.55f) < 0.6f) { Clear(k); return false; } continue; }
            if (!k.Free) continue;
            if (at.Y < 0.75f && Vector2.Distance(flat, k.At + Pitch.Heading(k.Yaw) * 0.22f) < (last >= 0 && all[last].Team != k.Team && k.Driver is null ? 0.46f : Reach) && k.Rest <= 0.9f)
            {
                var close = (Ball.Speed.Flat() - k.Speed).Length(); var able = k.Driver is not null ? 15.5f : setup.Level switch { 0 => 10f, 1 => 12.5f, _ => 15f }; var opponent = last >= 0 && all[last].Team != k.Team; if (opponent) able -= 2.5f;
                if (close < able) { var shot = shooter >= 0 && all[shooter].Team != k.Team && shotAge < 1.5f; Take(k); Guide(k, Contact.Trap); if (shot) { k.Tally.Blocks++; shooter = -1; } if (close > 3.5f) k.Do(Act.Trap, 0.25f); return true; }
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
