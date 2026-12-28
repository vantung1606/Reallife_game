namespace Realm.Domain;

/// <summary>Someone on foot, with velocity in m/s.</summary>
public readonly record struct Walker(double X, double Z, double Vx, double Vz);
public sealed record VehicleKind(string Name, double Length, double Width, double Speed, double Acceleration);

public sealed class Vehicle(int id, VehicleKind kind, int color)
{
    public int Id { get; } = id;
    public VehicleKind Kind { get; } = kind;
    public int Color { get; } = color;
    public double X { get; internal set; }
    public double Z { get; internal set; }
    public double Yaw { get; internal set; }
    public double Speed { get; internal set; }
    /// <summary>The lane or way the front bumper is on, and how far along.</summary>
    public Piece Piece { get; internal set; } = null!;
    public double S { get; internal set; }
    /// <summary>What the lamps show: 1 left, 2 right, 4 brake.</summary>
    public int Lamps { get; internal set; }
    internal Piece? Before;
    internal Piece Way = null!;
    internal bool Granted, Served;
    internal double Blocked, Stuck, Dwell, Aside, AsideTarget, Return;
    /// <summary>A police car: off the road until it is sent out; with the siren on, others make way for it.</summary>
    public bool Patrol { get; internal init; }
    public bool Off { get; internal set; }
    public bool Siren { get; set; }
    /// <summary>Where a police car is going, and whether it stands there.</summary>
    public (Piece Lane, double S)? Goal { get; internal set; }
    public bool There => Goal is { } g && g.Lane == Piece && Math.Abs(g.S - S) < 3 && Speed < 0.4;
    internal Dictionary<Piece, double>? Far;
    /// <summary>Seconds a vehicle stands still after an accident, seconds its driver looks elsewhere, and until the driver may be tempted to again.</summary>
    public double Hold { get; set; }
    internal double Dreams, Awake;
}

/// <summary>City traffic: vehicles keep right and their distance, obey the lights, and stop for people.</summary>
public sealed class Traffic
{
    public static readonly VehicleKind[] Kinds = [new("sedan", 4.5, 1.8, 11, 2.2), new("suv", 4.6, 1.88, 10.5, 2), new("van", 5.8, 2, 9.5, 1.6), new("bus", 10.4, 2.5, 8.5, 1.1)];
    public const int Colors = 8;
    /// <summary>Below 1 when rain or fog makes drivers careful.</summary>
    public double Pace { get; set; } = 1;
    private const double Comfort = 2.5, Hard = 8, Gap = 2.2, PersonGap = 3, TurnSpeed = 5, BusWait = 5, HornAfter = 3, PassAfter = 7, GiveUpAfter = 45, Aside = 1.9;
    private readonly List<Piece> lanes;
    private readonly Random random;
    public IReadOnlyList<Vehicle> Vehicles => fleet;
    private readonly List<Vehicle> fleet;
    /// <summary>How often a driver does not see a car that stands in the lane, 0 to 1; and those who ran into one during the last step.</summary>
    public double Careless { get; set; } = 0.05;
    public List<(Vehicle Who, Body Into, double Speed)> Bumps { get; } = [];
    /// <summary>The colour that stands for the paint of the police.</summary>
    public const int PolicePaint = Colors;
    private const double SirenSpeed = 15.5, SirenPull = 3.4;
    public IReadOnlyList<Piece> Lanes => lanes;
    /// <summary>Vehicles that sounded the horn during the last step.</summary>
    public List<Vehicle> Horns { get; } = [];
    /// <summary>Players' cars, as they stand before the next step.</summary>
    public IReadOnlyList<Body> Others { get; set; } = [];

    public Traffic(IReadOnlyList<TrafficRoad> roads, int count, int seed)
    {
        (lanes, random) = (TrafficNetwork.Build(roads), new(seed)); var list = new List<Vehicle>(); double total = lanes.Sum(l => l.Length), spacing = total / count, next = spacing / 2, passed = 0;
        foreach (var lane in lanes)
        {
            for (; next < passed + lane.Length && list.Count < count; next += spacing)
            {
                // One bus and two vans in every ten.
                var kind = Kinds[(list.Count % 10) switch { 4 => 3, 2 or 7 => 2, 1 or 5 or 8 => 1, _ => 0 }]; var s = Math.Clamp(next - passed, kind.Length + 1, lane.Length - 1);
                if (lane.Vehicles.Any(o => Math.Abs(o.S - s) < 14)) continue;
                var v = new Vehicle(list.Count, kind, random.Next(Colors)) { Piece = lane, S = s, Speed = kind.Speed * 0.6 }; v.Way = Choose(lane); lane.Vehicles.Add(v); list.Add(v); Place(v, 0);
            }
            passed += lane.Length; lane.Vehicles.Sort((a, b) => b.S.CompareTo(a.S));
        }
        fleet = list;
    }

