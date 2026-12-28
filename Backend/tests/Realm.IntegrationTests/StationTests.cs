using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using Realm.Api.Vehicles;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.IntegrationTests;

/// <summary>Petrol and the city buses.</summary>
public sealed partial class WorldTests
{
    [Fact]
    public async Task Petrol_runs_down_is_paid_once_and_a_dry_car_still_crawls()
    {
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); var garage = realm.App.Services.GetRequiredService<Garage>(); string at = $"/api/v1/characters/{c}/vehicle/fuel";
        Assert.Equal(JsonValueKind.Null, (await p.Http.GetAsync(at).DataAsync()).GetProperty("car").ValueKind); await CarAsync(p, c, "fuel", new { to = 100, expectedCost = 9999 }).FailsAsync(404, "not_found");
        await CarAsync(p, c, "buy", new { model = "sedan", color = 2 }).DataAsync(); await PutAsync(c, 517, 64); var me = await ConnectAsync(await TicketAsync(p, c)); await UntilAsync(me, Is("hello"));
        await CarAsync(p, c, "fuel", new { to = 100, expectedCost = 9999 }).FailsAsync(409, "not_here");
        var (x, z) = PetrolGround.Pumps[2]; await garage.Ask(() => { var car = garage.Of(c)!; car.Fuel = 0.01; garage.PutDown(car, new(x, z - 2.2, Math.PI / 2)); return true; });
        await PutAsync(c, 517, 64); var cash = await CashAsync(c); var view = await p.Http.GetAsync(at).DataAsync(); Assert.True(view.GetProperty("car").GetProperty("atPump").GetBoolean());
        // A wrong price, another's car, and the same press five times.
        await CarAsync(p, c, "fuel", new { to = 60, expectedCost = 100 }).FailsAsync(409, "price_changed"); await CarAsync(p, c, "fuel", new { to = 160, expectedCost = 9000 }).FailsAsync(400, "invalid_request"); var stranger = await realm.RegisterAsync(); await CarAsync(stranger, c, "fuel", new { to = 60, expectedCost = 9000 }).FailsAsync(404, "not_found"); Assert.Equal(cash, await CashAsync(c));
        var key = Guid.NewGuid().ToString(); await Task.WhenAll(Enumerable.Range(0, 5).Select(_ => CarAsync(p, c, "fuel", new { to = 50, expectedCost = 9000 }, key).DataAsync())); var paid = cash - await CashAsync(c); Assert.InRange(paid, 1195, 1200);
        Assert.Equal(50, await RealmFixture.ScalarAsync<double>("SELECT fuel FROM vehicles WHERE character_id = $1", c), 6); await CarAsync(p, c, "fuel", new { to = 80, expectedCost = 9000 }).FailsAsync(409, "filling");
        for (var i = 0; i < 80 && await garage.Ask(() => garage.Of(c)!.Filling is not null); i++) await Task.Delay(100); Assert.Equal(50, await garage.Ask(() => garage.Of(c)!.Fuel), 6);
        await CarAsync(p, c, "fuel", new { to = 50, expectedCost = 9000 }).FailsAsync(409, "full"); await CarAsync(p, c, "fuel", new { to = 0, expectedCost = 9000, can = true }).FailsAsync(409, "enough");
        // Driving uses it up; dry, the car crawls; the can helps wherever it stands.
        await garage.Ask(() => { var car = garage.Of(c)!; garage.PutDown(car, garage.Kerb(300, 115, car.Body.Model, car.Id)!.Value); car.Fuel = 0.02; return true; }); var spot = await garage.Ask(() => (garage.Of(c)!.Body.X, garage.Of(c)!.Body.Z));
        await world_BringAsync(c, spot); await SendAsync(me, new { t = "u" }); await UntilAsync(me, Is("car")); Assert.Equal(1, (await UntilAsync(me, Is("fuel"))).GetProperty("left").GetInt32());
        for (var i = 1; i <= 90; i++) { await SendAsync(me, new { t = "i", q = i, x = 0, z = 1, p = 1 }); await Task.Delay(48); }
        var (fuel, speed) = await garage.Ask(() => (garage.Of(c)!.Fuel, garage.Of(c)!.Body.Speed)); Assert.Equal(0, fuel); Assert.InRange(speed, 0, PetrolGround.Limp + 0.1);
        await garage.Ask(() => { garage.PutDown(garage.Of(c)!, garage.HomeSpot(null, CarModel.Of("sedan"), garage.Of(c)!.Id)); return true; }); cash = await CashAsync(c); await CarAsync(p, c, "fuel", new { to = 0, expectedCost = PetrolGround.Can, can = true }).DataAsync(); Assert.Equal(cash - PetrolGround.Can, await CashAsync(c));
    }
    private async Task world_BringAsync(Guid c, (double X, double Z) at) => Assert.True(await realm.App.Services.GetRequiredService<Realm.Api.Realtime.WorldServer>().BringAsync(c, at.X + 1.8, at.Z, null));

    [Fact]
    public void Far_stops_of_the_buses_can_be_stood_at()
    {
        var map = realm.App.Services.GetRequiredService<WorldMap>(); foreach (var l in BusGround.Lines) foreach (var d in new[] { 1.3, -1.3 }) Assert.True(SafePosition.Stand(map, new(l.X + d, l.Z)), $"{l.Name} {d}");
        var places = realm.App.Services.GetRequiredService<PlaceRegistry>(); foreach (var id in new[] { "petrol", "bus" }) { var q = places.Find(id); Assert.NotNull(q); Assert.True(q!.Spare.Count > 0, id); }
    }

    [Fact]
    public async Task A_bus_takes_whoever_waits_and_only_them()
    {
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); var q = await realm.RegisterAsync(); var d = await RealmFixture.CreateCharacterAsync(q); string At(Guid id) => $"/api/v1/characters/{id}/travel/bus"; var line = BusGround.Lines[1];
        await PutAsync(c, 300, 100); var me = await ConnectAsync(await TicketAsync(p, c)); await UntilAsync(me, Is("hello")); await p.Http.PostAsJsonAsync(At(c), new { line = line.Code }).FailsAsync(409, "not_here"); await p.Http.PostAsJsonAsync(At(c), new { line = "mars" }).FailsAsync(404, "not_found"); await q.Http.PostAsJsonAsync(At(c), new { line = line.Code }).FailsAsync(404, "not_found");
        var world = realm.App.Services.GetRequiredService<Realm.Api.Realtime.WorldServer>(); Assert.True(await world.BringAsync(c, 507, 154.6, null)); await PutAsync(d, 517, 145); var other = await ConnectAsync(await TicketAsync(q, d)); await UntilAsync(other, Is("hello")); var (cash, theirs) = (await CashAsync(c), await CashAsync(d));
        await SendAsync(me, new { t = "u" }); Assert.Equal("bus", (await UntilAsync(me, Is("open"))).GetProperty("panel").GetString());
        await p.Http.PostAsJsonAsync(At(c), new { line = line.Code }).DataAsync(); await q.Http.PostAsJsonAsync(At(d), new { line = line.Code }).DataAsync(); Assert.InRange((await UntilAsync(me, Is("bus"))).GetProperty("left").GetDouble(), 0, BusGround.Every + 3); Assert.Equal(cash, await CashAsync(c));
        // The other one walks off before the bus comes: no ride, no fare.
        Assert.True(await world.BringAsync(d, 300, 100, null)); var there = await UntilAsync(me, m => Is("bus")(m) && m.GetProperty("state").GetString() == "there", 60); Assert.Equal(cash - line.Fare, await CashAsync(c)); Assert.Equal(theirs, await CashAsync(d));
        var now = world.WhereIs(c)!.Value; Assert.InRange(Math.Sqrt(Math.Pow(now.X - line.X, 2) + Math.Pow(now.Z - line.Z, 2)), 0.5, 3); await SendAsync(me, new { t = "u" }); Assert.Equal(1, (await UntilAsync(me, Is("open"))).GetProperty("pitch").GetInt32());
        // Somebody who no longer wants to go stays.
        await p.Http.PostAsJsonAsync(At(c), new { line = line.Code }).DataAsync(); await p.Http.PostAsJsonAsync(At(c), new { line = (string?)null }).DataAsync(); Assert.Equal("off", (await UntilAsync(me, m => Is("bus")(m) && m.GetProperty("state").GetString() != "wait")).GetProperty("state").GetString());
    }
}
