namespace Realm.Api.Homes;

/// <summary>A piece of furniture placed in a house, in metres from its middle; +z points to the street.</summary>
public sealed record PlacedItem(string Kind, double X, double Z, int Turn);

/// <summary>The first house: living room with a kitchen corner in front, bedroom and bathroom behind.</summary>
public static class StarterHome
{
    public const double Width = 8.4, Depth = 7.4, Height = 2.8, WallThickness = 0.12;
    /// <summary>Everything a newcomer owns on the first day.</summary>
    public static readonly IReadOnlyList<PlacedItem> Furniture =
    [
        new("singlebed", -3.6, -2.6, 0), new("wardrobe", -0.35, -3.38, 0),
        new("basin", 1.35, -3.42, 0), new("toilet", 2.35, -3.3, 0), new("shower", 3.7, -3.2, 0),
        new("fridge", 3.8, 0.35, 3), new("kitchen", 3.84, 2.15, 3), new("table", 2, 2.35, 0), new("chair", 2, 1.55, 0), new("chair", 1.2, 2.35, 1),
        new("chair", -3.7, 1.8, 1), new("floorlamp", -3.8, 3.3, 0), new("plant", -3.8, 0.25, 0), new("rug", -2.4, 1.8, 0)
    ];
    /// <summary>Inner walls as x0, z0, x1, z1.</summary>
    public static readonly IReadOnlyList<(double X0, double Z0, double X1, double Z1)> Walls = [(-4.2, -0.26, -1.35, -0.14), (-0.35, -0.26, 1.65, -0.14), (2.65, -0.26, 4.2, -0.14), (0.64, -3.7, 0.76, -0.26)];
    /// <summary>Openings between the rooms, spanned by a lintel.</summary>
    public static readonly IReadOnlyList<(double X0, double Z0, double X1, double Z1)> Doorways = [(-1.35, -0.26, -0.35, -0.14), (1.65, -0.26, 2.65, -0.14)];
}
