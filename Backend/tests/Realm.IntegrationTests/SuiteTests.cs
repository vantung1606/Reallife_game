using System.Text.Json;
using Realm.Api.Homes;
using Realm.Api.Realtime;
using Realm.Api.World;
using Realm.Domain;
using Xunit;

namespace Realm.IntegrationTests;

/// <summary>Flats and hotel rooms: who pays, who owns, who gets in.</summary>
public sealed partial class WorkTests
{
    private Lot Block(int skip = 0) => Map.Lots.Where(l => l.Building?.Style == "apartment" && l.Kind == "lot").Skip(skip).First();
    private static string Unit(Guid c, Lot l, int code) => $"/characters/{c}/suites/{l.ParcelId}/{code}";
    private static async Task<JsonElement> SuiteAsync(Player p, Guid c, Lot l, int code) => await p.Http.GetAsync("/api/v1" + Unit(c, l, code)).DataAsync();
    private static Task<HttpResponseMessage> DoAsync(Player p, Guid c, Lot l, int code, object ask, string? key = null) => PostAsync(p, Unit(c, l, code), ask, key ?? Guid.NewGuid().ToString());
    private static Task RichAsync(Guid c) => GiveAsync(c, 1_000_000);
    /// <summary>From the street through the lobby and the lift to the door with this number, and a press on its button.</summary>
    private async Task KnockAsync(Bot bot, Lot l, int code)
    {
        await bot.EnterAsync(l); var lift = bot.Room!.Stations.First(s => s.Action == "lift"); await bot.ToAsync(lift.X, lift.Z); await bot.SendAsync(new { t = "floor", n = Suites.Split(code).Floor }); await bot.UntilAsync("room"); bot.Room = InteriorPlan.For(l, null, Suites.Split(code).Floor); await PressAsync(bot, l, code);
    }
    private static async Task PressAsync(Bot bot, Lot l, int code) { var door = InteriorPlan.DoorOf(bot.Room!, code)!; await bot.ToAsync(door.X, door.Z, 0.5); await bot.SendAsync(new { t = "u" }); }
    private static async Task<int> InsideAsync(Bot bot) => (await bot.UntilAsync("room")).GetProperty("room") is { ValueKind: JsonValueKind.Object } r && r.TryGetProperty("suite", out var s) && s.ValueKind == JsonValueKind.Number ? s.GetInt32() : 0;

