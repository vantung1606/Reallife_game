namespace Realm.Domain.Racing;

public enum RacePhase { Grid, Countdown, Run, Over }
/// <summary>One car in a race with everything that is counted for it.</summary>
public sealed class Racer(int index, string name, RaceBody body)
{
    public int Index { get; } = index; public string Name { get; } = name; public RaceBody Body { get; } = body;
    /// <summary>Whose it is; nobody for the computer's.</summary>
    public Guid? Owner { get; init; }
    public RaceMind? Mind { get; init; }
    /// <summary>Has left: the car rolls out and no longer counts.</summary>
    public bool Out;
    public int Color, Rim, Wing;
    /// <summary>Steps this car has made. A driver's messages come unevenly, so his car makes none in one step of the race and two in the next; whoever draws it needs to know.</summary>
    public int Steps;
    /// <summary>Metres driven from the start line; whole laps, the last one passed, and which of the checkpoints comes next.</summary>
    public double Way; public int Lap, Check; internal double LastAlong;
    public double? Finished, BestLap; public double LapStart; public int Place;
    /// <summary>Points for sliding: safe ones, and those of the slide going on, which a wall takes away.</summary>
    public double Score, Chain, ChainFor; internal double Calm; public bool Wrong; internal double Against; public double Rest; internal double LastReset = -99;
    /// <summary>Fastest so far and hardest blow, for the paper at the end.</summary>
    public double Fastest, Hardest;
    internal readonly double[] Was = new double[3];
}
/// <summary>From the grid to the paper: who drives, how far, and who has won. Knows nothing of networks and money.</summary>
public sealed class Race(RaceTrack track, int laps, string mode, double wet = 1)
{
    /// <summary>Those behind get at least this long after the first is home, and as long again as the winner took on a long track, so that a beginner may finish.</summary>
    public const int Checks = 6; public const double CountFrom = 3, LastWait = 45, Longest = 600;
    public RaceTrack Track { get; } = track; public int Laps { get; } = track.Open ? 1 : laps; /// <summary>race, drift, time or free.</summary>
    public string Mode { get; } = mode; public double Wet { get; } = wet;
    public List<Racer> Cars { get; } = [];
    public RacePhase Phase { get; private set; } = RacePhase.Grid; public double Clock { get; private set; }
    /// <summary>What happened since the last look: go, lap, finish, crash, reset, over; who, and a number.</summary>
    public List<(string What, int Who, double Value)> News { get; } = [];
    private double firstHome = -1; private RaceBody[] bodies = [];
    public double Distance => Track.Open ? Track.Goal : Laps * Track.Length;

