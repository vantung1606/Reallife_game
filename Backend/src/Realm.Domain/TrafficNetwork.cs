namespace Realm.Domain;

public readonly record struct TrafficRoad(double X0, double Z0, double X1, double Z1, double Width);

/// <summary>A stretch vehicles follow: a lane between two junctions, or one way through a junction.</summary>
public sealed class Piece(double[] xs, double[] zs)
{
    private readonly double[] along = Lengths(xs, zs);
    public double Length => along[^1];
    public (double X, double Z) Start => (xs[0], zs[0]);
    public (double X, double Z) End => (xs[^1], zs[^1]);
    /// <summary>Front vehicle first.</summary>
    public List<Vehicle> Vehicles { get; } = [];
    // Lanes only.
    public List<Piece> Turns { get; } = [];
    public bool EastWest { get; init; }
    public double NodeX { get; init; }
    public double NodeZ { get; init; }
    public double? BusStop { get; init; }
    // Ways through a junction only.
    public Piece? From { get; init; }
    public Piece? To { get; init; }
    public bool Straight { get; init; }
    /// <summary>0 straight on, 1 left, 2 right.</summary>
    public int Turn { get; init; }
    public List<Piece> Conflicts { get; } = [];
    /// <summary>All ways through the same junction, this one included.</summary>
    public IReadOnlyList<Piece> Junction { get; internal set; } = [];
    /// <summary>Vehicles that may be, or partly still are, in the junction on this way.</summary>
    public List<Vehicle> Occupants { get; } = [];

    public (double X, double Z) At(double s)
    {
        var k = 1; while (k < along.Length - 1 && along[k] < s) k++;
        var t = (s - along[k - 1]) / (along[k] - along[k - 1]);   // outside the ends the line simply continues
        return (xs[k - 1] + (xs[k] - xs[k - 1]) * t, zs[k - 1] + (zs[k] - zs[k - 1]) * t);
    }
    private static double[] Lengths(double[] xs, double[] zs) { var l = new double[xs.Length]; for (var i = 1; i < l.Length; i++) l[i] = l[i - 1] + Math.Sqrt(Math.Pow(xs[i] - xs[i - 1], 2) + Math.Pow(zs[i] - zs[i - 1], 2)); return l; }
}

/// <summary>Lanes and junctions for traffic that keeps right, derived from the city's roads.</summary>
public static class TrafficNetwork
{
    private const double LeaveEastWest = 14, StopEastWest = 15.5, LeaveNorthSouth = 16.5, StopNorthSouth = 17.5, BusStopFromRoadStart = 278;

    /// <summary>Distance from the middle of the road up to which a standing car is in the way of traffic; 0 on lanes that have none.</summary>
    public static double KeepClear(TrafficRoad road) => road.Width < 10 ? 0 : (road.Width > 20 ? 9 : road.X0 == road.X1 ? 3.9 : 3.4) + 1.85;

    public static List<Piece> Build(IReadOnlyList<TrafficRoad> roads)
    {
        var columns = roads.Where(r => r.X0 == r.X1).OrderBy(r => r.X0).ToArray(); var across = roads.Where(r => r.Z0 == r.Z1).ToArray(); var rows = across.Select(r => r.Z0).Distinct().Order().ToArray();
        var lanes = new List<Piece>();
        foreach (var z in rows) for (var c = 0; c + 1 < columns.Length; c++)
        {
            double a = columns[c].X0, b = columns[c + 1].X0, middle = (a + b) / 2; var road = across.First(r => r.Z0 == z && r.X0 < middle && r.X1 > middle);
            foreach (var side in road.Width > 20 ? new[] { 3d, 9 } : [3.4])
            {
                double? stop = side == 3 ? null : road.X0 + BusStopFromRoadStart;
                lanes.Add(new([a + LeaveEastWest, b - StopEastWest], [z + side, z + side]) { EastWest = true, NodeX = b, NodeZ = z, BusStop = stop - (a + LeaveEastWest) });
                lanes.Add(new([b - LeaveEastWest, a + StopEastWest], [z - side, z - side]) { EastWest = true, NodeX = a, NodeZ = z, BusStop = b - LeaveEastWest - stop });
            }
        }
        foreach (var column in columns) for (var r = 0; r + 1 < rows.Length; r++)
        {
            double x = column.X0, a = rows[r], b = rows[r + 1]; const double side = 3.9;
            lanes.Add(new([x - side, x - side], [a + LeaveNorthSouth, b - StopNorthSouth]) { NodeX = x, NodeZ = b });
            lanes.Add(new([x + side, x + side], [b - LeaveNorthSouth, a + StopNorthSouth]) { NodeX = x, NodeZ = a });
        }
        foreach (var node in lanes.GroupBy(l => (l.NodeX, l.NodeZ)).ToArray())
        {
            var leaving = lanes.Where(l => Math.Abs(l.Start.X - node.Key.NodeX) < 20 && Math.Abs(l.Start.Z - node.Key.NodeZ) < 20).ToArray();
            foreach (var from in node) foreach (var to in leaving) if (Way(from, to, true) is { } way) from.Turns.Add(way);
            // At the city's edge the usual turn may not exist; then a lane may use, or be reached by, the other one.
            foreach (var from in node) foreach (var to in leaving) if ((from.Turns.Count == 0 || !node.Any(l => l.Turns.Any(t => t.To == to))) && Way(from, to, false) is { } way) from.Turns.Add(way);
            var ways = node.SelectMany(l => l.Turns).ToArray(); foreach (var w in ways) w.Junction = ways;
            foreach (var p in ways) foreach (var q in ways) if (p != q && (p.From == q.From || Near(p, q))) p.Conflicts.Add(q);
        }
        return lanes;
    }

