using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using Realm.Api.Realtime;
using Realm.Api.Safety;
using Realm.Api.Vehicles;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.IntegrationTests;

/// <summary>Fights, the police, accidents, the repair garage and pets, on the running city.</summary>
public sealed partial class WorldTests
{
    private T Service<T>() where T : notnull => realm.App.Services.GetRequiredService<T>();
    private Task<T> LoopAsync<T>(Func<T> ask) => Service<Garage>().Ask(ask);
    private static Task<HttpResponseMessage> PostAsync(Player p, string path, object body, string? key = null) { var r = new HttpRequestMessage(HttpMethod.Post, "/api/v1/characters/" + path) { Content = JsonContent.Create(body) }; r.Headers.Add("Idempotency-Key", key ?? Guid.NewGuid().ToString()); return p.Http.SendAsync(r); }
    private static async Task WaitAsync(Func<Task<bool>> done, int seconds, string what, Func<string>? more = null) { for (var end = DateTime.UtcNow.AddSeconds(seconds); DateTime.UtcNow < end; await Task.Delay(100)) if (await done()) return; Assert.Fail(what + more?.Invoke()); }
    private static async Task ListenAsync(System.Net.WebSockets.WebSocket me, List<JsonElement> heard) { try { while (true) { var m = await UntilAsync(me, m => !Is("s")(m)); lock (heard) heard.Add(m); } } catch { /* closed */ } }