    public Racer Add(string name, RaceCar car, Guid? owner = null, int level = -1, int seed = 0)
    {
        var body = new RaceBody(car); var (along, off) = Track.Grid(Cars.Count); body.Place(Track, along, off, true); var r = new Racer(Cars.Count, name, body) { Owner = owner, Mind = level >= 0 ? new(Track, body, level, Wet, seed) : null, Way = Track.Open ? along - Track.Line : along, LastAlong = body.Along, Place = Cars.Count + 1 }; Cars.Add(r); bodies = [.. Cars.Select(c => c.Body)]; return r;
    }
    public void Begin() { Phase = RacePhase.Countdown; Clock = -CountFrom - 1; }
    public bool Goes => Phase == RacePhase.Run || Phase == RacePhase.Over;
    /// <summary>One message of a driver: as much time as it covers, and never more.</summary>
    public void Drive(Racer r, RaceInput i)
    {
        r.Steps++; var b = r.Body; if (Phase is RacePhase.Grid or RacePhase.Countdown) { b.Rpm += (900 + i.Gas * b.Car.Redline * 0.7 - b.Rpm) * 0.35; return; } if (r.Finished is not null || r.Out || Phase == RacePhase.Over && Mode != "free") i = new(i.Steer, 0, r.Finished is not null && b.Speed > 14 ? 0.35 : r.Finished is null ? 1 : 0.12, 0); if (r.Rest > 0) { r.Rest -= RaceBody.Dt * RaceBody.Steps; i = new(0, 0, 1, 0); }
        (r.Was[0], r.Was[1], r.Was[2]) = (b.X, b.Z, b.Yaw); for (var k = 0; k < RaceBody.Steps; k++) b.Step(k == 0 ? i : i with { Flags = i.Flags & ~(RaceInput.Up | RaceInput.Down) }, Track, Wet); if (double.IsNaN(b.X + b.Z + b.Yaw + b.Vx + b.Vz)) b.Place(Track, r.LastAlong, 0); Count(r, RaceBody.Dt * RaceBody.Steps);
    }
    /// <summary>Time passes for the race and the computer's drivers; players have driven before.</summary>
    public void Step(double dt)
    {
        if (Phase is RacePhase.Grid) return; Clock += dt; if (Phase == RacePhase.Countdown && Clock >= 0) { Clock = 0; Phase = RacePhase.Run; News.Add(("go", -1, 0)); }
        foreach (var r in Cars) if (r.Mind is { } mind) { Drive(r, mind.Think(bodies, dt, Goes)); if (mind.Lost && Goes) Back(r); } else if (r.Out && r.Body.Speed > 0.05) Drive(r, default);
        if (Goes) for (var pass = 0; pass < 3; pass++) { var any = false; for (var i = 0; i < Cars.Count; i++) for (var j = i + 1; j < Cars.Count; j++) any |= Meet(Cars[i], Cars[j]); if (!any) break; }
        foreach (var r in Cars) if (r.Body.Blow > 0.8) { r.Hardest = Math.Max(r.Hardest, r.Body.Blow); News.Add(("crash", r.Index, r.Body.Blow)); r.Chain = 0; r.ChainFor = 0; r.Body.Blow = 0; } else r.Body.Blow = 0;
        Rank(); if (Phase != RacePhase.Run || Mode == "free") return; var racing = Cars.Where(c => !c.Out).ToArray(); var home = racing.Count(c => c.Finished is not null); if (home > 0 && firstHome < 0) firstHome = Clock;
        if (racing.Where(c => c.Owner is not null).All(c => c.Finished is not null) && racing.Any(c => c.Owner is not null) || home == racing.Length || firstHome >= 0 && Clock - firstHome > Math.Max(LastWait, firstHome * 0.9) || Clock > Longest) { Phase = RacePhase.Over; Rank(); News.Add(("over", -1, 0)); }
    }
    /// <summary>Two cars at once; quick ones are looked at on their way, too, so that nobody drives through anybody.</summary>
    private static bool Meet(Racer p, Racer q)
    {
        var (a, b) = (p.Body, q.Body); if (RaceBody.Clash(a, b)) return true; double rx = a.X - p.Was[0] - (b.X - q.Was[0]), rz = a.Z - p.Was[1] - (b.Z - q.Was[1]); if (rx * rx + rz * rz < 1.6 || Math.Abs(a.X - b.X) > 14 || Math.Abs(a.Z - b.Z) > 14) return false;
        double ax = a.X, az = a.Z, bx = b.X, bz = b.Z; for (var k = 1; k < 5; k++) { var t = k / 5.0; (a.X, a.Z, b.X, b.Z) = (p.Was[0] + (ax - p.Was[0]) * t, p.Was[1] + (az - p.Was[1]) * t, q.Was[0] + (bx - q.Was[0]) * t, q.Was[1] + (bz - q.Was[1]) * t); if (RaceBody.Clash(a, b)) { (p.Was[0], p.Was[1], q.Was[0], q.Was[1]) = (a.X, a.Z, b.X, b.Z); return true; } } (a.X, a.Z, b.X, b.Z) = (ax, az, bx, bz); return false;
    }
    private void Count(Racer r, double dt)
    {
        var b = r.Body; var ds = b.Along - r.LastAlong; if (!Track.Open) { if (ds > Track.Length / 2) ds -= Track.Length; else if (ds < -Track.Length / 2) ds += Track.Length; } r.LastAlong = b.Along; if (Math.Abs(ds) > 12) ds = 0; r.Way += ds; r.Fastest = Math.Max(r.Fastest, b.Speed);
        var toward = b.Vx * Track.Tx[b.Near] + b.Vz * Track.Tz[b.Near]; r.Against = toward < -2 ? r.Against + dt : 0; r.Wrong = r.Against > 1; if (r.Finished is not null || Phase != RacePhase.Run) return;
        Slide(r, dt); var part = (Track.Open ? Track.Goal : Track.Length) / Checks; while (r.Way >= (r.Lap * Checks + r.Check + 1) * part)
        {
            if (++r.Check < Checks) { News.Add(("check", r.Index, Clock - r.LapStart)); continue; } r.Check = 0; r.Lap++; var time = Clock - r.LapStart; r.LapStart = Clock; if (r.BestLap is null || time < r.BestLap) r.BestLap = time; if (Mode != "free" && r.Lap >= Laps) { Bank(r); r.Finished = Clock; News.Add(("finish", r.Index, Clock)); return; } News.Add(("lap", r.Index, time));
        }
    }
    private void Slide(Racer r, double dt)
    {
        var b = r.Body; double angle = Math.Abs(b.Drift), v = b.Speed; if (angle > 0.17 && angle < 1.9 && v > 6 && !r.Wrong) { r.ChainFor += dt; r.Calm = 0; r.Chain += v * Math.Min(1, angle) * dt * 12 * Math.Min(4, 1 + r.ChainFor * 0.35); } else if (r.Chain > 0 && (r.Calm += dt) > 0.9) Bank(r);
    }
    private static void Bank(Racer r) { r.Score += Math.Round(r.Chain); r.Chain = 0; r.ChainFor = 0; }
    private void Rank()
    {
        var order = Mode == "drift" ? Cars.OrderBy(c => c.Out).ThenByDescending(c => c.Score + c.Chain) : Cars.OrderBy(c => c.Out).ThenBy(c => c.Finished ?? double.MaxValue).ThenByDescending(c => c.Way); var place = 1; foreach (var c in order) c.Place = place++;
    }
    /// <summary>Puts a car back on the middle of the road where it is, never further on; it costs a moment.</summary>
    public bool Back(Racer r)
    {
        if (r.Rest > 0 || Clock - r.LastReset < 4 || !Goes) return false; r.LastReset = Clock; var b = r.Body; double along = b.Along - 1, off = 0; for (var k = 0; k < 8; k++) { var (x, z, _, _) = Track.At(along, off); if (Cars.All(o => o == r || Math.Pow(o.Body.X - x, 2) + Math.Pow(o.Body.Z - z, 2) > 26)) break; off = off > 0 ? -off : -off + 2.4; if (Math.Abs(off) > Track.Half - 1.2) { off = 0; along -= 7; } }
        var was = r.LastAlong; b.Place(Track, along, off); var ds = b.Along - was; if (!Track.Open) { if (ds > Track.Length / 2) ds -= Track.Length; else if (ds < -Track.Length / 2) ds += Track.Length; } r.Way += ds; r.LastAlong = b.Along; r.Chain = 0; r.ChainFor = 0; r.Rest = 1; r.Against = 0; r.Wrong = false; News.Add(("reset", r.Index, 0)); return true;
    }
    /// <summary>What a cup costs to enter, and how much more it pays.</summary>
    public const long Fee = 1_000; public const double CupShare = 1.8;
    public const int XpPerLevel = 300, MaxLevel = 20;
    public static int LevelOf(double xp) => (int)Math.Min(MaxLevel, 1 + Math.Floor(xp / XpPerLevel));
    /// <summary>Experience for a race driven to its end.</summary>
    public static int Xp(int place, int cars, double metres) => (int)(12 + metres / 110 + Math.Max(0, cars - place) * 6);
    /// <summary>Money for a place, in cents. Nothing for driving alone against nobody.</summary>
    public static long Prize(RaceTrack t, string mode, int laps, int cars, int place, int level, double score)
    {
        if (mode is not ("race" or "drift") || cars < 2) return 0; var far = t.Open ? 0.5 : laps * t.Length / 1000; var basis = 600 + far * 700; double[] share = [1, 0.62, 0.4, 0.22]; var rank = place <= 4 ? share[place - 1] : 0.1; if (cars < 4) rank *= 0.4 + cars * 0.15; var hard = new[] { 0.6, 1, 1.45, 2 }[Math.Clamp(level, 0, 3)];
        return (long)Math.Round((basis * rank * hard + (mode == "drift" ? Math.Min(1_200, score * 0.1) : 0)) / 100) * 100;
    }
}
