namespace Realm.Domain;

/// <summary>Somebody standing or walking, as other people on the pavement notice them.</summary>
public readonly record struct Passer(int Id, double X, double Z, double Vx, double Vz);

/// <summary>People outdoors, sorted into squares so that each looks only at those close by.</summary>
public sealed class Crowd
{
    private const double Cell = 4;
    private readonly Dictionary<(int, int), List<Passer>> cells = [];
    public void Clear() { foreach (var list in cells.Values) list.Clear(); }
    public void Add(Passer p) { var key = ((int)Math.Floor(p.X / Cell), (int)Math.Floor(p.Z / Cell)); (cells.TryGetValue(key, out var list) ? list : cells[key] = []).Add(p); }
    public IEnumerable<Passer> Near(double x, double z)
    {
        int cx = (int)Math.Floor(x / Cell), cz = (int)Math.Floor(z / Cell);
        for (var i = -1; i <= 1; i++) for (var k = -1; k <= 1; k++) if (cells.TryGetValue((cx + i, cz + k), out var list)) foreach (var p in list) yield return p;
    }
}

/// <summary>One walk through the city: waits for lights, steps around people, never walks through a vehicle.</summary>
public sealed class Stroll(int id, IReadOnlyList<Footstep> way, double speed)
{
    // Someone who cannot go on because of a vehicle steps back after a moment; otherwise both would wait for each other forever.
    private const double Patience = 2, BackFor = 2.5, LetPass = 3, HurrySpeed = 1.6, Aside = 0.85, Notice = 3.8;
    private int next = 1;
    private double wait, blocked, back, aside, stuck;
    private double x = way[0].X, z = way[0].Z;   // on the line; X and Z are beside it while passing somebody
    public double X { get; private set; } = way[0].X;
    public double Z { get; private set; } = way[0].Z;
    public double Yaw { get; private set; }
    public bool Walking { get; private set; }
    public bool Done => next >= way.Count;
    public double Speed => speed;
    /// <summary>Metres of a way.</summary>
    public static double Length(IReadOnlyList<Footstep> way) { var sum = 0d; for (var i = 1; i < way.Count; i++) sum += Math.Sqrt(Math.Pow(way[i].X - way[i - 1].X, 2) + Math.Pow(way[i].Z - way[i - 1].Z, 2)); return sum; }

    /// <summary>Jumps ahead, for people who were already under way when the city woke up. Stops before a crossing rather than on it.</summary>
    public void Skip(double metres)
    {
        while (!Done)
        {
            var p = way[next]; double dx = p.X - x, dz = p.Z - z, left = Math.Sqrt(dx * dx + dz * dz);
            if (metres < left) { if (p.Over is null) (x, z) = (x + dx / left * metres, z + dz / left * metres); break; }
            metres -= left; (x, z) = (p.X, p.Z); next++;
        }
        (X, Z) = (x, z);
    }