    /// <summary>Police cars belong to the fleet from the beginning, but are not on the road until they are sent out.</summary>
    public void AddPatrols(int count) { for (var i = 0; i < count; i++) fleet.Add(new(fleet.Count, Kinds[0], PolicePaint) { Patrol = true, Off = true, Piece = lanes[0], Way = lanes[0].Turns[0] }); }
    /// <summary>The place in a lane that is closest to somebody.</summary>
    public (Piece Lane, double S, double Away) Nearest(double x, double z)
    {
        var best = (Lane: lanes[0], S: 0d, Away: double.MaxValue);
        foreach (var l in lanes) { var (a, b) = (l.Start, l.End); double dx = b.X - a.X, dz = b.Z - a.Z, t = Math.Clamp(((x - a.X) * dx + (z - a.Z) * dz) / (dx * dx + dz * dz), 0, 1), away = Math.Sqrt(Math.Pow(a.X + dx * t - x, 2) + Math.Pow(a.Z + dz * t - z, 2)); if (away < best.Away) best = (l, t * l.Length, away); }
        return best;
    }
    /// <summary>Puts a police car on the road where there is room for it. False when somebody is in the way just now.</summary>
    public bool SendOut(Vehicle v, Piece lane, double s)
    {
        s = Math.Clamp(s, v.Kind.Length + 1, lane.Length - 2); if (!v.Off || lane.Vehicles.Any(o => Math.Abs(o.S - s) < 11)) return false; var (x, z) = lane.At(s - v.Kind.Length / 2); if (Others.Any(o => Math.Abs(o.X - x) + Math.Abs(o.Z - z) < 7)) return false;
        (v.Off, v.Piece, v.Before, v.S, v.Speed, v.Granted, v.Served, v.Blocked, v.Stuck, v.Aside, v.AsideTarget, v.Hold) = (false, lane, null, s, 0, false, false, 0, 0, 0, 0, 0); v.Way = Choose(lane); lane.Vehicles.Add(v); lane.Vehicles.Sort((a, b) => b.S.CompareTo(a.S)); Place(v, 0); return true;
    }
    public void TakeOff(Vehicle v) { v.Piece.Vehicles.Remove(v); v.Piece.Occupants.Remove(v); v.Before?.Occupants.Remove(v); v.Way.Occupants.Remove(v); (v.Off, v.Siren, v.Goal, v.Far, v.Before, v.Speed) = (true, false, null, null, null, 0); }
    /// <summary>From a lane backwards: how many metres every other lane is from its beginning, by the streets.</summary>
    private Dictionary<Piece, double> Distances(Piece lane)
    {
        back ??= lanes.SelectMany(l => l.Turns.Select(t => (To: t.To!, From: l, Long: t.Length + t.To!.Length))).ToLookup(e => e.To); var far = new Dictionary<Piece, double> { [lane] = 0 }; var queue = new PriorityQueue<Piece, double>(); queue.Enqueue(lane, 0);
        while (queue.TryDequeue(out var at, out var d)) { if (d > far[at]) continue; foreach (var e in back[at]) if (!far.TryGetValue(e.From, out var known) || d + e.Long < known) { far[e.From] = d + e.Long; queue.Enqueue(e.From, d + e.Long); } }
        return far;
    }
    /// <summary>Places on the road from which it is so many metres to drive to a goal, the nearest first.</summary>
    public IEnumerable<(Piece Lane, double S, double Way)> From(Piece goal, double goalS, double least, double most)
    {
        var far = Distances(goal); return lanes.SelectMany(l => Enumerable.Range(0, (int)(l.Length / 25)).Select(k => (Lane: l, S: 12.0 + k * 25))).Where(p => p.S < p.Lane.Length - 4).Select(p => (p.Lane, p.S, Way: p.Lane == goal ? p.S <= goalS ? goalS - p.S : double.MaxValue : far.TryGetValue(p.Lane, out var d) ? p.Lane.Length - p.S + d - goal.Length + goalS : double.MaxValue)).Where(p => p.Way >= least && p.Way <= most).OrderBy(p => p.Way);
    }
    /// <summary>Leads a police car along the lanes to a place, by the shortest way.</summary>
    public void Lead(Vehicle v, Piece lane, double s)
    {
        s = Math.Clamp(s, v.Kind.Length + 1, lane.Length - 2); if (v.Goal?.Lane != lane) v.Far = Distances(lane);
        v.Goal = (lane, s); v.AsideTarget = 0; v.Return = 0; if (v.Piece.From is null && !v.Granted) v.Way = Next(v, v.Piece);
    }
    private ILookup<Piece, (Piece To, Piece From, double Long)>? back;
    private Piece Next(Vehicle v, Piece lane) => v.Far is { } far ? lane.Turns.MinBy(t => t.Length + t.To!.Length + far.GetValueOrDefault(t.To!, 1e9))! : Choose(lane);
    /// <summary>A siren somewhere behind in the same lane: whoever stands at a red light clears the way as soon as the junction is empty.</summary>
    private static bool Pressed(Piece lane, double s) { foreach (var v in lane.Vehicles) if (v.Siren && v.S <= s) return true; return false; }

