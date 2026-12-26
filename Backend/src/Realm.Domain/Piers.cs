namespace Realm.Domain;

/// <summary>Planks over the water that people can walk on, and the stall beside them that sells tackle and buys fish.</summary>
/// <param name="Kind">The water it stands in: pond, lake, river, stream or sea.</param>
/// <param name="Decks">Pieces of the deck; the last one is a moored boat when Boat is set.</param>
/// <param name="Stall">Where the stall stands on the ground, and Yaw the way its counter faces.</param>
public sealed record Pier(string Name, string Kind, IReadOnlyList<Patch> Decks, bool Boat, double X, double Z, double Yaw)
{
    /// <summary>What nobody can walk through: the stall itself.</summary>
    public Patch Stall { get { var turned = Math.Abs(Math.Sin(Yaw)) > 0.7; var (w, d) = turned ? (0.8, 1.5) : (1.5, 0.8); return new(X - w, Z - d, X + w, Z + d); } }
    /// <summary>What is left of a wall of water after the decks were cut out of it.</summary>
    public static IEnumerable<Patch> Carve(Patch wall, IEnumerable<Patch> decks)
    {
        IEnumerable<Patch> left = [wall]; foreach (var d in decks) left = left.SelectMany(w => Cut(w, d)).ToArray(); return left;
    }
    private static IEnumerable<Patch> Cut(Patch w, Patch d)
    {
        if (d.X1 <= w.X0 || d.X0 >= w.X1 || d.Z1 <= w.Z0 || d.Z0 >= w.Z1) { yield return w; yield break; }
        // The pieces beside the deck keep the whole depth of the wall, so there is no seam at its corners.
        if (d.X0 > w.X0) yield return w with { X1 = d.X0 }; if (d.X1 < w.X1) yield return w with { X0 = d.X1 };
        double a = Math.Max(w.X0, d.X0), b = Math.Min(w.X1, d.X1); if (d.Z0 > w.Z0) yield return new(a, w.Z0, b, d.Z0); if (d.Z1 < w.Z1) yield return new(a, d.Z1, b, w.Z1);
    }
}