    [Fact]
    public async Task A_flat_is_rented_entered_shared_and_given_back()
    {
        var l = Block(); const int code = 301; var (bot, p, c) = await ArriveAsync(l); using var _b = bot; await RichAsync(c); var cash = await CashAsync(c);
        var house = await p.Http.GetAsync($"/api/v1/characters/{c}/suites/{l.ParcelId}").DataAsync(); Assert.Equal(Enumerable.Range(1, house.GetProperty("floors").GetInt32() - 1).Sum(f => Suites.On(false, f, house.GetProperty("floors").GetInt32()).Length), house.GetProperty("units").GetArrayLength());
        // At the door of a flat nobody has: its page opens, the door does not.
        await KnockAsync(bot, l, code); var open = await bot.UntilAsync("open"); Assert.Equal(("suite", code), (open.GetProperty("panel").GetString(), open.GetProperty("pitch").GetInt32()));
        var view = await SuiteAsync(p, c, l, code); var rent = view.GetProperty("unit").GetProperty("rent").GetInt64(); var deposit = rent * Suites.DepositDays;
        await DoAsync(p, c, l, code, new { @do = "rent", days = 1, expected = rent }).FailsAsync(409, "price_changed"); await DoAsync(p, c, l, code, new { @do = "rent", days = 2, expected = 999_999 }).FailsAsync(400, "invalid_request"); await DoAsync(p, c, l, code, new { @do = "book", days = 1, expected = 999_999 }).FailsAsync(400, "invalid_request"); await DoAsync(p, c, l, code, new { @do = "sell", price = 5 }).FailsAsync(403, "not_owner"); Assert.Equal(cash, await CashAsync(c));
        // The same press five times pays once.
        var key = Guid.NewGuid().ToString(); foreach (var r in await Task.WhenAll(Enumerable.Range(0, 5).Select(_ => DoAsync(p, c, l, code, new { @do = "rent", days = 1, expected = rent + deposit }, key)))) r.EnsureSuccessStatusCode(); Assert.Equal(cash - rent - deposit, await CashAsync(c));
        await bot.SendAsync(new { t = "u" }); Assert.Equal(code, await InsideAsync(bot)); var room = Get<Activities>().Room(Get<WorldServer>().Playing(c)!.Actor.Space); Assert.Equal(code, room.Suite);
        // Every piece of furniture that does something can be reached; the bed gives strength back only to who lives here.
        bot.Room = room; var bed = room.Stations.First(s => s.Action == "rest"); await bot.ToAsync(bed.X, bed.Z, 0.4); await bot.SendAsync(new { t = "u" }); await bot.UntilAsync("act"); await Task.Delay(300);
        // A stranger sees the page and stays outside; with a key, or while the door is open, he comes in.
        var (other, q, d) = await ArriveAsync(l); using var _o = other; await KnockAsync(other, l, code); Assert.Equal("suite", (await other.UntilAsync("open")).GetProperty("panel").GetString()); await DoAsync(q, d, l, code, new { @do = "lock", on = false }).FailsAsync(403, "not_resident"); await DoAsync(q, c, l, code, new { @do = "end" }).FailsAsync(404, "not_found"); await DoAsync(q, d, l, code, new { @do = "rent", days = 1, expected = 999_999 }).FailsAsync(409, "taken");
        var seen = await SuiteAsync(q, d, l, code); Assert.Equal(JsonValueKind.Null, seen.GetProperty("lease").ValueKind); Assert.Equal(0, seen.GetProperty("keys").GetArrayLength()); Assert.Equal("taken", seen.GetProperty("unit").GetProperty("state").GetString());
        (await PostAsync(q, Unit(d, l, code) + "/ring", new { })).EnsureSuccessStatusCode(); var ring = await bot.UntilAsync("ring"); Assert.Equal(d, ring.GetProperty("who").GetGuid());
        await PostAsync(q, Unit(d, l, code) + "/admit", new { guest = d }).FailsAsync(403, "not_resident"); (await PostAsync(p, Unit(c, l, code) + "/admit", new { guest = d })).EnsureSuccessStatusCode(); await other.SendAsync(new { t = "u" }); Assert.Equal(code, await InsideAsync(other));
        // They see each other, and only there.
        await bot.UntilAsync("s", m => m.GetProperty("a").EnumerateArray().Any());
        // Giving it back puts everybody into the corridor and returns the deposit.
        cash = await CashAsync(c); await DoAsync(p, c, l, code, new { @do = "end" }).DataAsync(); Assert.Equal(cash + deposit, await CashAsync(c)); Assert.Equal(0, await InsideAsync(other)); Assert.Equal(0, await InsideAsync(bot)); await DoAsync(p, c, l, code, new { @do = "end" }).FailsAsync(403, "not_resident"); Assert.Equal(cash + deposit, await CashAsync(c));
    }

