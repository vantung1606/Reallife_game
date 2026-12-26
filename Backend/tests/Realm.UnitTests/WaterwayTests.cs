using Realm.Domain;

namespace Realm.UnitTests;

public class WaterwayTests
{
    private static readonly double[] Crossings = [-20, 580, 1180, 1780, 2380];
    private static readonly Waterway River = Waterway.Between("Sông", true, -40, 2400, 1040, 28, 10, Crossings, 24);

    [Fact]
    public void The_river_is_straight_under_every_bridge_and_bends_in_between()
    {
        Assert.All(Crossings, c => { for (var d = -20.0; d <= 20; d += 5) Assert.Equal(1040, River.Middle(c + d), 6); });
        var bends = Enumerable.Range(0, 2400).Select(x => River.Middle(x)).ToArray(); Assert.InRange(bends.Max(), 1048, 1050); Assert.InRange(bends.Min(), 1030, 1032);
        Assert.Equal(1040, River.Middle(-9999)); Assert.Equal(1040, River.Middle(9999));
        for (var x = -40; x < 2400; x++) Assert.InRange(Math.Abs(River.Middle(x + 1) - River.Middle(x)), 0, 0.2);   // no steps in the bank
    }

    [Fact]
    public void The_strips_leave_out_the_bridges_and_nothing_else()
    {
        var gaps = Crossings.Select(c => (c - 12.5, c + 12.5)).ToArray(); var strips = River.Strips(-40, 2400, gaps, 0.5).ToArray();
        for (var x = -39.9; x < 2400; x += 0.37)
        {
            var bridged = gaps.Any(g => x > g.Item1 && x < g.Item2); var over = strips.Where(s => x > s.X0 && x < s.X1).ToArray(); if (gaps.Any(g => Math.Abs(x - g.Item1) < 0.01 || Math.Abs(x - g.Item2) < 0.01)) continue;
            if (bridged) Assert.Empty(over); else { Assert.NotEmpty(over); Assert.All(over, s => { Assert.InRange(s.Z0, River.Middle(x) - 30, River.Middle(x) - 27.7); Assert.InRange(s.Z1, River.Middle(x) + 27.7, River.Middle(x) + 30); }); }
        }
    }

    [Fact]
    public void Containers_stay_in_their_yard_and_never_overlap()
    {
        var yard = new Patch(100, 200, 250, 306); var stacks = Yards.Fill(yard, 12345).ToArray(); Assert.InRange(stacks.Length, 40, 200); Assert.Equal(stacks, Yards.Fill(yard, 12345).ToArray());
        Assert.All(stacks, s => { Assert.InRange(s.Layers, 1, 3); Assert.True(s.Ground.X0 > yard.X0 && s.Ground.X1 < yard.X1 && s.Ground.Z0 > yard.Z0 && s.Ground.Z1 < yard.Z1); });
        for (var i = 0; i < stacks.Length; i++) for (var j = 0; j < i; j++) { var (a, b) = (stacks[i].Ground, stacks[j].Ground); Assert.False(a.X0 < b.X1 - 1e-9 && a.X1 > b.X0 + 1e-9 && a.Z0 < b.Z1 - 1e-9 && a.Z1 > b.Z0 + 1e-9); }
    }
}
