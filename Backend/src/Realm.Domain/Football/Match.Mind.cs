using System.Numerics;

namespace Realm.Domain.Football;

// How the computer plays: everybody has a place that moves with the ball, and leaves it for a reason.
public sealed partial class Match
{
    private const float ThinkEvery = 0.2f; private const float Yard = 0.6f;
    private static readonly Vector2[] Places = [new(-18.6f, 0), new(-10, 0), new(-2.5f, -5.6f), new(-2.5f, 5.6f), new(5.5f, 0)];
    private static readonly Vector2[] Around = [new(0, 0), new(3, 0), new(-2.5f, 0), new(0, 3), new(0, -3), new(2.4f, 2.4f), new(2.4f, -2.4f), new(-2, 2.5f), new(-2, -2.5f)];
    private float quick => setup.Level switch { 0 => 0.84f, 1 => 0.94f, _ => 1 };
    private float Pace(Kicker k) => k.Driver is null ? quick : 1;

    /// <summary>The place of somebody in the formation 1-2-1 when the ball is somewhere and a side has it.</summary>
    private Vector2 Home(Kicker k, Vector2 ball, int side)
    {
        var way = Pitch.Way(k.Team); var p = Places[(int)k.Role]; if (k.Keeper) return new(p.X * way, 0); float u = ball.X * way, has = side == k.Team ? 3.2f : -2.6f;
        return new(Math.Clamp(p.X + u * 0.58f + has, -Pitch.Length + 2.5f, Pitch.Length - 2.5f) * way, Math.Clamp(p.Y * (side == k.Team ? 1.15f : 0.75f) + ball.Y * 0.32f, -Pitch.Width + 1, Pitch.Width - 1));
    }
    private int Has => Carrier >= 0 ? all[Carrier].Team : passer >= 0 ? all[passer].Team : last >= 0 ? all[last].Team : -1;

    private void Think(float dt)
    {
        foreach (var k in all)
        {
            var m = k.Mind; m.Asked = Math.Max(0, m.Asked - dt); m.Seen += dt; if (Carrier == k.Index) m.Held += dt;
            if (Phase == Phase.Ready) { if (k.Driver is null || k.Index == Taker || Next is Restart.KickOff or Restart.Shootout or Restart.Penalty) { Go(k, Station(k), Since > 1.5f && Next == Restart.KickOff || Vector2.Distance(k.At, Station(k)) > 5); if (k.Index == Taker && Vector2.Distance(k.At, Station(k)) < 0.2f || k.Index != Taker && Vector2.Distance(k.At, Station(k)) < 0.3f) { k.Aim = default; k.Face(k.Index == Taker ? spot + (spot - k.At) : Ball.At.Flat(), dt); } } else Away(k); continue; }
            if (k.Act == Act.Cheer) { Party_(k); continue; }
            if (k.Driver is not null) continue; if (setup.Free) { if (k.Keeper) Guard(k, dt); else { k.Aim = default; } continue; }
            if (k.Keeper) { Guard(k, dt); continue; } if ((m.Next -= dt) <= 0) { m.Next = ThinkEvery * (0.85f + 0.3f * dice.NextSingle()); Decide(k); }
            if (Phase == Phase.Play && !Shootout) { var far = Carrier == k.Index && Vector2.Distance(k.At, Ball.At.Flat()) > 0.85f; Go(k, far ? Ball.Soon(0.25f).Flat() : m.Goal, m.Hurry); if (far) k.Fast = true; } else k.Aim = default; if (k.Aim == default) k.Face(Ball.At.Flat(), dt);
        }
    }
    /// <summary>People at the controls may run, but not stand on the ball of the others.</summary>
    private void Away(Kicker k) { if (k.Team == Side) return; var d = k.At - spot; if (d.Length() < 2.8f) k.At = spot + (d.Length() < 0.1f ? new Vector2(-Pitch.Way(k.Team), 0) : d.Unit()) * 2.8f; }
    private void Party_(Kicker k) { var who = Goals.Count > 0 && Goals[^1].Who >= 0 ? all[Goals[^1].Who] : k; var corner = new Vector2(Pitch.Way(k.Team) * 14, (who.At.Y < 0 ? -1 : 1) * 7.5f); if (k == who || Goals.Count == 0 || Phase == Phase.Over) { var d = corner - k.At; k.Aim = Phase == Phase.Goal && d.Length() > 1 && Since < 2 ? d.Unit() : default; } else { var d = who.At - k.At; k.Aim = Phase == Phase.Goal && d.Length() > 1.5f && !k.Keeper ? d.Unit() : default; } k.Fast = false; }

