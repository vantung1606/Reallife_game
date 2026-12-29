namespace Realm.Domain.Badminton;

/// <summary>Points and games by the laws: every rally counts, a game goes to so many points with two to spare, and at the cap one is enough.</summary>
public sealed class Score(int to, int best)
{
    public int To { get; } = to; public int Best { get; } = best; public int Cap => To == 21 ? 30 : To + 4;
    public int[] Points { get; } = [0, 0]; public int[] Games { get; } = [0, 0]; public List<int[]> Past { get; } = []; public int Server;
    public bool Over => Games.Max() > Best / 2; public int Winner => Over ? Games[0] > Games[1] ? 0 : 1 : -1;
    /// <summary>1 when the server stands at larger x.</summary>
    public int From => Court.Right(Server) * (Points[Server] % 2 == 0 ? 1 : -1);
    /// <summary>Whoever wins the rally serves next. True when the game is won with it.</summary>
    public bool Win(int side) { Points[side]++; Server = side; int a = Points[side], b = Points[1 - side]; if (!(a >= To && a - b >= 2 || a >= Cap)) return false; Games[side]++; Past.Add([.. Points]); return true; }
    public void Next() { Points[0] = Points[1] = 0; }
}
public enum Phase { Ready, Serve, Rally, Point, Rest, Paused, Over }
/// <summary>Something the players see and hear. What: hit, floor (the shuttle lies), point, game, over, serve. Side: who did it or won it; Why: in, out, net, short, wrong, wait.</summary>
public readonly record struct Event(string What, int Side, string Why = "", Stroke Stroke = Stroke.Clear, bool Back = false, bool Low = false);
/// <summary>A player as the match sees them: where they stand, and what their racket is good at. Level: 0 to 2 for the computer, -1 for people.</summary>
public sealed class Player(int side, int level = -1)
{
    public int Side { get; } = side; public int Level { get; } = level; public double X, Z = Court.Way(side) * -3.4; public double Speed; public double Power = 1, Control = 1;
    internal (Stroke Stroke, double X, double Z, double Until, double Rises)? Swing; internal bool Leaps; internal double Rest; internal double SwingRest; internal double Air = -1; internal double Plan = -1; internal Spot Goal; internal bool Slips; public int Hits, Smashes, Won;
}

/// <summary>One match of singles. It knows nothing of the network: it is told where people stand and when they swing, and says what happens.</summary>
public sealed class Match
{
    /// <summary>Leap: how long somebody who smashes is on the way up before the racket comes through. Highest: what is struck from the ground, and in a jump. PaceScale slows shuttle flight for comfortable, readable rallies.</summary>
    public const double Leap = 0.16, Highest = 3.15, Jumping = 3.55, PaceScale = 0.68, SmashSpeed = 34, SmashHeight = 1.55;
    public const double Reach = 2.65, Window = 0.95, Between = 1.9, Interval = 9, Patience = 14; private readonly Random random;
    public Score Score { get; } public Player[] Players { get; } public Phase Phase { get; private set; } = Phase.Ready; public double Left { get; private set; } = 3; public List<Event> News { get; } = [];
    /// <summary>The flight that goes on, since when, and who struck it last; null while the shuttle is in the hand of the server.</summary>
    public Flight? Flight { get; private set; } public double Flown { get; private set; } public int Last { get; private set; } = -1; public int Strokes { get; private set; } public int Longest { get; private set; } public double Played { get; private set; }
    private bool service; private Phase before; private double idle;
    public Match(Player a, Player b, Score score, Random random) { (Players, Score, this.random) = ([a, b], score, random); score.Server = random.Next(2); }

