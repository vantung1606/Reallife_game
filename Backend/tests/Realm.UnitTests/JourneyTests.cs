using Realm.Domain;

namespace Realm.UnitTests;

public class JourneyTests
{
    [Fact]
    public void A_day_begins_at_midnight_in_viet_nam_and_every_task_takes_its_turn()
    {
        var late = new DateTimeOffset(2026, 12, 26, 16, 59, 59, TimeSpan.Zero); var next = late.AddSeconds(1);
        Assert.Equal("2026-12-26", Journey.Day(late).Key); Assert.Equal("2026-12-27", Journey.Day(next).Key); Assert.Equal(next, Journey.Day(next).From); Assert.Equal(Journey.Day(late).To, Journey.Day(next).From);
        var seen = new HashSet<string>(); for (var d = 0; d < 7; d++) { var tasks = Journey.Today(late.AddDays(d)); Assert.Equal(3, tasks.Select(t => t.Code).Distinct().Count()); Assert.Contains(tasks, t => t.Code == "shift"); seen.UnionWith(tasks.Select(t => t.Code)); }
        Assert.Equal(Journey.Tasks.Length, seen.Count);
    }

    [Fact]
    public void The_path_grows_from_the_first_day_to_planning_the_city()
    {
        Assert.Equal(10, Journey.Path.Length); Assert.Equal(10, Journey.Path.Select(c => c.Code).Distinct().Count()); Assert.Equal(Journey.Architect, Journey.Path[^1].Code); Assert.Equal(Journey.Path.Length, Feats.All.Single(f => f.Code == "architect").Goal);
        for (var i = 1; i < Journey.Path.Length; i++) Assert.True(Journey.Path[i].Reward > Journey.Path[i - 1].Reward);
        // What is asked for again later is always more than before.
        foreach (var same in Journey.Path.SelectMany(c => c.Goals).GroupBy(g => g.Fact)) Assert.Equal(same.Select(g => g.Need).Order(), same.Select(g => g.Need)); Assert.All(Journey.Path.SelectMany(c => c.Goals), g => Assert.True(g.Need > 0));
    }

    [Fact]
    public void Chapters_are_finished_one_after_the_other()
    {
        Assert.Equal(0, Journey.Now(new HashSet<string>())); Assert.Equal(1, Journey.Now(new HashSet<string> { "arrive", "house" })); Assert.Equal(10, Journey.Now(Journey.Path.Select(c => c.Code).ToHashSet()));
        var first = Journey.Path[0]; var figures = first.Goals.ToDictionary(g => g.Fact, g => g.Need); Assert.True(Journey.Reached(first, figures)); figures["shifts"]--; Assert.False(Journey.Reached(first, figures));
    }
}