    private static void Go(Kicker k, Vector2 to, bool fast) { var d = to - k.At; var l = d.Length(); k.Fast = fast && l > 1.2f; k.Aim = l < 0.18f ? default : d / l * Math.Min(1, l / Yard); }
    private IEnumerable<Kicker> Others(Kicker k) => all.Where(o => o.Team != k.Team);
    private float Open(Vector2 at, int team) { var best = 20f; foreach (var o in all) if (o.Team != team && !(o.Keeper && Pitch.InArea(o.Team, o.At) && !Pitch.InArea(o.Team, at))) best = Math.Min(best, Vector2.Distance(o.At, at)); return best; }
    /// <summary>How far the nearest opponent is from a pass, counting that far away there is more time to get into it.</summary>
    private float Lane(Vector2 from, Vector2 to, int team) { var best = 9f; foreach (var o in all) if (o.Team != team) { var along = Vector2.Distance(from, o.At) / Math.Max(1, Vector2.Distance(from, to)); if (along < 1.1f) best = Math.Min(best, Pitch.FromLane(o.At, from, to) - 0.8f * Math.Min(1, along)); } return best; }

    private void Decide(Kicker k)
    {
        var m = k.Mind; var ball = Ball.At.Flat(); m.Hurry = false;
        if (Carrier == k.Index) { WithBall(k); return; }
        var first = First(k.Team); if (Carrier < 0 && first == k && !(passer >= 0 && passer != k.Index && all[passer].Team == k.Team && Receiver() is { } r && r != k)) { Chase(k); return; }
        if (passer >= 0 && Has == k.Team && Receiver() == k) { Chase(k); return; } if (Has == k.Team) { Support(k); return; }
        if (first == k) Press(k); else Mark(k, ball);
    }
    /// <summary>Who of a team is at the ball first; somebody steered by a player counts too, so that two do not run for the same ball.</summary>
    private Kicker? First(int team) { Kicker? best = null; var least = 99f; foreach (var k in all) { if (k.Team != team || k.Keeper || !k.Free) continue; var t = Time(k); if (k.Index == last && sinceKick < 0.6f) t += 2; if (t < least) (least, best) = (t, k); } return best; }
    private float Time(Kicker k) { if (Carrier >= 0) return Vector2.Distance(k.At, Ball.At.Flat()) / Kicker.Sprint; for (var t = 0f; t < 3; t += 0.15f) { var at = Ball.Soon(t); if (at.Y < 1 && Vector2.Distance(at.Flat(), k.At) < Kicker.Sprint * 0.92f * t + 0.6f) return t; } return 3 + Vector2.Distance(Ball.At.Flat(), k.At); }
    private Kicker? Receiver() { Kicker? best = null; var least = 99f; foreach (var k in all) if (k.Team == all[passer].Team && k.Index != passer) { var t = Time(k); if (t < least) (least, best) = (t, k); } return best; }
    private void Chase(Kicker k)
    {
        var t = Math.Min(2.5f, Time(k)); var at = Ball.Soon(t).Flat(); at = Vector2.Clamp(at, new(-Pitch.Length, -Pitch.Width), new(Pitch.Length, Pitch.Width)); k.Mind.Goal = at; k.Mind.Hurry = t > 0.5f;
        if (pending is not null || !Reachable(k)) return; var goal = -Pitch.GoalOf(k.Team); if (Ball.At.Y > 0.8f || Vector2.Distance(k.At, goal) < 6 && dice.Next(3) == 0) Volley(k, Vector2.Distance(k.At, goal) < 10 ? Order.Shoot : Order.Pass, 0.3f + 0.3f * dice.NextSingle(), goal - k.At, 0);
    }

