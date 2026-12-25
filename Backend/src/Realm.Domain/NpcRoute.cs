namespace Realm.Domain;

/// <summary>A pedestrian's loop along the pavements of one ward's two streets.</summary>
public sealed class NpcRoute((double X, double Z)[] points, double speed, int start, double pause)
{
    // Someone who cannot go on because of a vehicle steps back after a moment; otherwise both would wait for each other forever.
    private const double Patience = 2, BackFor = 2.5, LetPass = 3;
    private int target = (start + 1) % points.Length;
    private double wait, blocked, back;
    public double X { get; private set; }
    public double Z { get; private set; }
    public double Yaw { get; private set; }
    public string Motion { get; private set; } = "idle";

    /// <summary>The two streets run 115 and 345 m from the northern edge of the ward.</summary>
    public static NpcRoute Around(double x0, double z0, double x1, int n)
    {
        double side = n % 4 < 2 ? 13.6 : -13.6, near = z0 + 115 + side, far = z0 + 345 - side, inset = 18 + n % 5 * 24;
        double left = x0 - 8.2, right = x1 + 8.2,   // the zebra crossings
             middle = x0 + inset + 120;
        (double, double)[] loop = n % 3 == 0 ? [(left, near), (middle, near), (right, near), (right, far), (middle, far), (left, far)] : [(left + inset, near), (middle, near), (right - inset, near), (middle + 60, near)];
        var route = new NpcRoute(n % 2 == 0 ? loop : loop.Reverse().ToArray(), 1.15 + n % 7 * 0.06, n % loop.Length, 2 + n % 6); route.Place(); return route;
    }
    private void Place() { var (p, q) = (points[start], points[target]); var k = 0.13 * (start * 5 % 7 + 1); (X, Z) = (p.X + (q.X - p.X) * k, p.Z + (q.Z - p.Z) * k); }

    public void Advance(double dt, Traffic traffic)
    {
        if (wait > 0) { wait -= dt; return; }
        var (x, z) = points[target]; double dx = x - X, dz = z - Z, left = Math.Sqrt(dx * dx + dz * dz), go = speed * dt;
        if (back > 0)
        {
            if ((back -= dt) <= 0) { wait = LetPass; Motion = "idle"; return; }
            (dx, dz) = (-dx, -dz);
        }
        else if (left <= go) { (X, Z) = (x, z); target = (target + 1) % points.Length; wait = pause; Motion = target % 3 == 0 ? "phone" : "idle"; return; }
        double nx = X + dx / left * go, nz = Z + dz / left * go;
        // Nobody walks through a vehicle.
        if (traffic.PushOut(nx, nz) != (nx, nz)) { Motion = "idle"; if ((blocked += dt) > Patience) { blocked = 0; back = back > 0 ? 0 : BackFor; } return; }
        (X, Z, Yaw, Motion, blocked) = (nx, nz, Math.Atan2(dx, dz), "walk", 0);
    }
}
