using System.Numerics;

namespace Realm.Domain.Football;

public enum Phase { Ready, Play, Goal, Over }
public enum Restart { KickOff, KickIn, Corner, Clearance, FreeKick, Penalty, Shootout }
/// <summary>What happened, for the players and for the record. Who: a footballer or -1.</summary>
public sealed record Happening(string What, int Team, int Who = -1, int By = -1);
/// <summary>How a match is played. Level: 0 easy, 1 usual, 2 hard. Goals: whether goals are counted; Decide: a draw is decided by kicks from the spot.</summary>
public sealed record Setup(int Minutes = 5, int Level = 1, bool Decide = true, bool Free = false);

/// <summary>One five-a-side match. Knows nothing of networks or money: orders go in, positions and happenings come out. Only this class counts goals.</summary>
public sealed partial class Match
{
    private const float KickInOff = 3, Ready = 1.1f, GiveUp = 6, Party = 4.2f;
    private readonly Random dice; private readonly Setup setup; private readonly Kicker[] all;
    public IReadOnlyList<Kicker> Kickers => all; public Ball Ball { get; } = new(); public Setup Setup => setup;
    public Phase Phase { get; private set; } = Phase.Ready;
    public Restart Next { get; private set; } = Restart.KickOff;
    /// <summary>The team that restarts, and who does it.</summary>
    public int Side { get; private set; } public int Taker { get; private set; } = -1;
    public int[] Score { get; } = [0, 0]; public int[] Spots { get; } = [0, 0]; public int[] Taken { get; } = [0, 0];
    public bool Shootout { get; private set; }
    public float Left { get; private set; } public float Played { get; private set; } public float Since { get; private set; }
    /// <summary>Who has the ball at the feet or in the hands.</summary>
    public int Carrier { get; private set; } = -1; public bool Held { get; private set; }
    public List<Happening> News { get; } = [];
    public List<(float At, int Team, int Who, int By, bool Own)> Goals { get; } = [];
    public int[] Possession { get; } = [0, 0];

    /// <summary>The kick that somebody is about to make.</summary>
    public Swing? Kick => Phase == Phase.Play ? pending : null; public float SinceKick => sinceKick;

    private Vector2 spot; private Vector3 carriedFrom; private int last = -1, before = -1, passer = -1, shooter = -1; private float passAge = 99, shotAge = 99, sinceKick = 99, holdAge, danger; private bool indirect; private Swing? pending; private bool shotSeen;

    public Match(IReadOnlyList<Kicker> kickers, Setup setup, Random dice)
    {
        if (kickers.Count > 10 || kickers.Where((k, i) => k.Index != i).Any()) throw new ArgumentException("Footballers are numbered from 0 to 9.");
        this.dice = dice; this.setup = setup; all = [.. kickers]; Left = setup.Minutes * 60; foreach (var k in all) { k.At = Home(k, Vector2.Zero, 0) with { }; k.Yaw = new Vector2(Pitch.Way(k.Team), 0).Yaw(); }
        if (setup.Free) { Phase = Phase.Play; Ball.Put(default(Vector2)); } else Halt(Restart.KickOff, dice.Next(2), Vector2.Zero);
    }

    /// <summary>A shorter match, for trying things out.</summary>
    public void Shorten(double share) => Left = (float)(Left * share);
    /// <summary>The side that has won, or -1.</summary>
    public int Winner => Score[0] + (Shootout ? Spots[0] * 0.01 : 0) is var a && Score[1] + (Shootout ? Spots[1] * 0.01 : 0) is var b ? a > b ? 0 : b > a ? 1 : -1 : -1;
    public Kicker? Best => all.Where(k => k.Tally.Worth > 0).OrderByDescending(k => k.Tally.Worth + (k.Team == Winner ? 0.5 : 0)).FirstOrDefault();

