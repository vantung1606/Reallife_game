using Realm.Api.Realtime;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.IntegrationTests;

/// <summary>The bar: what is sold only there, its dance floor, and its people.</summary>
public sealed partial class WorkTests
{
    [Fact]
    public async Task The_bar_sells_its_own_drinks_and_nobody_else_does()
    {
        var bar = Map.Lots.Single(l => l.Kind == "bar"); var room = InteriorPlan.For(bar); Assert.Equal("bar", room.Style); Assert.Equal("bartender", InteriorPlan.JobAt(bar)); 
        // Everything can be reached from the door, with somebody dancing at every place of the regulars.
        var (ix, iz) = room.Inside; foreach (var s in room.Stations) Assert.NotNull(Walk.Path(room, ix, iz, s.X, s.Z, 0.9));
        foreach (var (role, x, z, _) in room.Medics) { var (rx, rz) = room.Resolve(x, z); Assert.True(Math.Abs(rx - x) + Math.Abs(rz - z) < 1e-6, $"{role} at {x} {z}"); }
        var (me, p, c) = await ArriveAsync(bar); using (me) { await me.EnterAsync(bar); var before = await CashAsync(c); (await p.Http.SendAsync(Basket(c, "bien_xanh", 1, 1000, Guid.NewGuid().ToString()))).EnsureSuccessStatusCode(); Assert.Equal(before - 1000, await CashAsync(c)); await p.Http.SendAsync(Basket(c, "ca_phe", 1, 700, Guid.NewGuid().ToString())).FailsAsync(409, "not_here"); }
        var (other, q, d) = await ArriveAsync(Map.Lots.First(l => l.Kind == "cafe")); using (other) { await other.EnterAsync(Map.Lots.First(l => l.Kind == "cafe")); await q.Http.SendAsync(Basket(d, "bien_xanh", 1, 1000, Guid.NewGuid().ToString())).FailsAsync(409, "not_here"); }
    }

    [Fact]
    public void The_regulars_come_when_the_party_begins()
    {
        Assert.True(Nightlife.On(18 * 60) && Nightlife.On(23 * 60) && Nightlife.On(0) && !Nightlife.On(4 * 60) && !Nightlife.On(12 * 60));
        var party = new Party(Map); var n = 0; party.Open(Get<Activities>().Room, (name, body, _) => new Actor(--n, name, new Look(body, default, []), true)); party.Tick(12 * 60); Assert.Empty(party.People); party.Tick(20 * 60); Assert.Equal(6, party.People.Count()); var space = Map.IndexOf(Map.Lots.Single(l => l.Kind == "bar").ParcelId) + 1; Assert.All(party.People, a => Assert.Equal(space, a.Space));
    }
}