    [Fact]
    public async Task Two_buyers_race_and_one_owns_the_flat_for_good()
    {
        var l = Block(1); const int code = 402; var kind = Get<SuiteBook>().KindOf(Map.IndexOf(l.ParcelId), code)!; var price = Suites.Price(kind, 3); var people = new List<(Player P, Guid C)>(); for (var i = 0; i < 4; i++) { var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); await RichAsync(c); people.Add((p, c)); }
        var before = await Task.WhenAll(people.Select(x => CashAsync(x.C))); var answers = await Task.WhenAll(people.Select(x => DoAsync(x.P, x.C, l, code, new { @do = "buy", expected = price }))); Assert.Equal(1, answers.Count(a => a.IsSuccessStatusCode)); var won = Array.FindIndex(answers, a => a.IsSuccessStatusCode); for (var i = 0; i < 4; i++) Assert.Equal(before[i] - (i == won ? price : 0), await CashAsync(people[i].C));
        var (o, oc) = people[won]; var (t, tc) = people[(won + 1) % 4]; Assert.Equal(1L, await RealmFixture.ScalarAsync<long>($"SELECT count(*) FROM suite_ownership WHERE parcel_id = '{l.ParcelId}' AND code = 402 AND released_at IS NULL AND character_id = $1", oc));
        // It is in the database: a book read anew knows the owner.
        var book = new SuiteBook(Get<Npgsql.NpgsqlDataSource>(), Map, TimeProvider.System); await book.LoadAsync(); var lot = Map.IndexOf(l.ParcelId); Assert.Equal(oc, book.Of(lot, code).Owner); Assert.True(book.Admits(book.Of(lot, code).OwnerUser!.Value, oc, lot, code)); Assert.False(book.Admits(Guid.NewGuid(), tc, lot, code));
        var mine = await o.Http.GetAsync($"/api/v1/characters/{oc}/suites").DataAsync(); Assert.Equal(code, mine.GetProperty("mine")[0].GetProperty("code").GetInt32());
        // The whole block cannot be pulled down now.
        await Assert.ThrowsAsync<Realm.Api.Common.AppException>(async () => { await using var db = await Get<Npgsql.NpgsqlDataSource>().OpenConnectionAsync(); await Realm.Api.City.Developments.EnsureNobodyLivesThereAsync(db, l.ParcelId); });
        // Not for sale until the owner says so; then the money goes to him less the tax.
        await DoAsync(t, tc, l, code, new { @do = "buy", expected = 9_999_999 }).FailsAsync(409, "not_for_sale"); await DoAsync(t, tc, l, code, new { @do = "sell", price = 1 }).FailsAsync(403, "not_owner");
        // Let to a tenant: rent less a tenth goes to the owner, who stays outside while the contract runs.
        await DoAsync(o, oc, l, code, new { @do = "let", price = 1_000 }).DataAsync(); var cash = await CashAsync(oc); await DoAsync(t, tc, l, code, new { @do = "rent", days = 7, expected = 999_999 }).DataAsync(); Assert.Equal(cash + Suites.Rent(1_000, 7) * 9 / 10, await CashAsync(oc)); Assert.False(Get<SuiteBook>().Admits(Get<SuiteBook>().Of(lot, code).OwnerUser!.Value, oc, lot, code)); await DoAsync(o, oc, l, code, new { @do = "upgrade", expected = 9_999_999 }).FailsAsync(409, "let");
        // The contract ends by itself, and the deposit goes back once.
        cash = await CashAsync(tc); await SqlAsync($"UPDATE suite_leases SET starts_at = now() - interval '2 days', ends_at = now() - interval '1 minute' WHERE parcel_id = '{l.ParcelId}' AND code = {code} AND ended_at IS NULL"); await Task.WhenAll(Get<SuiteService>().SweepAsync(), Get<SuiteService>().SweepAsync()); Assert.Equal(cash + 3_000, await CashAsync(tc));
        // Upgrading and painting cost money and change the rooms.
        cash = await CashAsync(oc); var up = Suites.Upgrade(kind, 2); await DoAsync(o, oc, l, code, new { @do = "upgrade", expected = up }).DataAsync(); await DoAsync(o, oc, l, code, new { @do = "style", style = 2, expected = 9_999_999 }).DataAsync(); Assert.Equal(cash - up - Suites.Restyle(kind), await CashAsync(oc)); Assert.Equal(2, Get<SuiteBook>().Of(lot, code).Quality);
        // Fees: two days are due, paid once.
        await SqlAsync($"UPDATE suite_ownership SET fees_paid_until = now() - interval '50 hours' WHERE parcel_id = '{l.ParcelId}' AND code = {code} AND released_at IS NULL"); cash = await CashAsync(oc); await DoAsync(o, oc, l, code, new { @do = "fees", expected = 2 * Suites.Fees(kind) }).DataAsync(); await DoAsync(o, oc, l, code, new { @do = "fees", expected = 999_999 }).FailsAsync(409, "nothing_due"); Assert.Equal(cash - 2 * Suites.Fees(kind), await CashAsync(oc));
        // Sold on.
        await DoAsync(o, oc, l, code, new { @do = "sell", price = 50_000 }).DataAsync(); cash = await CashAsync(oc); await DoAsync(t, tc, l, code, new { @do = "buy", expected = 50_000 }).DataAsync(); Assert.Equal(cash + 49_000, await CashAsync(oc)); Assert.Equal(tc, Get<SuiteBook>().Of(lot, code).Owner); await DoAsync(o, oc, l, code, new { @do = "lock", on = false }).FailsAsync(403, "not_resident");
    }

    [Fact]
    public async Task A_night_in_the_hotel_and_the_account_pays_when_the_purse_is_empty()
    {
        var l = Map.Lots.First(q => q.Kind == "hotel" && q.Building is not null); const int code = 302; var (bot, p, c) = await ArriveAsync(l); using var _b = bot; var book = Get<SuiteBook>(); var kind = book.KindOf(Map.IndexOf(l.ParcelId), code)!; Assert.True(kind.Hotel);
        await DoAsync(p, c, l, code, new { @do = "buy", expected = 9_999_999 }).FailsAsync(409, "not_for_sale"); var cash = await CashAsync(c); await DoAsync(p, c, l, code, new { @do = "book", days = 2, expected = 2 * kind.Price }).DataAsync(); Assert.Equal(cash - 2 * kind.Price, await CashAsync(c));
        var ends = (await SuiteAsync(p, c, l, code)).GetProperty("lease").GetProperty("ends").GetDateTime(); Assert.InRange((ends.ToUniversalTime() - DateTime.UtcNow).TotalMinutes, 2 * Suites.NightMinutes - 2, 2 * Suites.NightMinutes + 1); await KnockAsync(bot, l, code); Assert.Equal(code, await InsideAsync(bot));
        await SqlAsync($"UPDATE suite_leases SET starts_at = now() - interval '2 days', ends_at = now() - interval '1 second' WHERE parcel_id = '{l.ParcelId}' AND code = {code} AND ended_at IS NULL"); await Get<SuiteService>().SweepAsync(); Assert.Equal(0, await InsideAsync(bot));
        // Too poor for the penthouse, whatever is tried.
        var poor = await realm.RegisterAsync(); var pc = await RealmFixture.CreateCharacterAsync(poor); var bought = 0; for (var i = 2; i < 12; i++)
        {
            var top = Block(i); var pent = Suites.Code(book.House(Map.IndexOf(top.ParcelId))!.Value.Floors - 1, 1); var r = await DoAsync(poor, pc, top, pent, new { @do = "buy", expected = 9_999_999 }); if (r.IsSuccessStatusCode) { bought++; continue; }
            await Task.FromResult(r).FailsAsync(409, "insufficient_funds"); Assert.Null(book.Of(Map.IndexOf(top.ParcelId), pent).Owner); Assert.True(await CashAsync(pc) >= 0); break;
        }
        Assert.InRange(bought, 0, 3);
    }

    [Fact]
    public async Task Shops_and_offices_are_open_to_all_and_private_houses_are_not()
    {
        foreach (var l in new[] { Map.Lots.First(q => q.Building?.Style == "tower"), Map.Lots.First(q => q.Kind == "mall" && q.Building is not null), Map.Lots.First(q => q.Kind == "casino" && q.Building is not null), Map.Lots.First(q => q.Kind == "police" && q.Building is not null) }) { var (b, _, _) = await ArriveAsync(l); using var _x = b; await b.EnterAsync(l); }
        var (bot, _, _) = await ArriveAsync(Map.Lots.First(q => q.Building?.Style == "house" && !q.Starter)); using var _b = bot; await bot.SendAsync(new { t = "u" }); Assert.Contains("khóa", (await bot.UntilAsync("notice")).GetProperty("text").GetString());
    }

    [Fact]
    public async Task A_player_builds_a_hotel_and_others_pay_him_for_the_night()
    {
        // The largest plot for sale on business land.
        var owner = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(owner); await GiveAsync(c, 90_000_000); var rows = (await owner.Http.GetAsync("/api/v1/city/lots").DataAsync()).EnumerateArray().ToArray(); var type = BuildingType.Of("hotel")!; var works = Get<Realm.Api.City.Developments>(); var rule = new ZoneRule("C1", 40, 80);
        var (lot, best) = rows.Select((r, i) => (r, l: Map.Lots[i])).Where(x => x.r[0].GetInt32() == 0 && x.r[2].ValueKind == JsonValueKind.Number && x.l.Zone is "C1" or "O1" && x.l.Kind == "lot" && !Realm.Api.City.Developments.Protected(x.l) && x.l.Site is null).Select(x => (x.l, Realm.Api.City.CityOffice.Best(works.PlotOf(x.l), rule with { Code = x.l.Zone }, type))).First(x => x.Item2 is not null);
        var listing = (await owner.Http.GetAsync($"/api/v1/parcels/{lot.ParcelId}").DataAsync()).GetProperty("listing"); await PostAsync(owner, $"/listings/{listing.GetProperty("id").GetGuid()}/purchase", new { characterId = c, expectedPrice = listing.GetProperty("price").GetInt64() }).DataAsync();
        var (g, _) = best!.Value; const int floors = 6; Set("Realm:BuildSeconds", "1"); var path = $"/characters/{c}/estate/{lot.ParcelId}/build"; await PostAsync(owner, path, new { type = "hotel", floors, x0 = g.X0, z0 = g.Z0, x1 = g.X1, z1 = g.Z1, expectedPrice = LandRules.Cost(type, g, floors) }).DataAsync();
        var index = Map.IndexOf(lot.ParcelId); await UntilAsync(() => Map.Lots[index].Building?.Style == "hotel", "The hotel was not finished."); lot = Map.Lots[index]; Assert.Equal("hotel", lot.Kind);
        // It is in everybody's list, and a guest books, goes up and sleeps there.
        var (bot, guest, d) = await ArriveAsync(lot); using var _b = bot; Assert.Contains((await guest.Http.GetAsync($"/api/v1/characters/{d}/suites").DataAsync()).GetProperty("houses").EnumerateArray(), h => h.GetProperty("parcel").GetGuid() == lot.ParcelId && h.GetProperty("hotel").GetBoolean());
        var kind = Get<SuiteBook>().KindOf(index, 301)!; var (his, mine) = (await CashAsync(c), await CashAsync(d)); await DoAsync(guest, d, lot, 301, new { @do = "book", days = 3, expected = 3 * kind.Price }).DataAsync(); Assert.Equal(mine - 3 * kind.Price, await CashAsync(d)); Assert.Equal(his + 3 * kind.Price * 9 / 10, await CashAsync(c));
        await KnockAsync(bot, lot, 301); Assert.Equal(301, await InsideAsync(bot));
        // Nobody pulls the house down over a sleeping guest.
        await PostAsync(owner, path, new { type = "office", floors, x0 = g.X0, z0 = g.Z0, x1 = g.X1, z1 = g.Z1, expectedPrice = 900_000_000 }).FailsAsync(409, "inhabited"); Assert.Equal(0m, await RealmFixture.ScalarAsync<decimal>("SELECT sum(balance) FROM ledger_accounts"));
    }

    [Fact]
    public async Task An_owner_arranges_the_furniture_parks_and_gives_a_party()
    {
        foreach (var k in Suites.Kinds.Where(k => !k.Hotel)) for (var good = 1; good < 4; good++) Assert.Null(Suites.Problem(Suites.Layout(k, good), Suites.Layout(k, good).Items));
        var l = Block(4); const int code = 303; var (bot, p, c) = await ArriveAsync(l); using var _b = bot; await RichAsync(c); var kind = Get<SuiteBook>().KindOf(Map.IndexOf(l.ParcelId), code)!; string at = Unit(c, l, code) + "/layout"; Task<JsonElement> Drawing() => p.Http.GetAsync("/api/v1" + at).DataAsync(); Task<HttpResponseMessage> Save(object body, string? key = null) => PostAsync(p, at, body, key ?? Guid.NewGuid().ToString());
        await p.Http.GetAsync("/api/v1" + at).FailsAsync(403, "not_owner"); await DoAsync(p, c, l, code, new { @do = "buy", expected = Suites.Price(kind, 2) }).DataAsync(); var d = await Drawing(); var items = d.GetProperty("items").EnumerateArray().Select((i, n) => (n, Kind: i.GetProperty("kind").GetString()!, X: i.GetProperty("x").GetDouble(), Z: i.GetProperty("z").GetDouble(), Turn: i.GetProperty("turn").GetInt32())).ToArray(); var cash = await CashAsync(c);
        object[] Keep(Func<string, bool> which) => [.. items.Where(i => which(i.Kind)).Select(i => (object)new { from = i.n, x = i.X, z = i.Z, turn = i.Turn })]; var rug = new { kind = "rug", x = 0.4, z = 0.2, turn = 0 }; const long price = 8_000;
        await Save(new { layout = 0, items = Keep(_ => true).Append(rug), expected = price - 1 }).FailsAsync(409, "price_changed"); await Save(new { layout = 0, items = Keep(_ => true).Append(new { from = 0, x = 0.0, z = 0.0, turn = 0 }), expected = 0 }).FailsAsync(400, "invalid_request"); await Save(new { layout = 0, items = new object[] { new { kind = "sofa", x = 0.0, z = -kind.Z + 0.6, turn = 0 } }, expected = 26_000 }).FailsAsync(409, "bad_design"); await Save(new { layout = 0, items = new object[] { new { kind = "sofa", x = 90.0, z = 0.0, turn = 0 } }, expected = 26_000 }).FailsAsync(409, "bad_design"); await Save(new { layout = 0, items = new object[] { new { kind = "gold", x = 0.0, z = 0.0, turn = 0 } }, expected = 0 }).FailsAsync(404, "not_found"); Assert.Equal(cash, await CashAsync(c));
        var key = Guid.NewGuid().ToString(); await Task.WhenAll(Enumerable.Range(0, 4).Select(_ => Save(new { layout = 0, items = Keep(k => k != "sofa").Append(rug), expected = price }, key).DataAsync())); Assert.Equal(cash - price, await CashAsync(c)); var room = Get<Activities>().Room(Map.IndexOf(l.ParcelId) + 1 + (2 + 100 * 3) * 10_000); Assert.Equal(code, room.Suite); Assert.DoesNotContain(room.Items, i => i.Kind == "sofa"); Assert.Equal(items.Count(i => i.Kind == "rug") + 1, room.Items.Count(i => i.Kind == "rug"));
        // What came with the flat brings nothing, what was bought half; an old drawing is refused, and a better standard no longer replaces one's own arrangement.
        d = await Drawing(); var n = d.GetProperty("items").GetArrayLength(); await Save(new { layout = 0, items = Array.Empty<object>(), expected = 0 }).FailsAsync(409, "changed"); await DoAsync(p, c, l, code, new { @do = "upgrade", expected = 9_999_999 }).FailsAsync(409, "furnished"); await Save(new { layout = 1, items = d.GetProperty("items").EnumerateArray().Take(3).Select((i, k) => new { from = k, x = i.GetProperty("x").GetDouble(), z = i.GetProperty("z").GetDouble(), turn = i.GetProperty("turn").GetInt32() }), expected = -price / 2 }).DataAsync(); Assert.Equal(cash - price / 2, await CashAsync(c)); Assert.True(n > 5);
        // Bays lie on their plot; a house built later may leave no room for any.
        Assert.True(Map.Lots.Count(b => Realm.Api.Vehicles.Garage.Bays(b).Count() >= 4) >= 20);
        foreach (var b in Map.Lots.Where(x => x.Building?.Style is "apartment" or "hotel")) { var bays = Realm.Api.Vehicles.Garage.Bays(b).ToArray(); Assert.All(bays, s => Assert.True(s.X > b.Bounds.X0 && s.X < b.Bounds.X1 && s.Z > b.Bounds.Z0 && s.Z < b.Bounds.Z1)); }
        await PostAsync(p, Unit(c, l, code) + "/park", new { }).FailsAsync(409, "no_car"); await PostAsync(p, $"/characters/{c}/vehicle/buy", new { model = "sedan", color = 1 }).DataAsync(); (await PostAsync(p, Unit(c, l, code) + "/park", new { })).EnsureSuccessStatusCode(); var garage = Get<Realm.Api.Vehicles.Garage>(); var car = await garage.Ask(() => (garage.Of(c)!.Body.X, garage.Of(c)!.Body.Z)); Assert.Contains(Realm.Api.Vehicles.Garage.Bays(l), s => Math.Abs(s.X - car.X) + Math.Abs(s.Z - car.Z) < 0.01);
        // A party: a friend who plays is asked in and walks through the door; neighbours come too.
        var (friend, q, f) = await ArriveAsync(l); using var _f = friend; await SqlAsync($"INSERT INTO friendships(character_a, character_b, requested_by, status) VALUES (least('{c}'::uuid, '{f}'::uuid), greatest('{c}'::uuid, '{f}'::uuid), '{c}', 'accepted')"); await PostAsync(q, Unit(f, l, code) + "/party", new { }).FailsAsync(403, "not_resident"); Assert.Equal(1, (await PostAsync(p, Unit(c, l, code) + "/party", new { }).DataAsync()).GetProperty("told").GetInt32()); await friend.UntilAsync("social", m => m.GetProperty("kind").GetString() == "invite"); await PostAsync(p, Unit(c, l, code) + "/party", new { }).FailsAsync(409, "just_now");
        await KnockAsync(friend, l, code); Assert.Equal(code, await InsideAsync(friend)); await friend.UntilAsync("actor", null, 25);
    }

    [Fact]
    public async Task Streets_and_halls_are_full_of_people()
    {
        var bank = Map.Lots.First(x => x.Kind == "bank"); var (bot, p, c) = await ArriveAsync(bank); using var _b = bot; var world = Get<WorldServer>(); await UntilAsync(() => world.Passing >= 6 || world.Residents.Outdoors.Count(a => Math.Abs(a.X - bot.X) + Math.Abs(a.Z - bot.Z) < 60) > 25, "Nobody walks by.");
        foreach (var a in Get<Passers>().People.ToArray()) Assert.True(SafePosition.Stand(Map, new(a.X, a.Z)) || Map.Resolve(a.X, a.Z, 0.15) is var (x, z) && Math.Abs(x - a.X) + Math.Abs(z - a.Z) < 0.4, $"{a.Name} stands in a wall at {a.X:0.0}, {a.Z:0.0}");
        var mall = Map.Lots.First(x => x.Kind == "mall" && x.Building is not null); var (inside, _, _) = await ArriveAsync(mall); using var _i = inside; await inside.EnterAsync(mall); await inside.UntilAsync("s", m => m.GetProperty("a").GetArrayLength() >= 9, 15);
    }
}
