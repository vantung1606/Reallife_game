using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.IntegrationTests;

/// <summary>The quick way home, and taxis.</summary>
public sealed partial class WorldTests
{
    private static async Task<HttpResponseMessage> RideAsync(Player p, Guid c, double x, double z, long fare, string? key = null)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, $"/api/v1/characters/{c}/travel/taxi") { Content = JsonContent.Create(new { x, z, expectedFare = fare }) }; request.Headers.Add("Idempotency-Key", key ?? Guid.NewGuid().ToString()); return await p.Http.SendAsync(request);
    }

    [Fact]
    public async Task Home_is_one_press_away_but_not_all_the_time()
    {
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); await PutAsync(c, 300, 97.6);
        await p.Http.PostAsJsonAsync($"/api/v1/characters/{c}/travel/home", new { }).FailsAsync(409, "not_playing");
        var me = await ConnectAsync(await TicketAsync(p, c)); await UntilAsync(me, Is("hello")); var cash = await CashAsync(c);
        await p.Http.PostAsJsonAsync($"/api/v1/characters/{c}/travel/home", new { }).DataAsync(); var at = await UntilAsync(me, Is("room")); Assert.Equal(JsonValueKind.Null, at.GetProperty("room").ValueKind);
        var gate = (await p.Http.GetAsync($"/api/v1/characters/{c}/home").DataAsync()).GetProperty("gate"); Assert.Equal(gate.GetProperty("x").GetDouble(), at.GetProperty("x").GetDouble(), 1); Assert.Equal(gate.GetProperty("z").GetDouble(), at.GetProperty("z").GetDouble(), 1); Assert.Equal(cash, await CashAsync(c));
        // The simulation stands there, too: the next snapshot says so.
        Assert.Equal(gate.GetProperty("x").GetDouble(), (await UntilAsync(me, Is("s"))).GetProperty("x").GetDouble(), 1);
        await p.Http.PostAsJsonAsync($"/api/v1/characters/{c}/travel/home", new { }).FailsAsync(409, "too_soon");
        var stranger = await realm.RegisterAsync(); await stranger.Http.PostAsJsonAsync($"/api/v1/characters/{c}/travel/home", new { }).FailsAsync(404, "not_found");
    }

    [Fact]
    public async Task A_taxi_is_paid_for_once_and_costs_what_the_server_says()
    {
        var map = realm.App.Services.GetRequiredService<WorldMap>(); var from = map.TaxiStands[0]; var to = map.TaxiStands[^1];
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); await PutAsync(c, from.X - 2.5, from.Z); var me = await ConnectAsync(await TicketAsync(p, c)); var hello = await UntilAsync(me, Is("hello"));
        var fare = Taxi.Fare(Taxi.Distance(hello.GetProperty("x").GetDouble(), hello.GetProperty("z").GetDouble(), to.X - 2.5, to.Z), true); var cash = await CashAsync(c); var key = Guid.NewGuid().ToString();
        // The key at the stand opens the list of places.
        await SendAsync(me, new { t = "u" }); Assert.Equal("taxi", (await UntilAsync(me, Is("open"))).GetProperty("panel").GetString());
        await RideAsync(p, c, to.X - 2.5, to.Z, 200).FailsAsync(409, "price_changed"); await RideAsync(p, c, from.X - 2, from.Z + 9, 9999).FailsAsync(409, "too_near"); await RideAsync(p, c, to.X, to.Z, 9999, "short").FailsAsync(400, "invalid_request"); Assert.Equal(cash, await CashAsync(c));
        for (var k = 0; k < 2; k++) await RideAsync(p, c, to.X - 2.5, to.Z, fare, key).DataAsync();
        Assert.Equal(cash - fare, await CashAsync(c)); var at = await UntilAsync(me, Is("room")); Assert.Equal(to.X - 2.5, at.GetProperty("x").GetDouble(), 1); Assert.Equal(to.Z, at.GetProperty("z").GetDouble(), 1);
    }

    [Fact]
    public void Taxis_wait_in_every_ward_beside_the_road_and_in_nobodys_way()
    {
        var map = realm.App.Services.GetRequiredService<WorldMap>(); Assert.Equal(map.Wards.Count, map.TaxiStands.Count);
        foreach (var s in map.TaxiStands) foreach (var car in WorldMap.Waiting(s))
        {
            Assert.DoesNotContain(map.Lots, l => l.Bounds.X0 < car.X1 && l.Bounds.X1 > car.X0 && l.Bounds.Z0 < car.Z1 && l.Bounds.Z1 > car.Z0);
            Assert.DoesNotContain(map.Roads, r => Math.Min(r.X0, r.X1) - (r.X0 == r.X1 ? r.Width / 2 : 0) < car.X1 && Math.Max(r.X0, r.X1) + (r.X0 == r.X1 ? r.Width / 2 : 0) > car.X0 && Math.Min(r.Z0, r.Z1) - (r.Z0 == r.Z1 ? r.Width / 2 : 0) < car.Z1 && Math.Max(r.Z0, r.Z1) + (r.Z0 == r.Z1 ? r.Width / 2 : 0) > car.Z0);
            var (x, z) = map.Resolve((car.X0 + car.X1) / 2, (car.Z0 + car.Z1) / 2); Assert.True(x < car.X0 || x > car.X1 || z < car.Z0 || z > car.Z1); Assert.Equal((s.X - 2.5, s.Z), map.Resolve(s.X - 2.5, s.Z));
        }
    }
}
