namespace Realm.Domain.Racing;

/// <summary>A track as points two metres apart along its middle. The browser gets these numbers and lays the road, the barriers and the ground from them.</summary>
public sealed class RaceTrack
{
    public const double Spacing = 2;
    public string Code { get; } public string Name { get; } public string About { get; }
    /// <summary>asphalt, street, arena, earth or strip: what the road is made of and what stands beside it.</summary>
    public string Kind { get; }
    /// <summary>A strip with two ends; the others are loops.</summary>
    public bool Open { get; }
    public bool Hilly { get; }
    public int Laps { get; } public int Most { get; }
    public double Length { get; } public double Step { get; }
    /// <summary>Where the start line is; and how far it is to the finish on an open track.</summary>
    public double Line { get; } public double Goal { get; }
    public double[] X { get; } public double[] Z { get; } public double[] Tx { get; } public double[] Tz { get; } public double[] Y { get; } public double[] WallL { get; } public double[] WallR { get; }
    public double Half { get; }
    public int Count => X.Length;
    /// <summary>The quick way round for the computer's drivers: metres to the right of the middle.</summary>
    public double[] Best { get; }

    private RaceTrack(string code, string name, string about, string kind, int laps, int most, double half, double wall, double start, (double X, double Z, double R)[] corners, Func<double, double>? height = null, bool open = false, double line = 0, double goal = 0)
    {
        (Code, Name, About, Kind, Laps, Most, Half, Open, Line, Goal) = (code, name, about, kind, laps, most, half, open, line, goal); var path = Path(corners, open); var length = path[^1].S; var n = (int)Math.Round(length / Spacing); Step = length / n; Length = open ? length : n * Step; var count = open ? n + 1 : n;
        double[] xs = new double[count], zs = new double[count]; for (int i = 0, k = 0; i < count; i++) { var s = open ? i * Step : (i * Step + start) % length; if (k > 0 && path[k].S > s) k = 0; while (k + 2 < path.Count && path[k + 1].S < s) k++; var (a, b) = (path[k], path[k + 1]); var t = b.S > a.S ? (s - a.S) / (b.S - a.S) : 0; xs[i] = Math.Round(a.X + (b.X - a.X) * t, 3); zs[i] = Math.Round(a.Z + (b.Z - a.Z) * t, 3); }
        (X, Z) = (xs, zs); Tx = new double[count]; Tz = new double[count]; for (var i = 0; i < count; i++) { int a = Before(i), b = After(i); double dx = xs[b] - xs[a], dz = zs[b] - zs[a], l = Math.Sqrt(dx * dx + dz * dz); Tx[i] = dx / l; Tz[i] = dz / l; }
        Hilly = height is not null; Y = [.. Enumerable.Range(0, count).Select(i => height is null ? 0 : Math.Round(height(i * Step / Length), 3))]; WallL = [.. Enumerable.Repeat(wall, count)]; WallR = [.. Enumerable.Repeat(wall, count)]; Best = Quick();
    }
    private int Before(int i) => i > 0 ? i - 1 : Open ? 0 : Count - 1; private int After(int i) => i + 1 < Count ? i + 1 : Open ? Count - 1 : 0;
    /// <summary>Straight lines joined by arcs of the wanted radius.</summary>
    private static List<(double X, double Z, double S)> Path((double X, double Z, double R)[] c, bool open)
    {
        var path = new List<(double X, double Z, double S)>(); void Add(double x, double z) { var s = path.Count == 0 ? 0 : path[^1].S + Math.Sqrt(Math.Pow(x - path[^1].X, 2) + Math.Pow(z - path[^1].Z, 2)); if (path.Count == 0 || s > path[^1].S + 1e-6) path.Add((x, z, s)); }
        for (var i = 0; i < c.Length; i++)
        {
            var p = c[i]; if (open && (i == 0 || i == c.Length - 1)) { Add(p.X, p.Z); continue; } var (a, b) = (c[(i + c.Length - 1) % c.Length], c[(i + 1) % c.Length]); double ax = a.X - p.X, az = a.Z - p.Z, bx = b.X - p.X, bz = b.Z - p.Z, la = Math.Sqrt(ax * ax + az * az), lb = Math.Sqrt(bx * bx + bz * bz); (ax, az, bx, bz) = (ax / la, az / la, bx / lb, bz / lb);
            double angle = Math.Acos(Math.Clamp(ax * bx + az * bz, -1, 1)), cut = p.R / Math.Tan(angle / 2), mx = ax + bx, mz = az + bz, lm = Math.Sqrt(mx * mx + mz * mz), far = p.R / Math.Sin(angle / 2), ox = p.X + mx / lm * far, oz = p.Z + mz / lm * far; double sx = p.X + ax * cut - ox, sz = p.Z + az * cut - oz, turn = Math.PI - angle, way = Math.Sign(ax * bz - az * bx) * -1; var steps = Math.Max(2, (int)Math.Ceiling(turn * p.R / 0.5));
            for (var k = 0; k <= steps; k++) { var g = way * turn * k / steps; Add(ox + sx * Math.Cos(g) - sz * Math.Sin(g), oz + sx * Math.Sin(g) + sz * Math.Cos(g)); }
        }
        if (!open) Add(path[0].X, path[0].Z); return path;
    }

