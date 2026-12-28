using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.Residents;

/// <summary>A place in a park to sit or stand. Mate is the place opposite, for two people who talk; -1 for a place of one's own. Turn: position on the path around a lake.</summary>
public sealed record ParkSpot(double X, double Z, double Yaw, bool Seat, int Mate, double Turn)
{
    /// <summary>In front of the stage, used only during a concert.</summary>
    public bool Show { get; init; }
    /// <summary>What somebody does here, instead of standing about.</summary>
    public string? Does { get; init; }
    /// <summary>In the large park: the way from the walk round the fountain to this place.</summary>
    public Footstep[] Via { get; init; } = [];
}

/// <summary>Benches and meeting places of one park, where props.ts draws them, and the paths between them.</summary>
public sealed class Park
{
    private const double Path = 3.4;
    private readonly ParkGround? ground; private readonly Lake? lake; private readonly (double X, double Z) gate, middle; private readonly double north;
    public IReadOnlyList<ParkSpot> Spots { get; }

    public Park(Lot lot, Doorstep entrance, IEnumerable<Lake> lakes, ParkGround? layout = null)
    {
        if (layout is not null && layout.Holds((lot.Bounds.X0 + lot.Bounds.X1) / 2, (lot.Bounds.Z0 + lot.Bounds.Z1) / 2)) { ground = layout; gate = (entrance.X, entrance.Z); north = 1; Spots = Places(layout); return; }
        var b = lot.Bounds; double cx = (b.X0 + b.X1) / 2, cz = (b.Z0 + b.Z1) / 2; lake = lakes.FirstOrDefault(l => l.X > b.X0 && l.X < b.X1 && l.Z > b.Z0 && l.Z < b.Z1); (gate, middle, north) = ((entrance.X, entrance.Z), (cx, cz), entrance.Z < cz ? 1 : -1);
        var list = new List<ParkSpot>();
        void Pair(double x, double z, double yaw, double turn) { double dx = Math.Sin(yaw) * 0.6, dz = Math.Cos(yaw) * 0.6; list.Add(new(x - dx, z - dz, yaw, false, list.Count + 1, turn)); list.Add(new(x + dx, z + dz, yaw + Math.PI, false, list.Count - 1, turn)); }
        if (lake is { } w)
        {
            for (var k = 1; k < 14; k += 2)
            {
                var q = k / 14d * 6.283; double x = w.X + Math.Sin(q) * (w.Rx + 5.6), z = w.Z + Math.Cos(q) * (w.Rz + 5.6), yaw = Math.Atan2(w.X - x, w.Z - z);
                foreach (var s in new[] { -0.42, 0.42 }) list.Add(new(x + Math.Cos(yaw) * s, z - Math.Sin(yaw) * s, yaw, true, -1, q));
            }
            for (var k = 0; k < 14; k++) { var q = (k + 0.4) / 14 * Math.PI * 2; var (x, z) = Ring(q); if (k % 2 == 0) Pair(x, z, q + Math.PI / 2, q); else list.Add(new(x, z, q + Math.PI, false, -1, q)); }
        }
        else
        {
            foreach (var k in new[] { 1, 3, 5 }) foreach (var s in new[] { -0.42, 0.42 }) list.Add(new(cx + (k - 2.5) * 5 + s, cz + 2.1, Math.PI, true, -1, 0));
            foreach (var (x, z, yaw) in new[] { (-6d, -3.5, 1.2), (5.5, -4, -0.6), (-9, 0, 0.2), (8.5, -0.5, 1.9), (0.5, 6, 1.5), (-5, 6.5, 0.4) }) Pair(cx + x, cz + z * north, yaw, 0);
            foreach (var (x, z) in new[] { (-2.5, -7d), (1.2, 8), (11, -2.5) }) list.Add(new(cx + x, cz + z * north, x, false, -1, 0));
            var ground = new Area(b.X0, b.Z0, b.X1, b.Z1); var stage = FestivalGround.Stage(ground, north); if (b.X1 - b.X0 >= 30 && b.Z1 - b.Z0 >= 36) foreach (var (x, z) in FestivalGround.Audience(ground, north)) list.Add(new(x, z, Math.Atan2(stage.X - x, stage.Z - z), false, -1, 0) { Show = true });
        }
        Spots = list;
    }
    private const double Round = 5.8;
    /// <summary>Benches round the fountain, meeting places between them, the exercise ground, and the path in front of the stage.</summary>
    private static List<ParkSpot> Places(ParkGround g)
    {
        var list = new List<ParkSpot>(); (double X, double Z) At(double a, double r) => (g.X + Math.Sin(a) * r, g.Z + Math.Cos(a) * r); Footstep P(double u, double v) => new(g.X + u, g.Z + v);
        foreach (var b in g.Benches.Take(8)) { var a = b.Yaw - Math.PI; foreach (var s in new[] { -0.42, 0.42 }) { double x = b.X + Math.Cos(b.Yaw) * s, z = b.Z - Math.Sin(b.Yaw) * s; list.Add(new(x, z, b.Yaw, true, -1, a) { Via = [new(x + Math.Sin(b.Yaw) * 0.8, z + Math.Cos(b.Yaw) * 0.8)] }); } }
        for (var k = 0; k < 6; k++) { var a = 0.2 + k * Math.PI / 3; var (x, z) = At(a, 7.6); double yaw = a + 1.2, dx = Math.Sin(yaw) * 0.6, dz = Math.Cos(yaw) * 0.6; list.Add(new(x - dx, z - dz, yaw, false, list.Count + 1, a)); list.Add(new(x + dx, z + dz, yaw + Math.PI, false, list.Count - 1, a)); }
        for (var k = 0; k < 5; k++) { var a = 0.75 + k * 1.25; var (x, z) = At(a, 4.4); list.Add(new(x, z, a + Math.PI, false, -1, a)); }
        // Along the path to the west, then down between the machines.
        const double west = -Math.PI / 2; Footstep[] lane = [P(-12, 0), P(-26.2, 0.4), P(-26.2, 10.8)];
        foreach (var s in g.Stations.Where(s => s.Action == "move" && s.Item is 0 or 1 or 2 or 3)) { var u = s.X - g.X; var v = s.Z - g.Z; list.Add(new(s.X, s.Z, s.Yaw, false, -1, west) { Does = ParkGround.Exercises[s.Item].Motion, Via = v > 12 ? [.. lane, P(-26.2, v + 1.7), P(u, v + 1.7)] : [.. lane, P(u, 10.8)] }); }
        var area = new Area(g.Bounds.X0, g.Bounds.Z0, g.Bounds.X1, g.Bounds.Z1); var stage = FestivalGround.Stage(area, 1); foreach (var (x, z) in FestivalGround.Audience(area, 1)) list.Add(new(x, z, Math.Atan2(stage.X - x, stage.Z - z), false, -1, 0) { Show = true, Via = [P(0, 12), P(0, 27)] });
        return list;
    }
    private (double X, double Z) Ring(double q) => (lake!.X + Math.Sin(q) * (lake.Rx + Path), lake.Z + Math.Cos(q) * (lake.Rz + Path));

