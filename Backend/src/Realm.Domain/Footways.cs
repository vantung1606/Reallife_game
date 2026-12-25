namespace Realm.Domain;

/// <summary>A road that has to be crossed on the way to a point: the junction whose lights count, or none on a lane.</summary>
public sealed record Crossing(double NodeX, double NodeZ, bool OverEastWest, double Width);
/// <summary>A point of a way on foot. Over is the road crossed on the last stretch before it.</summary>
public sealed record Footstep(double X, double Z, Crossing? Over = null);
/// <summary>A door or gate, and the place on the pavement in front of it.</summary>
public sealed record Doorstep(double X, double Z, int Column, double Row, int Side);

/// <summary>A lane that joins the streets at Z0 and Z1.</summary>
public readonly record struct Passage(double X, double Z0, double Z1);

/// <summary>Pavements and zebra crossings of the city as a graph, derived from the same roads as the traffic.</summary>
public sealed class Footways
{
    // The zebra crossings painted by streets.ts: 3.75 m from the edge of the avenue, and 14.5 m from the middle of the street.
    private const double Zebra = 3.75, AvenueZebra = 14.5, Main = 10, FromKerb = 3, FromLaneKerb = 2, LaneWalk = 4.7;
    private sealed record Edge(int To, double Length, Crossing? Over);
    private readonly record struct Section(double Row, double Half, bool Main);
    private readonly TrafficRoad[] columns;
    private readonly Section[][] sections;   // by column gap, north to south
    private readonly List<(double X, double Z)> nodes = [];
    private readonly List<List<Edge>> edges = [];
    private readonly Dictionary<(int Column, double Row, int Side, int End), int> corners = [];
    /// <summary>All places where one can leave a pavement: both corners and the lanes in between.</summary>
    private readonly Dictionary<(int Column, double Row, int Side), List<int>> exits = [];

    /// <param name="lanes">Lanes from one street to the next, opened after the city was founded.</param>
    public Footways(IReadOnlyList<TrafficRoad> roads, IReadOnlyList<Passage>? lanes = null)
    {
        columns = roads.Where(r => r.X0 == r.X1).OrderBy(r => r.X0).ToArray(); var across = roads.Where(r => r.Z0 == r.Z1).ToArray();
        sections = Enumerable.Range(0, columns.Length - 1).Select(c => { var middle = (columns[c].X0 + columns[c + 1].X0) / 2; return across.Where(r => r.X0 < middle && r.X1 > middle).OrderBy(r => r.Z0).Select(r => new Section(r.Z0, r.Width / 2, r.Width >= Main)).ToArray(); }).ToArray();
        var turns = new Dictionary<(int Column, double Row, int Side, int End), int>();   // where the pavement along the avenue begins
        for (var c = 0; c < sections.Length; c++) foreach (var s in sections[c]) foreach (var side in new[] { -1, 1 })
        {
            foreach (var end in new[] { 0, 1 })
            {
                var (road, out_) = (columns[c + end], end == 0 ? 1 : -1); var walk = road.X0 + out_ * (road.Width / 2 + FromKerb);
                var corner = corners[(c, s.Row, side, end)] = Add(s.Main ? road.X0 + out_ * (road.Width / 2 + Zebra) : walk, s.Row + side * Line(s));
                turns[(c, s.Row, side, end)] = s.Main ? Add(walk, s.Row + side * AvenueZebra) : corner; if (s.Main) Join(corner, turns[(c, s.Row, side, end)], null);
            }
            Join(corners[(c, s.Row, side, 0)], corners[(c, s.Row, side, 1)], null); exits[(c, s.Row, side)] = [corners[(c, s.Row, side, 0)], corners[(c, s.Row, side, 1)]];
        }
        foreach (var lane in lanes ?? [])
        {
            var c = 0; while (c + 2 < columns.Length && lane.X > columns[c + 1].X0) c++; int Mouth(double row, int side)
            {
                var n = Add(lane.X + LaneWalk, row + side * Line(sections[c].First(s => s.Row == row))); var here = exits[(c, row, side)]; foreach (var other in here) Join(n, other, null); here.Add(n); return n;
            }
            Join(Mouth(lane.Z0, 1), Mouth(lane.Z1, -1), null);
        }
        for (var c = 0; c < sections.Length; c++) for (var end = 0; end < 2; end++) for (var i = 0; i < sections[c].Length; i++)
        {
            var s = sections[c][i]; Join(corners[(c, s.Row, -1, end)], corners[(c, s.Row, 1, end)], new(columns[c + end].X0, s.Row, true, s.Main ? s.Half * 2 : 0));
            if (i + 1 < sections[c].Length) Join(turns[(c, s.Row, 1, end)], turns[(c, sections[c][i + 1].Row, -1, end)], null);
            // Over the avenue to the same street on its other side.
            if (end == 1 && s.Main && c + 1 < sections.Length && sections[c + 1].Any(o => o.Row == s.Row)) foreach (var side in new[] { -1, 1 }) Join(turns[(c, s.Row, side, 1)], turns[(c + 1, s.Row, side, 0)], new(columns[c + 1].X0, s.Row, false, columns[c + 1].Width));
        }
    }
    private static double Line(Section s) => s.Half + (s.Main ? FromKerb : FromLaneKerb);
    private int Add(double x, double z) { nodes.Add((x, z)); edges.Add([]); return nodes.Count - 1; }
    private void Join(int a, int b, Crossing? over)
    {
        var length = Math.Abs(nodes[a].X - nodes[b].X) + Math.Abs(nodes[a].Z - nodes[b].Z); if (over is { Width: > 0 }) length += 12;   // waiting for the light
        edges[a].Add(new(b, length, over is { Width: > 0 } ? over : null)); edges[b].Add(new(a, length, over is { Width: > 0 } ? over : null));
    }

