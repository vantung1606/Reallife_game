namespace Realm.Domain;

/// <summary>
/// The open front door of a player's house, through which one simply walks. X is the middle of the door, Line the z of the front wall, Front which way it looks.
/// The same rules as WebClient/src/world/doorway.ts: a predicted step must end where the server puts it.
/// </summary>
public readonly record struct Doorway(double X, double Line, int Front)
{
    /// <summary>How far a body in the opening may be from its middle, and where the opening begins and ends for a body.</summary>
    private const double Half = 0.36, Outer = 0.35, Inner = -0.6, Slip = 0.15;
    /// <summary>The wall between the street and the room, in metres.</summary>
    public const double Wall = 0.3;

    /// <summary>Metres before the front wall; below zero is inside.</summary>
    public double Out(double z) => (z - Line) * Front;
    /// <summary>The opening widens like a funnel at both ends, so that nobody gets stuck on the frame.</summary>
    private static double Allowed(double u) => Half + 1.5 * Math.Max(0, Math.Max(u - 0.05, -0.3 - u));
    private bool Holds(double x, double z) => Out(z) is > Inner and < Outer && Math.Abs(x - X) <= Allowed(Out(z)) + 0.01;

    /// <summary>A step that ends in the opening, or null when it ends elsewhere and the walls of the street or of the room decide.</summary>
    public (double X, double Z)? Through(double x, double z, double fromX, double fromZ)
    {
        var u = Out(z); if (u is <= Inner or >= Outer) return null; var allowed = Allowed(u);
        return Math.Abs(x - X) <= allowed + Slip || Holds(fromX, fromZ) ? (Math.Clamp(x, X - allowed, X + allowed), z) : null;
    }
}
