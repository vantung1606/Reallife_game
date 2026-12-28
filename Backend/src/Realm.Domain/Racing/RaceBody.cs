namespace Realm.Domain.Racing;

/// <summary>What a driver does. Flags: 1 handbrake, 2 boost, 4 gear up, 8 gear down, 16 changes gears by hand.</summary>
public readonly record struct RaceInput(double Steer, double Gas, double Brake, int Flags) { public const int Hand = 1, Boost = 2, Up = 4, Down = 8, Manual = 16; }

/// <summary>A racing car on the road. Step is the same rule as step in the browser's racing/physics.ts, so a predicted move ends where the server puts it.
/// The body moves freely; only its four tyres hold it, each with its own load, its own slip and its own ground.</summary>
public sealed class RaceBody(RaceCar car)
{
    /// <summary>One step of the simulation, and how many of them one message of a driver covers.</summary>
    public const double Dt = 0.0125, G = 9.81; public const int Steps = 4;
    public RaceCar Car { get; } = car;
    public double X, Z, Yaw, Vx, Vz;
    /// <summary>Turning to the right, radians per second.</summary>
    public double Spin;
    public double Steer, Y, Vy, Ax, Ay, Rpm = 900, Shift, Boost;
    /// <summary>-1 back, 1 to 6 forwards.</summary>
    public int Gear = 1;
    /// <summary>Front, back, left, right: 0 whole, 1 wrecked.</summary>
    public readonly double[] Damage = new double[4];
    /// <summary>Of the last step, for pictures and sounds: how far beyond its hold every tyre is (front left, front right, back left, back right).</summary>
    public readonly double[] Slip = new double[4];
    public bool Flies, Boosts;
    /// <summary>Where on the track the middle of the car is; Off is metres to the right of the middle of the road.</summary>
    public int Near; public double Along, Off;
    /// <summary>The hardest blow since somebody asked, as a change of speed in m/s.</summary>
    public double Blow;
    public double Speed => Math.Sqrt(Vx * Vx + Vz * Vz);
    public double Forward => Vx * Math.Sin(Yaw) + Vz * Math.Cos(Yaw);
    /// <summary>Angle between where the car points and where it goes; positive when it slides to the right.</summary>
    public double Drift { get { double s = Math.Sin(Yaw), c = Math.Cos(Yaw), u = Vx * s + Vz * c, w = Vz * s - Vx * c; return Math.Sqrt(u * u + w * w) < 3 ? 0 : Math.Atan2(w, Math.Abs(u)); } }

