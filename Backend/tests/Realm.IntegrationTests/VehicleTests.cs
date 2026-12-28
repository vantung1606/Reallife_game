using System.Net.Http.Json;
using System.Net.WebSockets;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using Realm.Api.Vehicles;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.IntegrationTests;

/// <summary>Buying a car, driving it, and other people around it.</summary>
public sealed partial class WorldTests
{
    private static async Task<HttpResponseMessage> CarAsync(Player p, Guid c, string action, object body, string? key = null)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, $"/api/v1/characters/{c}/vehicle/{action}") { Content = JsonContent.Create(body) }; request.Headers.Add("Idempotency-Key", key ?? Guid.NewGuid().ToString()); return await p.Http.SendAsync(request);
    }
    private static Task<long> CashAsync(Guid c) => RealmFixture.ScalarAsync<long>("SELECT a.balance FROM wallets w JOIN ledger_accounts a ON a.id = w.ledger_account_id WHERE w.character_id = $1", c);
    private static Task PutAsync(Guid c, double x, double z) => RealmFixture.ExecuteAsync(RealmFixture.OwnerConnection + ";Search Path=realm,public", FormattableString.Invariant($"UPDATE characters SET last_x = {x}, last_z = {z} WHERE id = '{c}'"));

    [Fact]
    public void Every_house_has_room_for_every_car_beside_it()
    {
        var map = realm.App.Services.GetRequiredService<WorldMap>();
        foreach (var lot in map.Lots.Where(l => l.Starter)) foreach (var model in CarModel.All)
        {
            var s = Garage.Yard(lot, model); double w = model.Body.Width / 2 + 0.4, l = model.Body.Length / 2; var (b, f) = (lot.Bounds, lot.Building!.Footprint);
            Assert.True(s.X - w > b.X0 && s.X + w < b.X1 && s.Z - l > b.Z0 && s.Z + l < b.Z1, lot.Code); Assert.True(s.X + w < f.X0 || s.X - w > f.X1, lot.Code);
        }
    }

    [Fact]
    public void A_fence_stops_people_and_the_gate_and_the_drive_let_them_in()
    {
        var map = realm.App.Services.GetRequiredService<WorldMap>(); var fenced = 0;
        foreach (var lot in map.Lots.Where(l => l.Building?.Style == "cottage" && !l.Starter))
        {
            var fence = WorldMap.Fence(lot).ToArray(); if (fence.Length > 0) fenced++; var (b, f, out_) = (lot.Bounds, lot.Building!.Footprint, lot.Building.Facing); double street = out_ > 0 ? b.Z1 + 0.4 : b.Z0 - 0.4;
            (double X, double Z) Enter(double x) { var z = street; for (var k = 0; k < 60; k++) (x, z) = map.Resolve(x, z - out_ * 0.05); return (x, z); }
            foreach (var r in fence.SkipLast(4).Where(r => r.Width > 0.8)) Assert.True((Enter((r.X0 + r.X1) / 2).Z - (out_ > 0 ? r.Z1 : r.Z0)) * out_ > 0.3, lot.Code);
            // Nobody gets in from the neighbours or from behind, and there is a way round both sides of the house to the garden.
            double middle = (b.Z0 + b.Z1) / 2; foreach (var (x, z, dx, dz) in new[] { (b.X0 - 0.6, middle, 0.05, 0.0), (b.X1 + 0.6, middle, -0.05, 0), ((b.X0 + b.X1) / 2, out_ > 0 ? b.Z0 - 0.6 : b.Z1 + 0.6, 0, out_ * 0.05) }) { var (px, pz) = (x, z); for (var k = 0; k < 40; k++) (px, pz) = map.Resolve(px + dx, pz + dz); Assert.False(px > b.X0 + 0.2 && px < b.X1 - 0.2 && pz > b.Z0 + 0.2 && pz < b.Z1 - 0.2, lot.Code); }
            foreach (var x in new[] { (b.X0 + 0.35 + f.X0) / 2, (b.X1 - 0.35 + f.X1) / 2 }) { var (px, pz) = (x, out_ > 0 ? f.Z1 + 1 : f.Z0 - 1); for (var k = 0; k < 400 && (out_ > 0 ? pz > f.Z0 - 0.8 : pz < f.Z1 + 0.8); k++) (px, pz) = map.Resolve(px, pz - out_ * 0.05); Assert.True(out_ > 0 ? pz < f.Z0 - 0.7 : pz > f.Z1 + 0.7, lot.Code); }
            foreach (var x in new[] { (f.X0 + f.X1) / 2, WorldMap.DriveX(lot) }) { var at = Enter(x); Assert.Equal(x, at.X, 6); Assert.True((street - at.Z) * out_ > 2.5, lot.Code); }
        }
        Assert.True(fenced > 200);
    }

    [Fact]
    public async Task A_car_is_paid_for_once_and_sold_for_less()
    {
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); var cash = await CashAsync(c); var key = Guid.NewGuid().ToString();
        var shop = await p.Http.GetAsync($"/api/v1/characters/{c}/vehicle").DataAsync(); Assert.Equal(5, shop.GetProperty("models").EnumerateArray().Count(m => m.GetProperty("category").GetString() == "car")); Assert.Equal(JsonValueKind.Null, shop.GetProperty("car").ValueKind);
        await CarAsync(p, c, "buy", new { model = "rocket", color = 1 }).FailsAsync(404, "not_found"); await CarAsync(p, c, "buy", new { model = "hatch", color = 9 }).FailsAsync(400, "invalid_request");
        await Task.WhenAll(Enumerable.Range(0, 5).Select(_ => CarAsync(p, c, "buy", new { model = "hatch", color = 4 }, key).DataAsync())); Assert.Equal(cash - 45_000, await CashAsync(c));
        await CarAsync(p, c, "buy", new { model = "suv", color = 1 }).FailsAsync(409, "already_owned"); Assert.Equal(cash - 45_000, await CashAsync(c)); await CarAsync(p, c, "buy", new { model = "suv", color = 1 }, key).FailsAsync(409, "idempotency_mismatch");
        var car = (await p.Http.GetAsync($"/api/v1/characters/{c}/vehicle").DataAsync()).GetProperty("car"); Assert.Equal(27_000, car.GetProperty("resale").GetInt64()); Assert.True(car.GetProperty("locked").GetBoolean());
        // It stands in the owner's own yard.
        var home = (await p.Http.GetAsync($"/api/v1/characters/{c}/home").DataAsync()).GetProperty("parcelId").GetGuid(); var map = realm.App.Services.GetRequiredService<WorldMap>(); var b = map.Lots[map.IndexOf(home)].Bounds; Assert.InRange(car.GetProperty("position").GetProperty("x").GetDouble(), b.X0, b.X1); Assert.InRange(car.GetProperty("position").GetProperty("z").GetDouble(), b.Z0, b.Z1);
        await CarAsync(p, c, "fetch", new { to = "here" }).FailsAsync(409, "not_in_city"); await CarAsync(p, c, "fetch", new { to = "home" }).DataAsync(); Assert.Equal(cash - 45_000, await CashAsync(c));
        var stranger = await realm.RegisterAsync(); await CarAsync(stranger, c, "sell", new { }).FailsAsync(404, "not_found");
        key = Guid.NewGuid().ToString(); await CarAsync(p, c, "sell", new { }, key).DataAsync(); await CarAsync(p, c, "sell", new { }, key).DataAsync(); await CarAsync(p, c, "sell", new { }).FailsAsync(404, "not_found"); Assert.Equal(cash - 18_000, await CashAsync(c));
    }

    [Fact]
    public async Task The_owner_drives_a_friend_rides_along_and_strangers_find_it_locked()
    {
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); await PutAsync(c, 300, 97.6); var me = await ConnectAsync(await TicketAsync(p, c)); await UntilAsync(me, Is("hello"));
        await CarAsync(p, c, "buy", new { model = "sedan", color = 5 }).DataAsync(); var cash = await CashAsync(c); await CarAsync(p, c, "fetch", new { to = "here" }).DataAsync(); Assert.Equal(cash - 500, await CashAsync(c));
        var car = (await p.Http.GetAsync($"/api/v1/characters/{c}/vehicle").DataAsync()).GetProperty("car"); double x = car.GetProperty("position").GetProperty("x").GetDouble(), z = car.GetProperty("position").GetProperty("z").GetDouble(); Assert.InRange(Math.Sqrt(Math.Pow(x - 300, 2) + Math.Pow(z - 97.6, 2)), 0, 30);
        await me.CloseAsync(WebSocketCloseStatus.NormalClosure, null, CancellationToken.None); await Task.Delay(300);
        // Traffic drives along z = 115; the car stands at the kerb on the near side, and its owner beside it.
        await PutAsync(c, x, z - 1.8); me = await ConnectAsync(await TicketAsync(p, c)); await UntilAsync(me, Is("hello"));
        var q = await realm.RegisterAsync(); var d = await RealmFixture.CreateCharacterAsync(q); await PutAsync(d, x + 1, z - 1.8); var friend = await ConnectAsync(await TicketAsync(q, d)); await UntilAsync(friend, Is("hello"));
        // Locked: the friend is turned away until the owner unlocks it. Two sockets have no order between them, so a numbered step after it shows that the server has dealt with the key.
        await SendAsync(friend, new { t = "u" }); await SendAsync(friend, new { t = "i", q = 1, x = 0, z = 0, p = 0 }); Assert.Equal(JsonValueKind.Null, (await UntilAsync(friend, m => Is("s")(m) && m.GetProperty("q").GetInt32() == 1)).GetProperty("c").ValueKind); await SendAsync(me, new { t = "v", a = "lock" }); Assert.False((await UntilAsync(me, Is("lock"))).GetProperty("locked").GetBoolean());
        await SendAsync(friend, new { t = "u" }); Assert.Equal("passenger", (await UntilAsync(friend, Is("car"))).GetProperty("seat").GetString());
        await SendAsync(me, new { t = "u" }); var seat = await UntilAsync(me, Is("car")); Assert.Equal("driver", seat.GetProperty("seat").GetString()); var yaw = seat.GetProperty("yaw").GetDouble();
        await CarAsync(p, c, "sell", new { }).FailsAsync(409, "in_use");
        // The friend's side is read all the time, as a browser does; a silent reader falls behind.
        var watching = UntilAsync(friend, m => m.GetProperty("t").GetString() == "s" && m.GetProperty("c") is { ValueKind: JsonValueKind.Array } s && s[3].GetDouble() == 0 && Math.Abs(s[0].GetDouble() - x) > 3, 25);
        for (var i = 1; i <= 60; i++) { await SendAsync(me, new { t = "i", q = i, x = 0, z = 1, p = 1 }); await Task.Delay(48); }
        await SendAsync(me, new { t = "u" }); Assert.Contains("Dừng hẳn", (await UntilAsync(me, Is("notice"))).GetProperty("text").GetString());
        for (var i = 61; i <= 110; i++) { await SendAsync(me, new { t = "i", q = i, x = 0, z = 0, p = 2 }); await Task.Delay(48); }
        var now = await watching; var moved = now.GetProperty("c")[0].GetDouble() - x; Assert.InRange(moved * Math.Sin(yaw), 5, 45); Assert.InRange(now.GetProperty("c")[1].GetDouble(), z - 1, z + 1);
        await SendAsync(friend, new { t = "u" }); var out1 = await UntilAsync(friend, Is("car")); Assert.Equal(0, out1.GetProperty("id").GetInt32()); await SendAsync(me, new { t = "u" }); var out2 = await UntilAsync(me, Is("car")); Assert.True(Math.Abs(out1.GetProperty("z").GetDouble() - out2.GetProperty("z").GetDouble()) > 2);   // one on each side
        foreach (var s in new[] { me, friend }) await s.CloseAsync(WebSocketCloseStatus.NormalClosure, null, CancellationToken.None);
    }

    [Fact]
    public async Task A_car_left_on_the_carriageway_is_towed_home()
    {
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); await CarAsync(p, c, "buy", new { model = "van", color = 0 }).DataAsync(); var garage = realm.App.Services.GetRequiredService<Garage>();
        var yard = await garage.Ask(() => { var car = garage.Of(c)!; var at = car.Body.X; garage.PutDown(car, new(900, 118.4, Math.PI / 2)); car.Idle = 44.5; return at; }); Assert.Contains(garage.Traffic.Others, o => o is { X: 900, InRoad: true });
        for (var i = 0; i < 40 && await garage.Ask(() => garage.Of(c)!.Body.X) == 900; i++) await Task.Delay(100); Assert.Equal(yard, await garage.Ask(() => garage.Of(c)!.Body.X));
    }
}
