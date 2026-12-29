namespace Realm.Domain;

/// <param name="Moto">A motorbike: an engine instead of pedals. Owned beside a bicycle, not in its place.</param>
public sealed record BikeModel(string Code, double Top, double Pull, bool Moto = false)
{
    public static readonly BikeModel[] All = [new("bike_urban", 7.6, 2.9), new("bike_sport", 8.2, 3.2), new("moto_cub", 12.5, 4, true), new("moto_scooter", 13.5, 4.4, true), new("moto_sport", 17, 5.6, true)];
    public static BikeModel Of(string code) => All.FirstOrDefault(m => m.Code == code) ?? All[0];
}

/// <summary>Urban sport bicycle physics matched byte-for-byte with WebClient/src/game/bicycle.ts.</summary>
public sealed class Bicycle
{
    public const double Dt = 0.05;
    public const double WheelRadius = 0.275;
    public const double Wheelbase = 0.86;
    public const double Length = 1.41;
    public const double Width = 0.56;
    public const double Top = 7.6;          // ~27.4 km/h
    public const double ReverseTop = 1.4;   // slow walk-back push
    public const double Pull = 2.9;         // pedal acceleration m/s²
    public const double ReversePull = 1.6;
    public const double Brake = 7.5;
    public const double Handbrake = 9.0;
    public const double MaxSteer = 0.52;    // ~30°
    public const double SteerRate = 3.6;
    public const double MaxLean = 0.42;     // ~24°
    public const double Gravity = 9.81;

    public int Id { get; }
    public int Color { get; set; }
    public BikeModel Model { get; }
    public double X, Z, Yaw, Speed, Steer;
    public double Lean, Pitch, WheelAngle, CrankAngle;
    public bool Braking;

    public Bicycle(int id, int color, double x, double z, double yaw, BikeModel? model = null)
    {
        Id = id; Color = color; X = x; Z = z; Yaw = yaw; Model = model ?? BikeModel.All[0];
    }

    /// <param name="steer">-1 left to 1 right.</param>
    /// <param name="pedal">1 pedal forward; negative brakes, then pushes backward slowly.</param>
    /// <param name="resolve">Pushes a circle of radius r out of walls/buildings/cars.</param>
    /// <param name="grip">1 on dry pavement, less in rain.</param>
    public void Step(double steer, double pedal, bool handbrake, Func<double, double, double, (double X, double Z)> resolve, double grip = 1)
    {
        double v = Speed, was = v;
        double want = Math.Clamp(steer, -1, 1) * MaxSteer / (1 + v * v / 28.0);
        Steer += Math.Clamp(want - Steer, -SteerRate * Dt, SteerRate * Dt);

        double slow = 0, push = 0;
        var pedaling = false;
        if (handbrake) slow = Handbrake * grip;
        else if (pedal > 0)
        {
            if (v < -0.05) slow = Brake * grip * pedal;
            else { push = Model.Pull * pedal * (1 - Math.Pow(v / Model.Top, 2)); pedaling = !Model.Moto; }
        }
        else if (pedal < 0)
        {
            if (v > 0.05) slow = Brake * grip * -pedal;
            else push = ReversePull * pedal * (1 - Math.Pow(v / ReverseTop, 2));
        }
        else slow = 0.42 + 0.045 * Math.Abs(v);

        v += push * Dt;
        v = v > 0 ? Math.Max(0, v - slow * Dt) : Math.Min(0, v + slow * Dt);

        double yawRate = -v / Wheelbase * Math.Tan(Steer);
        Yaw += yawRate * Dt;
        Yaw = Math.Atan2(Math.Sin(Yaw), Math.Cos(Yaw));
        X += Math.Sin(Yaw) * v * Dt;
        Z += Math.Cos(Yaw) * v * Dt;

        // Two-circle collision (front + rear axle) slides smoothly along kerbs & walls.
        double held = 0;
        const double radius = 0.30, half = 0.40;
        foreach (var at in new[] { half, -half })
        {
            double sin = Math.Sin(Yaw), cos = Math.Cos(Yaw);
            double cx = X + sin * at, cz = Z + cos * at;
            var (px, pz) = resolve(cx, cz, radius);
            double dx = px - cx, dz = pz - cz;
            if (dx == 0 && dz == 0) continue;
            X += dx; Z += dz; held += dx * sin + dz * cos;
        }
        Speed = v > 0 ? Math.Clamp(v + held / Dt, 0, v) : Math.Clamp(v + held / Dt, v, 0);
        Braking = handbrake || (pedal < 0 && was > 0.1) || (pedal > 0 && was < -0.1);

        // Lean banks into turns proportional to lateral acceleration (v * yawRate / g).
        double targetLean = Math.Abs(Speed) < 0.15 ? 0 : Math.Clamp(Speed * yawRate / Gravity * 0.95, -MaxLean, MaxLean);
        Lean += (targetLean - Lean) * 0.22;
        double accel = (Speed - was) / Dt;
        double targetPitch = Math.Clamp(-accel * 0.012, -0.055, 0.065);
        Pitch += (targetPitch - Pitch) * 0.25;

        // Wheels always roll with ground speed; crank spins while actively pedaling forward (freewheels when coasting).
        WheelAngle += Speed * Dt / WheelRadius;
        if (pedaling && Speed > 0.08) CrankAngle += Math.Max(0.2, Speed) * Dt / (WheelRadius * 2.15);
    }

    public bool Near(double x, double z, double reach = 1.55)
    {
        double dx = x - X, dz = z - Z;
        return dx * dx + dz * dz <= reach * reach;
    }
}

