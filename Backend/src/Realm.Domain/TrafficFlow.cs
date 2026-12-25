namespace Realm.Domain;

/// <summary>A road between two junctions, both directions together. Vehicles: how many are on it on average. Speed: their average, in m/s.</summary>
public sealed record Stretch(double X0, double Z0, double X1, double Z1, double Vehicles, double Speed);

/// <summary>Measures the simulated traffic, so the planning map shows what really happens on the roads and not an estimate.</summary>
public sealed class TrafficFlow
{
    /// <summary>Seconds between two looks, and how many looks back a memory reaches.</summary>
    private const double Every = 1, Memory = 90;
    private readonly (double X0, double Z0, double X1, double Z1, Piece[] Lanes)[] stretches;
    private readonly double[] vehicles, speeds;
    private double since; private bool begun;

    public TrafficFlow(IReadOnlyList<Piece> lanes)
    {
        stretches = [.. lanes.GroupBy(Key).Select(g => (g.Min(X0), g.Min(Z0), g.Max(X1), g.Max(Z1), g.ToArray()))];
        (vehicles, speeds) = (new double[stretches.Length], new double[stretches.Length]);
    }
    private static double X0(Piece p) => Math.Min(p.Start.X, p.End.X);
    private static double X1(Piece p) => Math.Max(p.Start.X, p.End.X);
    private static double Z0(Piece p) => Math.Min(p.Start.Z, p.End.Z);
    private static double Z1(Piece p) => Math.Max(p.Start.Z, p.End.Z);
    // Lanes of one road lie at most 9 m from its middle, and their ends differ by a few metres.
    private static (bool, double, double) Key(Piece p) => p.EastWest ? (true, p.NodeZ, Math.Round((X0(p) + X1(p)) / 60)) : (false, p.NodeX, Math.Round((Z0(p) + Z1(p)) / 60));

    public void Watch(double dt)
    {
        if ((since += dt) < Every) return; since = 0;
        for (var i = 0; i < stretches.Length; i++)
        {
            var count = 0; double sum = 0; foreach (var lane in stretches[i].Lanes) foreach (var v in lane.Vehicles) { count++; sum += v.Speed; }
            var part = begun ? 1 / Memory : 1; vehicles[i] += (count - vehicles[i]) * part; speeds[i] += (sum - speeds[i]) * part;
        }
        begun = true;
    }
    public IReadOnlyList<Stretch> Report() => [.. stretches.Select((s, i) => new Stretch(s.X0, s.Z0, s.X1, s.Z1, vehicles[i], vehicles[i] < 0.01 ? 0 : speeds[i] / vehicles[i]))];
}
