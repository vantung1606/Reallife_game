using Realm.Domain;

namespace Realm.UnitTests;

public sealed class FishingTests
{
    private static readonly FishKind Carp = new() { Code = "carp", Waters = ["pond", "lake"], Rarity = 1, MinCm = 20, MaxCm = 70, Build = 14, Force = 0.8, Price = 400, FromHour = 5, ToHour = 19, Seasons = ["spring", "summer"], Baits = ["giun"], Xp = 4 };
    private static readonly FishKind Moon = Carp with { Code = "moon", Waters = ["sea"], Rarity = 5, MinCm = 60, MaxCm = 160, Force = 2.2, FromHour = 20, ToHour = 4, Baits = ["tep"] };
    private static readonly Rod Bamboo = new("can_truc", 1, 1, 9, 1), Ocean = new("can_bien", 2, 1.5, 16, 1.6);
    private static Waters At(string kind, double hour = 10, string season = "spring") => new(kind, hour, season, false);

    [Fact]
    public void Fish_that_feed_at_night_feed_across_midnight()
    {
        Assert.True(Moon.Feeds(23) && Moon.Feeds(2) && Moon.Feeds(20)); Assert.False(Moon.Feeds(4) || Moon.Feeds(12)); Assert.True(Carp.Feeds(5) && !Carp.Feeds(19));
    }

    [Theory]
    [InlineData("2026-02-01", "spring")] [InlineData("2026-04-30", "spring")] [InlineData("2026-05-01", "summer")] [InlineData("2026-08-15", "autumn")] [InlineData("2026-12-27", "winter")] [InlineData("2027-01-31", "winter")]
    public void The_year_has_four_seasons(string day, string season) => Assert.Equal(season, Fishing.Season(DateTimeOffset.Parse(day + "T12:00:00+07:00")));

    [Fact]
    public void Only_fish_of_the_water_bite_and_bait_hours_and_season_matter()
    {
        Assert.Null(Fishing.Draw(new(1), [Moon], At("pond"), "tep", 1)); Assert.Equal(0, Fishing.Weight(Moon, At("lake"), "tep", 9));
        var best = Fishing.Weight(Carp, At("pond"), "giun", 1); Assert.True(best > Fishing.Weight(Carp, At("pond"), "bot", 1)); Assert.True(best > Fishing.Weight(Carp, At("pond", 22), "giun", 1)); Assert.True(best > Fishing.Weight(Carp, At("pond", 10, "winter"), "giun", 1));
        Assert.True(Fishing.Weight(Carp, At("pond", 22, "winter"), "bot", 1) > 0);   // seldom, never impossible
        Assert.Equal(best, Fishing.Weight(Carp, At("pond"), "giun", 5)); Assert.True(Fishing.Weight(Moon, At("sea"), "tep", 5) > Fishing.Weight(Moon, At("sea"), "tep", 1));   // luck is for rare fish
    }

    [Fact]
    public void Rare_fish_stay_rare_and_most_fish_are_small()
    {
        var random = new Random(7); var both = new[] { Carp with { Waters = ["sea"] }, Moon }; var drawn = Enumerable.Range(0, 20_000).Select(_ => Fishing.Draw(random, both, At("sea", 22), "tep", 1)!).ToArray();
        Assert.InRange(drawn.Count(b => b.Kind.Code == "moon") / 20_000.0, 0.01, 0.5); Assert.All(drawn, b => Assert.InRange(b.Cm, b.Kind.MinCm, b.Kind.MaxCm)); Assert.True(drawn.Count(b => Fishing.Size(b.Kind, b.Cm) < 0.5) > drawn.Length * 0.65);
        Assert.Contains(drawn, b => Fishing.Size(b.Kind, b.Cm) > 0.97);
    }