    /// <summary>Where the shuttle is: on its way, or in the hand of the server.</summary>
    public Spot Shuttle => Flight is { } f ? f.At(Flown) : Hand(Score.Server); private Spot Hand(int side) => new(Players[side].X + Court.Right(side) * 0.3, 1.05, Players[side].Z + Court.Way(side) * 0.45);
    /// <summary>The ground somebody may stand on: their own half, at any time. Nobody is held in a box for a service, which felt like a wall nobody sees; only where the shuttle lands counts.</summary>
    public (double X0, double Z0, double X1, double Z1) Ground(int side)
    {
        var w = Court.Way(side); double near = -w * Court.Near, far = -w * (Court.Back + Court.Behind), x0 = -Court.Double - Court.Beside, x1 = -x0;
        return (x0, Math.Min(near, far), x1, Math.Max(near, far));
    }
    /// <summary>Where a side stands for the service that comes: in the middle of its service court.</summary>
    public (double X, double Z) Stand(int side) => ((side == Score.Server ? Score.From : -Score.From) * 1.2, -Court.Way(side) * (side == Score.Server ? 2.7 : 4));
    public void Place(int side, double x, double z) => (Players[side].X, Players[side].Z) = (x, z);
    /// <summary>Somebody swings. The swing waits a moment for the shuttle to come within reach. aimX: 1 towards larger x; deep: 1 far, -1 close to the net.</summary>
    public void Swing(int side, Stroke stroke, double aimX, double deep)
    {
        if (side is not (0 or 1)) return;
        var p = Players[side]; aimX = double.IsFinite(aimX) ? Math.Clamp(aimX, -1, 1) : 0; deep = double.IsFinite(deep) ? Math.Clamp(deep, -1, 1) : 0;
        if (Phase == Phase.Serve && side == Score.Server) { Serve(side, stroke, aimX, deep); return; }
        if (Phase != Phase.Rally || p.Rest > 0 || p.SwingRest > 0) return;
        p.SwingRest = 0.14; p.Swing = (stroke, aimX, deep, Window + (stroke == Stroke.Smash ? Leap : 0), stroke == Stroke.Smash && p.Air <= 0 ? Leap : 0); News.Add(new("swing", side, "", stroke));
    }
    /// <summary>Off the ground for a moment: every stroke reaches as high as a smash, and a smash need not wait for the jump and comes harder.</summary>
    public void Jump(int side) { if (side is 0 or 1 && Phase == Phase.Rally && Players[side].Air <= -0.2) Players[side].Air = 0.55; }
    public bool Pause(bool on) { if (on) { if (Phase is not (Phase.Serve or Phase.Point or Phase.Rest)) return false; before = Phase; Phase = Phase.Paused; idle = 0; return true; } if (Phase != Phase.Paused) return false; Phase = before; return true; }
    /// <summary>Somebody gives up or has gone.</summary>
    public void GiveUp(int side) { if (Phase == Phase.Over) return; Score.Games[1 - side] = Score.Best / 2 + 1; if (Score.Points.Sum() > 0) Score.Past.Add([.. Score.Points]); End(); }
    private void End() { Phase = Phase.Over; Flight = null; News.Add(new("over", Score.Winner)); }