    [Fact]
    public async Task Blows_make_people_angry_the_police_come_by_car_and_the_fine_is_paid_once()
    {
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); await PutAsync(c, 300, 98); var me = await ConnectAsync(await TicketAsync(p, c)); await UntilAsync(me, Is("hello")); var heard = new List<JsonElement>(); var ears = ListenAsync(me, heard); var world = Service<WorldServer>(); var police = Service<Police>(); var brawls = Service<Brawls>(); bool Heard(Func<JsonElement, bool> what) { lock (heard) return heard.Any(what); }
        // From too far away, and turned away, nothing happens.
        var victim = await LoopAsync(() => world.Residents.All.Where(r => r.Actor.Space == 0 && Temper.Of(r.Number) == Nature.Dutiful).OrderBy(r => Math.Abs(r.Actor.X - 300) + Math.Abs(r.Actor.Z - 98)).First()); var client = world.Playing(c)!;
        async Task Swing(double near, double turn) { await LoopAsync(() => { var a = victim.Actor; (client.Actor.X, client.Actor.Z) = (a.X, a.Z + near); return true; }); await SendAsync(me, new { t = "p", yaw = Math.PI + turn }); await Task.Delay(750); }
        await Swing(3, 0); await Swing(0.9, Math.PI); Assert.Equal(0, brawls.Annoyance(victim.Number, c)); for (var k = 0; k < 5 && brawls.Annoyance(victim.Number, c) == 0; k++) await Swing(0.9, 0); Assert.True(brawls.Annoyance(victim.Number, c) >= 30);
        // Holding the button does not make the fist faster.
        var blows = brawls.Of(c).Blows; for (var k = 0; k < 10; k++) await SendAsync(me, new { t = "p", yaw = 0.0 }); await Task.Delay(300); Assert.True(brawls.Of(c).Blows <= blows + 1);
        await WaitAsync(() => Task.FromResult(police.Wanted(c)), 15, "nobody called"); Assert.True(Heard(m => Is("dial")(m)) && Heard(m => Is("wanted")(m) && m.GetProperty("state").GetString() == "called")); await PostAsync(p, $"{c}/travel/home", new { }).ContinueWith(t => Assert.False(t.Result.IsSuccessStatusCode));
        // They wait for the police with their hands up; the car needs its time on the road.
        await WaitAsync(async () => { await SendAsync(me, new { t = "yield" }); return Heard(Is("jailed")); }, 150, "never arrested: ", () => police.Look(c) + " " + (world.Playing(c) is { } q ? $"{q.Actor.X:0.0},{q.Actor.Z:0.0} space {q.Actor.Space}" : "gone") + " " + string.Join(";", Service<Garage>().Traffic.Vehicles.Where(v => v.Patrol && !v.Off).Select(v => $"{v.X:0},{v.Z:0} v{v.Speed:0.0} there {v.There} goal {v.Goal?.S:0}/{v.S:0} hold {v.Hold:0}")) + " " + string.Join(";", police.People.Select(a => $"{a.X:0.0},{a.Z:0.0},{a.Space},{a.Motion}"))); foreach (var state in new[] { "coming", "arrest" }) Assert.True(Heard(m => Is("wanted")(m) && m.GetProperty("state").GetString() == state), state);
        var view = await p.Http.GetAsync($"/api/v1/characters/{c}/police").DataAsync(); Assert.True(view.GetProperty("held").GetBoolean()); var due = view.GetProperty("custody").GetInt64(); Assert.True(due >= 10_000); Assert.NotEqual("", view.GetProperty("fines")[0].GetProperty("reason").GetString()); Assert.Equal(police.Station, world.LotOf(c));
        // The door stays shut, also after leaving the game and coming back.
        await LoopAsync(() => { client.Actor.X = client.Room!.DoorX; client.Actor.Z = client.Room.DoorZ - client.Room.Front * 0.8; return true; }); await SendAsync(me, new { t = "u" }); await Task.Delay(300); Assert.Equal(police.Station, world.LotOf(c));
        me.Abort(); await Task.Delay(400); me = await ConnectAsync(await TicketAsync(p, c)); await UntilAsync(me, Is("jailed")); ears = ListenAsync(me, heard); Assert.Equal(police.Station, world.LotOf(c)); await PostAsync(p, $"{c}/police/serve", new { }).FailsAsync(409, "can_pay");
        var cash = await CashAsync(c); await Task.WhenAll(Enumerable.Range(0, 4).Select(_ => PostAsync(p, $"{c}/police/pay", new { }).DataAsync())); Assert.Equal(cash - due, await CashAsync(c)); Assert.Equal(1, await RealmFixture.ScalarAsync<long>("SELECT count(*) FROM ledger_transactions t JOIN fines f ON f.ledger_transaction_id = t.id WHERE f.character_id = $1 AND t.kind = 'fine'", c));
        await WaitAsync(() => Task.FromResult(world.Playing(c)!.Held is null), 5, "not released"); me.Abort();
    }

    [Fact]
    public async Task Whoever_cannot_pay_waits_it_out_and_never_owes_money_to_the_wallet()
    {
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); var cash = await CashAsync(c); await PostAsync(p, $"{c}/bank/deposit", new { amount = cash - 100 }).ContinueWith(_ => { }); cash = await CashAsync(c);
        await RealmFixture.ExecuteAsync(RealmFixture.OwnerConnection + ";Search Path=realm,public", $"WITH v AS (INSERT INTO violations(law_code, suspect_character_id, status) VALUES ('AST-01', '{c}', 'convicted') RETURNING id) INSERT INTO fines(violation_id, character_id, amount, due_at, custody, reason) SELECT id, '{c}', {cash + 5000}, now() + interval '1 day', true, 'thử' FROM v");
        var me = await ConnectAsync(await TicketAsync(p, c)); await UntilAsync(me, Is("jailed")); await PostAsync(p, $"{c}/police/pay", new { }).FailsAsync(409, "insufficient_funds"); Assert.Equal(cash, await CashAsync(c)); var view = await p.Http.GetAsync($"/api/v1/characters/{c}/police").DataAsync(); Assert.Equal(5000, view.GetProperty("missing").GetInt64()); await CarAsync(p, c, "buy", new { model = "hatch", color = 1 }).FailsAsync(409, "fines_open");
        await PostAsync(p, $"{c}/police/serve", new { }).DataAsync(); await LoopAsync(() => Service<WorldServer>().Playing(c)!.Held!.Serving = 0.5); await UntilAsync(me, Is("released")); Assert.Equal(cash, await CashAsync(c)); Assert.Equal("cancelled", await RealmFixture.ScalarAsync<string>("SELECT status FROM fines WHERE character_id = $1", c)); me.Abort();
    }

    [Fact]
    public async Task An_accident_breaks_the_car_is_settled_once_and_the_garage_mends_it()
    {
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); await CarAsync(p, c, "buy", new { model = "sedan", color = 3 }).DataAsync(); var garage = Service<Garage>(); var map = Service<WorldMap>(); var me = await ConnectAsync(await TicketAsync(p, c)); await UntilAsync(me, Is("hello")); var heard = new List<JsonElement>(); var ears = ListenAsync(me, heard);
        await PostAsync(p, $"{c}/vehicle/repair", new { fast = true, expectedCost = 1_000_000 }).FailsAsync(409, "whole"); var house = map.Lots.First(l => l.Building is { Style: "civic" }).Building!.Footprint;
        // Into the wall of a public building at full speed, on the simulation loop.
        var car = await LoopAsync(() => { var o = garage.Of(c)!; garage.PutDown(o, new((house.X0 + house.X1) / 2, house.Z1 + 9, Math.PI)); o.Body.Speed = 15; return o; }); await WaitAsync(async () => await LoopAsync(() => car.Damage.Any), 8, "no damage"); await Task.Delay(400); Assert.True(car.Damage.Parts[CarDamage.Front] > 10 && car.Damage.Parts[CarDamage.Back] == 0);
        Assert.Equal(1, await RealmFixture.ScalarAsync<long>("SELECT count(*) FROM vehicle_crashes WHERE character_id = $1 AND against = 'wall' AND settled = 0", c)); var parts = car.Damage.Parts.ToArray(); var resale = (await p.Http.GetAsync($"/api/v1/characters/{c}/vehicle").DataAsync()).GetProperty("car").GetProperty("resale").GetInt64(); Assert.True(resale < 62_000 * 60 / 100);
        // Into a car of the city: the player pays for it, once.
        var cash = await CashAsync(c); var other = await LoopAsync(() => { var v = garage.Traffic.Vehicles.Where(v => !v.Off && v.Kind.Name != "bus" && v.Piece.From is null && Math.Abs(v.Yaw % (Math.PI / 2)) < 0.01).OrderBy(v => v.Speed).First(); v.Hold = 30; return v; }); await Task.Delay(2500);
        await LoopAsync(() => { var o = garage.Of(c)!; double sin = Math.Sin(other.Yaw), cos = Math.Cos(other.Yaw); garage.PutDown(o, new(other.X - sin * 9, other.Z - cos * 9, other.Yaw)); o.Body.Speed = 13; return true; });
        await WaitAsync(async () => await RealmFixture.ScalarAsync<long>("SELECT count(*) FROM vehicle_crashes WHERE character_id = $1 AND against = 'traffic'", c) > 0, 8, "no accident with traffic"); await Task.Delay(1500); Assert.Equal(1, await RealmFixture.ScalarAsync<long>("SELECT count(*) FROM vehicle_crashes WHERE character_id = $1 AND against = 'traffic'", c)); var paid = -await RealmFixture.ScalarAsync<long>("SELECT settled FROM vehicle_crashes WHERE character_id = $1 AND against = 'traffic'", c); Assert.True(paid > 0); Assert.Equal(cash - paid, await CashAsync(c));
        // Only in the yard of the garage, free for both normal and fast repair, and idempotent across retries.
        await PostAsync(p, $"{c}/vehicle/repair", new { fast = true, expectedCost = 1_000_000 }).FailsAsync(409, "not_here"); await PostAsync(p, $"{c}/vehicle/repair/tow", new { }).DataAsync(); var bill = (await p.Http.GetAsync($"/api/v1/characters/{c}/vehicle/repair").DataAsync()).GetProperty("car"); Assert.True(bill.GetProperty("here").GetBoolean()); var fast = bill.GetProperty("fast").GetInt64(); Assert.Equal(0L, bill.GetProperty("cost").GetInt64()); Assert.Equal(0L, fast); await PostAsync(p, $"{c}/vehicle/repair", new { fast = true, expectedCost = fast - 1 }).FailsAsync(409, "price_changed"); cash = await CashAsync(c); var key = Guid.NewGuid().ToString();
        await Task.WhenAll(Enumerable.Range(0, 3).Select(_ => PostAsync(p, $"{c}/vehicle/repair", new { fast = true, expectedCost = fast }, key).DataAsync())); Assert.Equal(cash, await CashAsync(c)); await PostAsync(p, $"{c}/vehicle/repair", new { fast = true, expectedCost = fast }).FailsAsync(409, "repairing"); await WaitAsync(async () => !await LoopAsync(() => car.Damage.Any), 12, "not mended"); await Task.Delay(300); Assert.Equal(0, await RealmFixture.ScalarAsync<int>("SELECT (SELECT sum(d) FROM unnest(damage) d)::int FROM vehicles WHERE character_id = $1", c)); Assert.Equal(1, await LoopAsync(() => car.Body.TopLeft)); me.Abort(); _ = parts;
    }

    [Fact]
    public async Task A_driver_who_runs_into_a_waiting_player_pays_and_not_for_ever()
    {
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); await CarAsync(p, c, "buy", new { model = "hatch", color = 2 }).DataAsync(); var garage = Service<Garage>(); var me = await ConnectAsync(await TicketAsync(p, c)); await UntilAsync(me, Is("hello")); var ears = ListenAsync(me, []); long earned = 0; var cash = await CashAsync(c);
        for (var k = 0; k < Crashes.PaidPerDay + 2; k++)
        {
            await LoopAsync(() => { var o = garage.Of(c)!; Array.Clear(o.Damage.Parts); var v = garage.Traffic.Vehicles[10 + k]; double sin = Math.Sin(v.Yaw), cos = Math.Cos(v.Yaw); o.Body.X = v.X + sin * 6; o.Body.Z = v.Z + cos * 6; o.Body.Yaw = v.Yaw; o.Body.Speed = 0; o.Idle = 0; garage.Traffic.Bumps.Add((v, new(o.Id, Traffic.Kinds[0], o.Body.X, o.Body.Z, o.Body.Yaw, 0, true), 11)); Service<Crashes>().Tick(0.01, []); garage.Traffic.Bumps.Clear(); return true; }); await Task.Delay(250);
        }
        await Task.Delay(500); earned = await RealmFixture.ScalarAsync<long>("SELECT coalesce(sum(settled), 0)::bigint FROM vehicle_crashes WHERE character_id = $1", c); Assert.True(earned > 0); Assert.Equal(cash + earned, await CashAsync(c)); Assert.Equal((long)Crashes.PaidPerDay, await RealmFixture.ScalarAsync<long>("SELECT count(*) FROM vehicle_crashes WHERE character_id = $1 AND settled > 0", c)); Assert.True(await RealmFixture.ScalarAsync<bool>("SELECT bool_and(blame = 0) FROM vehicle_crashes WHERE character_id = $1", c)); me.Abort();
    }

    [Fact]
    public async Task Pets_are_adopted_at_the_centre_cared_for_walk_behind_their_owner_and_stay()
    {
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); await RealmFixture.ExecuteAsync(RealmFixture.OwnerConnection + ";Search Path=realm,public", $"WITH t AS (INSERT INTO ledger_transactions(kind, idempotency_scope, idempotency_key, description) VALUES ('starting_grant', 'test', gen_random_uuid()::text, 'test') RETURNING id) INSERT INTO ledger_entries(transaction_id, account_id, amount, balance_after) SELECT t.id, a.id, CASE a.code WHEN 'ISSUANCE' THEN -500000 ELSE 500000 END, 0 FROM t, ledger_accounts a WHERE a.code = 'ISSUANCE' OR a.id = (SELECT ledger_account_id FROM wallets WHERE character_id = '{c}')");
        var map = Service<WorldMap>(); var world = Service<WorldServer>(); var centre = map.Lots.Select((l, i) => (l, i)).Single(q => q.l.Kind == "pet_center"); var b = centre.l.Building!; double x = (b.Footprint.X0 + b.Footprint.X1) / 2, z = b.Facing > 0 ? b.Footprint.Z1 + 1.5 : b.Footprint.Z0 - 1.5; await PutAsync(c, x, z); var me = await ConnectAsync(await TicketAsync(p, c)); await UntilAsync(me, Is("hello"));
        await PostAsync(p, $"{c}/pets", new { breed = "corgi", name = "Bơ" }).FailsAsync(409, "not_here"); await SendAsync(me, new { t = "u" }); var room = (await UntilAsync(me, Is("room"))).GetProperty("room"); Assert.Contains(room.GetProperty("stations").EnumerateArray(), s => s.GetProperty("action").GetString() == "pets"); await PostAsync(p, $"{c}/pets", new { breed = "dragon", name = "Bơ" }).FailsAsync(404, "not_found"); await PostAsync(p, $"{c}/pets", new { breed = "corgi", name = "<b>" }).FailsAsync(400, "invalid_request");
        var cash = await CashAsync(c); var key = Guid.NewGuid().ToString(); await Task.WhenAll(Enumerable.Range(0, 3).Select(_ => PostAsync(p, $"{c}/pets", new { breed = "corgi", name = "Bơ" }, key).DataAsync())); Assert.Equal(cash - Breed.Of("corgi")!.Price, await CashAsync(c)); foreach (var other in Breed.All.Skip(1)) await PostAsync(p, $"{c}/pets", new { breed = other.Code, name = "Bé " + other.Code }).DataAsync(); var view = await p.Http.GetAsync($"/api/v1/characters/{c}/pets").DataAsync(); Assert.Equal(10, view.GetProperty("pets").GetArrayLength()); await PostAsync(p, $"{c}/pets", new { breed = "tabby", name = "Mun" }).FailsAsync(409, "too_many");
        var corgi = view.GetProperty("pets")[0].GetProperty("id").GetGuid(); Assert.True(view.GetProperty("pets")[0].GetProperty("companion").GetBoolean()); await PostAsync(p, $"{c}/pets/{corgi}/name", new { name = "Mỡ" }).DataAsync(); await RealmFixture.ExecuteAsync(RealmFixture.OwnerConnection + ";Search Path=realm,public", $"UPDATE pets SET food = 30, seen_at = now() WHERE id = '{corgi}'"); cash = await CashAsync(c); await PostAsync(p, $"{c}/pets/{corgi}/care", new { care = "feed" }).DataAsync(); Assert.Equal(cash - PetNeeds.Price("feed"), await CashAsync(c)); Assert.InRange(await RealmFixture.ScalarAsync<decimal>("SELECT food FROM pets WHERE id = $1", corgi), 74, 76); await PostAsync(p, $"{c}/pets/{corgi}/care", new { care = "dance" }).FailsAsync(400, "invalid_request");
        var thief = await realm.RegisterAsync(); await PostAsync(thief, $"{c}/pets/{corgi}/name", new { name = "Tôi" }).FailsAsync(404, "not_found");
        // Out into the street, and along it: the pet stays close, never inside a wall.
        await SendAsync(me, new { t = "u" }); await Task.Delay(200); await LoopAsync(() => { var q = world.Playing(c)!; if (q.Room is not null) Service<Activities>().Leave(q); return true; }); await PostAsync(p, $"{c}/pets/{corgi}/walk", new { }).DataAsync(); Assert.Equal(corgi, (await UntilAsync(me, m => Is("pet")(m) && m.GetProperty("id").GetInt32() > 0)).GetProperty("key").GetGuid());
        var ears = ListenAsync(me, []); for (var q = 1; q <= 160; q++) { await SendAsync(me, new { t = "i", q, x = q < 90 ? 1.0 : 0.3, z = q < 90 ? 0.0 : b.Facing, p = 2 }); await Task.Delay(50); if (q % 8 == 0) await LoopAsync(() => { var o = world.Playing(c)!; var pet = o.Pet!; Assert.True(Math.Sqrt(Math.Pow(pet.X - o.Actor.X, 2) + Math.Pow(pet.Z - o.Actor.Z, 2)) < 6, $"step {q}"); Assert.Equal((pet.X, pet.Z), map.Resolve(pet.X, pet.Z, 0.1)); return true; }); }
        await SendAsync(me, new { t = "pet", a = "sit" }); await Task.Delay(400); Assert.Equal("sit", await LoopAsync(() => world.Playing(c)!.Pet!.Motion)); await SendAsync(me, new { t = "pet", a = "come" }); await Task.Delay(300); Assert.Equal("follow", await LoopAsync(() => world.Playing(c)!.Pet!.Order));
        me.Abort(); await Task.Delay(600); Assert.Equal("Mỡ", await RealmFixture.ScalarAsync<string>("SELECT name FROM pets WHERE id = $1", corgi)); Assert.True(await RealmFixture.ScalarAsync<int>("SELECT walked_m FROM pets WHERE id = $1", corgi) > 10); Assert.Equal(10, (await p.Http.GetAsync($"/api/v1/characters/{c}/pets").DataAsync()).GetProperty("pets").GetArrayLength());
    }
}