    public void Step(float dt)
    {
        if (Phase == Phase.Over) { foreach (var k in all) Idle(k, dt); Ball.Step(dt); return; }
        Since += dt; passAge += dt; shotAge += dt; sinceKick += dt; Played += dt; if (Carrier >= 0) { holdAge += dt; Possession[all[Carrier].Team]++; }
        if (!setup.Free && !Shootout && (Phase == Phase.Play || Phase == Phase.Ready && Next != Restart.KickOff)) Left = Math.Max(0, Left - dt);
        Think(dt); foreach (var k in all) Move(k, dt); Apart();
        switch (Phase)
        {
            case Phase.Ready: Prepare(dt); break;
            case Phase.Play: Kicking(dt); Lead(dt); if (!Held) Ball.Step(dt, Meet); if (Phase == Phase.Play) { Stuck(dt); Whistle(); } break;
            case Phase.Goal: Ball.Step(dt); if (Since > Party) { if (Left <= 0 && !Shootout) End(); else Halt(Restart.KickOff, 1 - Side, Vector2.Zero); } break;
        }
    }
    private void Whistle()
    {
        // The last attack is played to its end, but not for ever.
        if (setup.Free || Shootout || Left > 0) return; danger += 0.05f; if (Ball.Speed.Length() > 9 && danger < 2.5f) return; End();
    }

    private void Idle(Kicker k, float dt) { k.Aim = default; k.Fast = false; k.ActTime -= dt; if (k.ActTime <= 0 && k.Act is Act.Slide or Act.Dive or Act.Fallen) k.Do(Act.Run, 0); k.Run(dt); }
    private void End()
    {
        if (!Shootout && Score[0] == Score[1] && setup.Decide) { Shootout = true; News.Add(new("shootout", -1)); Halt(Restart.Shootout, 0, new(Pitch.Length - Pitch.Spot, 0)); return; }
        Finish();
    }
    /// <summary>Ends the match as it stands.</summary>
    public void Finish()
    {
        if (Phase == Phase.Over) return; Phase = Phase.Over; Since = 0; Carrier = -1; Held = false; pending = null; News.Add(new("over", Winner)); foreach (var k in all) if (Winner >= 0) k.Do(k.Team == Winner ? Act.Cheer : Act.Sad, 60);
    }

    private void Move(Kicker k, float dt)
    {
        if (k.ActTime > 0 && (k.ActTime -= dt) <= 0) { if (k.Act is Act.Slide or Act.Dive) k.Do(Act.Fallen, k.Act == Act.Dive ? 0.45f : 0.4f); else k.Do(Act.Run, 0); }
        k.Rest = Math.Max(0, k.Rest - dt);
        switch (k.Act)
        {
            case Act.Slide: k.Speed *= 1 - 1.5f * dt; k.At += k.Speed * dt; break;
            case Act.Dive: k.Speed *= 1 - 2.4f * dt; k.At += k.Speed * dt; break;
            case Act.Fallen: k.Speed *= Math.Max(0, 1 - 9 * dt); k.At += k.Speed * dt; break;
            case Act.Cheer: k.Run(dt, 0.75f); break;
            case Act.Sad: k.Aim = default; k.Run(dt); break;
            default: if (Held && Carrier == k.Index) { k.Run(dt, 0.55f); Keep(k); } else { Stance(k); k.Run(dt, Pace(k), Carrier == k.Index); if (Swinging(k) is { } s) { k.Aim = s.Keep; k.Face(k.At + s.Aim, dt); } } break;
        }
        k.At = Vector2.Clamp(k.At, new(-Pitch.FenceX + 0.45f, -Pitch.FenceZ + 0.45f), new(Pitch.FenceX - 0.45f, Pitch.FenceZ - 0.45f)); Frames(k);
    }
    /// <summary>A keeper with the ball in the hands stays in the area.</summary>
    private static void Keep(Kicker k) { var g = Pitch.GoalOf(k.Team); var d = k.At - g; var l = new Vector2(d.X, Math.Max(0, Math.Abs(d.Y) - Pitch.Goal)).Length(); if (l > Pitch.Area - 0.3f) k.At = g + d * ((Pitch.Area - 0.3f) / l); }
    /// <summary>People go round the goals: through neither posts nor nets.</summary>
    private static void Frames(Kicker k)
    {
        var s = Math.Sign(k.At.X); var d = k.At.X * s - Pitch.Length; const float r = Kicker.Body, w = Pitch.Goal + Pitch.Post; if (d < -r || d > Pitch.Depth + r) return;
        foreach (var z in (ReadOnlySpan<float>)[-w, w]) { var off = k.At.Y - z; if (Math.Abs(off) < r && d < Pitch.Depth + r) { if (d < 0) { var p = new Vector2(s * Pitch.Length, z); var n = k.At - p; var l = n.Length(); if (l < r && l > 1e-4f) k.At = p + n / l * r; } else k.At.Y = z + (off < 0 ? -r : r); } }
        if (Math.Abs(k.At.Y) < w && d > Pitch.Depth - r) k.At.X = s * (Pitch.Length + (d < Pitch.Depth ? Pitch.Depth - r : Pitch.Depth + r));
    }
    private void Apart()
    {
        for (var i = 0; i < all.Length; i++) for (var j = i + 1; j < all.Length; j++)
        {
            var (a, b) = (all[i], all[j]); var d = b.At - a.At; var l = d.Length(); const float r = Kicker.Body * 2; if (l >= r) return_(); else { var n = l < 1e-3f ? new Vector2(1, 0) : d / l; var push = (r - l) / 2; a.At -= n * push; b.At += n * push; var into = Vector2.Dot(a.Speed - b.Speed, n); if (into > 0) { a.Speed -= n * into * 0.4f; b.Speed += n * into * 0.4f; } }
            static void return_() { }
        }
    }

