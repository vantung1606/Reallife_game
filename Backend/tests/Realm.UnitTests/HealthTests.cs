using Realm.Domain;

namespace Realm.UnitTests;

public class HealthTests
{
    [Fact]
    public void Neglect_makes_ill_slowly_and_never_ends_the_game()
    {
        var hungry = new Needs(10, 10, 80, 80); Assert.Equal(100 - 24, Health.After(100, hungry, 100, 1), 3); Assert.Equal(Health.Lowest, Health.After(100, hungry, 5, 50)); Assert.Equal(15, Health.After(15, hungry, 100, 1));
        Assert.Equal(56, Health.After(50, Needs.Fresh, 100, 1), 3); Assert.Equal(100, Health.After(99, Needs.Fresh, 100, 9)); Assert.Equal(50, Health.After(50, new(30, 80, 80, 80), 100, 1));
    }
    [Fact]
    public void The_doctor_names_what_is_wrong_and_helps()
    {
        Assert.Empty(Health.Look(90, Needs.Fresh, 90)); Assert.Equal(["stomach", "worn"], Health.Look(50, new(20, 80, 80, 80), 10).Select(f => f.Code)); Assert.Equal(["weak"], Health.Look(50, Needs.Fresh, 90).Select(f => f.Code));
        Assert.Equal(75, Health.Treated(30)); Assert.Equal(100, Health.Treated(80)); Assert.Equal(-10, Health.PayPercent(39)); Assert.Equal(0, Health.PayPercent(40)); Assert.Equal(("Khỏe mạnh", "Bình thường", "Hơi yếu", "Đang ốm"), (Health.State(80), Health.State(60), Health.State(40), Health.State(39)));
        for (var k = 0; k <= 10; k++) for (var v = 20; v <= 100; v += 20) { var (p, s, d) = Health.Measure(v, Needs.Fresh, 80, k / 10d); Assert.InRange(p, 60, 110); Assert.InRange(s, 90, 145); Assert.InRange(d, 55, 95); Assert.True(s > d + 25); }
    }
}
