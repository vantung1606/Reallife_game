using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.City;

/// <summary>A new lane from one street to the next, through two plots that lie back to back. Z0 and Z1 are the middles of both streets.</summary>
public sealed record LanePlan(Lot North, Lot South, double X, double Z0, double Z1, Ground NorthPart, Ground SouthPart)
{
    public double Length => Z1 - Z0;
    public long Cost => (long)Math.Round(Length) * Lanes.CostPerMetre;
}

/// <summary>Where the city can open a lane. It is shared by cars and people on foot, and shortens the way around a long block.</summary>
public static class Lanes
{
    /// <summary>Width with pavements; the least distance to another way in the same direction; cents per metre.</summary>
    public const double Width = 12, Apart = 60; public const long CostPerMetre = 500;
    private const double Side = 1;

    /// <summary>The lane through this plot, or why there cannot be one.</summary>
    public static (LanePlan? Plan, string? Problem) Find(WorldMap map, Lot lot)
    {
        var (facing, _) = map.Street(lot); Road Street(Lot l) => map.Roads.First(r => r.Name == l.Street); var b = lot.Bounds;
        // The plot behind it: it touches the next street and nothing lies between them.
        var behind = map.Lots.Where(l => l != lot && Overlap(l.Bounds, b) > 0 && (facing > 0 ? l.Bounds.Z1 <= b.Z0 + 0.1 : l.Bounds.Z0 >= b.Z1 - 0.1)).OrderBy(l => facing > 0 ? -l.Bounds.Z1 : l.Bounds.Z0).ToArray();
        var near = behind.Where(l => facing > 0 ? l.Bounds.Z1 > behind[0].Bounds.Z0 : l.Bounds.Z0 < behind[0].Bounds.Z1).OrderByDescending(l => Overlap(l.Bounds, b)).ToArray(); if (near.Length == 0) return (null, "Phía sau lô này không có lô nào để nối sang phố bên kia.");
        var other = near[0]; if (map.Street(other).Facing == facing) return (null, "Lô phía sau không quay ra phố bên kia.");
        double x0 = Math.Max(b.X0, other.Bounds.X0), x1 = Math.Min(b.X1, other.Bounds.X1); if (x1 - x0 < Width + 2 * Side) return (null, "Hai lô không đủ thẳng hàng để mở đường rộng 12 m.");
        var x = Math.Round((x0 + x1) / 2, 1); var (north, south) = facing > 0 ? (other, lot) : (lot, other); double z0 = Street(north).Z0, z1 = Street(south).Z0;
        if (map.Roads.Where(r => r.X0 == r.X1).Select(r => r.X0).Concat(map.Passages().Where(p => p.Z0 < z1 && p.Z1 > z0).Select(p => p.X)).Any(o => Math.Abs(o - x) < Apart)) return (null, $"Quá gần một con đường khác. Đường mới phải cách ít nhất {Apart:0} m.");
        if (map.Lots.Any(l => l != north && l != south && l.Bounds.X1 > x - Width / 2 && l.Bounds.X0 < x + Width / 2 && l.Bounds.Z1 > z0 && l.Bounds.Z0 < z1)) return (null, "Có lô đất khác nằm giữa hai phố.");
        var middle = Math.Round((north.Bounds.Z1 + south.Bounds.Z0) / 2, 1); return (new(north, south, x, z0, z1, new(x - Width / 2, north.Bounds.Z0, x + Width / 2, middle), new(x - Width / 2, middle, x + Width / 2, south.Bounds.Z1)), null);
    }
    private static double Overlap(Rect a, Rect b) => Math.Min(a.X1, b.X1) - Math.Max(a.X0, b.X0);
}
