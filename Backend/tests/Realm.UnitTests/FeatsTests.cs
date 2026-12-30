using Realm.Domain;

namespace Realm.UnitTests;

public sealed class FeatsTests
{
    private static readonly HashSet<string> None = [];

    [Fact]
    public void Every_achievement_is_well_formed()
    {
        Assert.Equal(Feats.All.Length, Feats.All.Select(f => f.Code).Distinct().Count()); Assert.Equal(Feats.All.Length, Feats.All.Select(f => f.Name).Distinct().Count());
        Assert.All(Feats.All, f => { Assert.Matches("^[a-z0-9_]{2,40}$", f.Code); Assert.True(f.Goal > 0 && f.Xp > 0); });
        var titles = Feats.All.Where(f => f.Title is not null).Select(f => f.Title).ToArray(); Assert.Equal(titles.Length, titles.Distinct().Count());
        Assert.Contains(Feats.All, f => f.Fact == "missions" && f.Goal == Tutorial.Missions.Length);
    }

    [Fact]
    public void An_achievement_is_reached_at_its_goal_and_only_once()
    {
        Assert.Empty(Feats.Reached(new Dictionary<string, long>(), None));
        Assert.Equal(["first_shift"], Feats.Reached(new Dictionary<string, long> { ["shifts"] = 9 }, None).Select(f => f.Code));
        Assert.Equal(["shifts_10"], Feats.Reached(new Dictionary<string, long> { ["shifts"] = 10 }, new HashSet<string> { "first_shift" }).Select(f => f.Code));
    }

    [Fact]
    public void Levels_follow_from_experience()
    {
        Assert.Equal(1, LifeLevel.Level(0)); Assert.Equal(1, LifeLevel.Level(39)); Assert.Equal(2, LifeLevel.Level(40)); Assert.Equal(3, LifeLevel.Level(120)); Assert.Equal(LifeLevel.Max, LifeLevel.Level(int.MaxValue));
        for (var l = 1; l < LifeLevel.Max; l++) { Assert.Equal(l, LifeLevel.Level(LifeLevel.Start(l))); Assert.Equal(l, LifeLevel.Level(LifeLevel.Start(l + 1) - 1)); }
        Assert.Equal(20 + 2 * LifeLevel.XpPerMission + 12, LifeLevel.Xp(["first_shift", "gone_from_the_game"], 2, 12.9m));
    }

    [Fact]
    public void Minigame_and_life_feats_trigger_correctly()
    {
        string[] expected = ["first_race", "races_10", "first_football", "first_badminton", "first_billiards", "billiards_10", "first_pet", "first_harvest"];
        var reached = Feats.Reached(new Dictionary<string, long> { ["races"] = 10, ["football"] = 1, ["badminton"] = 1, ["pool"] = 10, ["pets"] = 1, ["harvests"] = 1 }, None).Select(f => f.Code).ToHashSet();
        Assert.All(expected, code => Assert.Contains(code, reached));
    }
}
