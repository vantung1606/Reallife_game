namespace Realm.Domain;

/// <summary>What is broken on a car, in percent: front, back, sides, engine, lamps, glass. The browser shows the same six numbers.</summary>
public sealed class CarDamage
{
    public const int Front = 0, Back = 1, Sides = 2, Engine = 3, Lamps = 4, Glass = 5, Count = 6;
    public static readonly string[] Names = ["Đầu xe", "Đuôi xe", "Hông xe", "Động cơ", "Đèn", "Kính"];
    /// <summary>What a part costs against the price of the car when it is broken altogether.</summary>
    public static readonly double[] Share = [0.10, 0.08, 0.10, 0.22, 0.04, 0.05];
    public int[] Parts { get; } = new int[Count];
    public CarDamage(IReadOnlyList<int>? parts = null) { if (parts is not null) for (var i = 0; i < Count; i++) Parts[i] = Math.Clamp(parts[i], 0, 100); }
    public double Body => (Parts[Front] + Parts[Back] + Parts[Sides]) / 3d;
    public bool Any => Parts.Any(p => p > 0);
    /// <summary>0 whole, 1 light, 2 middling, 3 heavy, 4 severe.</summary>
    public int Level { get { var worst = Math.Max(Parts.Take(3).Max(), Parts[Engine]); return Parts[Engine] >= 85 || Body >= 85 ? 4 : worst >= 60 ? 3 : worst >= 28 ? 2 : Any ? 1 : 0; } }
    public static readonly string[] Levels = ["Nguyên vẹn", "Hỏng nhẹ", "Hỏng vừa", "Hỏng nặng", "Hỏng nghiêm trọng"];
    /// <summary>Share of the top speed and the pull that is left. A severely damaged car only crawls, so that it can still be brought to the garage.</summary>
    public double Top => Level == 4 ? 0.18 : 1 - 0.0035 * Math.Max(0, Parts[Engine] - 10) - 0.0012 * Math.Max(0, Body - 20);
    public double Pull => Level == 4 ? 0.4 : 1 - 0.0055 * Math.Max(0, Parts[Engine] - 10);
    /// <summary>A bent axle draws the wheel to one side: added to the steering, -1 to 1.</summary>
    public double Drift { get { var bent = Math.Max(Parts[Front], Parts[Sides]) - 45; return bent <= 0 ? 0 : (Parts[Front] % 2 == 0 ? 1 : -1) * Math.Min(0.12, bent * 0.0025); } }
    public long Cost(long price) { var sum = 0d; for (var i = 0; i < Count; i++) sum += Parts[i] / 100d * Share[i]; return sum == 0 ? 0 : Math.Max(500, (long)Math.Ceiling(price * sum / 100) * 100); }
    /// <summary>Seconds of real time the garage needs.</summary>
    public int Seconds { get { var sum = 0d; for (var i = 0; i < Count; i++) sum += Parts[i] * Share[i]; return sum == 0 ? 0 : (int)Math.Clamp(20 + sum * 5, 20, 240); } }
    public int[] Add(IReadOnlyList<int> more) { var real = new int[Count]; for (var i = 0; i < Count; i++) { var was = Parts[i]; Parts[i] = Math.Min(100, was + more[i]); real[i] = Parts[i] - was; } return real; }
}

/// <summary>What happens when cars touch something: how hard it was, what breaks, and whose fault it is.</summary>
public static class Crash
{
    /// <summary>Metres per second below which nothing breaks, and below which a touch is not even written down.</summary>
    public const double Harmless = 2.6, Notable = 1.2;
    /// <summary>Damage from one blow. along: +1 when it came from straight ahead, -1 from behind, 0 from the side. luck: 0 to 1.</summary>
    public static int[] Hurt(double speed, double along, double luck, double mass = 1)
    {
        var parts = new int[CarDamage.Count]; var hard = (speed - Harmless) * mass; if (hard <= 0) return parts;
        // Not every bump leaves a mark: at a walking pace two of three do not.
        if (hard < 2 && luck < 0.66 - hard * 0.2) return parts; var body = Math.Min(70, 1.6 + 0.36 * hard * hard * (0.8 + 0.4 * luck)); var place = along > 0.6 ? CarDamage.Front : along < -0.6 ? CarDamage.Back : CarDamage.Sides;
        parts[place] = (int)Math.Round(body); if (Math.Abs(along) is > 0.3 and <= 0.6) parts[along > 0 ? CarDamage.Front : CarDamage.Back] += (int)Math.Round(body * 0.5);
        if (place == CarDamage.Front && hard > 4) parts[CarDamage.Engine] = (int)Math.Round((hard - 4) * (hard - 4) * 0.42 * (0.7 + 0.6 * luck)); if (place != CarDamage.Sides && hard > 2.2 && luck > 0.35) parts[CarDamage.Lamps] = (int)Math.Min(100, 18 + hard * 5 * luck);
        if (hard > 5.5 && luck > 0.45) parts[CarDamage.Glass] = (int)Math.Min(100, (hard - 4) * 9 * luck); for (var i = 0; i < parts.Length; i++) parts[i] = Math.Min(100, parts[i]); return parts;
    }
    /// <summary>The part of the blame that is on the first of two cars, from 0 to 1. nx, nz leads from the first to the second; own and theirs are velocities. The one who drives into the other has it; two who drive into each other share it.</summary>
    /// <param name="stood">Seconds the first car has stood on the carriageway for no reason.</param>
    public static double Blame(double nx, double nz, (double X, double Z) own, (double X, double Z) theirs, double stood = 0)
    {
        double mine = Math.Max(0, own.X * nx + own.Z * nz), other = Math.Max(0, -(theirs.X * nx + theirs.Z * nz)); if (mine + other < 0.05) return 0.5; var share = mine / (mine + other);
        if (share < 0.15 && stood > 10) return 0.5; return share > 0.8 ? 1 : share < 0.2 ? 0 : Math.Round(share * 20) / 20;
    }
}