    /// <summary>The nearest point of the middle, looked for from the last one known, so that nobody jumps to another stretch of the track.</summary>
    public void Locate(double x, double z, ref int near, out double along, out double off)
    {
        double D(int i) { double dx = x - X[i], dz = z - Z[i]; return dx * dx + dz * dz; }
        var here = D(near); for (var k = 0; k < 40; k++) { int a = After(near), b = Before(near); double da = D(a), db = D(b); if (da < here && da <= db) { near = a; here = da; } else if (db < here) { near = b; here = db; } else break; }
        double ex = x - X[near], ez = z - Z[near]; along = near * Step + ex * Tx[near] + ez * Tz[near]; off = ez * Tx[near] - ex * Tz[near];
    }
    public int Nearest(double x, double z) { int best = 0; var far = double.MaxValue; for (var i = 0; i < Count; i++) { double dx = x - X[i], dz = z - Z[i], d = dx * dx + dz * dz; if (d < far) (far, best) = (d, i); } return best; }
    public double Wrap(double along) => Open ? Math.Clamp(along, 0, Length) : (along % Length + Length) % Length;
    /// <summary>How well the ground holds here, and how much it slows wheels down.</summary>
    public (double Grip, double Roll) Ground(int near, double off)
    {
        var over = Math.Abs(off) - Half; return Kind switch { "earth" => over <= 0 ? (0.62, 0.028) : (0.5, 0.07), "asphalt" => over <= 0 ? (1, 0.013) : over <= 1.1 ? (0.999, 0.018) : (0.45, 0.075), _ => (1, 0.013) };
    }
    public double Height(double along, double off)
    {
        if (!Hilly) return 0; along = Wrap(along); var f = along / Step; var i = Math.Min((int)f, Count - 1); var h = Y[i] + (Y[After(i)] - Y[i]) * (f - i); if (Kind != "earth") return h;
        return h + 0.1 * Math.Sin(off * 0.9 + along * 0.21) * Math.Sin(along * 0.37);
    }
    public (double X, double Z, double Yaw, int Near) At(double along, double off) { along = Wrap(along); var i = Math.Min((int)Math.Round(along / Step), Count) % Count; var d = along - i * Step; if (!Open && d < -Length / 2) d += Length; return (X[i] + Tx[i] * d - Tz[i] * off, Z[i] + Tz[i] * d + Tx[i] * off, Math.Atan2(Tx[i], Tz[i]), i); }
    /// <summary>The place on the grid: two by two behind the line, side by side on the strip.</summary>
    public (double Along, double Off) Grid(int place) => Open ? (Line - 3.2, (place - (Most - 1) / 2.0) * 3.6) : (-(7 + place * 5.5), (place % 2 == 0 ? -1 : 1) * Half * 0.42);