    private void WithBall(Kicker k)
    {
        var m = k.Mind; if (pending is not null || Vector2.Distance(k.At, Ball.At.Flat()) > 0.8f) return; var way = Pitch.Way(k.Team); var goal = new Vector2(way * Pitch.Length, 0); var d = goal - k.At; var far = d.Length(); var free = Open(k.At, k.Team); var pressed = free < 1.7f; var level = setup.Level;
        // A shot: near enough, not too much to the side, and somebody in the way counts.
        var wide = Math.Abs(d.X) / Math.Max(0.1f, far); var lane = Lane(Ball.At.Flat(), goal, k.Team); var keeperOnly = all.Where(o => o.Team != k.Team && !o.Keeper).All(o => Pitch.FromLane(o.At, k.At, goal) > 0.55f); var shot = (1.12f - far / 15.5f) * wide * (keeperOnly ? 1 : 0.45f) + (pressed ? 0.05f : 0);
        if (m.Held > 0.15f && shot > 0.42f + 0.3f * dice.NextSingle()) { var side = dice.Next(2) * 2 - 1; Order_(k, Order.Shoot, Math.Clamp(0.32f + far * 0.022f + Wobble(0.22f), 0.15f, 0.85f), new Vector2(d.X, side * (1.1f + 0.5f * dice.NextSingle()) - k.At.Y).Unit() + new Vector2(0, side * 0.3f), far > 7 && dice.Next(3) == 0 ? -side * way * 0.8f : 0); return; }
        var best = Choose(k, false, out var worth, out var high); var patience = 0.86f - Math.Min(0.35f, m.Held * 0.11f) - (pressed ? 0.24f : 0) + (level == 0 ? 0.05f : 0); if (best is not null && m.Held > (pressed ? 0.2f : 0.45f) && worth > patience) { Order_(k, high ? Order.Long : Order.Pass, 0.35f + 0.2f * dice.NextSingle(), best.At + best.Speed * 0.35f - k.At, 0); return; }
        if (pressed && k.Rest <= 0 && level > 0 && dice.NextSingle() < 0.03f * level) { Command(k.Index, Order.Skill, 0, Way(k, way), 0); return; }
        m.Goal = k.At + Way(k, way) * 3; m.Hurry = !pressed && free > 3;
    }
    private void Order_(Kicker k, Order what, float power, Vector2 aim, float curl) => Begin(k, what, power, aim.Unit(), curl);
    /// <summary>The best direction to run with the ball: forward, away from others, not over a line.</summary>
    private Vector2 Way(Kicker k, int way)
    {
        var best = new Vector2(way, 0); var most = -99f; for (var i = 0; i < 12; i++) { var a = i * MathF.Tau / 12; var d = new Vector2(MathF.Cos(a), MathF.Sin(a)); var at = k.At + d * 2.4f; if (Math.Abs(at.X) > Pitch.Length - 0.5f || Math.Abs(at.Y) > Pitch.Width - 0.5f) continue; var goal = new Vector2(way * Pitch.Length, 0); var s = (Vector2.Distance(k.At, goal) - Vector2.Distance(at, goal)) * 0.42f + Math.Min(3.2f, Open(at, k.Team)) * 0.75f + 0.25f * Vector2.Dot(d, Pitch.Heading(k.Yaw)); if (s > most) (most, best) = (s, d); } return best;
    }
    private Kicker? Choose(Kicker k, bool must) { var to = Choose(k, must, out _, out _); return to; }
    private Kicker? Choose(Kicker k, bool must, out float worth, out bool high)
    {
        Kicker? best = null; worth = must ? -99 : 0.1f; high = false; var way = Pitch.Way(k.Team); var from = k.At; foreach (var o in all)
        {
            if (o.Team != k.Team || o == k || !o.Free) continue; var to = o.At + o.Speed * 0.4f; var far = Vector2.Distance(from, to); if (far is < 2 or > 24) continue; var lane = Lane(from, to, k.Team); var lofted = lane < 0.5f && far > 9; var clear = lofted ? 0.55f : Math.Clamp((lane + 0.1f) / 1.5f, 0, 1); var ahead = (to.X - from.X) * way;
            var s = clear * 0.52f + Math.Min(4, Open(to, k.Team)) / 4 * 0.28f + Math.Clamp(ahead / 12, -0.3f, 1) * 0.3f + (o.Mind.Asked > 0 ? 0.4f : 0) + (o.Driver is not null ? 0.05f : 0) - (o.Keeper ? 0.22f : 0) - Math.Max(0, far - 13) * 0.02f; if (Vector2.Distance(to, new(way * Pitch.Length, 0)) < 8) s += 0.12f; if (s > worth) (worth, best, high) = (s, o, lofted);
        }
        return best;
    }

