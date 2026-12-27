using Realm.Domain;
using Xunit;

namespace Realm.UnitTests;

public class BicycleTests
{
    private static (double, double) Free(double x, double z, double _) => (x, z);

    [Fact]
    public void Stationary_bicycle_stays_put()
    {
        var b = new Bicycle(1, 0, 10, 20, 0.5);
        for (var i = 0; i < 40; i++) b.Step(0, 0, false, Free);
        Assert.Equal(10, b.X, 6);
        Assert.Equal(20, b.Z, 6);
        Assert.Equal(0, b.Speed, 6);
        Assert.Equal(0, b.WheelAngle, 6);
        Assert.Equal(0, b.CrankAngle, 6);
    }

    [Fact]
    public void Pedaling_accelerates_and_caps_at_top_speed()
    {
        var b = new Bicycle(1, 0, 0, 0, 0);
        for (var i = 0; i < 200; i++) b.Step(0, 1, false, Free);
        Assert.True(b.Speed > 7.2 && b.Speed <= Bicycle.Top + 0.01);
        Assert.True(b.Z > 50);
        Assert.True(b.WheelAngle > 150);
        Assert.True(b.CrankAngle > 60);
    }

    [Fact]
    public void Coasting_spins_wheel_while_crank_freewheels()
    {
        var b = new Bicycle(1, 0, 0, 0, 0);
        for (var i = 0; i < 40; i++) b.Step(0, 1, false, Free);
        var w0 = b.WheelAngle;
        var c0 = b.CrankAngle;
        var v0 = b.Speed;
        for (var i = 0; i < 20; i++) b.Step(0, 0, false, Free);
        Assert.True(b.WheelAngle > w0 + 1);
        Assert.Equal(c0, b.CrankAngle, 6);
        Assert.True(b.Speed < v0);
    }

    [Fact]
    public void Braking_stops_and_engages_brake_flag()
    {
        var b = new Bicycle(1, 0, 0, 0, 0);
        for (var i = 0; i < 40; i++) b.Step(0, 1, false, Free);
        b.Step(0, -1, false, Free);
        Assert.True(b.Braking);
        for (var i = 0; i < 40; i++) b.Step(0, 0, true, Free);
        Assert.Equal(0, b.Speed, 6);
    }

    [Fact]
    public void Turning_steers_yaw_and_leans_into_corner()
    {
        var right = new Bicycle(1, 0, 0, 0, 0);
        var left = new Bicycle(2, 0, 0, 0, 0);
        for (var i = 0; i < 30; i++) { right.Step(1, 1, false, Free); left.Step(-1, 1, false, Free); }
        Assert.True(right.Yaw < -0.3);
        Assert.True(left.Yaw > 0.3);
        Assert.True(right.Steer > 0.1);
        Assert.True(left.Steer < -0.1);
        Assert.True(right.Lean * left.Lean < 0);
    }

    [Fact]
    public void Collision_stops_bicycle_at_wall()
    {
        var b = new Bicycle(1, 0, 0, 0, 0);
        for (var i = 0; i < 120; i++) b.Step(0, 1, false, (x, z, r) => (x, Math.Min(z, 5 - r)));
        Assert.True(b.Z <= 5);
        Assert.Equal(0, b.Speed, 3);
    }
}