    // ---- Restarts -----------------------------------------------------------------------------------------------------

    private void Halt(Restart how, int side, Vector2 at)
    {
        Phase = Phase.Ready; Next = how; Side = side; spot = how == Restart.Clearance ? Pitch.GoalOf(side) + new Vector2(Pitch.Way(side) * 1.8f, 0) : at; Since = 0; Carrier = -1; Held = false; pending = null; indirect = false; passer = shooter = -1; danger = 0; carriedFrom = default;
        Taker = how == Restart.Clearance ? all.First(k => k.Team == side && k.Keeper).Index : how == Restart.Shootout ? all.Where(k => k.Team == side).OrderBy(k => k.Keeper ? 9 : (k.Index % 5 + Taken[side]) % 5).First().Index : all.Where(k => k.Team == side && !k.Keeper).OrderBy(k => Vector2.Distance(k.At, at) - (k.Driver is not null ? 3 : 0)).First().Index;
        foreach (var k in all) if (k.Act is Act.Cheer or Act.Sad) k.Do(Act.Run, 0); News.Add(new(how.ToString(), side, Taker));
    }
    /// <summary>Where somebody stands while the ball is brought back.</summary>
    private Vector2 Station(Kicker k)
    {
        var way = Pitch.Way(k.Team);
        if (Next is Restart.Shootout or Restart.Penalty)
        {
            var goal = Math.Sign(spot.X) * Pitch.Length; if (k.Index == Taker) return spot - new Vector2(Math.Sign(goal) * (Since < Ready ? 1.6f : 0.55f), 0);
            if (k.Keeper && k.Team != Side) return new(goal - Math.Sign(goal) * 0.25f, 0); if (Next == Restart.Shootout) return new(-Math.Sign(goal) * 1.5f + (k.Team == Side ? 0 : -3) * Math.Sign(goal), (k.Index % 5 - 2) * 1.3f);
            var home = Home(k, spot, Side); var most = Pitch.Length - Pitch.Spot - 2.6f; return new(goal > 0 ? Math.Min(home.X, most) : Math.Max(home.X, -most), home.Y);
        }
        if (k.Index == Taker) { var from = Next switch { Restart.KickOff => new Vector2(-way * 0.55f, 0), Restart.KickIn => new(0, Math.Sign(spot.Y) * 0.5f), Restart.Corner => new(Math.Sign(spot.X) * 0.4f, Math.Sign(spot.Y) * 0.35f), Restart.Clearance => default, _ => new(-way * 0.55f, 0) }; return spot + from; }
        var at = Home(k, spot, Side); if (Next == Restart.KickOff) at = new(way * Math.Min(-0.9f, at.X * way - 3), at.Y);
        var off = at - spot; var clear = Next == Restart.KickOff ? Pitch.Circle + 0.3f : 3.2f; if (k.Team != Side && off.Length() < clear) at = spot + (off.Length() < 0.1f ? new Vector2(-way, 0) : off.Unit()) * clear; return at;
    }
    private void Prepare(float dt)
    {
        // The ball comes back by a short throw from outside, so it never disappears.
        if (Since < 0.45f) { Ball.Step(dt); return; } if (carriedFrom == default) carriedFrom = Ball.At;
        var keeperHas = Next == Restart.Clearance; var to = keeperHas ? Hands(all[Taker]) : spot.Up(Ball.Radius); var u = Math.Clamp((Since - 0.45f) / Math.Max(0.65f, Vector3.Distance(carriedFrom, to) / 20), 0, 1); Ball.Speed = Ball.Spin = default; Ball.At = Vector3.Lerp(carriedFrom, to, u) + new Vector3(0, MathF.Sin(u * MathF.PI) * Math.Min(1.6f, Vector3.Distance(carriedFrom, to) * 0.2f), 0);
        if (keeperHas && u >= 1) { if (Since > Ready && Vector2.Distance(all[Taker].At, spot) < 3 || Since > 6) { Carrier = Taker; Held = true; holdAge = 0; Phase = Phase.Play; last = Taker; Since = 0; News.Add(new("play", Side)); } return; }
        var t = all[Taker]; var there = Vector2.Distance(t.At, spot) < 0.85f; var everybody = Next is not (Restart.KickOff or Restart.Shootout or Restart.Penalty) || all.All(k => Vector2.Distance(k.At, Station(k)) < 1.2f) || Since > 5.5f;
        if (Since < Ready || u < 1 || !there || !everybody) { if (Since > 8) t.At = Station(t); return; }
        if (t.Driver is null) { if (Since > Ready + 0.6f) Take(t, null); } else if (pending is not null) Take(t, pending); else if ((holdAge += dt) > GiveUp) Take(t, null);
    }
    private void Take(Kicker t, Swing? how)
    {
        var kind = Next; Phase = Phase.Play; Since = 0; Carrier = t.Index; Held = false; last = t.Index; holdAge = 0; pending = null; danger = 0;
        // Whoever takes it swings the leg first; the ball lies still until the foot is there.
        var kicks = kind is Restart.KickIn or Restart.KickOff; t.Mind.Goal = t.At; t.Mind.Next = 0.5f; if (t.Driver is null) t.Aim = default;
        if (kind is Restart.Shootout or Restart.Penalty) { if (kind == Restart.Shootout) Taken[Side]++; var goal = Math.Sign(spot.X); t.Yaw = new Vector2(goal, 0).Yaw(); var aim = how is { } h ? h.Aim : new(goal, (dice.Next(2) * 2 - 1) * (0.35f + 0.5f * dice.NextSingle())); Begin(t, Order.Shoot, how?.Power ?? 0.35f + 0.35f * dice.NextSingle(), aim, how?.Curl ?? 0); }
        else if (how is { } own) Begin(t, own.What, own.Power, own.Aim, own.Curl, kicks); else { var to = Choose(t, true); Begin(t, kind == Restart.Corner && dice.Next(3) > 0 ? Order.Long : Order.Pass, 0.5f, to is null ? -t.At.Unit() : (to.At - t.At).Unit(), 0, kicks); }
        News.Add(new("play", Side));
    }