    /// <param name="wet">1 on a dry road, less in the rain.</param>
    public void Step(in RaceInput i, RaceTrack track, double wet)
    {
        var c = Car; double sin = Math.Sin(Yaw), cos = Math.Cos(Yaw), u = Vx * sin + Vz * cos, w = Vz * sin - Vx * cos, m = c.Mass, half = c.Track / 2, lf = c.Base * (1 - c.Front), lr = c.Base * c.Front;
        track.Locate(X, Z, ref Near, out Along, out Off); double tx = track.Tx[Near], tz = track.Tz[Near];
        // --- gears and engine
        var manual = (i.Flags & RaceInput.Manual) != 0; var hand = (i.Flags & RaceInput.Hand) != 0; double gas = i.Gas, brake = i.Brake; Shift = Math.Max(0, Shift - Dt);
        if (!manual) { if (Gear > 0 && brake > 0 && gas == 0 && u < 0.8) { Gear = -1; Shift = 0; } else if (Gear < 0 && gas > 0 && u > -0.8) { Gear = 1; Shift = 0; } if (Gear < 0) (gas, brake) = (brake, gas); }
        double Turns(int g) => Math.Abs(u) * c.Gears[Math.Max(1, g) - 1] * c.Final / c.Radius * 30 / Math.PI;
        if (Shift == 0 && Gear > 0)
        {
            if (manual) { if ((i.Flags & RaceInput.Up) != 0 && Gear < c.Gears.Length) { Gear++; Shift = c.Shift; } else if ((i.Flags & RaceInput.Down) != 0) { if (Gear > 1) { if (Turns(Gear - 1) < c.Redline * 1.05) { Gear--; Shift = c.Shift; } } else if (u < 1) Gear = -1; } }
            else if (Gear < c.Gears.Length && Turns(Gear) > c.Redline * 0.955) { Gear++; Shift = c.Shift; } else if (Gear > 1 && Turns(Gear - 1) < c.Redline * (gas > 0.5 ? 0.8 : 0.62)) { Gear--; Shift = c.Shift * 0.6; }
        }
        else if (manual && Shift == 0 && (i.Flags & RaceInput.Up) != 0 && u > -1) Gear = 1;
        double ratio = c.Gears[Math.Max(1, Gear) - 1] * c.Final, turns = Turns(Gear), rev = Math.Max(turns, 900 + gas * c.Redline * 0.38 * Math.Max(0, 1 - turns / (c.Redline * 0.45))), pull = Shift > 0 || turns > c.Redline * 1.02 ? 0 : c.Torque * RaceCar.Pull(rev / c.Redline) * gas * ratio * 0.92 / c.Radius * (1 - 0.35 * Damage[0]) * (Gear < 0 ? -0.6 : 1);
        if (Gear < 0 && u < -11) pull = 0;
        Boosts = (i.Flags & RaceInput.Boost) != 0 && Boost > 0 && gas > 0.2 && Gear > 0; if (Boosts) Boost = Math.Max(0, Boost - Dt); var boost = Boosts ? m * 3.4 : 0;
        // --- steering: never so far that the front tyres give up, and with a hand in a slide
        double v2 = u * u, most = Math.Min(c.Lock, c.Base * c.Grip * wet * G * 1.1 / Math.Max(1, v2) + 0.1), slide = Math.Sqrt(v2 + w * w) > 5 && u > 0 ? Math.Clamp(Math.Atan2(w, u) * c.Counter * (hand ? 0.3 : 1), -0.55, 0.55) : 0;
        var want = Math.Clamp(i.Steer * most + slide + (Damage[3] - Damage[2]) * 0.02, -c.Lock, c.Lock); Steer += Math.Clamp(want - Steer, -4.2 * Dt, 4.2 * Dt); double ds = Math.Sin(Steer), dc = Math.Cos(Steer);
        // --- the ground under every wheel
        double hf = 0, hr = 0, hl = 0, hR = 0, up = 1; Span<double> hold = stackalloc double[4], drag = stackalloc double[4]; double px = tz * -1, pz = tx;   // to the right of the road
        for (var k = 0; k < 4; k++)
        {
            double a = k < 2 ? lf : -lr, b = (k & 1) == 0 ? -half : half, ox = sin * a - cos * b, oz = cos * a + sin * b, off = Off + ox * px + oz * pz, along = Along + ox * tx + oz * tz; var (grip, roll) = track.Ground(Near, off);
            hold[k] = grip < 1 ? grip * c.Loose / 0.62 : grip * wet; if (hold[k] > 1) hold[k] = 1; drag[k] = roll; if (track.Hilly) { var h = track.Height(along, off); if (k < 2) hf += h / 2; else hr += h / 2; if ((k & 1) == 0) hl += h / 2; else hR += h / 2; }
        }
        double slopeF = (hf - hr) / c.Base, slopeR = (hR - hl) / c.Track, ground = (hf + hr) / 2;
        if (track.Hilly)
        {
            var rise = u * slopeF + w * slopeR; if (Y > ground + 0.03 || rise < Vy - G * Dt * 1.6) { Vy -= G * Dt; Y += Vy * Dt; Flies = Y > ground + 0.01; if (!Flies) { up = Math.Clamp(1 + (rise - Vy) * 0.25, 1, 1.8); Y = ground; Vy = rise; } } else { up = Math.Clamp(1 + (rise - Vy) / (Dt * G) * 0.4, 0.4, 1.6); Y = ground; Vy = rise; Flies = false; }
        }
        else { Y = 0; Vy = 0; Flies = false; }
        // --- weight on every wheel: it moves back when the car speeds up, forwards when it brakes and to the outside in a bend
        double press = c.Down * (1 - 0.6 * Damage[1]) * v2, fore = m * Ax * c.Height / c.Base, side = m * Ay * c.Height / c.Track, fx = 0, fy = 0, turn = 0, wheel = 0, rubber = c.Grip * (1 - 0.12 * Math.Max(Damage[2], Damage[3]));
        for (var k = 0; k < 4; k++)
        {
            var front = k < 2; double a = front ? lf : -lr, b = (k & 1) == 0 ? -half : half, still = m * G * (front ? c.Front : 1 - c.Front) / 2; Slip[k] = 0; if (Flies) continue;
            var load = Math.Max(0, (still + press * (front ? 0.45 : 0.55) / 2 + (front ? -fore : fore) / 2 + ((k & 1) == 0 ? side : -side) * (front ? 0.54 : 0.46)) * up); if (load == 0) continue;
            double vl = u - Spin * b, vs = w + Spin * a; if (front) (vl, vs) = (vl * dc + vs * ds, vs * dc - vl * ds);
            var max = rubber * hold[k] * (front ? 1 : c.Rear) * load * Math.Clamp(1.06 - 0.06 * load / still, 0.75, 1.03);
            // Across: the tyre pushes back against sliding, most at a slip of about six degrees.
            double angle = Math.Atan2(vs, Math.Abs(vl) + 0.6), across = -max * Math.Sin(1.45 * Math.Atan(11.5 * angle));
            // Along: engine and brakes, never more than the tyre holds.
            double drive = c.Drive switch { 0 => front ? 0.5 : 0, 1 => front ? 0 : 0.5, _ => front ? 0.2 : 0.3 }, power = pull * drive + (drive > 0 ? boost * drive : 0), stop = brake * c.Brake * m * G * (front ? 0.31 : 0.19) + (gas == 0 && Shift == 0 && drive > 0 ? m * 0.5 * drive * Math.Min(1, turns / 3000) : 0), locked = 0, along;
            if (hand && !front) { along = -Math.Sign(vl) * max * 0.72; across *= 0.3; Slip[k] = Math.Abs(vl) > 1 ? 1 : 0; locked = 1; }
            else
            {
                along = power - Math.Sign(vl) * stop; var share = max > 0 ? Math.Abs(along) / max : 2;
                if (power > stop && c.Traction) { var left = Math.Max(0.35, Math.Sqrt(Math.Max(0, 1 - across * across / (max * max)))) * max; if (along > left) along = left; if (along < -left) along = -left; across *= Math.Sqrt(1 - 0.5 * Math.Min(1, along * along / (max * max))); }
                else if (share <= 1) across *= Math.Sqrt(1 - 0.85 * share * share);
                else if (stop > Math.Abs(power) && c.Abs) { along = Math.Sign(along) * max * 0.94; across *= 0.62; Slip[k] = Math.Min(0.3, (share - 1) * 0.3); }
                else { var over = Math.Min(2, share - 1); along = Math.Sign(along) * max * (1 - Math.Min(0.2, over * 0.15)); across *= Math.Max(0.25, 0.387 - over * 0.15); Slip[k] = over; if (stop > Math.Abs(power)) locked = 1; }
            }
            // A tyre can stop a movement but not turn it round.
            double keep = m / 4 / Dt, still2 = Math.Abs(vs) * keep * 0.55; across = Math.Clamp(across, -still2, still2); if (power == 0 || locked > 0) { var halt = Math.Abs(vl) * keep; along = Math.Clamp(along, -halt, halt); }
            var spin = Math.Abs(angle) > 0.16 && Math.Abs(vs) > 1.2 ? Math.Min(1, (Math.Abs(angle) - 0.16) * 3) : 0; if (spin > Slip[k]) Slip[k] = spin; if (drive > 0) wheel = Math.Max(wheel, locked > 0 ? 0 : Slip[k]);
            var rolls = Math.Min(drag[k] * load, Math.Abs(vl) * keep); along -= Math.Sign(vl) * rolls; if (front) (along, across) = (along * dc - across * ds, along * ds + across * dc); fx += along; fy += across; turn += a * across - b * along;
        }
        // --- air and slopes
        fx -= c.Drag * (1 + 0.3 * Damage[0]) * u * Math.Abs(u); fy -= c.Drag * 2.2 * w * Math.Abs(w); if (!Flies) { fx -= m * G * slopeF; fy -= m * G * slopeR; }
        // A short car would spin round before anybody can catch it: what turns it deeper into a slide is held back more and more.
        double lean = Math.Atan2(w, u), deep = !Flies && u > 0 && Math.Sqrt(v2 + w * w) > 5 && lean * Spin < 0 ? Math.Clamp(Math.Abs(lean) - 0.38, 0, 0.6) * c.Counter * 22 : 0;
        double au = fx / m, aw = fy / m; Ax += (au - Ax) * Dt * 9; Ay += (aw - Ay) * Dt * 9; Spin += (turn / c.Inertia - Spin * ((Flies ? 0.2 : 0.7) + deep)) * Dt;
        Vx += (sin * au - cos * aw) * Dt; Vz += (cos * au + sin * aw) * Dt; X += Vx * Dt; Z += Vz * Dt; Yaw -= Spin * Dt; if (Yaw > Math.PI) Yaw -= 2 * Math.PI; else if (Yaw < -Math.PI) Yaw += 2 * Math.PI;
        var target = Math.Min(c.Redline * 1.03, Shift > 0 ? turns : rev * (1 + Math.Min(0.35, wheel * 0.2))); Rpm += (target - Rpm) * Math.Min(1, Dt * 14);
        if (gas == 0 && brake == 0 && Speed < 0.12) { Vx = Vz = Spin = 0; }
        Barrier(track);
    }