    [Fact]
    public void Weight_and_price_grow_with_length()
    {
        Assert.Equal(20, Fishing.Length(Carp, 0)); Assert.Equal(70, Fishing.Length(Carp, 1), 9); Assert.Equal(14_000, Fishing.Grams(Carp, 100)); Assert.True(Fishing.Grams(Carp with { Build = 0.01 }, 1) >= 1);
        Assert.Equal(240, Fishing.Price(Carp, 20)); Assert.Equal(880, Fishing.Price(Carp, 70)); Assert.True(Fishing.Strain(Carp, 70, Bamboo) > Fishing.Strain(Carp, 20, Bamboo)); Assert.True(Fishing.Strain(Moon, 160, Ocean) < Fishing.Strain(Moon, 160, Bamboo));
    }

    [Fact]
    public void Levels_come_with_experience()
    {
        Assert.Equal(1, Fishing.Level(0)); Assert.Equal(1, Fishing.Level(39.9)); Assert.Equal(2, Fishing.Level(40)); Assert.Equal(Fishing.MaxLevel, Fishing.Level(1e9)); Assert.Equal(1, Fishing.Level(-5));
    }

    /// <summary>Plays one fight to its end. reel: what the player does with what is on the screen.</summary>
    private static (string End, double Seconds) Play(int seed, double strain, Func<Fight, bool> reel, double speed = 1)
    {
        const double dt = 0.05, late = 0.25; var f = new Fight(7, strain, speed, new(seed)); var hands = new Queue<bool>(Enumerable.Repeat(false, (int)(late / dt)));
        for (var t = 0.0; t < 180; t += dt) { hands.Enqueue(reel(f)); f.Reeling = hands.Dequeue(); if (f.Step(dt) is { } end) return (end, t); }
        return ("endless", 180);
    }
    private static double Won(double strain, Func<Fight, bool> reel, double speed = 1) => Enumerable.Range(0, 200).Count(s => Play(s, strain, reel, speed).End == "landed") / 200.0;
    // Reels while the line is easy, with the quarter of a second a hand needs.
    private static bool Careful(Fight f) => f.Tension < 0.62;

    [Fact]
    public void A_careful_player_lands_fish_the_rod_can_hold()
    {
        Assert.InRange(Won(0.4, Careful), 0.97, 1); Assert.InRange(Won(0.9, Careful), 0.9, 1); Assert.True(Won(0.9, Careful) >= Won(2.6, Careful));
        var times = Enumerable.Range(0, 60).Select(s => Play(s, 0.8, Careful)).Where(p => p.End == "landed").Select(p => p.Seconds).ToArray(); Assert.InRange(times.Average(), 4, 22);
    }

    [Fact]
    public void Pulling_without_thinking_breaks_the_line_and_doing_nothing_loses_the_fish()
    {
        Assert.InRange(Won(0.9, _ => true), 0, 0.2); Assert.All(Enumerable.Range(0, 40), s => Assert.Contains(Play(s, 0.8, _ => false).End, new[] { "slipped", "ran" })); Assert.True(Play(3, 1.2, _ => true).End is "snapped");
    }

    [Fact]
    public void Decks_are_cut_out_of_the_water()
    {
        var left = Pier.Carve(new(0, 0, 10, 10), [new(4, -2, 6, 5)]).ToArray(); bool Wet(double x, double z) => left.Any(p => x > p.X0 && x < p.X1 && z > p.Z0 && z < p.Z1);
        Assert.False(Wet(5, 1) || Wet(5, 4.9)); Assert.True(Wet(3, 1) && Wet(7, 1) && Wet(5, 6)); Assert.Equal(100 - 10, left.Sum(p => (p.X1 - p.X0) * (p.Z1 - p.Z0)), 9);
        Assert.Equal([new Patch(0, 0, 1, 1)], Pier.Carve(new(0, 0, 1, 1), [new(1, 0, 2, 1)])); Assert.Empty(Pier.Carve(new(0, 0, 1, 1), [new(-1, -1, 2, 2)]));
    }

    [Fact]
    public void A_stall_takes_the_room_its_direction_needs()
    {
        var south = new Pier("a", "lake", [], false, 10, 10, Math.PI); Assert.Equal(3, south.Stall.X1 - south.Stall.X0, 9); var west = south with { Yaw = -Math.PI / 2 }; Assert.Equal(3, west.Stall.Z1 - west.Stall.Z0, 9);
    }
}
