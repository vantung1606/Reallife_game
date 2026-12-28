using Realm.Domain;

namespace Realm.UnitTests;

public class DoorwayTests
{
    private static readonly Doorway door = new(10, 20, 1), back = new(10, 20, -1);

    /// <summary>The same table as in WebClient/tests/doorway.test.ts.</summary>
    [Theory, InlineData(10, 20.2, 10, 20.4, 10, 20.2), InlineData(10.7, 20.2, 10.6, 20.4, 10.585, 20.2), InlineData(10.55, 19.8, 10.36, 19.8, 10.36, 19.8), InlineData(9.2, 19.5, 9.4, 19.6, 9.34, 19.5)]
    public void Steps_in_the_opening_stay_between_its_sides(double x, double z, double fromX, double fromZ, double wantX, double wantZ)
    {
        var at = door.Through(x, z, fromX, fromZ)!.Value; Assert.Equal(wantX, at.X, 6); Assert.Equal(wantZ, at.Z, 6);
        var turned = back.Through(x, 40 - z, fromX, 40 - fromZ)!.Value; Assert.Equal(wantX, turned.X, 6); Assert.Equal(40 - wantZ, turned.Z, 6);
    }

    [Theory, InlineData(12, 20.2, 12, 20.4), InlineData(10, 20.36, 10, 20.5), InlineData(10, 19.39, 10, 19.5), InlineData(11.2, 20.1, 11.2, 20.36)]
    public void Elsewhere_the_walls_decide(double x, double z, double fromX, double fromZ) => Assert.Null(door.Through(x, z, fromX, fromZ));
}