    /// <summary>Pulls a thread tight between the edges of the road: wide into a bend, close at its middle, wide out again.</summary>
    private double[] Quick()
    {
        var o = new double[Count]; if (Open) return o; var room = Half - 1.7; const int reach = 6; for (var pass = 0; pass < 900; pass++) for (var i = 0; i < Count; i++)
        {
            int a = (i + Count - reach) % Count, b = (i + reach) % Count; double ax = X[a] - Tz[a] * o[a], az = Z[a] + Tx[a] * o[a], bx = X[b] - Tz[b] * o[b], bz = Z[b] + Tx[b] * o[b], mx = (ax + bx) / 2 - X[i], mz = (az + bz) / 2 - Z[i]; o[i] = Math.Clamp(o[i] + 0.6 * (mz * Tx[i] - mx * Tz[i] - o[i]), -room, room);
        }
        return o;
    }
    /// <summary>How fast a car can go at every point of the quick way, when it brakes in time.</summary>
    public double[] Pace(RaceCar car, double grip, double wet)
    {
        var v = new double[Count]; const int k = 4; var hold = grip * car.Grip * (Kind == "earth" ? car.Loose : wet) * RaceBody.G; for (var i = 0; i < Count; i++)
        {
            if (Open) { v[i] = car.Top; continue; } int a = (i + Count - k) % Count, b = (i + k) % Count; (double X, double Z) P(int j) => (X[j] - Tz[j] * Best[j], Z[j] + Tx[j] * Best[j]); var (p, q, r) = (P(a), P(i), P(b));
            double ux = q.X - p.X, uz = q.Z - p.Z, wx = r.X - q.X, wz = r.Z - q.Z, cross = Math.Abs(ux * wz - uz * wx), len = Math.Sqrt((ux * ux + uz * uz) * (wx * wx + wz * wz) * (Math.Pow(r.X - p.X, 2) + Math.Pow(r.Z - p.Z, 2))), bend = len > 0 ? 2 * cross / len : 0, left = bend - car.Down * grip * car.Grip / car.Mass; v[i] = left <= 1e-4 ? car.Top : Math.Min(car.Top, Math.Sqrt(hold / left));
        }
        if (Open) return v; var stop = Math.Min(hold * 0.8, car.Brake * RaceBody.G * 0.8); for (var pass = 0; pass < 2; pass++) for (var i = Count - 1; i >= 0; i--) v[i] = Math.Min(v[i], Math.Sqrt(v[After(i)] * v[After(i)] + 2 * stop * Step)); return v;
    }

    private static double Hump(double t, double from, double to) { if (t <= from || t >= to) return 0; var s = Math.Sin((t - from) / (to - from) * Math.PI); return s * s; }
    public static readonly RaceTrack[] All =
    [
        new("ring", "Nova Ring", "Đường nhựa chuyên nghiệp, 15 khúc cua, có đồi ở phía sau.", "asphalt", 2, 8, 6.5, 12, 160, [(-110, 24, 34), (-545, 24, 40), (-578, -60, 34), (-505, -118, 26), (-428, -80, 26), (-378, -140, 24), (-425, -200, 24), (-505, -190, 20), (-520, -238, 18), (-240, -240, 45), (-185, -160, 30), (-240, -100, 26), (-205, -50, 24), (-130, -78, 24), (-68, -70, 24)], t => 4.5 * Hump(t, 0.5, 0.8)),
        new("street", "Phố Đêm", "Đua trong phố lúc trời tối, cua vuông góc, rào sát mép đường.", "street", 2, 6, 5.5, 6.6, 60, [(-225, 195, 14), (-395, 195, 16), (-395, 270, 13), (-330, 270, 13), (-330, 332, 14), (-395, 332, 13), (-395, 402, 16), (-225, 402, 16), (-225, 305, 13), (-278, 305, 13), (-278, 243, 13), (-225, 243, 13)]),
        new("arena", "Đấu trường Drift", "Sân nhựa rộng, cua nối cua. Điểm drift cao nhất thắng.", "arena", 3, 6, 9, 11, 45, [(-62, 200, 24), (-188, 200, 27), (-188, 312, 26), (-130, 312, 20), (-118, 252, 20), (-62, 268, 18)]),
        new("dune", "Đồi Cát", "Đường đất và sỏi, dốc liên tục, xe bay khi qua đỉnh.", "earth", 2, 6, 5.5, 8, 60, [(-430, 150, 26), (-575, 150, 28), (-575, 222, 20), (-500, 232, 20), (-484, 288, 18), (-575, 300, 22), (-575, 408, 26), (-502, 412, 22), (-486, 350, 20), (-430, 345, 22)], t => t is < 0.06 or > 0.95 ? 0 : Math.Min(1, Math.Min((t - 0.06) * 25, (0.95 - t) * 25)) * (1.5 + 1.1 * Math.Sin(t * Math.PI * 2 * 9) + 0.55 * Math.Sin(t * Math.PI * 2 * 15 + 1))),
        new("strip", "Đường Tốc Độ", "Thẳng 400 mét. Ai tới trước thắng.", "strip", 1, 4, 8, 10, 0, [(-66, -286, 0), (-594, -286, 0)], open: true, line: 24, goal: 400)
    ];
    public static RaceTrack? Of(string code) => All.FirstOrDefault(t => t.Code == code);
    /// <summary>What a browser needs to lay the track and to drive on it.</summary>
    public object View() => new { Code, Name, About, Kind, Open, Hilly, Laps, Most, Length, Step, Line, Goal, Half, wall = WallL[0], X, Z, Y };
}