    /// <summary>The barriers beside the track: they hold the corner that touches them, take speed away and let the car slide along.</summary>
    private void Barrier(RaceTrack track)
    {
        for (var again = 0; again < 2; again++)
        {
            double sin = Math.Sin(Yaw), cos = Math.Cos(Yaw), l = Car.Length / 2, h = Car.Width / 2, deep = 0, nx = 0, nz = 0, rx = 0, rz = 0;
            for (var k = 0; k < 4; k++)
            {
                double a = k < 2 ? l : -l, b = (k & 1) == 0 ? -h : h, ox = sin * a - cos * b, oz = cos * a + sin * b; var near = Near; track.Locate(X + ox, Z + oz, ref near, out var along, out var off); double tx = track.Tx[near], tz = track.Tz[near], over;
                if ((over = off - track.WallR[near]) > deep) (deep, nx, nz, rx, rz) = (over, tz, -tx, ox, oz); if ((over = -off - track.WallL[near]) > deep) (deep, nx, nz, rx, rz) = (over, -tz, tx, ox, oz);
                if (track.Open) { if (-along > deep) (deep, nx, nz, rx, rz) = (-along, tx, tz, ox, oz); if ((over = along - track.Length) > deep) (deep, nx, nz, rx, rz) = (over, -tx, -tz, ox, oz); }
            }
            if (deep == 0) return; X += nx * deep; Z += nz * deep; Push(rx, rz, nx, nz, 0.18, 0.22);
        }
    }
    /// <summary>A blow against something that does not move, at a point seen from the middle of the car.</summary>
    private void Push(double rx, double rz, double nx, double nz, double bounce, double rub)
    {
        // Turning to the right by Spin moves a point at (rx, rz) by Spin * (-rz, rx): forwards becomes right.
        double vx = Vx - Spin * rz, vz = Vz + Spin * rx, vn = vx * nx + vz * nz; if (vn >= 0) return; double arm = rx * nz - rz * nx, im = 1 / Car.Mass, ii = 1 / Car.Inertia, j = -(1 + bounce) * vn / (im + arm * arm * ii);
        double sx = -nz, sz = nx, vt = vx * sx + vz * sz, armT = rx * sz - rz * sx, f = Math.Clamp(-vt / (im + armT * armT * ii), -rub * j, rub * j); Hit(j * nx + f * sx, j * nz + f * sz, rx, rz);
    }
    /// <summary>Takes an impulse in newton seconds at a point seen from the middle of the car; hard ones leave a mark where they land.</summary>
    public void Hit(double jx, double jz, double rx, double rz)
    {
        Vx += jx / Car.Mass; Vz += jz / Car.Mass; Spin = Math.Clamp(Spin + (rx * jz - rz * jx) / Car.Inertia, -6, 6); var blow = Math.Sqrt(jx * jx + jz * jz) / Car.Mass; Blow = Math.Max(Blow, blow); if (blow < 2.2) return;
        double sin = Math.Sin(Yaw), cos = Math.Cos(Yaw), a = (rx * sin + rz * cos) / (Car.Length / 2), b = (rz * sin - rx * cos) / (Car.Width / 2), hurt = Math.Min(0.4, (blow - 2.2) * 0.028); void Mark(int k, double share) { if (share > 0.35) Damage[k] = Math.Min(1, Damage[k] + hurt * share); } Mark(0, a); Mark(1, -a); Mark(2, -b * (1 - Math.Abs(a) * 0.5)); Mark(3, b * (1 - Math.Abs(a) * 0.5));
    }