    private Piece Choose(Piece lane) { var straight = lane.Turns.Where(t => t.Straight).ToArray(); return straight.Length > 0 && random.NextDouble() < 0.6 ? straight[random.Next(straight.Length)] : lane.Turns[random.Next(lane.Turns.Count)]; }

    public void Step(double dt, double cityMinute, IReadOnlyList<Walker> people)
    {
        Horns.Clear(); Bumps.Clear(); var afoot = people; if (Others.Any(o => o.InRoad)) people = [.. people, .. Others.Where(o => o.InRoad).SelectMany(o => o.Outline())];
        foreach (var v in fleet) if (!v.Off) Drive(v, dt, cityMinute, people, afoot);
    }

    private void Drive(Vehicle v, double dt, double minute, IReadOnlyList<Walker> people, IReadOnlyList<Walker> afoot)
    {
        var lane = v.Piece.From is null ? v.Piece : null; double left = v.Piece.Length - v.S, clear = double.MaxValue, usual = v.Siren ? SirenSpeed * Math.Sqrt(Pace) : v.Kind.Speed * Pace, wish = lane is null && !v.Piece.Straight ? TurnSpeed : usual, pull = v.Siren ? SirenPull : v.Kind.Acceleration, push = pull;
        void Obstacle(double distance, double speed, double keep)
        {
            // Intelligent Driver Model (Treiber, 2000): brakes gently for what is ahead, harder when it gets close.
            var want = keep + Math.Max(0, v.Speed * 0.9 + v.Speed * (v.Speed - speed) / (2 * Math.Sqrt(pull * Comfort))); var room = Math.Max(0.05, distance);
            push = Math.Min(push, pull * (1 - Math.Pow(v.Speed / Math.Max(0.1, wish), 4) - want * want / (room * room))); clear = Math.Min(clear, distance - keep * 0.5);
        }
        if (lane is not null)
        {
            // Slow down before a bend.
            if (!v.Way.Straight) wish = Math.Min(wish, Math.Sqrt(TurnSpeed * TurnSpeed + 2 * 1.6 * Math.Max(0, left)));
            if (v.Kind.Name == "bus" && lane.BusStop is { } stop && !v.Served && stop + v.Kind.Length / 2 - v.S is > -1 and var toStop) { Obstacle(toStop, 0, 0.6); if (toStop < 1.6 && v.Speed < 0.3 && (v.Dwell += dt) > BusWait) (v.Served, v.Dwell) = (true, 0); }
        }
        if (lane is not null && v.Goal is { } goal && goal.Lane == lane && goal.S > v.S - 1) { Obstacle(goal.S - v.S, 0, 0.3); if (goal.S - v.S < 16) (v.AsideTarget, v.Return) = (Aside * 0.8, 1e9); }
        push = Math.Min(push, pull * (1 - Math.Pow(v.Speed / wish, 4)));
        var index = v.Piece.Vehicles.IndexOf(v);
        if (index > 0) { var a = v.Piece.Vehicles[index - 1]; Obstacle(a.S - a.Kind.Length - v.S, a.Speed, Gap); }
        else if (lane is not null)
        {
            if (!v.Granted && left < v.Speed * v.Speed / (2 * Comfort) + 6 && MayEnter(v, left, minute)) { v.Granted = true; v.Way.Occupants.Add(v); }
            if (!v.Granted) Obstacle(left, 0, 0.6); else if (v.Way.Vehicles is [.., var last]) Obstacle(left + last.S - last.Kind.Length, last.Speed, Gap); else Beyond(v.Way, left + v.Way.Length);
        }
        else Beyond(v.Piece, left);
        if (lane is null || index == 0) Leaving(lane is null ? v.Piece : v.Way, lane is null ? v.S : -left);
        // Ways out of one lane share their first metres: keep behind whoever is still there, whichever way they turn.
        void Leaving(Piece way, double at)
        {
            foreach (var other in way.From!.Turns) foreach (var o in other.Occupants)
            {
                if (o == v || o.Piece.From is null && o.Piece != other.To) continue;
                var tail = (o.Piece == other ? o.S : other.Length + o.S) - o.Kind.Length; if (tail < at || tail > way.Length) continue;
                var (mine, theirs) = (way.At(Math.Max(0, tail)), other.At(Math.Max(0, tail)));
                if (Math.Pow(mine.X - theirs.X, 2) + Math.Pow(mine.Z - theirs.Z, 2) < 2.6 * 2.6) Obstacle(tail - at, o.Speed, Gap);
            }
        }
        void Beyond(Piece way, double distance) { if (way.To!.Vehicles is [.., var last]) Obstacle(distance + last.S - last.Kind.Length, last.Speed, Gap); }

        var person = Ahead(v, people); v.Awake -= dt; v.Dreams -= dt;
        // A driver who looks elsewhere brakes too late for a car that stands in the lane, never for somebody on foot.
        if (person is { } car && afoot.Count < people.Count && Ahead(v, afoot) is null)
        {
            if (v.Awake <= 0 && v.Speed > 3 && !v.Patrol) { v.Awake = 25; if (random.NextDouble() < Careless) v.Dreams = 5; }
            if (v.Dreams > 0)
            {
                if (car.Distance < v.Speed * 0.3) push = Math.Min(push, -5);
                if (car.Distance <= v.Speed * dt + 0.05) { var into = Others.Where(o => o.InRoad).MinBy(o => Math.Pow(o.X - v.X, 2) + Math.Pow(o.Z - v.Z, 2)); if (into is not null) Bumps.Add((v, into, v.Speed)); (v.Dreams, v.Speed, v.Hold) = (0, 0, 6); clear = 0; }
                person = null;
            }
        }
        if (v.Hold > 0) { v.Hold -= dt; push = -Hard; }
        if (person is { } p) { Obstacle(p.Distance, 0, PersonGap); if (v.Speed < 0.4 && p.Distance < 6 && v.Hold <= 0) Impatient(v, p.Side, dt); }
        else { v.Blocked = 0; if (v.AsideTarget != 0 && (v.Return -= dt) < 0 && !Beside(v, people)) v.AsideTarget = 0; }
        if (v.Aside != v.AsideTarget && !v.Patrol) { wish = 2; if (v.Speed > wish) push = Math.Min(push, -1.5); }

        v.Stuck = v.Speed < 0.3 && v.Piece.From is not null ? v.Stuck + dt : 0; if (v.Stuck > GiveUpAfter && !v.Patrol && MoveElsewhere(v, people)) return;
        var was = v.Speed; v.Speed = Math.Max(0, v.Speed + Math.Max(-Hard, push) * dt);
        var go = Math.Min(v.Speed * dt, Math.Max(0, clear)); if (go < v.Speed * dt) v.Speed = go / dt;
        var before = v.Aside; v.Aside += Math.Clamp(v.AsideTarget - v.Aside, -go * 0.7, go * 0.7);
        var turning = lane is null || left < 45 ? v.Way.Turn : 0; if (v.Dwell > 0 || v.AsideTarget > 0) turning = 2; else if (v.AsideTarget < 0) turning = 1;
        v.Lamps = turning | (v.Speed < 0.3 || v.Speed < was - 0.6 * dt ? 4 : 0);
        Advance(v, go); Place(v, go > 0.001 ? Math.Atan2(v.Aside - before, go) : 0);
    }

