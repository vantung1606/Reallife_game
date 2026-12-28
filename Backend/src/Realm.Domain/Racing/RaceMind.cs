namespace Realm.Domain.Racing;

/// <summary>A driver of the computer. It has the same wheel and pedals as a player and the same physics; only its skill differs.</summary>
public sealed class RaceMind(RaceTrack track, RaceBody body, int level, double wet, int seed)
{
    public static readonly string[] Levels = ["Tập sự", "Thường", "Chuyên nghiệp", "Bậc thầy"];
    private static readonly double[] Grips = [0.62, 0.74, 0.83, 0.89], Pedal = [0.8, 0.92, 1, 1];
    private readonly double[] pace = track.Pace(body.Car, Grips[level], wet); private readonly Random random = new(seed); private double side, wander, wish, stuck, back, react = 0.15 + seed % 5 * 0.08;
    /// <summary>The car has stood too long and wants to be put back on the road.</summary>
    public bool Lost { get; private set; }

    public RaceInput Think(IReadOnlyList<RaceBody> all, double dt, bool go)
    {
        var b = body; if (!go) return new(0, 0, 1, 0); if ((react -= dt) > 0) return default; double u = b.Forward, speed = b.Speed; var t = track;
        // Stuck against something: back out with the wheels the other way, and after long enough ask to be put back.
        stuck = speed < 1.2 ? stuck + dt : Math.Max(0, stuck - dt * 2); Lost = stuck > 5; if (stuck > 1.6 && back <= 0) back = 1.3; var heading = Turn(Math.Atan2(t.Tx[b.Near], t.Tz[b.Near]) - b.Yaw); if (back > 0) { back -= dt; return new(Math.Clamp(heading * 1.5, -1, 1), 0, 1, 0); }
        // Who is ahead, and on which side is there room to go past?
        double keep = 0, slow = 1e9; if ((wander -= dt) <= 0) { wander = 1.5 + random.NextDouble() * 2; side = (random.NextDouble() - 0.5) * (3 - level) * 0.9; }
        foreach (var o in all)
        {
            if (o == b) continue; var gap = Gap(b.Along, o.Along); if (gap is < -5 or > 34) continue; double beside = o.Off - b.Off, close = b.Forward - o.Forward; if (Math.Abs(beside) > b.Car.Width + 1.4 && gap > 5) continue;
            if (gap > 4.6) { if (close <= 0 && gap > 12) continue; var right = t.Half - o.Off > t.Half + o.Off; if (Math.Abs(beside) > 0.7) right = beside < 0 ? t.Half - o.Off > b.Car.Width * 2 || right : !(t.Half + o.Off > b.Car.Width * 2 || !right); keep = o.Off + (right ? 1 : -1) * (b.Car.Width + 0.9); if (Math.Abs(beside) < b.Car.Width * 0.9 && gap < 5 + close * 0.55) slow = Math.Min(slow, Math.Max(2, o.Forward + (gap - 5.2) * 0.9)); }
            else if (Math.Abs(beside) < b.Car.Width + 1.1) keep = b.Off - Math.Sign(beside == 0 ? 1 : beside) * 1.2;
        }
        double look = 6 + speed * 0.42, room = t.Half - 1.3; var ahead = b.Along + look; var i = (int)(t.Wrap(ahead) / t.Step) % t.Count; var line = Math.Clamp((keep != 0 ? keep : t.Best[i] + side), -room, room); wish += Math.Clamp(line - wish, -4.5 * dt, 4.5 * dt); if (keep == 0 && Math.Abs(wish - line) > 3) wish += (line - wish) * dt;
        var (x, z, _, _) = t.At(ahead, wish); double dx = x - b.X, dz = z - b.Z, sin = Math.Sin(b.Yaw), cos = Math.Cos(b.Yaw), fwd = dx * sin + dz * cos, right2 = dz * sin - dx * cos, far = dx * dx + dz * dz, bend = Math.Atan(2 * b.Car.Base * right2 / Math.Max(1, far)); if (fwd < 0) bend = Math.Sign(right2) * b.Car.Lock;
        double most = Math.Min(b.Car.Lock, b.Car.Base * b.Car.Grip * wet * RaceBody.G * 1.1 / Math.Max(1, u * u) + 0.1), steer = Math.Clamp(bend / most * 1.25, -1, 1);
        double at = pace[(int)(t.Wrap(b.Along + speed * 0.12) / t.Step) % t.Count], want = Math.Min(at, slow); if (Math.Abs(b.Off) > t.Half) want = Math.Min(want, 16); if (Math.Abs(heading) > 0.9) want = Math.Min(want, 9);
        var error = want - speed; double gas = Math.Clamp(error * 0.6 + 0.25, 0, Pedal[level]), brake = error < -0.8 ? Math.Clamp(-error * 0.22, 0, 1) : 0; if (brake > 0) gas = 0; if (Math.Abs(b.Drift) > 0.25 && !b.Car.Traction) gas *= Math.Abs(b.Drift) > 0.4 ? 0.15 : 0.45; if (b.Slip[2] > 0.35) gas *= 0.6;
        // In the arena the good ones let the tail come round.
        var flags = 0; if (t.Kind == "arena" && level >= 1 && b.Car.Traction && Math.Abs(steer) > 0.75 && speed > 9 && Math.Abs(b.Drift) < 0.22) flags |= RaceInput.Hand; if (t.Kind == "arena" && level >= 1 && b.Car.Traction && Math.Abs(b.Drift) > 0.15) gas = Math.Max(gas, 0.75);
        if (level >= 2 && b.Boost > 0 && error > 8 && Math.Abs(steer) < 0.3) flags |= RaceInput.Boost; return new(steer, gas, brake, flags);
    }
    private double Gap(double from, double to) { var d = to - from; if (track.Open) return d; if (d > track.Length / 2) d -= track.Length; else if (d < -track.Length / 2) d += track.Length; return d; }
    private static double Turn(double a) => Math.Atan2(Math.Sin(a), Math.Cos(a));
}