    public void Step(double dt)
    {
        if (Phase is Phase.Over) return; if (Phase is Phase.Paused) { idle += dt; if (idle > 60) Pause(false); return; } Played += dt; foreach (var p in Players) { p.Rest = Math.Max(0, p.Rest - dt); p.SwingRest = Math.Max(0, p.SwingRest - dt); p.Air = Math.Max(-1, p.Air - dt); if (p.Swing is { } s) { s.Rises -= dt; if ((s.Until -= dt) <= 0) { p.Swing = null; p.Rest = 0.1; } else p.Swing = s; } if (p.Level >= 0) Mind(p, dt); }
        switch (Phase)
        {
            case Phase.Ready: if ((Left -= dt) <= 0) Begin(); break;
            case Phase.Serve: if ((idle += dt) > Patience) Serve(Score.Server, Stroke.Drop, 0, 0); break;
            case Phase.Rally: Fly(dt); break;
            case Phase.Point: Flown += dt; if ((Left -= dt) <= 0) Begin(); break;
            case Phase.Rest: if ((Left -= dt) <= 0) { Score.Next(); Begin(); } break;
        }
    }
    private void Begin() { Phase = Phase.Serve; Flight = null; Last = -1; Strokes = 0; idle = 0; foreach (var p in Players) { p.Swing = null; p.Plan = -1; } News.Add(new("serve", Score.Server)); }
    private void Serve(int side, Stroke stroke, double aimX, double deep)
    {
        var to = -Score.From; var way = Court.Way(side); var longest = stroke == Stroke.Clear; double x = to * (1.2 + aimX * to * 0.65), z = way * (longest ? 5.65 + deep * 0.3 : 2.65 + deep * 0.25); Launch(side, Hand(side), x, z, longest ? Stroke.Clear : Stroke.Drop, 0.45, false, true); service = true;
    }
    private void Fly(double dt)
    {
        Flown += dt * PaceScale; var f = Flight!; var at = f.At(Flown); foreach (var p in Players)
        {
            if (p.Swing is not { } s || Last == p.Side || at.Z * Court.Way(p.Side) > 0.35 || at.Y < 0.08 || at.Y > (s.Stroke == Stroke.Smash || p.Air > 0 ? Jumping : Highest)) continue; /* first the jump, then the stroke, unless the shuttle would come too low meanwhile */ if (s.Rises > 0.001 && at.Y > 2.2) continue; double dx = at.X - p.X, dz = at.Z - p.Z, away = Math.Sqrt(dx * dx + dz * dz); if (away > Reach) continue;
            /* The racket meets the shuttle close to the body where it can: a swing that came early waits while it still draws nearer and is not yet low. */ if (away > 1.1 && s.Until > 0.06 && at.Y > (s.Stroke == Stroke.Smash ? 2.05 : 1.35)) { var soon = f.At(Flown + dt * PaceScale); double nx = soon.X - p.X, nz = soon.Z - p.Z; if (nx * nx + nz * nz < away * away - 1e-6 && soon.Z * Court.Way(p.Side) <= 0.35) continue; }
            p.Swing = null; p.Rest = 0.18; p.Hits++; if (s.Stroke == Stroke.Smash && at.Y > 1.55) p.Smashes++; var way = Court.Way(p.Side); double x = s.X * 1.85, z = way * (s.Stroke switch { Stroke.Clear => 5.25 + s.Z * 0.45, Stroke.Drop => 1.75 + (s.Z + 1) * 0.35, _ => at.Y > 1.55 ? 4.3 + s.Z * 0.75 : 5.0 + s.Z * 0.5 });
            // Reaching far or running hard makes a stroke gently less exact, while keeping casual play comfortably inside the lines.
            var clean = Math.Clamp(1 - Math.Max(0, away - 1.6) * 0.28 - Math.Max(0, p.Speed - 5.0) * 0.02, 0.65, 1); var wild = (0.08 + (1 - clean) * 0.32 + (s.Stroke == Stroke.Smash ? 0.06 : 0)) / p.Control * (p.Level < 0 ? 1 : Wild[p.Level]);
            Launch(p.Side, at, x, z, s.Stroke, wild, Backhand(p, at), false, p.Power * (0.82 + 0.18 * clean) * (s.Stroke == Stroke.Smash && p.Air > 0 ? 1.12 : 1)); return;
        }
        if (Flown < f.Lasts) return; Land(f);
    }
    /// <summary>Everybody holds the racket in the right hand.</summary>
    private static bool Backhand(Player p, Spot at) => (at.X - p.X) * Court.Right(p.Side) < -0.12 && at.Y < 2.1;
    private void Launch(int side, Spot from, double x, double z, Stroke stroke, double wild, bool back, bool serves, double power = 1)
    {
        double Off() => (random.NextDouble() + random.NextDouble() + random.NextDouble() - 1.5) / 0.75; if (serves) wild *= 0.15; Flight = Flight.To(from, x + Off() * wild, z + Off() * wild * 1.15, stroke, power, SmashSpeed, SmashHeight); Flown = 0; Last = side; Strokes++; Longest = Math.Max(Longest, Strokes); service = false; Phase = Phase.Rally; foreach (var p in Players) p.Plan = -1; News.Add(new("hit", side, serves ? "serve" : "", stroke, back, from.Y < 1.3));
    }
    private void Land(Flight f)
    {
        var at = f.Lands; var other = 1 - Last; string why; int won; var mine = at.Z * Court.Way(Last) < 0;
        if (f.Netted || mine) (why, won) = ("net", other); else if (!Court.In(at.X, at.Z)) (why, won) = ("out", other); else if (service && Math.Abs(at.Z) < Court.Short - 0.03) (why, won) = ("short", other); else if (service && at.X * -Score.From < -0.03) (why, won) = ("wrong", other); else (why, won) = ("in", Last);
        Players[won].Won++; var game = Score.Win(won); News.Add(new("point", won, why)); if (Score.Over) { End(); return; } if (game) { News.Add(new("game", won)); Phase = Phase.Rest; Left = Interval; } else { Phase = Phase.Point; Left = Between; }
    }