    /// <summary>Someone stands in the way and does not move: sound the horn, then steer around them, also on a junction: one person standing there would otherwise stop the whole city within the hour.</summary>
    private void Impatient(Vehicle v, double side, double dt)
    {
        var before = v.Blocked; v.Blocked += dt; if (before < HornAfter && v.Blocked >= HornAfter) Horns.Add(v);
        if (v.Blocked < PassAfter) return;
        // On a junction only when nobody else is on it; others then wait until this vehicle is through.
        if (v.Piece.From is not null && v.Piece.Junction.Any(w => w.Occupants.Any(o => o != v && o.Piece.From is not null && o.Way != v.Way))) return;
        v.AsideTarget = v.AsideTarget != 0 ? -v.AsideTarget : side > 0 ? -Aside : Aside; v.Return = 4; v.Blocked = 0;
    }

    /// <summary>The last resort for a junction that people keep closed: the vehicle continues on an empty stretch out of everybody's sight, so the city does not come to a standstill.</summary>
    private bool MoveElsewhere(Vehicle v, IReadOnlyList<Walker> people)
    {
        var lane = lanes[random.Next(lanes.Count)]; var s = lane.Length / 2; var (x, z) = lane.At(s);
        if (lane.Vehicles.Any(o => Math.Abs(o.S - s) < 30) || people.Any(p => Math.Abs(p.X - x) + Math.Abs(p.Z - z) < 200)) return false;   // tried again on the next step
        v.Piece.Vehicles.Remove(v); v.Piece.Occupants.Remove(v); v.Before?.Occupants.Remove(v);
        (v.Piece, v.Before, v.S, v.Speed, v.Granted, v.Served, v.Blocked, v.Stuck, v.Aside, v.AsideTarget) = (lane, null, s, 0, false, false, 0, 0, 0, 0); v.Way = Choose(lane);
        lane.Vehicles.Add(v); lane.Vehicles.Sort((a, b) => b.S.CompareTo(a.S)); Place(v, 0); return true;
    }

