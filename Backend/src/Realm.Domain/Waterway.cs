namespace Realm.Domain;

/// <summary>A rectangle of ground, in metres.</summary>
public readonly record struct Patch(double X0, double Z0, double X1, double Z1);

/// <summary>Running water. Line holds pairs of the distance along and the place of the middle: x and z for water that runs west to east, z and x for water that runs north to south.</summary>
public sealed record Waterway(string Name, bool EastWest, IReadOnlyList<double[]> Line, double Half)
{
    /// <summary>Where the middle is. Straight on beyond both ends. The same rule as middle in water.ts.</summary>
    public double Middle(double along)
    {
        if (along <= Line[0][0]) return Line[0][1]; for (var i = 1; i < Line.Count; i++) if (along <= Line[i][0]) { var (a, b) = (Line[i - 1], Line[i]); return a[1] + (b[1] - a[1]) * (along - a[0]) / (b[0] - a[0]); }
        return Line[^1][1];
    }
    /// <summary>A course that is straight wherever something crosses it, and bends to one side and then the other in between.</summary>
    /// <param name="crossings">Places along the water, in order, where it is straight for reach metres on both sides.</param>
    public static Waterway Between(string name, bool eastWest, double from, double to, double middle, double half, double bend, IReadOnlyList<double> crossings, double reach)
    {
        const double step = 8; var stops = new List<double> { from }; foreach (var c in crossings) { stops.Add(Math.Max(from, c - reach)); stops.Add(Math.Min(to, c + reach)); } stops.Add(to); var line = new List<double[]>();
        for (var i = 0; i + 1 < stops.Count; i++)
        {
            var (a, b) = (stops[i], stops[i + 1]); if (b - a < 0.01) continue; var bends = i % 2 == 0 && b - a > 6 * step; var n = bends ? (int)Math.Ceiling((b - a) / step) : 1; var side = i % 4 == 0 ? 1 : -1;
            for (var k = 0; k < n; k++) line.Add([Math.Round(a + (b - a) * k / n, 2), Math.Round(middle + (bends ? side * bend * Math.Pow(Math.Sin(Math.PI * k / n), 2) : 0), 2)]);
        }
        line.Add([to, middle]); return new(name, eastWest, line, half);
    }
    /// <summary>The water as strips across it, which keeps people out. gaps: stretches along it that are bridged.</summary>
    public IEnumerable<Patch> Strips(double from, double to, IEnumerable<(double From, double To)> gaps, double bank)
    {
        const double step = 4, lap = 2; var at = from;   // strips lap over each other, so that nobody slips through where two of them meet
        foreach (var gap in gaps.OrderBy(g => g.From).Append((to, to)))
        {
            var end = Math.Min(gap.Item1, to); var n = (int)Math.Ceiling((end - at) / step);
            for (var k = 0; k < n; k++) { double a = at + (end - at) * k / n, b = at + (end - at) * (k + 1) / n, m = Middle((a + b) / 2), w = Half + bank; if (k > 0) a -= lap; if (k + 1 < n) b += lap; yield return EastWest ? new(a, m - w, b, m + w) : new(m - w, a, m + w, b); }
            at = Math.Max(at, gap.Item2);
        }
    }
}
/// <summary>A road over water. The patch is the deck with its pavements.</summary>
public sealed record Bridge(string Name, Patch Deck, bool EastWest, bool Dragon);

/// <summary>A pile of containers: where it stands, how many lie on each other, and a number for their colours.</summary>
public sealed record Stack(Patch Ground, int Layers, int Seed);
public static class Yards
{
    public const double Long = 12.2, Wide = 2.44;
    /// <summary>Rows of containers with lanes for lorries between them. Deterministic, so the client and every start of the server see the same yard.</summary>
    public static IEnumerable<Stack> Fill(Patch yard, int seed)
    {
        var row = 0; for (var z = yard.Z0 + 9; z + Wide * 2 < yard.Z1 - 8; z += Wide * 2 + 9, row++) { var place = 0; for (var x = yard.X0 + 7; x + Long < yard.X1 - 7; x += Long + (place % 3 == 0 ? 8 : 0.6)) for (var side = 0; side < 2; side++)
        {
            var draw = (int)((uint)(seed * 31 + row * 7919 + place * 104729 + side * 1299709) % 1000u); if (side == 1) place++; var layers = draw % 5 == 0 ? 0 : 1 + draw / 7 % 3; if (layers == 0) continue;
            yield return new(new(x, z + side * Wide, x + Long, z + (side + 1) * Wide), layers, draw);
        } }
    }
}