    private void Support(Kicker k)
    {
        var ball = Ball.At.Flat(); var home = Home(k, ball, k.Team); var way = Pitch.Way(k.Team); var best = home; var most = -99f; foreach (var o in Around)
        {
            var at = Vector2.Clamp(home + o * 1.15f, new(-Pitch.Length + 1, -Pitch.Width + 0.8f), new(Pitch.Length - 1, Pitch.Width - 0.8f)); var mates = 9f; foreach (var q in all) if (q.Team == k.Team && q != k && !q.Keeper) mates = Math.Min(mates, Vector2.Distance(q.At, at)); var far = Vector2.Distance(ball, at);
            var s = Math.Min(3.5f, Open(at, k.Team)) * 0.5f + Math.Clamp(Lane(ball, at, k.Team), 0, 2) * 0.7f + Math.Min(4.5f, mates) * 0.3f + at.X * way * 0.05f - Math.Max(0, 4 - far) * 0.6f - Vector2.Distance(at, k.At) * 0.07f - o.Length() * 0.06f; if (s > most) (most, best) = (s, at);
        }
        k.Mind.Goal = best; k.Mind.Hurry = Vector2.Distance(best, k.At) > 4.5f;
    }
    private void Press(Kicker k)
    {
        var o = all[Math.Max(0, Carrier)]; var own = Pitch.GoalOf(k.Team); var ball = Ball.At.Flat(); var d = Vector2.Distance(k.At, ball); var side = (own - ball).Unit(); k.Mind.Goal = d > 2.2f ? ball + side * 1.1f + o.Speed * 0.25f : ball + side * 0.15f; k.Mind.Hurry = d > 1.6f; if (Held) { k.Mind.Goal = Home(k, ball, 1 - k.Team); return; }
        if (d < 0.85f && dice.NextSingle() < setup.Level switch { 0 => 0.22f, 1 => 0.36f, _ => 0.55f }) Tackle(k); else if (d is > 1 and < 1.9f && k.Speed.Length() > 5 && Vector2.Distance(k.At, own) > Vector2.Distance(ball, own) && dice.NextSingle() < 0.03f * setup.Level && !Pitch.InArea(k.Team, ball)) Slide(k, ball + o.Speed * 0.2f - k.At);
    }
    /// <summary>Between the own goal and an opponent nobody else is looking after, a little towards the ball; or straight in the way of a pass.</summary>
    private void Mark(Kicker k, Vector2 ball)
    {
        var own = Pitch.GoalOf(k.Team); var home = Home(k, ball, 1 - k.Team); Kicker? his = null; var least = 99f; foreach (var o in Others(k)) { if (o.Keeper || o.Index == Carrier) continue; var taken = all.Any(q => q.Team == k.Team && q != k && q.Driver is null && q.Mind.Mark == o.Index && Vector2.Distance(q.At, o.At) < Vector2.Distance(k.At, o.At)); var s = Vector2.Distance(o.At, home) + (taken ? 7 : 0) + Vector2.Distance(o.At, own) * 0.25f; if (s < least) (least, his) = (s, o); }
        if (his is null || k.Role == Role.Back && Vector2.Distance(his.At, own) > 17) { k.Mind.Mark = -1; k.Mind.Goal = home; } else { k.Mind.Mark = his.Index; var tight = Vector2.Distance(his.At, own) < 12 ? 1.0f : 1.9f; k.Mind.Goal = his.At + (own - his.At).Unit() * tight + (ball - his.At).Unit() * (tight * 0.5f); } k.Mind.Hurry = Vector2.Distance(k.Mind.Goal, k.At) > 3;
    }