    private static bool MayEnter(Vehicle v, double left, double minute)
    {
        var lane = v.Piece; var light = Signals.At(minute, lane.NodeX, lane.NodeZ, lane.EastWest);
        // Amber: only those too close to stop comfortably drive on.
        if (!Pressed(lane, v.S) && (light == Signals.Light.Red || (light == Signals.Light.Amber && left > v.Speed * v.Speed / (2 * 4)))) return false;
        // The junction is kept clear: enter only when there is room behind the last vehicle on the other side.
        if (v.Way.To!.Vehicles is [.., var last] && last.S - last.Kind.Length < v.Kind.Length + Gap + 1) return false;
        if (v.Way.Occupants.Any(o => o.Piece != v.Way || o.Way != v.Way) && v.Way.To.Vehicles is [.., var tail] && tail.S - tail.Kind.Length < 2 * v.Kind.Length + 6) return false;
        if (v.Way.Junction.Any(w => w.Occupants.Any(o => o.Aside != 0 || o.AsideTarget != 0))) return false;
        foreach (var other in v.Way.Conflicts) foreach (var o in other.Occupants) if (other.From != lane || o.Piece != other.To && o.S - o.Kind.Length < 1.5) return false;
        return true;
    }

    /// <summary>Nearest person in the vehicle's path now or within a second. Side is positive to the vehicle's right.</summary>
    private static (double Distance, double Side)? Ahead(Vehicle v, IReadOnlyList<Walker> people)
    {
        double sin = Math.Sin(v.Yaw), cos = Math.Cos(v.Yaw), half = v.Kind.Length / 2, reach = half + 6 + v.Speed * v.Speed / Comfort, wide = v.Kind.Width / 2 + 0.55, shift = v.AsideTarget - v.Aside; (double, double)? found = null; var best = double.MaxValue;
        foreach (var p in people)
        {
            double dx = p.X - v.X, dz = p.Z - v.Z; if (Math.Abs(dx) > reach + 6 || Math.Abs(dz) > reach + 6) continue;
            var along = dx * sin + dz * cos; if (along < half * 0.5 || along > reach) continue;
            double side = dz * sin - dx * cos - shift; if (along < half * 0.8 && Math.Abs(side) > v.Kind.Width / 2 + 0.2) continue;   // beside the bonnet, not before it
            var later = side + (p.Vz * sin - p.Vx * cos) * 1.1;
            if (Math.Abs(side) > wide && Math.Abs(later) > wide && Math.Sign(side) == Math.Sign(later)) continue;
            if (along - half - 0.35 < best) { best = along - half - 0.35; found = (best, side); }
        }
        return found;
    }