    // ---- The computer --------------------------------------------------------------------------------------------------
    private static readonly double[] Pace = [2.8, 3.6, 4.4], Wakes = [0.42, 0.28, 0.16], Misses = [0.14, 0.09, 0.05], Wild = [2.1, 1.45, 0.9], Smashing = [0.06, 0.25, 0.45];
    private void Mind(Player p, double dt)
    {
        var g = Ground(p.Side); var way = Court.Way(p.Side); var goal = new Spot(0, 0, -way * 3.5); var pace = Pace[p.Level]; if (Phase == Phase.Serve) { var at = Stand(p.Side); goal = new(at.X, 0, at.Z); if (p.Side == Score.Server && idle > 1.0 + p.Level * 0.15) { Swing(p.Side, random.NextDouble() < 0.4 ? Stroke.Clear : Stroke.Drop, random.NextDouble() * 1.1 - 0.55, 0); return; } }
        else if (Phase == Phase.Rally && Last != p.Side && Flight is { } f && Flown > Wakes[p.Level] * PaceScale)
        {
            if (p.Plan < 0) { p.Slips = random.NextDouble() < Misses[p.Level] * (f.Speed.Length > 32 ? 1.8 : 1); p.Leaps = random.NextDouble() < Smashing[p.Level]; (p.Plan, p.Goal) = Meet(p, f, pace, way); if (p.Goal.Y < 1.95 || Math.Abs(p.Goal.Z) > 5.8) p.Leaps = false; }
            goal = p.Goal; var at = f.At(Flown); var away = Math.Sqrt(Math.Pow(at.X - p.X, 2) + Math.Pow(at.Z - p.Z, 2));
            if (!p.Slips && p.Swing is null && p.Rest <= 0 && at.Z * way < 0.25 && away < Reach * 0.92 && at.Y < (p.Leaps ? Jumping : Highest) && at.Y > 0.15 && (Flown >= p.Plan - (p.Leaps ? Leap : 0.08) * PaceScale || at.Y < 1.6))
            {
                var other = Players[1 - p.Side]; var stroke = p.Leaps && at.Y > SmashHeight ? Stroke.Smash : random.NextDouble() < (Math.Abs(other.Z) > 4.2 ? 0.5 : 0.3) ? Stroke.Drop : Stroke.Clear;
                var aim = p.Level == 0 ? random.NextDouble() * 1.0 - 0.5 : Math.Clamp((other.X > 0 ? -1 : 1) * (0.35 + random.NextDouble() * 0.45), -0.8, 0.8);
                Swing(p.Side, stroke, aim, random.NextDouble() * 0.8 - 0.4);
            }
        }
        double dx = goal.X - p.X, dz = goal.Z - p.Z, d = Math.Sqrt(dx * dx + dz * dz), step = Math.Min(d, pace * dt); p.Speed = d > 0.05 ? step / dt : 0; if (d > 1e-6) { p.X = Math.Clamp(p.X + dx / d * step, g.X0, g.X1); p.Z = Math.Clamp(p.Z + dz / d * step, g.Z0, g.Z1); }
    }
    /// <summary>The first moment at which somebody can be under the shuttle, and where to stand then.</summary>
    private (double, Spot) Meet(Player p, Flight f, double pace, int way)
    {
        var best = (At: f.Lasts, Spot: f.Lands);
        for (var t = Flown; t < f.Lasts; t += 0.03)
        {
            var at = f.At(t); if (at.Z * way > -0.35 || at.Y > (p.Leaps ? 2.95 : 2.6) || at.Y < 0.3) continue;
            var realTime = (t - Flown) / PaceScale;
            if (Math.Sqrt(Math.Pow(at.X - p.X, 2) + Math.Pow(at.Z - p.Z, 2)) - 1.1 <= pace * realTime) { best = (t, at); break; }
        }
        var s = best.Spot; return (best.At, new(s.X - Court.Right(p.Side) * 0.25, s.Y, s.Z - way * 0.25));
    }
}
