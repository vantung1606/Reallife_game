using Realm.Domain;

namespace Realm.UnitTests;

public class TalkTests
{
    private static readonly string[] Kinds = ["shop", "mall", "cafe", "bar", "bank", "hospital", "school", "police", "fire_station", "city_hall", "court", "land_registry", "post_office", "bus_station", "lot"];

    [Fact]
    public void Everybody_can_be_asked_something_of_their_own()
    {
        Assert.Equal(TalkRoles.All.Length, TalkRoles.All.Select(r => r.Code).Distinct().Count()); Assert.Equal(TalkRoles.All.Length, TalkRoles.All.Select(r => r.Name).Distinct().Count());
        foreach (var r in TalkRoles.All)
        {
            Assert.True(r.Hello.Length >= 3, r.Code); Assert.True(r.Topics.Length >= 3, r.Code); Assert.All(r.Topics, t => Assert.True(TalkRoles.MayAsk(t), t));
            var next = TalkRoles.Next(r, TalkRoles.Hello).ToArray(); Assert.Equal(r.Topics[0], next[0]); Assert.Equal(TalkRoles.Bye, next[^1]); Assert.Equal(next.Length, next.Distinct().Count()); Assert.InRange(next.Length, 4, 9); Assert.DoesNotContain(r.Topics[0], TalkRoles.Next(r, r.Topics[0]));
        }
        // No two people begin with the same words, and no two kinds of people offer the same questions.
        var greetings = TalkRoles.All.SelectMany(r => r.Hello).ToArray(); Assert.Equal(greetings.Length, greetings.Distinct().Count()); Assert.Equal(TalkRoles.All.Length, TalkRoles.All.Select(r => string.Join(",", r.Topics)).Distinct().Count());
        // Every question is known by somebody.
        var known = TalkRoles.All.SelectMany(r => r.Topics).Concat(TalkRoles.Common).Append(TalkRoles.More).Append(TalkRoles.Bye).ToHashSet(); Assert.All(TalkRoles.Questions.Keys, q => Assert.Contains(q, known));
    }

    [Fact]
    public void The_place_and_the_errand_decide_the_role()
    {
        foreach (var kind in Kinds) Assert.NotNull(TalkRoles.Of(TalkRoles.AtCounter(kind, "tower"))); Assert.Equal("police", TalkRoles.AtCounter("police", "civic")); Assert.Equal("factory", TalkRoles.AtCounter("lot", "industrial"));
        Assert.Equal("patrol", TalkRoles.InTheStreet(true, true, "patrol")); Assert.Equal("farmer", TalkRoles.InTheStreet(true, true, "yard")); Assert.Equal("commuter", TalkRoles.InTheStreet(true, false, "work")); Assert.Equal("retired", TalkRoles.InTheStreet(false, false, "park"));
        foreach (var errand in new[] { "work", "eat", "shop", "park", "show", "yard", "home", "patrol" }) foreach (var works in new[] { true, false }) foreach (var village in new[] { true, false }) Assert.NotNull(TalkRoles.Of(TalkRoles.InTheStreet(works, village, errand)));
    }

    [Fact]
    public void Trouble_has_a_number_to_call_and_something_to_say()
    {
        Assert.Equal(["113", "114", "115"], Trouble.Services.Select(Trouble.Number)); Assert.All(Trouble.All, t => { Assert.Contains(t.Service, Trouble.Services); Assert.True(t.Cries.Length >= 2); Assert.NotEmpty(t.Solved); Assert.InRange(t.Severity, 1, 5); });
        Assert.All(Trouble.Services, s => Assert.Contains(Trouble.All, t => t.Service == s)); Assert.Equal("canh_sat-1", Uniforms.For("police", false, 1)![0]); Assert.Null(Uniforms.For("office", true, 1));
    }
}