    /// <summary>Someone is still next to the body, so the vehicle must not swing back into the lane yet.</summary>
    private static bool Beside(Vehicle v, IReadOnlyList<Walker> people)
    {
        double sin = Math.Sin(v.Yaw), cos = Math.Cos(v.Yaw), half = v.Kind.Length / 2 + 0.8, wide = v.Kind.Width / 2 + Aside + 0.6;
        foreach (var p in people) { double dx = p.X - v.X, dz = p.Z - v.Z; if (Math.Abs(dx * sin + dz * cos) < half && Math.Abs(dz * sin - dx * cos) < wide) return true; }
        return false;
    }

    private void Advance(Vehicle v, double go)
    {
        v.S += go;
        if (v.Before?.From is not null && v.S > v.Kind.Length + 0.5) { v.Before.Occupants.Remove(v); v.Before = null; }
        if (v.S < v.Piece.Length) return;
        var next = v.Piece.From is null ? v.Way : v.Piece.To!; v.S -= v.Piece.Length; v.Piece.Vehicles.Remove(v); v.Before = v.Piece; v.Piece = next; next.Vehicles.Add(v);
        if (next.From is null) { v.Way = Next(v, next); v.Granted = v.Served = false; }
    }

    /// <summary>Both axles stay on the path, as with a real vehicle in a bend.</summary>
    private static void Place(Vehicle v, double drift)
    {
        double axle = v.Kind.Length * 0.2; var (fx, fz) = Point(v, v.S - axle); var (rx, rz) = Point(v, v.S - v.Kind.Length + axle); double yaw = Math.Atan2(fx - rx, fz - rz);
        // To the vehicle's right is (-cos, sin) for a heading of (sin, cos).
        v.X = (fx + rx) / 2 - Math.Cos(yaw) * v.Aside; v.Z = (fz + rz) / 2 + Math.Sin(yaw) * v.Aside; v.Yaw = yaw - drift;
    }
    private static (double X, double Z) Point(Vehicle v, double s) => s >= 0 || v.Before is not { } b ? v.Piece.At(s) : b.At(Math.Max(0, b.Length + s));

    /// <summary>Moves someone on foot, or a circle of a player's car, out of every vehicle's body except the car with the number self. The same rule as pushOut in the client's traffic.ts.</summary>
    public (double X, double Z) PushOut(double x, double z, double radius = 0.35, int self = -1)
    {
        foreach (var v in fleet) if (!v.Off) (x, z) = Out(x, z, radius, v.Kind, v.X, v.Z, v.Yaw);
        foreach (var o in Others) if (o.Id != self) (x, z) = Out(x, z, radius, o.Kind, o.X, o.Z, o.Yaw);
        return (x, z);
    }
    private static (double X, double Z) Out(double x, double z, double radius, VehicleKind kind, double vx, double vz, double yaw)
    {
        double dx = x - vx, dz = z - vz; if (Math.Abs(dx) > 7 || Math.Abs(dz) > 7) return (x, z);
        double sin = Math.Sin(yaw), cos = Math.Cos(yaw), along = dx * sin + dz * cos, side = dz * sin - dx * cos, l = kind.Length / 2 + radius - Math.Abs(along), w = kind.Width / 2 + radius - Math.Abs(side);
        if (l <= 0 || w <= 0) return (x, z);
        if (w <= l) side += side < 0 ? -w : w; else along += along < 0 ? -l : l;
        return (vx + along * sin - side * cos, vz + along * cos + side * sin);
    }
}
