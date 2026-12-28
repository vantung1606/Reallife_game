namespace Realm.Domain;

/// <summary>Something the whole city is invited to. Which one takes place when follows from the time alone, like the weather, so restarts and several servers agree.</summary>
/// <param name="Day">City days since the beginning of time.</param>
/// <param name="From">City minutes of the day.</param>
public sealed record Festival(string Kind, int Day, double From, double To)
{
    public const string Music = "music", Market = "market", Cleanup = "cleanup";
    /// <summary>Per cent off in the city's own shops while the market is on.</summary>
    public const int Discount = 20;
    public static readonly string[] Kinds = [Music, Market, Cleanup];
    /// <summary>This kind all day long, or "none", to try something out while developing. Null in production.</summary>
    public static string? Fixed { get; set; }

    public string Title => Kind switch { Music => "Đêm nhạc công viên", Market => "Phiên chợ giá tốt", _ => "Sáng dọn công viên" };
    public string About => Kind switch { Music => "Nhóm nhạc của phố chơi ngoài trời. Đến nghe cho vui, đứng lại một lúc là có mặt.", Market => $"Mọi quán và cửa hàng của thành phố giảm {Discount}% cho tới hết phiên.", _ => "Cùng cư dân nhặt rác trong công viên. Nhặt hết sớm thì ai góp tay cũng được cả phố quý hơn." };
    /// <summary>Nobody plays music or collects litter in the rain.</summary>
    public bool Outdoors => Kind != Market;
    /// <summary>Where within its day the festival is, in city minutes since the beginning of time.</summary>
    public double Start => Day * 1440.0 + From;
    public double End => Day * 1440.0 + To;

    public static double Total(DateTimeOffset now) => now.ToUnixTimeMilliseconds() / 1000.0 * CityClock.Rate + CityClock.Shift;
    /// <summary>By day a market or a clean-up in turn, and music every evening.</summary>
    public static Festival[] Of(int day) => Fixed is { } kind ? Kinds.Contains(kind) ? [new(kind, day, 0, 1440)] : [] : [day % 2 == 0 ? new(Market, day, 540, 780) : new(Cleanup, day, 480, 660), new(Music, day, 1110, 1320)];
    public static Festival? At(DateTimeOffset now) { var t = Total(now); return Of((int)Math.Floor(t / 1440)).FirstOrDefault(f => t >= f.Start && t < f.End); }
    public static IEnumerable<Festival> After(DateTimeOffset now, int count) { var t = Total(now); return Enumerable.Range((int)Math.Floor(t / 1440), count + 1).SelectMany(Of).Where(f => f.Start > t).Take(count); }
    public static long Sale(long price, Festival? now) => now is { Kind: Market } ? Math.Max(1, (price * (100 - Discount) + 50) / 100) : price;
}

/// <summary>Where a festival takes place in a park: a round stage at the far end of the path, or litter along the paths. client: world/festival.ts.</summary>
public static class FestivalGround
{
    /// <summary>Nobody walks through the stage.</summary>
    public const double Radius = 2.3;
    public const int Pieces = 12;
    public const double Reach = 1.5;
    /// <summary>The stage, and the way it faces: towards the gate.</summary>
    public static (double X, double Z, double Yaw) Stage(Area park, double north) { double cx = (park.X0 + park.X1) / 2, cz = (park.Z0 + park.Z1) / 2; return (cx, cz + north * ((park.Z1 - park.Z0) / 2 - 4.5), north > 0 ? Math.PI : 0); }
    /// <summary>People who listen stand on the path in front of it.</summary>
    public static (double X, double Z)[] Audience(Area park, double north)
    {
        var (x, z, _) = Stage(park, north); var list = new List<(double, double)>(); for (var row = 0; row < 3; row++) for (var k = 0; k < 5; k++) list.Add((x + (k - 2) * 1.05 + (row % 2 == 0 ? 0.18 : -0.18), z - north * (3.9 + row * 1.45 + (k % 2) * 0.3)));
        return [.. list];
    }
    /// <summary>The same day scatters the same litter, along both paths and never under a bench.</summary>
    public static (double X, double Z)[] Litter(Area park, int day)
    {
        double cx = (park.X0 + park.X1) / 2, cz = (park.Z0 + park.Z1) / 2, wide = (park.X1 - park.X0) / 2 - 4, deep = (park.Z1 - park.Z0) / 2 - 4; var random = new Random(day); var list = new List<(double X, double Z)>();
        for (var tries = 0; list.Count < Pieces && tries < 500; tries++)
        {
            var (x, z) = random.Next(2) == 0 ? (cx + (random.NextDouble() * 2 - 1) * wide, cz - 1.9 + random.NextDouble() * 2.6) : (cx - 1.6 + random.NextDouble() * 3.2, cz + (random.NextDouble() * 2 - 1) * deep);
            if (wide > 34 && Math.Pow(x - cx, 2) + Math.Pow(z - cz, 2) < 20) continue;   // the fountain of the large park
            if (Math.Abs(z - cz - 2.1) < 1.1 || list.Any(p => Math.Pow(p.X - x, 2) + Math.Pow(p.Z - z, 2) < 5)) continue; list.Add((Math.Round(x, 2), Math.Round(z, 2)));
        }
        return [.. list];
    }
    /// <summary>The same rule as in the client's festival.ts.</summary>
    public static (double X, double Z) PushOut(double x, double z, (double X, double Z)? stage)
    {
        if (stage is not { } s) return (x, z); double dx = x - s.X, dz = z - s.Z, d = Math.Sqrt(dx * dx + dz * dz); return d >= Radius || d < 1e-6 ? (x, z) : (s.X + dx / d * Radius, s.Z + dz / d * Radius);
    }
}
