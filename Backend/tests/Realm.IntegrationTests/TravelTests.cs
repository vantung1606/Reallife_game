using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using Realm.Api.Travel;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.IntegrationTests;

/// <summary>The quick way home, and taxis.</summary>
public sealed partial class WorldTests
{
    private static async Task<HttpResponseMessage> RideAsync(Player p, Guid c, string place, long fare, string? key = null)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, $"/api/v1/characters/{c}/travel/taxi") { Content = JsonContent.Create(new { place, expectedFare = fare }) }; request.Headers.Add("Idempotency-Key", key ?? Guid.NewGuid().ToString()); return await p.Http.SendAsync(request);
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
        var map = realm.App.Services.GetRequiredService<WorldMap>(); var from = map.TaxiStands[0]; var to = map.TaxiStands[^1]; var there = $"stand-{map.TaxiStands.Count - 1}";
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); await PutAsync(c, from.X - 2.5, from.Z); var me = await ConnectAsync(await TicketAsync(p, c)); var hello = await UntilAsync(me, Is("hello"));
        var fare = Taxi.Fare(Taxi.Distance(hello.GetProperty("x").GetDouble(), hello.GetProperty("z").GetDouble(), to.X - 2.5, to.Z), true); var cash = await CashAsync(c); var key = Guid.NewGuid().ToString();
        // The key at the stand opens the list of places.
        await SendAsync(me, new { t = "u" }); Assert.Equal("taxi", (await UntilAsync(me, Is("open"))).GetProperty("panel").GetString());
        await RideAsync(p, c, there, 200).FailsAsync(409, "price_changed"); await RideAsync(p, c, "stand-0", 9999).FailsAsync(409, "too_near"); await RideAsync(p, c, there, 9999, "short").FailsAsync(400, "invalid_request"); Assert.Equal(cash, await CashAsync(c));
        for (var k = 0; k < 2; k++) await RideAsync(p, c, there, fare, key).DataAsync();
        Assert.Equal(cash - fare, await CashAsync(c)); var at = await UntilAsync(me, Is("room")); Assert.Equal(to.X - 2.5, at.GetProperty("x").GetDouble(), 1); Assert.Equal(to.Z, at.GetProperty("z").GetDouble(), 1);
    }

    /// <summary>Test B: whatever kind of place it is, one gets out before its front, on free ground, looks at the entrance and can walk there.</summary>
    [Fact]
    public void Every_place_has_a_stop_before_its_entrance()
    {
        var map = realm.App.Services.GetRequiredService<WorldMap>(); var all = realm.App.Services.GetRequiredService<PlaceRegistry>(); var kinds = new HashSet<string>();
        for (var i = 0; i < map.Lots.Count; i++)
        {
            var lot = map.Lots[i]; var place = all.Of(i); Assert.True(place is not null, $"{lot.Number} {lot.Street}: nowhere to stop"); kinds.Add(lot.Kind);
            foreach (var stop in place.Spare.Prepend(place.Drop))
            {
                Assert.True(SafePosition.Stand(map, stop), $"{lot.Number} {lot.Street}: {stop} is not free ground"); Assert.True(SafePosition.Walk(map, stop, new(place.Entrance.X, stop.Z), place.Entrance), $"{lot.Number} {lot.Street}: no way from {stop} to the entrance");
                if (map.Stands(i) && lot.Building is { } b) Assert.True(b.Facing > 0 ? stop.Z > b.Footprint.Z1 : stop.Z < b.Footprint.Z0, $"{lot.Number} {lot.Street}: {stop} is behind the front");
            }
            // The way in leads over nobody else's land, also to a field behind a row of houses.
            for (var z = Math.Min(place.Drop.Z, place.Entrance.Z); z < Math.Max(place.Drop.Z, place.Entrance.Z); z += 0.5) Assert.DoesNotContain(map.Lots, l => l != lot && l.Kind != "park" && place.Entrance.X > l.Bounds.X0 && place.Entrance.X < l.Bounds.X1 && z > l.Bounds.Z0 && z < l.Bounds.Z1);
            // The stop belongs to this address and to no other, and never lies in the middle of the plot.
            var d = place.Drop; Assert.InRange(d.X, lot.Bounds.X0 - 1, lot.Bounds.X1 + 1); var yaw = place.YawFrom(d); double dx = place.Center.X - d.X, dz = place.Center.Z - d.Z; Assert.True(Math.Sin(yaw) * dx + Math.Cos(yaw) * dz > 0, $"{lot.Number} {lot.Street}: looks away");
            Assert.DoesNotContain(map.Lots, l => d.X > l.Bounds.X0 && d.X < l.Bounds.X1 && d.Z > l.Bounds.Z0 && d.Z < l.Bounds.Z1);
        }
        Assert.Superset(new HashSet<string> { "home", "park", "mall", "hospital", "school", "cafe", "shop", "bank" }, kinds);
        foreach (var id in (string[])["sports", "racing", "pier-0", "stand-0", "farm", "farm-market", .. Realm.Domain.Farming.FarmGround.Estates.Select(e => $"farm-{e.Number}")]) { var place = all.Find(id); Assert.True(place is not null, id); Assert.True(SafePosition.Stand(map, place.Drop), id); }
        Assert.Null(all.Find("nowhere")); Assert.Null(all.Find(Guid.NewGuid().ToString())); Assert.NotEmpty(all.Find("sports")!.Others);
    }

    [Fact]
    public void A_place_is_found_again_when_the_plot_changes_and_not_otherwise()
    {
        var map = realm.App.Services.GetRequiredService<WorldMap>(); var all = new PlaceRegistry(map); var i = map.Lots.ToList().FindIndex(l => l.Building is { Style: "house" } && map.Stands(map.IndexOf(l.ParcelId))); var lot = map.Lots[i]; var before = all.Of(i); var version = all.All().Version;
        Assert.Same(before, all.Of(i)); Assert.Equal(version, all.All().Version);
        try { map.Replace(i, lot with { Building = null }); Assert.Equal("path", all.Of(i)!.Entry); Assert.NotEqual(version, all.All().Version); map.Replace(i, lot with { Building = null, Site = new("house", lot.Building!, 0, 1) }); Assert.Equal("fence", all.Of(i)!.Entry); Assert.True(SafePosition.Stand(map, all.Of(i)!.Drop)); }
        finally { map.Replace(i, lot); }
    }

    [Fact]
    public async Task Pressing_many_times_pays_for_one_ride_and_no_coordinates_are_taken()
    {
        var map = realm.App.Services.GetRequiredService<WorldMap>(); var far = $"stand-{map.TaxiStands.Count - 1}"; var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); await PutAsync(c, map.TaxiStands[0].X - 2.5, map.TaxiStands[0].Z); var me = await ConnectAsync(await TicketAsync(p, c)); await UntilAsync(me, Is("hello")); var cash = await CashAsync(c);
        await p.Http.PostAsJsonAsync($"/api/v1/characters/{c}/travel/taxi", new { x = 60, z = 103, expectedFare = 9999 }).FailsAsync(400, "invalid_request"); await RideAsync(p, c, "nowhere", 9999).FailsAsync(400, "invalid_request");
        var answers = await Task.WhenAll(Enumerable.Range(0, 6).Select(_ => RideAsync(p, c, far, 9999))); var paid = answers.Where(a => a.IsSuccessStatusCode).ToArray(); Assert.Single(paid); var fare = (await paid[0].Content.ReadFromJsonAsync<JsonElement>()).GetProperty("data").GetProperty("fare").GetInt64(); Assert.Equal(cash - fare, await CashAsync(c));
    }

    [Fact]
    public async Task A_taxi_stops_before_the_door_and_the_player_looks_at_it()
    {
        var map = realm.App.Services.GetRequiredService<WorldMap>(); var all = realm.App.Services.GetRequiredService<PlaceRegistry>(); var at = map.Lots.First(l => l.Kind == "hospital"); var place = all.Find(at.ParcelId.ToString())!;
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); await PutAsync(c, map.TaxiStands[^1].X - 2.5, map.TaxiStands[^1].Z); var me = await ConnectAsync(await TicketAsync(p, c)); await UntilAsync(me, Is("hello"));
        await RideAsync(p, c, place.Id, 9999).DataAsync(); var room = await UntilAsync(me, Is("room")); Assert.Equal(place.Drop.X, room.GetProperty("x").GetDouble(), 1); Assert.Equal(place.Drop.Z, room.GetProperty("z").GetDouble(), 1); Assert.Equal(place.Facing, room.GetProperty("yaw").GetDouble(), 1);
        // Another of the stops, when something stands on the first; a number that is none of them means the first.
        await Task.Delay(TimeSpan.FromSeconds(TravelService.RideRest + 0.2)); var bank = all.Find(map.Lots.First(l => l.Kind == "school").ParcelId.ToString())!; await p.Http.SendAsync(Aside(c, bank.Id, 1)).DataAsync(); room = await UntilAsync(me, Is("room")); Assert.Equal(bank.Spare[0].X, room.GetProperty("x").GetDouble(), 1);
        await Task.Delay(TimeSpan.FromSeconds(TravelService.RideRest + 0.2)); await p.Http.SendAsync(Aside(c, place.Id, 999)).DataAsync(); room = await UntilAsync(me, Is("room")); Assert.Equal(place.Drop.X, room.GetProperty("x").GetDouble(), 1);
        static HttpRequestMessage Aside(Guid c, string place, int stop) { var q = new HttpRequestMessage(HttpMethod.Post, $"/api/v1/characters/{c}/travel/taxi") { Content = JsonContent.Create(new { place, expectedFare = 9999, stop }) }; q.Headers.Add("Idempotency-Key", Guid.NewGuid().ToString()); return q; }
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