    /// <summary>Two cars that touch: where, in which direction and how deep; then the blow both take. The same rule as clash in physics.ts.</summary>
    public static bool Clash(RaceBody p, RaceBody q)
    {
        double dx = q.X - p.X, dz = q.Z - p.Z, reach = (p.Car.Length + q.Car.Length) / 2 + 0.6; if (dx * dx + dz * dz > reach * reach || Math.Abs(p.Y - q.Y) > 1.3) return false; double deep = double.MaxValue, nx = 0, nz = 0;
        Span<double> ax = [Math.Sin(p.Yaw), -Math.Cos(p.Yaw), Math.Sin(q.Yaw), -Math.Cos(q.Yaw)], az = [Math.Cos(p.Yaw), Math.Sin(p.Yaw), Math.Cos(q.Yaw), Math.Sin(q.Yaw)];
        for (var k = 0; k < 4; k++)
        {
            double x = ax[k], z = az[k], far = dx * x + dz * z, room = Reach(p.Car, ax[0], az[0], ax[1], az[1], x, z) + Reach(q.Car, ax[2], az[2], ax[3], az[3], x, z), over = room - Math.Abs(far); if (over <= 0) return false; if (over < deep) { deep = over; var s = far < 0 ? -1 : 1; nx = x * s; nz = z * s; }
        }
        // The point of contact: the middle of the corners of either car that lie inside the other.
        double cx = 0, cz = 0; var n = 0; Corners(p, q, ref cx, ref cz, ref n); Corners(q, p, ref cx, ref cz, ref n); if (n == 0) { cx = (p.X + q.X) / 2; cz = (p.Z + q.Z) / 2; } else { cx /= n; cz /= n; }
        double ip = 1 / p.Car.Mass, iq = 1 / q.Car.Mass, part = Math.Min(deep, 0.6) / (ip + iq); p.X -= nx * part * ip; p.Z -= nz * part * ip; q.X += nx * part * iq; q.Z += nz * part * iq;
        double rx = cx - p.X, rz = cz - p.Z, sx = cx - q.X, sz = cz - q.Z, vx = q.Vx - q.Spin * sz - (p.Vx - p.Spin * rz), vz = q.Vz + q.Spin * sx - (p.Vz + p.Spin * rx), vn = vx * nx + vz * nz; if (vn >= 0) return true;
        double a = rx * nz - rz * nx, b = sx * nz - sz * nx, jp = 1 / p.Car.Inertia, jq = 1 / q.Car.Inertia, j = -1.12 * vn / (ip + iq + a * a * jp + b * b * jq), tx = -nz, tz = nx, at = rx * tz - rz * tx, bt = sx * tz - sz * tx, f = Math.Clamp(-(vx * tx + vz * tz) / (ip + iq + at * at * jp + bt * bt * jq), -0.25 * j, 0.25 * j), ix = j * nx + f * tx, iz = j * nz + f * tz;
        p.Hit(-ix, -iz, rx, rz); q.Hit(ix, iz, sx, sz); return true;
    }
    private static double Reach(RaceCar c, double fx, double fz, double rx, double rz, double x, double z) => Math.Abs(fx * x + fz * z) * c.Length / 2 + Math.Abs(rx * x + rz * z) * c.Width / 2;
    private static void Corners(RaceBody of, RaceBody into, ref double cx, ref double cz, ref int n)
    {
        double s = Math.Sin(of.Yaw), c = Math.Cos(of.Yaw), t = Math.Sin(into.Yaw), d = Math.Cos(into.Yaw); foreach (var a in (ReadOnlySpan<double>)[1, -1]) foreach (var b in (ReadOnlySpan<double>)[1, -1])
        {
            double x = of.X + s * a * of.Car.Length / 2 - c * b * of.Car.Width / 2, z = of.Z + c * a * of.Car.Length / 2 + s * b * of.Car.Width / 2, dx = x - into.X, dz = z - into.Z; if (Math.Abs(dx * t + dz * d) > into.Car.Length / 2 + 0.05 || Math.Abs(dz * t - dx * d) > into.Car.Width / 2 + 0.05) continue; cx += x; cz += z; n++;
        }
    }
    /// <summary>Puts the car somewhere, standing.</summary>
    public void Place(RaceTrack t, double along, double off, bool fresh = false)
    {
        var (x, z, yaw, near) = t.At(along, off); (X, Z, Yaw, Near, Along, Off) = (x, z, yaw, near, t.Wrap(along), off); Vx = Vz = Spin = Steer = Vy = Ax = Ay = Shift = 0; Gear = 1; Rpm = 900; Y = t.Hilly ? t.Height(Along, off) : 0; Flies = false; Array.Clear(Slip); if (fresh) { Array.Clear(Damage); Boost = Car.Nitro; Blow = 0; }
    }
}