    /// <summary>From the gate, or from another place in the park, to a place in it.</summary>
    public List<Footstep> Way(int? from, int to)
    {
        if (ground is not null) return Across(ground, from, to);
        var s = Spots[to]; var way = new List<Footstep>(); void Add(double x, double z) => way.Add(new(x, z)); var start = from is { } f ? Spots[f] : null; if (start is null) Add(gate.X, gate.Z); else Add(start.X, start.Z);
        if (lake is null) { if (start is null) Add(middle.X, middle.Z - north * 9); else if (Math.Abs(start.Z - s.Z) > 3) Add((start.X + s.X) / 2, middle.Z - north * 1); if (s.Show != (start?.Show ?? false)) Add(middle.X, middle.Z + north * 4.6); if (s.Seat) Add(s.X, s.Z + Math.Cos(s.Yaw) * 0.7); Add(s.X, s.Z); return way; }
        // Around the water, the shorter way.
        var a = start?.Turn ?? Math.Atan2((gate.X - lake.X) / (lake.Rx + Path), (gate.Z - lake.Z) / (lake.Rz + Path)); var turn = Math.IEEERemainder(s.Turn - a, Math.PI * 2); var steps = Math.Max(1, (int)Math.Ceiling(Math.Abs(turn) / 0.12)); for (var i = 0; i <= steps; i++) { var (x, z) = Ring(a + turn * i / steps); Add(x, z); }
        if (s.Seat) Add(s.X + Math.Sin(s.Yaw) * 0.7, s.Z + Math.Cos(s.Yaw) * 0.7); Add(s.X, s.Z); return way;
    }
    /// <summary>In the large park: back to the walk round the fountain, the shorter way round it, and out to the goal.</summary>
    private List<Footstep> Across(ParkGround g, int? from, int to)
    {
        var goal = Spots[to]; var steps = new List<Footstep>(); double a; if (from is { } old) { var o = Spots[old]; steps.Add(new(o.X, o.Z)); steps.AddRange(o.Via.Reverse()); a = o.Turn; } else { steps.AddRange([new(gate.X, gate.Z), new(gate.X, g.Z - 30), new(g.X + 5, g.Z - 10.4)]); a = Math.PI - 0.46; }
        var turn = Math.IEEERemainder(goal.Turn - a, Math.PI * 2); var n = Math.Max(1, (int)Math.Ceiling(Math.Abs(turn) / 0.25)); for (var i = 0; i <= n; i++) { var q = a + turn * i / n; steps.Add(new(g.X + Math.Sin(q) * Round, g.Z + Math.Cos(q) * Round)); } steps.AddRange(goal.Via); steps.Add(new(goal.X, goal.Z)); return steps;
    }
}
