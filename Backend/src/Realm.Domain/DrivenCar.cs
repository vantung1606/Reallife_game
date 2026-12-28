namespace Realm.Domain;

/// <param name="Top">Highest speed forwards, m/s.</param>
/// <param name="Pull">Acceleration from standstill, m/s².</param>
/// <param name="Tank">Litres of petrol, and how many metres they last.</param>
public sealed record CarModel(string Code, VehicleKind Body, double Top, double Pull, double Tank, double Range)
{
    /// <summary>Names, texts and prices are in the table vehicle_models. The hatchback shares the saloon's size.</summary>
    public static readonly CarModel[] All = [new("hatch", Traffic.Kinds[0], 15, 2.6, 40, 14_000), new("sedan", Traffic.Kinds[0], 17, 3, 48, 13_500), new("suv", Traffic.Kinds[1], 16, 2.8, 58, 12_500), new("van", Traffic.Kinds[2], 13.5, 2.1, 66, 12_000),
        // The supercar of Racing World. No faster than 25: a car sees people 40 m ahead and has to be able to stop for them.
        new("apex0", Traffic.Kinds[0], 25, 6.5, 70, 12_000)];
    public static CarModel Of(string code) => All.First(m => m.Code == code);
}

/// <summary>A car steered by a player. Step is the same rule as step in the client's driving.ts, so a predicted move ends where the server puts it.</summary>
public sealed class DrivenCar(CarModel model)
{
    public const double Dt = 0.05, MaxSteer = 0.6, SteerRate = 2.2, Brake = 8, Handbrake = 9, ReverseTop = 4, ReversePull = 2.2;
    public CarModel Model { get; } = model;
    public double X, Z, Yaw;
    /// <summary>Metres per second along the heading; negative when reversing.</summary>
    public double Speed;
    /// <summary>Angle of the front wheels, positive to the right.</summary>
    public double Steer;
    /// <summary>What damage leaves of the top speed and the pull, and how far a bent axle draws the wheel aside. The client is told the results.</summary>
    public double TopLeft = 1, PullLeft = 1, Drift;
    /// <summary>The hardest blow of the last step: metres per second against what was solid, and the way it pushed back; 0 when nothing was touched.</summary>
    public (double Speed, double X, double Z) Blow { get; private set; }

    /// <param name="steer">-1 left to 1 right.</param>
    /// <param name="pedal">1 full throttle; negative brakes and then reverses.</param>
    /// <param name="room">Free metres to the nearest person in the direction of travel. The car always stops before it.</param>
    /// <param name="resolve">Moves a circle out of whatever is solid.</param>
    /// <param name="grip">1 on a dry street, less in the rain: brakes hold less.</param>
    public void Step(double steer, double pedal, bool handbrake, double room, Func<double, double, double, (double X, double Z)> resolve, double grip = 1)
    {
        double v = Speed, length = Model.Body.Length, radius = Model.Body.Width / 2;
        double want = Math.Clamp(steer + Drift, -1, 1) * MaxSteer / (1 + v * v / 60); Steer += Math.Clamp(want - Steer, -SteerRate * Dt, SteerRate * Dt);
        double slow = 0, push = 0;
        if (handbrake) slow = Handbrake * grip;
        else if (pedal > 0) { if (v < 0) slow = Brake * grip * pedal; else push = Model.Pull * PullLeft * pedal * (1 - v / (Model.Top * TopLeft) * (v / (Model.Top * TopLeft))); }
        else if (pedal < 0) { if (v > 0) slow = Brake * grip * -pedal; else push = ReversePull * pedal * (1 - v / ReverseTop * (v / ReverseTop)); }
        else slow = 0.7 + 0.03 * Math.Abs(v);
        v += push * Dt; v = v > 0 ? Math.Max(0, v - slow * Dt) : Math.Min(0, v + slow * Dt);
        var limit = Math.Sqrt(2 * Brake * Math.Max(0, room)); v = Math.Clamp(v, -limit, limit);
        Yaw -= v / (length * 0.6) * Math.Tan(Steer) * Dt; Yaw = Math.Atan2(Math.Sin(Yaw), Math.Cos(Yaw));
        X += Math.Sin(Yaw) * v * Dt; Z += Math.Cos(Yaw) * v * Dt;
        // Three circles along the body slide along walls and turn the car away from them.
        double held = 0, arm = length / 2 - radius; Blow = default;
        foreach (var at in new[] { arm, 0, -arm })
        {
            double sin = Math.Sin(Yaw), cos = Math.Cos(Yaw), cx = X + sin * at, cz = Z + cos * at; var (px, pz) = resolve(cx, cz, radius); double dx = px - cx, dz = pz - cz; if (dx == 0 && dz == 0) continue;
            var far = Math.Sqrt(dx * dx + dz * dz); var against = -(sin * v * dx + cos * v * dz) / far; if (against > Blow.Speed) Blow = (against, dx / far, dz / far);
            X += dx; Z += dz; held += dx * sin + dz * cos; if (at != 0) Yaw -= Math.Clamp((dz * sin - dx * cos) / at, -0.05, 0.05) * 0.5;
        }
        // Only what works against the motion takes speed away.
        Speed = v > 0 ? Math.Clamp(v + held / Dt, 0, v) : Math.Clamp(v + held / Dt, v, 0);
    }

    /// <summary>Free metres to the nearest person before the bumper that leads.</summary>
    public double RoomFor(IEnumerable<Walker> people, bool reversing)
    {
        double sin = Math.Sin(Yaw), cos = Math.Cos(Yaw), half = Model.Body.Length / 2, wide = Model.Body.Width / 2 + 0.45, best = 1000;
        foreach (var p in people)
        {
            double dx = p.X - X, dz = p.Z - Z; if (Math.Abs(dx) > 40 || Math.Abs(dz) > 40) continue;
            var along = (dx * sin + dz * cos) * (reversing ? -1 : 1); if (along < half * 0.6 || Math.Abs(dz * sin - dx * cos) > wide) continue;
            best = Math.Min(best, along - half - 0.6);
        }
        return best;
    }
    public bool Covers(double x, double z, double margin)
    {
        double sin = Math.Sin(Yaw), cos = Math.Cos(Yaw), dx = x - X, dz = z - Z; return Math.Abs(dx * sin + dz * cos) < Model.Body.Length / 2 + margin && Math.Abs(dz * sin - dx * cos) < Model.Body.Width / 2 + margin;
    }
}

/// <summary>A player's car as everybody else in the street meets it. Id is never the number of a city vehicle.</summary>
public sealed record Body(int Id, VehicleKind Kind, double X, double Z, double Yaw, double Speed, bool InRoad)
{
    /// <summary>The outline as points that traffic treats like people: it stops for them.</summary>
    public IEnumerable<Walker> Outline()
    {
        double sin = Math.Sin(Yaw), cos = Math.Cos(Yaw), l = Kind.Length / 2, w = Kind.Width / 2;
        foreach (var a in new[] { -l, -l / 3, l / 3, l }) foreach (var s in new[] { -w, w }) yield return new(X + sin * a - cos * s, Z + cos * a + sin * s, sin * Speed, cos * Speed);
    }
}
