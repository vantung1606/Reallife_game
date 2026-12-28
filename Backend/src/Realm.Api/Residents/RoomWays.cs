using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.Residents;

/// <summary>A place inside a building where a resident can be: behind the counter, on a chair, in front of a shelf.</summary>
public sealed record Perch(string Use, double X, double Z, double Yaw, string Motion, IReadOnlyList<Footstep> Way);

/// <summary>Finds the way between the door and the furniture, so that nobody walks through a table.</summary>
public static class RoomWays
{
    private const double Grid = 0.25, Body = 0.24;

    public static List<Perch> For(Interior room)
    {
        var list = new List<Perch>(); var walk = new Floor(room);
        if (room.Staff is { } s && walk.To(s.X, s.Z) is { } behind) list.Add(new("staff", s.X, s.Z, s.Yaw, "idle", behind));
        foreach (var i in room.Items)
        {
            if (i.Kind == "chair" && room.Style is "cafe" or "office" or "school" || room.Style == "bar" && i.Kind is "chair" or "stool") { if (walk.To(i.X, i.Z) is { } way) list.Add(new(room.Style is "cafe" or "bar" ? "eat" : "work", i.X, i.Z, i.Turn * Math.PI / 2, "sit", way)); }
            else if (i.Kind == "gondola")
            {
                // In front of a shelf, unless a worker is meant to stand there.
                double x = i.X, z = i.Z + 0.9 * room.Front; if (room.Stations.Any(t => Interior.Distance(t, x, z) < 0.6) || walk.To(x, z) is not { } way) continue;
                list.Add(new("shop", x, z, room.Front > 0 ? Math.PI : 0, "idle", way));
            }
        }
        return list;
    }

    /// <summary>From one free place in a room to another.</summary>
    public static List<Footstep>? Between(Interior room, double x, double z, double toX, double toZ) => new Floor(room, (x, z)).To(toX, toZ);
    /// <summary>Finds ways in one room again and again.</summary>
    public static Func<double, double, List<Footstep>?> Guide(Interior room) { var walk = new Floor(room); return (x, z) => walk.To(x, z); }

    private sealed class Floor
    {
        private readonly Interior room; private readonly int wide, deep; private readonly int[] back; private readonly double[] far;
        private readonly (double X, double Z) origin;
        public Floor(Interior room, (double X, double Z)? from = null)
        {
            origin = from ?? room.Inside;
            this.room = room; var b = room.Bounds; (wide, deep) = ((int)(b.Width / Grid) + 1, (int)(b.Depth / Grid) + 1); back = new int[wide * deep]; far = new double[wide * deep]; Array.Fill(far, double.MaxValue);
            var (sx, sz) = origin; var start = Cell(sx, sz); far[start] = 0; back[start] = -1; var queue = new PriorityQueue<int, double>(); queue.Enqueue(start, 0);
            while (queue.TryDequeue(out var n, out var d))
            {
                if (d > far[n]) continue; int x = n % wide, z = n / wide;
                for (var dx = -1; dx <= 1; dx++) for (var dz = -1; dz <= 1; dz++)
                {
                    int nx = x + dx, nz = z + dz; if (dx == 0 && dz == 0 || nx < 0 || nz < 0 || nx >= wide || nz >= deep) continue; var m = nz * wide + nx; var step = d + (dx != 0 && dz != 0 ? 1.415 : 1);
                    if (step >= far[m] || !Free(At(m)) || dx != 0 && dz != 0 && (!Free(At(z * wide + nx)) || !Free(At(nz * wide + x)))) continue; far[m] = step; back[m] = n; queue.Enqueue(m, step);
                }
            }
        }
        private int Cell(double x, double z) => Math.Clamp((int)Math.Round((z - room.Bounds.Z0) / Grid), 0, deep - 1) * wide + Math.Clamp((int)Math.Round((x - room.Bounds.X0) / Grid), 0, wide - 1);
        private (double X, double Z) At(int cell) => (room.Bounds.X0 + cell % wide * Grid, room.Bounds.Z0 + cell / wide * Grid);
        private bool Free((double X, double Z) p) { var (x, z) = room.Resolve(p.X, p.Z, Body); return Math.Abs(x - p.X) < 1e-9 && Math.Abs(z - p.Z) < 1e-9; }
        private bool Clear((double X, double Z) a, (double X, double Z) b) { var n = (int)(Math.Sqrt(Math.Pow(b.X - a.X, 2) + Math.Pow(b.Z - a.Z, 2)) / 0.1) + 1; for (var i = 0; i <= n; i++) if (!Free((a.X + (b.X - a.X) * i / n, a.Z + (b.Z - a.Z) * i / n))) return false; return true; }

        /// <summary>From just inside the door to the free place nearest to a spot, then the spot itself.</summary>
        public List<Footstep>? To(double x, double z)
        {
            var goal = -1; var best = 1.0; for (var i = 0; i < far.Length; i++) { if (far[i] == double.MaxValue) continue; var p = At(i); var d = Math.Sqrt(Math.Pow(p.X - x, 2) + Math.Pow(p.Z - z, 2)) + far[i] * 0.002; if (d < best) (goal, best) = (i, d); }
            if (goal < 0) return null; var path = new List<(double X, double Z)>(); for (var n = goal; n >= 0; n = back[n]) path.Add(At(n)); path.Reverse(); path[0] = origin;
            var way = new List<Footstep> { new(path[0].X, path[0].Z) }; var at = 0;   // pull the string tight
            while (at < path.Count - 1) { var to = path.Count - 1; while (to > at + 1 && !Clear(path[at], path[to])) to--; way.Add(new(path[to].X, path[to].Z)); at = to; }
            way.Add(new(x, z)); return way;
        }
    }
}
