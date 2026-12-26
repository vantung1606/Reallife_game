using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.Residents;

/// <summary>A place in a park to sit or stand. Mate is the place opposite, for two people who talk; -1 for a place of one's own. Turn: position on the path around a lake.</summary>
public sealed record ParkSpot(double X, double Z, double Yaw, bool Seat, int Mate, double Turn)
{
    /// <summary>In front of the stage, used only during a concert.</summary>
    public bool Show { get; init; }
}

/// <summary>Benches and meeting places of one park, where props.ts draws them, and the paths between them.</summary>
public sealed class Park
{
    private const double Path = 3.4;
    private readonly Lake? lake; private readonly (double X, double Z) gate, middle; private readonly double north;
    public IReadOnlyList<ParkSpot> Spots { get; }

    public Park(Lot lot, Doorstep entrance, IEnumerable<Lake> lakes)
    {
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
    private (double X, double Z) Ring(double q) => (lake!.X + Math.Sin(q) * (lake.Rx + Path), lake.Z + Math.Cos(q) * (lake.Rz + Path));

    /// <summary>From the gate, or from another place in the park, to a place in it.</summary>
    public List<Footstep> Way(int? from, int to)
    {
        var s = Spots[to]; var way = new List<Footstep>(); void Add(double x, double z) => way.Add(new(x, z)); var start = from is { } f ? Spots[f] : null; if (start is null) Add(gate.X, gate.Z); else Add(start.X, start.Z);
        if (lake is null) { if (start is null) Add(middle.X, middle.Z - north * 9); else if (Math.Abs(start.Z - s.Z) > 3) Add((start.X + s.X) / 2, middle.Z - north * 1); if (s.Show != (start?.Show ?? false)) Add(middle.X, middle.Z + north * 4.6); if (s.Seat) Add(s.X, s.Z + Math.Cos(s.Yaw) * 0.7); Add(s.X, s.Z); return way; }
        // Around the water, the shorter way.
        var a = start?.Turn ?? Math.Atan2((gate.X - lake.X) / (lake.Rx + Path), (gate.Z - lake.Z) / (lake.Rz + Path)); var turn = Math.IEEERemainder(s.Turn - a, Math.PI * 2); var steps = Math.Max(1, (int)Math.Ceiling(Math.Abs(turn) / 0.12)); for (var i = 0; i <= steps; i++) { var (x, z) = Ring(a + turn * i / steps); Add(x, z); }
        if (s.Seat) Add(s.X + Math.Sin(s.Yaw) * 0.7, s.Z + Math.Cos(s.Yaw) * 0.7); Add(s.X, s.Z); return way;
    }
}
