using Realm.Domain;

namespace Realm.UnitTests;

public class TutorialTests
{
    private static void Finish(TutorialProgress p, int mission) { for (var guard = 0; p.CurrentMission?.Id == mission && guard < 50; guard++) p.Note(p.Current!.Fact, p.Current.Count, out _); }

    [Fact]
    public void Only_the_current_step_listens()
    {
        var p = new TutorialProgress();
        Assert.False(p.Note("paid", 1, out _)); Assert.Equal(0, p.Step);
        Assert.True(p.Note("ui:look", 1, out _)); Assert.False(p.Note("walk", 3, out _)); Assert.Equal(3, p.Amount); Assert.False(p.Note("walk", -100, out _)); Assert.False(p.Note("walk", double.NaN, out _));
        Assert.True(p.Note("walk", 5, out _)); Assert.Equal(0, p.Amount); Assert.Equal("run", p.Current!.Fact);
    }

    [Fact]
    public void Missions_follow_each_other_to_the_end()
    {
        var p = new TutorialProgress();
        foreach (var m in Tutorial.Missions) { Assert.Equal(m.Id, p.CurrentMission!.Id); Finish(p, m.Id); Assert.True(p.IsDone(m.Id)); }
        Assert.Equal("finished", p.Status); Assert.Null(p.Current); Assert.False(p.Note("walk", 1, out _));
    }

    [Fact]
    public void A_skipped_mission_stays_open_and_can_be_done_later()
    {
        var p = new TutorialProgress(); p.SkipMission(); Assert.Equal(2, p.Mission); Assert.False(p.IsDone(1)); p.SkipAll(); Assert.Equal("skipped", p.Status); p.SkipMission(); Assert.Equal("skipped", p.Status);
        Assert.False(p.Start(0)); Assert.False(p.Start(99)); Assert.True(p.Start(7)); Finish(p, 7); Assert.Equal("skipped", p.Status);   // the others are still open
        Assert.True(p.Start(1)); for (var id = 1; id <= 6; id++) Finish(p, id); Assert.Equal("finished", p.Status);
        Assert.True(p.Start(3)); Assert.Equal(3, p.Mission); Assert.True(p.IsDone(3)); Finish(p, 3); Assert.Equal("finished", p.Status);
    }

    [Fact]
    public void The_missions_are_well_formed()
    {
        Assert.Equal(Enumerable.Range(1, Tutorial.Missions.Length), Tutorial.Missions.Select(m => m.Id));
        string[] seen = ["walk", "run", "sit", "light", "rest", "talk", "task", "paid", "deposit", "meal", "wave", "furnish", "out", "shift", "in:home", "in:shop", "in:job", "in:food"];
        Assert.All(Tutorial.Missions.SelectMany(m => m.Steps), s => Assert.True(s.Count >= 1 && s.Text.Length > 0 && s.Hint.Length > 0 && (s.Fact.StartsWith("ui:") || seen.Contains(s.Fact)), s.Fact));
        Assert.InRange(Tutorial.Missions.Sum(m => m.Reward), 0, 60000 / 4);   // a welcome present (M7 covers the 35 RC starter plant), not a way to get rich
    }
}
