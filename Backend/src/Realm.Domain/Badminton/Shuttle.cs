namespace Realm.Domain.Badminton;

/// <summary>Measures of a court in metres, from its middle: x across, z along, the net at z = 0. Side 0 plays in the north (z below 0), side 1 in the south.</summary>
public static class Court
{
    public const double Single = 2.59, Double = 3.05, Back = 6.7, Short = 1.98, Net = 1.524, Post = 1.55, Behind = 1.75, Beside = 1.3, Near = 0.55;
    /// <summary>The direction a side plays in: towards larger z for side 0.</summary>
    public static int Way(int side) => side == 0 ? 1 : -1;
    /// <summary>1 when the service court of an even score lies at larger x: on the right hand of whoever looks at the net.</summary>
    public static int Right(int side) => side == 0 ? -1 : 1;
    public static bool In(double x, double z) => Math.Abs(x) <= Single + 0.03 && Math.Abs(z) <= Back + 0.03;
}
public readonly record struct Spot(double X, double Y, double Z)
{
    public static Spot operator +(Spot a, Spot b) => new(a.X + b.X, a.Y + b.Y, a.Z + b.Z);
    public static Spot operator *(Spot a, double k) => new(a.X * k, a.Y * k, a.Z * k);
    public double Length => Math.Sqrt(X * X + Y * Y + Z * Z);
}
/// <summary>What a player means to do with the shuttle.</summary>
public enum Stroke { Clear, Drop, Smash }

/// <summary>
/// The flight of a shuttle from one stroke to the floor. Feathers brake it hard, so it leaves the racket fast and drops steeply. It is worked out once, in even steps,
/// and follows from place and speed alone: the browser works out the same flight from the same numbers (badminton/flight.ts).
/// </summary>
public sealed class Flight
{
    public const double Step = 1 / 120.0, Gravity = 9.81, Falls = 6.8, Drag = Gravity / (Falls * Falls), Floor = 0.03; private const int Longest = 720;
    private readonly List<Spot> path = []; public Spot From { get; } public Spot Speed { get; }
    /// <summary>Whether the net caught it.</summary>
    public bool Netted { get; }
    public double Lasts => (path.Count - 1) * Step; public Spot Lands => path[^1];
    public Flight(Spot from, Spot speed)
    {
        (From, Speed) = (from, speed); var p = from; var v = speed; path.Add(p);
        for (var i = 0; i < Longest && p.Y > Floor; i++) { var was = p; (p, v) = Next(p, v); if (Netted || was.Z * p.Z >= 0 || !Caught(was, p)) { path.Add(p); continue; } Netted = true; p = new(p.X, p.Y, was.Z > 0 ? 0.04 : -0.04); v = new(v.X * 0.15, Math.Min(0, v.Y) * 0.2, (was.Z > 0 ? 1 : -1) * 0.35); path.Add(p); }
        if (p.Y < Floor) path[^1] = p with { Y = Floor };
    }
    private static (Spot, Spot) Next(Spot p, Spot v) { var k = Drag * v.Length; var a = new Spot(-k * v.X, -Gravity - k * v.Y, -k * v.Z); v += a * Step; return (p + v * Step, v); }
    private static bool Caught(Spot a, Spot b) { var t = a.Z / (a.Z - b.Z); double y = a.Y + (b.Y - a.Y) * t, x = a.X + (b.X - a.X) * t; return y < Top(x) && y > Court.Net - 0.76 && Math.Abs(x) < Court.Double; }
    /// <summary>The net sags towards its middle.</summary>
    public static double Top(double x) => Court.Post - (Court.Post - Court.Net) * (1 - Math.Min(1, x * x / (Court.Double * Court.Double)));
    public Spot At(double t) { var k = Math.Clamp(t / Step, 0, path.Count - 1); var i = (int)k; return i + 1 >= path.Count ? path[^1] : path[i] + (path[i + 1] + path[i] * -1) * (k - i); }

    /// <summary>How a shuttle has to leave the racket to land at a place. It always tries to pass the net; nothing helps a stroke from too low or too far.</summary>
    public static Flight To(Spot from, double x, double z, Stroke stroke, double power = 1)
    {
        double dx = x - from.X, dz = z - from.Z, far = Math.Max(0.4, Math.Sqrt(dx * dx + dz * dz)), ux = dx / far, uz = dz / far, over = Math.Abs(from.Z) / Math.Max(0.05, Math.Abs(uz)), high = Flight.Top(from.X + ux * over); Spot Out(double v, double a) => new(ux * v * Math.Cos(a), v * Math.Sin(a), uz * v * Math.Cos(a));
        if (stroke == Stroke.Smash && from.Y > 1.55)
        {
            // Comfortable arcade smash: crisp and steep without being unreturnable.
            var v = 36 * power; for (var a = -0.5; a < 0.2; a += 0.008) { var (lands, at) = Along(from.Y, v, a, over); if (at > high + 0.07 && lands >= far - 0.35) return new(from, Out(v, a)); }
        }
        var angle = stroke switch { Stroke.Clear => from.Y > 1.6 ? 0.72 : 0.98, Stroke.Drop => from.Y > 1.6 ? 0.02 : 0.42, _ => from.Y > 1.3 ? 0.06 : 0.3 }; var spare = stroke == Stroke.Clear ? 0.5 : 0.1;
        for (; angle < 1.36; angle += 0.05)
        {
            double low = 1, fast = 90; for (var i = 0; i < 22; i++) { var mid = (low + fast) / 2; if (Along(from.Y, mid, angle, over).Lands < far) low = mid; else fast = mid; }
            if (Along(from.Y, low, angle, over).At > high + spare) return new(from, Out(low, angle));
        }
        return new(from, Out(9, 1.3));
    }
    /// <summary>How far a stroke carries, and how high it is after so many metres.</summary>
    private static (double Lands, double At) Along(double y, double v, double a, double over)
    {
        double x = 0, vx = v * Math.Cos(a), vy = v * Math.Sin(a), at = -1; const double dt = 1 / 120.0;
        for (var i = 0; i < Longest && y > Floor; i++) { var k = Drag * Math.Sqrt(vx * vx + vy * vy); vx -= k * vx * dt; vy -= (Gravity + k * vy) * dt; var was = x; x += vx * dt; y += vy * dt; if (was < over && x >= over) at = y; } return (x, at);
    }
}