    // ---- The lines ----------------------------------------------------------------------------------------------------

    /// <summary>After every short step of the ball: goal, out of play, or somebody who stops it.</summary>
    private bool Meet()
    {
        var at = Ball.At; const float r = Ball.Radius;
        if (!setup.Free && Math.Abs(at.X) > Pitch.Length + r) { if (Math.Abs(at.Z) < Pitch.Goal && at.Y < Pitch.High) Goal(at.X > 0 ? 0 : 1); else Out(at); return true; }
        if (!setup.Free && Math.Abs(at.Z) > Pitch.Width + r) { Out(at); return true; }
        if (setup.Free && Math.Abs(at.X) > Pitch.Length + r && Math.Abs(at.X) < Pitch.Length + Pitch.Depth && Math.Abs(at.Z) < Pitch.Goal && at.Y < Pitch.High) { if (!shotSeen) { shotSeen = true; var team = at.X > 0 ? 0 : 1; Score[team]++; News.Add(new("goal", team, last)); if (last >= 0) all[last].Tally.Goals++; } }
        else if (setup.Free && Math.Abs(at.X) < Pitch.Length - 1) shotSeen = false;
        return Touching();
    }
    private void Goal(int team)
    {
        if (Shootout) { Spots[team]++; Tried(true); return; }
        // Straight from a kick-in or a kick-off it does not count.
        if (indirect) { Halt(Restart.Clearance, 1 - team, Vector2.Zero); return; }
        Score[team]++; var who = last; var own = who >= 0 && all[who].Team != team; if (own && shooter >= 0 && all[shooter].Team == team && shotAge < 2.5f) { who = shooter; own = false; }
        var by = -1; if (who >= 0) { if (own) all[who].Tally.Own++; else { var t = all[who].Tally; t.Goals++; if (shooter == who && shotAge < 4) t.OnTarget++; else { t.Shots++; t.OnTarget++; } if (before >= 0 && before != who && all[before].Team == team && passAge < 8) { by = before; all[by].Tally.Assists++; } } }
        Goals.Add((Played, team, who, by, own)); News.Add(new(own ? "own" : "goal", team, who, by)); Phase = Phase.Goal; Side = team; Since = 0; Carrier = -1; Held = false; pending = null; shooter = passer = -1;
        foreach (var k in all) if (k.Act != Act.Fallen) k.Do(k.Team == team ? Act.Cheer : Act.Sad, Party);
    }
    private void Out(Vector3 at)
    {
        if (Shootout) { Tried(false); return; }
        var side = last >= 0 ? 1 - all[last].Team : dice.Next(2); passer = -1; if (shooter >= 0) { shooter = -1; }
        if (Math.Abs(at.X) <= Pitch.Length + Ball.Radius) { Halt(Restart.KickIn, side, new(Math.Clamp(at.X, -Pitch.Length + 0.4f, Pitch.Length - 0.4f), Math.Sign(at.Z) * Pitch.Width)); return; }
        var end = at.X > 0 ? 1 : -1; var defends = end > 0 ? 1 : 0; if (side == defends) Halt(Restart.Clearance, defends, Vector2.Zero); else Halt(Restart.Corner, side, new(end * (Pitch.Length - 0.25f), Math.Sign(at.Z) * (Pitch.Width - 0.25f)));
    }
    /// <summary>One kick from the spot is over. Five each, then one by one.</summary>
    private void Tried(bool hit)
    {
        if (Phase != Phase.Play) return; News.Add(new(hit ? "scored" : "missed", Side, Taker)); shooter = -1; const int Five = 5; int a = Taken[0], b = Taken[1], x = Spots[0], y = Spots[1];
        var decided = a <= Five && b <= Five ? x > y + Five - b || y > x + Five - a : a == b && x != y; if (decided || a + b >= 40) { Finish(); return; }
        Halt(Restart.Shootout, 1 - Side, new(Pitch.Way(1 - Side) * (Pitch.Length - Pitch.Spot), 0));
    }
    /// <summary>A shoot-out ends when the shot is over; free balls in corners come back into play.</summary>
    private void Stuck(float dt)
    {
        if (Shootout && Phase == Phase.Play && Since > 0.4f && (pending is null || sinceKick < Since) && (Held || Since > 4 || Ball.Speed.Length() < 0.6f || Carrier >= 0)) { Tried(false); return; }
        if (setup.Free || pending is not null) return; if (Carrier < 0 && Ball.Speed.Length() < 0.2f && Math.Abs(Ball.At.Y) > 1) Out(Ball.At);
    }

    private void Foul(Kicker by, Kicker on)
    {
        by.Tally.Fouls++; on.Do(Act.Fallen, 0.9f); if (setup.Free || Phase != Phase.Play || Shootout) return; var at = on.At; News.Add(new("foul", by.Team, by.Index, on.Index)); var goal = Pitch.GoalOf(by.Team);
        if (Pitch.InArea(by.Team, at)) Halt(Restart.Penalty, on.Team, goal - new Vector2(Math.Sign(goal.X) * Pitch.Spot, 0)); else Halt(Restart.FreeKick, on.Team, Vector2.Clamp(at, new(-Pitch.Length + 0.5f, -Pitch.Width + 0.5f), new(Pitch.Length - 0.5f, Pitch.Width - 0.5f)));
    }
}