    /// <summary>The keeper: on the line between ball and goal, out for loose balls, and down for shots after a moment.</summary>
    private void Guard(Kicker k, float dt)
    {
        var way = Pitch.Way(k.Team); var goal = Pitch.GoalOf(k.Team); var ball = Ball.At.Flat(); var m = k.Mind; if (!k.Free) return;
        if (Carrier == k.Index)
        {
            k.Aim = default; k.Yaw += Math.Clamp(Pitch.Turn(k.Yaw, new Vector2(way, 0).Yaw()), -6 * dt, 6 * dt); if (holdAge < 1 + 0.5f * (k.Index % 3) || pending is not null || setup.Free && holdAge < 0.8f) return;
            var to = setup.Free ? null : Choose(k, false, out _, out _); if (setup.Free) { Begin(k, Order.Pass, 0.6f, new Vector2(way, Wobble(1.2f)).Unit(), 0); return; } if (to is null && holdAge < 3) return; Begin(k, to is null || Vector2.Distance(to.At, k.At) > 13 ? Order.Long : Order.Pass, 0.6f, to is null ? new(way, 0.2f) : to.At - k.At, 0); return;
        }
        var v = Ball.Speed; var coming = -v.X * way; var line = k.At.X; var alert = setup.Level switch { 0 => 0.3f, 1 => 0.2f, _ => 0.17f };
        if (Carrier < 0 && coming > 5 && !(Next is Restart.Shootout && Phase == Phase.Ready))
        {
            var t = (line - Ball.At.X) / v.X; if (t is > 0 and < 1.3f)
            {
                var at = Ball.Soon(t); if (Math.Abs(at.Z) < Pitch.Goal + 0.25f && at.Y < Pitch.High + 0.2f && m.Seen > alert + (Shootout ? 0.14f : 0))
                {
                    var off = at.Z + Ball.Spin.Y * 0.0055f * Math.Abs(v.X) * 0.35f * t * t * Math.Sign(-v.X) - k.At.Y; if (Math.Abs(off) > 0.5f && t < 0.2f + Math.Abs(off) * 0.16f) { Dive(k, m.Mark == 0 ? -Math.Sign(off) : Math.Sign(off)); return; }
                    k.Aim = Math.Abs(off) < 0.12f || m.Mark == 0 ? default : new(0, Math.Clamp(off * 3, -1, 1)); k.Fast = true; if (k.Aim == default) k.Face(ball, dt); return;
                }
            }
        }
        if (Shootout || Phase == Phase.Goal) { k.Aim = default; k.Face(ball, dt); return; }
        var near = Vector2.Distance(ball, goal); if (Carrier < 0 && !setup.Free && near < Pitch.Area + 1 && Ball.At.Y < 1.8f && v.Length() < 9) { var mine = Time(k); if (Others(k).Where(o => !o.Keeper).All(o => Time(o) > mine - 0.1f) && !all.Any(o => o.Team == k.Team && !o.Keeper && Time(o) < mine - 0.3f)) { Go(k, Ball.Soon(mine).Flat(), true); return; } }
        if (Carrier >= 0 && all[Carrier].Team != k.Team && Vector2.Distance(k.At, ball) < 1.1f && dice.NextSingle() < 0.08f && Pitch.InArea(k.Team, k.At)) { var o = all[Carrier]; if (o.Rest <= 0) { k.Tally.Saves++; Win(k, o); return; } }
        var outward = near < 9 ? 1.5f : near > 22 ? 3 : 0.9f; var to2 = goal + new Vector2(way * outward, Math.Clamp(ball.Y * 0.16f + (ball - goal).Unit().Y * outward * 0.6f, -1.3f, 1.3f)); Go(k, to2, false); if (Vector2.Distance(k.At, to2) < 0.35f) { k.Aim = default; k.Face(ball, dt); }
    }
}