    /// <param name="solid">Pushes a body out of walls and fences; null where the way itself is known to be free.</param>
    public void Advance(double dt, double cityMinute, Traffic? traffic, Crowd crowd, Func<double, double, (double X, double Z)>? solid = null)
    {
        Walking = false; if (Done) return; if (wait > 0) { wait -= dt; return; }
        var p = way[next]; double dx = p.X - x, dz = p.Z - z, left = Math.Sqrt(dx * dx + dz * dz), pace = p.Over is null ? speed : Math.Max(speed, HurrySpeed), go = pace * dt;
        // Somebody who stepped aside just before the goal walks the rest instead of being put there.
        if (left <= go && next == way.Count - 1 && Math.Sqrt(Math.Pow(p.X - X, 2) + Math.Pow(p.Z - Z, 2)) is > 0.3 and var off)
        {
            var step = Math.Min(off, pace * dt * 1.6); double bx = X + (p.X - X) / off * step, bz = Z + (p.Z - Z) / off * step; if (solid is not null) (bx, bz) = solid(bx, bz);
            // As long as it brings them nearer; round a bench there may be no straight way.
            if (Math.Sqrt(Math.Pow(p.X - bx, 2) + Math.Pow(p.Z - bz, 2)) < off - step * 0.2) { (x, z) = (p.X, p.Z); Yaw = Math.Atan2(p.X - X, p.Z - Z); (X, Z) = (bx, bz); Walking = true; return; }
        }
        if (left <= go) { (x, z) = (p.X, p.Z); next++; if (!Done && way[next].Over is { } road && !MayCross(cityMinute, road)) wait = 0.4; (X, Z) = Towards(aside, x, z, dx / Math.Max(left, 1e-9), dz / Math.Max(left, 1e-9), pace * dt); Yaw = left > 1e-6 ? Math.Atan2(dx, dz) : Yaw; Walking = true; return; }
        // At the kerb: only step out when the light leaves enough time.
        if (p.Over is { } over && back <= 0 && AtStart(p, left) && !MayCross(cityMinute, over)) { Yaw = Math.Atan2(dx, dz); return; }
        (dx, dz) = (dx / left, dz / left); if (back > 0) { if ((back -= dt) <= 0) { wait = LetPass; return; } (dx, dz) = (-dx, -dz); }
        var target = back > 0 || next == way.Count - 1 && left < 2 ? 0 : Around(crowd, dx, dz);   // the last steps lead straight to the place if (back <= 0) go *= ease;
        var shift = aside + Math.Clamp(target - aside, -dt * 1.2, dt * 1.2); double nx = x + dx * go, nz = z + dz * go; var (px, pz) = Towards(shift, nx, nz, dx, dz, pace * dt);
        if (solid is not null) (px, pz) = solid(px, pz);
        if (traffic is not null && traffic.PushOut(px, pz) != (px, pz)) { if ((blocked += dt) > Patience) { blocked = 0; back = back > 0 ? 0 : BackFor; } return; }
        (x, z, blocked, aside) = (nx, nz, 0, shift); (X, Z, Yaw) = (px, pz, Math.Atan2(dx, dz)); Walking = go > 0.001;
    }
    private double ease = 1;   // share of the usual pace, because of people ahead
    /// <summary>The next position of the body: beside the line by shift, but never further than legs can go in one step.</summary>
    private (double X, double Z) Towards(double shift, double lineX, double lineZ, double dx, double dz, double step)
    {
        double tx = lineX + dz * shift - X, tz = lineZ - dx * shift - Z, far = Math.Sqrt(tx * tx + tz * tz), most = step * 1.6; return far <= most ? (X + tx, Z + tz) : (X + tx / far * most, Z + tz / far * most);
    }
    private bool AtStart(Footstep to, double left) { var from = way[next - 1]; return left > Math.Sqrt(Math.Pow(to.X - from.X, 2) + Math.Pow(to.Z - from.Z, 2)) - 0.3; }
    private static bool MayCross(double minute, Crossing road) => Signals.RedFor(minute, road.NodeX, road.NodeZ, road.OverEastWest) > road.Width / HurrySpeed + 1.5;

    /// <summary>How far to the left of the own line to walk because of people ahead: positive is left. Of a few lines beside it, the one that is freest and nearest.</summary>
    private double Around(Crowd crowd, double dx, double dz)
    {
        ease = 1; Span<(double Ahead, double At)> others = stackalloc (double, double)[8]; var count = 0;
        foreach (var o in crowd.Near(X, Z))
        {
            if (o.Id == id) continue; double rx = o.X - X, rz = o.Z - Z, ahead = rx * dx + rz * dz, left = rx * dz - rz * dx, same = o.Vx * dx + o.Vz * dz;
            // Two who walk side by side in the same place: the one who came later in the list lets the other go first.
            if (same > 0.2 && ahead > -0.35 && ahead < 0.6 && Math.Abs(left) < 0.5 && (ahead > 0.15 || ahead > -0.15 && o.Id < id)) ease = Math.Min(ease, 0.35);
            if (ahead < -0.1 || ahead > Notice || Math.Abs(left) > 2.4) continue;
            // Someone going the same way at about the same speed is followed; everybody else is passed.
            if (same > speed * 0.75) { if (ahead > 0.05 && ahead < 1.1 && Math.Abs(left) < 0.6) ease = Math.Min(ease, 0.7); continue; }
            if (ahead is > 0.05 and < 0.75 && Math.Abs(left) < 0.45) ease = 0;
            if (count < others.Length) others[count++] = (Math.Max(ahead, 0.3), aside + left);
        }
        // Nobody stays wedged between others for good.
        if (ease == 0 && (stuck += 0.05) > 1.5) ease = 0.5; else if (ease > 0) stuck = Math.Max(0, stuck - 0.02);
        if (count == 0) return 0; var (best, least) = (0d, double.MaxValue);
        void Try(double line, ReadOnlySpan<(double Ahead, double At)> list)
        {
            line = Math.Clamp(line, -1.1, 1.5); var cost = Math.Abs(line) * 0.12 + Math.Abs(line - aside) * 0.2; foreach (var (ahead, at) in list) { var gap = Math.Abs(line - at); if (gap < Aside) cost += (Aside - gap + 0.1) * 8 / (1 + ahead); if (ahead < 0.8 && (gap < 0.5 || line > at != aside > at)) cost += 100; }   // never through somebody right beside
            if (cost < least - 1e-6) (best, least) = (line, cost);
        }
        var seen = others[..count]; Try(aside, seen); Try(0, seen); foreach (var (_, at) in seen) { Try(at + Aside + 0.02, seen); Try(at - Aside - 0.02, seen); }
        return best;
    }
}
