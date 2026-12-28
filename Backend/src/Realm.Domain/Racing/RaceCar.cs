namespace Realm.Domain.Racing;

/// <summary>What a racing car is made of. Lengths in metres, mass in kilograms, torque in newton metres at the crankshaft.</summary>
/// <param name="Drive">0 front wheels, 1 rear wheels, 2 all four.</param>
/// <param name="Drag">Newtons of air resistance for every (m/s)²; Down is the same for the force that presses the car onto the road.</param>
/// <param name="Grip">How well the tyres hold on dry asphalt; Loose is what remains of it on earth and gravel.</param>
/// <param name="Rear">Grip of the rear tyres compared with the front ones: below 1 the tail comes round easily.</param>
/// <param name="Brake">Strongest braking force in units of the weight.</param>
/// <param name="Front">Share of the weight on the front axle.</param>
/// <param name="Shift">Seconds without power while the gear changes.</param>
/// <param name="Counter">How much the steering helps to catch a slide, 0 to 1.</param>
public sealed record RaceCar(string Code, string Name, string Class, string About, double Mass, double Torque, double Redline, double[] Gears, double Final, int Drive, double Shift, double Drag, double Down, double Grip, double Rear, double Loose, double Brake,
    double Height, double Front, double Base, double Track, double Length, double Width, double Radius, double Lock, bool Abs, bool Traction, double Counter, long Price, long Rent, int Level)
{
    /// <summary>Seconds the extra boost lasts when the tank is full.</summary>
    public double Nitro { get; init; }
    public double Inertia => Mass * (Length * Length + Width * Width) / 12 * 1.05;
    /// <summary>Everybody may drive this one for nothing.</summary>
    public const string Loan = "kite";
    /// <summary>In the order in which the browser counts them. The last number is the driver's level a car asks for: all are open to everybody, only the price differs.</summary>
    public static readonly RaceCar[] All =
    [
        new("kite", "Mini Bi", "Xe mini", "Nhỏ, tròn, mui trắng. Cân đối và dễ lái, xe cho người mới.", 980, 245, 7200, [3.6, 2.15, 1.5, 1.15, 0.93, 0.76], 4.25, 1, 0.2, 0.31, 0.41, 1.12, 1.04, 0.62, 1.25, 0.47, 0.52, 2.25, 1.40, 3.46, 1.76, 0.36, 0.6, true, true, 0.8, 60_000, 600, 1),
        new("bao68", "Retro 68", "Xe đua cổ điển", "Mui trần, chắn bùn phồng. Đuôi xe rất dễ văng, hợp để drift.", 1050, 415, 6200, [2.95, 1.95, 1.4, 1.08, 0.85, 0.68], 3.85, 1, 0.26, 0.34, 0.23, 1.07, 0.95, 0.6, 1.12, 0.46, 0.53, 2.38, 1.40, 3.92, 1.86, 0.38, 0.68, true, false, 0.72, 95_000, 900, 1),
        new("dune", "Gấu Bùn", "Xe địa hình", "Bánh lớn, gầm cao, giảm xóc dài. Mạnh nhất trên đất và sỏi.", 1350, 475, 6500, [3.8, 2.4, 1.7, 1.28, 1.0, 0.82], 4.48, 2, 0.22, 0.56, 0.27, 1.02, 1.0, 0.94, 1.12, 0.6, 0.5, 2.22, 1.52, 3.6, 1.9, 0.47, 0.66, true, true, 0.75, 110_000, 1_000, 1),
        new("vela", "Kẹo Sport", "Xe thể thao", "Thấp và gọn, bám đường tốt khi chạy nhanh.", 1080, 487, 8400, [3.1, 2.1, 1.57, 1.24, 1.02, 0.84], 4.18, 1, 0.12, 0.335, 1.03, 1.25, 1.05, 0.55, 1.4, 0.4, 0.44, 2.3, 1.44, 3.72, 1.84, 0.37, 0.58, true, true, 0.74, 240_000, 2_000, 1),
        new("saobang", "Tia Điện", "Xe điện", "Một số duy nhất, kéo bốn bánh. Bốc ngay khi đạp ga, gần như không ồn.", 1400, 800, 16000, [1.0], 8.5, 2, 0.02, 0.4, 1.1, 1.22, 1.06, 0.68, 1.38, 0.38, 0.49, 2.52, 1.42, 3.66, 1.82, 0.38, 0.58, true, true, 0.76, 320_000, 2_500, 1),
        new("gt9", "Kart Chớp", "Xe kart", "Bé nhất, nhẹ nhất, đổi hướng tức thì. Bị xe lớn đụng thì văng xa.", 420, 207, 8600, [2.9, 2.05, 1.6, 1.3, 1.1, 0.94], 2.97, 1, 0.07, 0.2, 0.98, 1.42, 1.07, 0.5, 1.75, 0.27, 0.46, 1.66, 1.32, 2.64, 1.52, 0.26, 0.5, false, false, 0.7, 420_000, 3_200, 1),
        new("apex0", "Siêu Kẹo", "Siêu xe hoạt hình", "Rất rộng, rất thấp, máy đặt sau dưới nắp kính. Nhanh nhất khu đua.", 1250, 951, 8800, [2.75, 1.95, 1.5, 1.2, 0.98, 0.79], 3.95, 2, 0.08, 0.39, 1.9, 1.34, 1.06, 0.55, 1.6, 0.38, 0.45, 2.46, 1.64, 4.0, 2.06, 0.39, 0.56, true, true, 0.76, 750_000, 4_500, 1),
        new("bubble", "Bong Bóng", "Xe bong bóng", "Quả trứng có kính, mắt ếch trên nắp. Chậm nhưng quay đầu trong nháy mắt.", 640, 150, 7000, [3.6, 2.15, 1.5, 1.15, 0.93], 3.95, 1, 0.22, 0.28, 0.2, 1.12, 1.1, 0.66, 1.2, 0.46, 0.5, 1.84, 1.24, 2.92, 1.64, 0.33, 0.66, true, true, 0.82, 40_000, 400, 1)
    ];
    public static int IndexOf(string code) => Array.FindIndex(All, c => c.Code == code);
    public static RaceCar? Of(string code) => All.FirstOrDefault(c => c.Code == code);

    /// <summary>The car with what its owner has built in. Every part really changes how it drives.</summary>
    public RaceCar With(Tune t) => this with
    {
        Torque = Torque * (1 + 0.06 * t.Engine), Brake = Brake * (1 + 0.07 * t.Brakes), Grip = Grip * (1 + 0.03 * t.Tyres), Loose = Math.Min(0.98, Loose * (1 + 0.03 * t.Tyres + 0.02 * t.Suspension)), Height = Height * (1 - 0.06 * t.Suspension), Shift = Shift * (1 - 0.22 * t.Gearbox), Final = Final * (1 + 0.02 * t.Gearbox),
        Down = Down + WingDown[t.Wing], Drag = Drag + WingDrag[t.Wing], Nitro = t.Nitro * 1.6
    };
    private static readonly double[] WingDown = [0, 0.35, 0.8, 1.2], WingDrag = [0, 0.012, 0.035, 0.05];
    /// <summary>What it costs to make the car whole again. damage: front, back, left, right, 0 to 1.</summary>
    public long Repair(double[] damage) => (long)Math.Ceiling(Price * 0.02 * damage.Sum() / 100) * 100;
    /// <summary>Another colour, other rims or another wing.</summary>
    public const long Style = 1_500;
    public const int Colors = 12, Rims = 4, Wings = 4, Decals = 6, Charms = 6;
    /// <summary>What a browser needs to predict how the car drives.</summary>
    public object View() => new { Code, Name, Class, Mass, Torque, Redline, Gears, Final, Drive, Shift, Drag, Down, Grip, Rear, Loose, Brake, Height, Front, Base, Track, Length, Width, Radius, Lock, Abs, Traction, Counter, Nitro };
    /// <summary>Highest power in kilowatts.</summary>
    public double Power { get { var best = 0d; for (var x = 0.3; x <= 1; x += 0.01) best = Math.Max(best, Torque * Pull(x) * x * Redline * Math.PI / 30); return best / 1000; } }
    /// <summary>Share of the torque at this share of the highest engine speed.</summary>
    public static double Pull(double x) => x > 1.02 ? 0 : Math.Max(0, 0.6 + 1.35 * x - 1.1 * x * x);
    /// <summary>Highest speed on a flat road, m/s: where the engine only just beats the air.</summary>
    public double Top { get { var best = 0d; foreach (var g in Gears) for (var x = 0.3; x <= 1; x += 0.005) { var v = x * Redline * Math.PI / 30 * Radius / (g * Final); if (Torque * Pull(x) * g * Final * 0.92 / Radius >= Drag * v * v + Mass * 9.81 * 0.013) best = Math.Max(best, v); } return best; } }
}

/// <summary>What is built into a car: each part from 0 to 3.</summary>
public sealed record Tune(int Engine = 0, int Brakes = 0, int Tyres = 0, int Suspension = 0, int Gearbox = 0, int Nitro = 0, int Wing = 0)
{
    public static readonly string[] Parts = ["engine", "brakes", "tyres", "suspension", "gearbox", "nitro"];
    public int Of(string part) => part switch { "engine" => Engine, "brakes" => Brakes, "tyres" => Tyres, "suspension" => Suspension, "gearbox" => Gearbox, "nitro" => Nitro, _ => throw new ArgumentOutOfRangeException(nameof(part)) };
    /// <summary>The price of the next step of a part.</summary>
    public static long Price(RaceCar car, string part, int next) => (long)Math.Round(car.Price * (part switch { "engine" => 0.09, "tyres" => 0.06, "brakes" => 0.05, "suspension" => 0.05, "gearbox" => 0.05, _ => 0.07 }) * next / 100.0) * 100;
}