    private static Piece? Way(Piece from, Piece to, bool strict)
    {
        var (dx, dz) = Direction(from); var (ex, ez) = Direction(to); var (p, q) = (from.End, to.Start);
        double dot = dx * ex + dz * ez, cross = dx * ez - dz * ex;   // positive: to the right
        if (dot < -0.5) return null;
        if (dot > 0.5)
        {
            // Two lanes stay two lanes; where the road narrows both go into the one lane.
            var shift = Math.Abs((q.X - p.X) * dz - (q.Z - p.Z) * dx); var lanesAfter = OuterLane(to) || InnerLane(to);
            return shift > (lanesAfter && (OuterLane(from) || InnerLane(from)) ? 1 : 6.5) ? null : Curve(from, to, (p.X + dx * 9, p.Z + dz * 9), (q.X - dx * 9, q.Z - dz * 9), true);
        }
        // Right turns leave from and arrive in the outer lane, left turns use the inner one.
        if (strict && (cross > 0 ? InnerLane(from) || InnerLane(to) : OuterLane(from) || OuterLane(to))) return null;
        var corner = dx != 0 ? (X: q.X, Z: p.Z) : (X: p.X, Z: q.Z);
        return Curve(from, to, (p.X + (corner.X - p.X) * 0.62, p.Z + (corner.Z - p.Z) * 0.62), (q.X + (corner.X - q.X) * 0.62, q.Z + (corner.Z - q.Z) * 0.62), false, cross > 0 ? 2 : 1);
    }
    private static (double, double) Direction(Piece l) => (Math.Sign(l.End.X - l.Start.X), Math.Sign(l.End.Z - l.Start.Z));
    private static double Side(Piece l) => l.EastWest ? Math.Abs(l.Start.Z - l.NodeZ) : 0;
    private static bool InnerLane(Piece l) => Math.Abs(Side(l) - 3) < 0.01;
    private static bool OuterLane(Piece l) => Math.Abs(Side(l) - 9) < 0.01;
    private static Piece Curve(Piece from, Piece to, (double X, double Z) c1, (double X, double Z) c2, bool straight, int turn = 0)
    {
        const int n = 20; double[] xs = new double[n + 1], zs = new double[n + 1]; var (p, q) = (from.End, to.Start);
        for (var i = 0; i <= n; i++) { double t = i / (double)n, u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t; (xs[i], zs[i]) = (a * p.X + b * c1.X + c * c2.X + d * q.X, a * p.Z + b * c1.Z + c * c2.Z + d * q.Z); }
        return new(xs, zs) { From = from, To = to, Straight = straight, Turn = turn };
    }
    private static bool Near(Piece p, Piece q)
    {
        for (double a = 0; a <= p.Length; a++) for (double b = 0; b <= q.Length; b++) { var (u, v) = (p.At(a), q.At(b)); if (Math.Pow(u.X - v.X, 2) + Math.Pow(u.Z - v.Z, 2) < 2.9 * 2.9) return true; }
        return false;
    }
}