    /// <summary>The pavement in front of a door. toward: +1 when the street lies towards higher z, -1 towards lower z.</summary>
    public Doorstep At(double x, double z, int toward)
    {
        var c = 0; while (c + 2 < columns.Length && x > columns[c + 1].X0) c++;
        var s = toward > 0 ? sections[c].Where(r => r.Row > z).DefaultIfEmpty(sections[c][^1]).First() : sections[c].Where(r => r.Row < z).DefaultIfEmpty(sections[c][0]).Last();
        return new(x, z, c, s.Row, z > s.Row ? 1 : -1);
    }
    /// <summary>The point of the pavement straight in front of a door.</summary>
    public (double X, double Z) Before(Doorstep d) => (d.X, d.Row + d.Side * Line(sections[d.Column].First(s => s.Row == d.Row)));

    /// <summary>The shortest way on pavements and crossings, from one door to another.</summary>
    public List<Footstep> Route(Doorstep from, Doorstep to)
    {
        var way = new List<Footstep> { new(from.X, from.Z) }; var (a, b) = (Before(from), Before(to)); way.Add(new(a.X, a.Z));
        if ((from.Column, from.Row, from.Side) == (to.Column, to.Row, to.Side)) { way.Add(new(b.X, b.Z)); way.Add(new(to.X, to.Z)); return way; }
        var far = new double[nodes.Count]; Array.Fill(far, double.MaxValue); var back = new (int Node, Crossing? Over)[nodes.Count]; var queue = new PriorityQueue<int, double>();
        foreach (var n in exits[(from.Column, from.Row, from.Side)]) { far[n] = Math.Abs(nodes[n].X - a.X); back[n] = (-1, null); queue.Enqueue(n, far[n]); }
        while (queue.TryDequeue(out var n, out var d))
        {
            if (d > far[n]) continue;
            foreach (var e in edges[n]) if (d + e.Length < far[e.To]) { far[e.To] = d + e.Length; back[e.To] = (n, e.Over); queue.Enqueue(e.To, far[e.To]); }
        }
        var last = exits[(to.Column, to.Row, to.Side)].MinBy(n => far[n] == double.MaxValue ? far[n] : far[n] + Math.Abs(nodes[n].X - b.X));
        if (far[last] == double.MaxValue) throw new InvalidOperationException("No way on foot.");
        var turns = new List<Footstep>(); for (var n = last; n >= 0; n = back[n].Node) turns.Add(new(nodes[n].X, nodes[n].Z, back[n].Over)); turns.Reverse(); way.AddRange(turns);
        way.Add(new(b.X, b.Z)); way.Add(new(to.X, to.Z)); return way;
    }

    /// <summary>The way of someone who keeps to the right. The first and the last point stay where they are.</summary>
    public static List<Footstep> KeepRight(IReadOnlyList<Footstep> way, double by)
    {
        var points = way.Where((p, i) => i == 0 || i == way.Count - 1 || Math.Abs(p.X - way[i - 1].X) + Math.Abs(p.Z - way[i - 1].Z) > 0.01).ToArray(); var shifted = new List<Footstep>(points);
        for (var i = 1; i + 1 < points.Length; i++)
        {
            var (ax, az) = Direction(points[i - 1], points[i]); var (bx, bz) = Direction(points[i], points[i + 1]); var dot = ax * bx + az * bz; if (ax == 0 && az == 0 || bx == 0 && bz == 0) continue;
            // Right of (dx, dz) is (-dz, dx), because z grows towards the south.
            shifted[i] = dot < -0.9 ? points[i] with { X = points[i].X - az * by, Z = points[i].Z + ax * by } : points[i] with { X = points[i].X + (-az - bz) * by / (1 + dot), Z = points[i].Z + (ax + bx) * by / (1 + dot) };
        }
        return shifted;
    }
    private static (double X, double Z) Direction(Footstep a, Footstep b) { double dx = b.X - a.X, dz = b.Z - a.Z, l = Math.Sqrt(dx * dx + dz * dz); return l < 1e-9 ? (0, 0) : (dx / l, dz / l); }
}
