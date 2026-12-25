using Realm.Domain;

namespace Realm.Api.Homes;

/// <summary>The first house: living room with a kitchen corner in front, bedroom and bathroom behind.</summary>
public static class StarterHome
{
    public const double Width = 8.4, Depth = 7.4, Height = 2.8;
    /// <summary>Everything a newcomer owns on the first day.</summary>
    public static readonly IReadOnlyList<PlacedItem> Furniture =
    [
        new("singlebed", -3.6, -2.6, 0), new("wardrobe", -0.35, -3.38, 0),
        new("basin", 1.35, -3.42, 0), new("toilet", 2.35, -3.3, 0), new("shower", 3.7, -3.2, 0),
        new("fridge", 3.8, 0.35, 3), new("kitchen", 3.84, 2.15, 3), new("table", 2, 2.35, 0), new("chair", 2, 1.55, 0), new("chair", 1.2, 2.35, 1),
        new("chair", -3.7, 1.8, 1), new("floorlamp", -3.8, 3.3, 0), new("plant", -3.8, 0.25, 0), new("rug", -2.4, 1.8, 0)
    ];
}

/// <summary>How one house is divided, furnished and painted inside. Plans holds only the floors the owner changed.</summary>
public sealed record HomeDesign(int Level, IReadOnlyList<PlacedItem> Items, IReadOnlyDictionary<int, RoomPlan> Plans, int FloorStyle, int RoomColor)
{
    public static readonly HomeDesign Starter = new(1, StarterHome.Furniture, new Dictionary<int, RoomPlan>(), 0, 0);
    public RoomPlan Plan(int floor) => Plans.TryGetValue(floor, out var p) ? p : HomePlan.Default(Level, floor);
}
