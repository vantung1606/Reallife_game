using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using Realm.Api.Homes;
using Realm.Api.World;

namespace Realm.IntegrationTests;

/// <summary>The first day of a new player: plot, house, furniture, bank account.</summary>
public sealed partial class WorkTests
{
    private static Task<JsonElement> HomeAsync(Player p, Guid c) => p.Http.GetAsync($"/api/v1/characters/{c}/home").DataAsync();
    private static async Task<HttpResponseMessage> BankAsync(Player p, Guid c, string action, object body, string? key = null)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, $"/api/v1/characters/{c}/bank/{action}") { Content = JsonContent.Create(body) }; request.Headers.Add("Idempotency-Key", key ?? Guid.NewGuid().ToString()); return await p.Http.SendAsync(request);
    }
    private static async Task<long> SavingsAsync(Player p, Guid c) => (await p.Http.GetAsync($"/api/v1/characters/{c}/bank").DataAsync()).GetProperty("balance").GetInt64();

    [Fact]
    public async Task A_new_player_gets_a_plot_a_furnished_house_and_little_money()
    {
        Assert.Equal("200000", realm.SeededGrant);
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); var home = await HomeAsync(p, c);
        Assert.InRange(home.GetProperty("areaM2").GetDouble(), 300, 750); Assert.Equal(1, home.GetProperty("level").GetInt32()); Assert.True(home.GetProperty("expansion").GetProperty("freeM2").GetDouble() > 100);
        Assert.Equal(StarterHome.Furniture.Count, home.GetProperty("furniture").GetArrayLength());
        var parcel = home.GetProperty("parcelId").GetGuid(); Assert.True(Map.Stands(Map.IndexOf(parcel)));
        var owner = await p.Http.GetAsync($"/api/v1/parcels/{parcel}").DataAsync(); Assert.True(owner.GetProperty("owner").GetProperty("mine").GetBoolean()); Assert.Equal(JsonValueKind.Null, owner.GetProperty("listing").ValueKind);
        Assert.Equal(2, (await p.Http.GetAsync($"/api/v1/parcels/{parcel}/history").DataAsync()).GetArrayLength());
        // A second character shares the household and gets no second plot.
        var second = await RealmFixture.CreateCharacterAsync(p); Assert.Equal(parcel, (await HomeAsync(p, second)).GetProperty("parcelId").GetGuid());
        await p.Http.PostAsJsonAsync($"/api/v1/parcels/{parcel}/listings", new { characterId = c, price = 100_000 }).FailsAsync(409, "starter_home");
        var stranger = await realm.RegisterAsync(); await stranger.Http.GetAsync($"/api/v1/characters/{c}/home").FailsAsync(404, "not_found");
    }

    [Fact]
    public async Task Newcomers_arriving_together_never_share_a_plot()
    {
        var players = await Task.WhenAll(Enumerable.Range(0, 24).Select(_ => realm.RegisterAsync())); var characters = await Task.WhenAll(players.Select(RealmFixture.CreateCharacterAsync));
        var homes = await Task.WhenAll(players.Zip(characters, HomeAsync)); Assert.Equal(24, homes.Select(h => h.GetProperty("parcelId").GetGuid()).Distinct().Count());
        // Chance decides the neighbourhood, but nobody starts much richer than anybody else.
        Assert.True(homes.Select(h => h.GetProperty("setting").GetString()).Distinct().Count() >= 3);
        var values = await RealmFixture.ScalarAsync<double>("SELECT (max(p.reference_price)::float8 / min(p.reference_price)) FROM starter_plots s JOIN land_parcels p ON p.id = s.parcel_id WHERE NOT s.is_resident"); Assert.InRange(values, 1, 1.6);
    }

    [Fact]
    public void Every_starter_plot_can_be_reached_and_built_on()
    {
        var plots = Map.Lots.Where(l => l.Setting is not null).ToArray(); Assert.True(plots.Count(l => l.Starter) > 300); Assert.Equal(5, plots.Select(l => l.Setting).Distinct().Count());
        foreach (var l in plots)
        {
            var (x, z) = HomeService.Gate(l); Assert.Equal((x, z), Map.Resolve(x, z)); var f = l.Building!.Footprint;
            // A garage's width beside the house, and room behind it.
            Assert.True(Math.Max(f.X0 - l.Bounds.X0, l.Bounds.X1 - f.X1) >= 5, l.Code); Assert.True((l.Building.Facing > 0 ? f.Z0 - l.Bounds.Z0 : l.Bounds.Z1 - f.Z1) + f.Depth >= 16, l.Code);
            var walk = z; var street = l.Building.Facing > 0 ? l.Bounds.Z1 + 1 : l.Bounds.Z0 - 1; while (Math.Abs(walk - street) > 0.3) { walk += Math.Sign(street - walk) * 0.3; Assert.Equal((x, walk), Map.Resolve(x, walk)); }
        }
    }

    [Fact]
    public async Task Accounts_from_before_get_their_home_on_entering_and_only_once()
    {
        var p = await realm.RegisterAsync(); var user = await RealmFixture.ScalarAsync<Guid>("SELECT id FROM users WHERE username = $1::citext", p.Username);
        var c = await RealmFixture.ScalarAsync<Guid>($"WITH c AS (INSERT INTO characters(user_id, name, age, display_gender) VALUES ('{user}', 'Người Cũ {new string(user.ToString("N").Select(k => (char)('a' + k % 26)).Take(12).ToArray())}', 30, 'male') RETURNING id), a AS (INSERT INTO character_appearances(character_id, parameters) SELECT id, '{{}}' FROM c) SELECT id FROM c");
        Assert.Equal(JsonValueKind.Null, (await HomeAsync(p, c)).ValueKind);
        await Task.WhenAll(Enumerable.Range(0, 5).Select(_ => p.Http.PostAsJsonAsync("/api/v1/realtime/tickets", new { characterId = c }).DataAsync(201)));
        Assert.Equal(JsonValueKind.Object, (await HomeAsync(p, c)).ValueKind); Assert.Equal(1, await RealmFixture.ScalarAsync<long>("SELECT count(*) FROM parcel_ownership WHERE character_id = $1", c)); Assert.Equal(1, await RealmFixture.ScalarAsync<long>("SELECT count(*) FROM bank_accounts WHERE character_id = $1", c));
    }

    [Fact]
    public async Task The_first_day_starts_at_home_and_the_house_can_be_used()
    {
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); var lot = Map.Lots[Map.IndexOf((await HomeAsync(p, c)).GetProperty("parcelId").GetGuid())];
        async Task<Bot> Connect(Player who, Guid character) { var ticket = (await who.Http.PostAsJsonAsync("/api/v1/realtime/tickets", new { characterId = character }).DataAsync(201)).GetProperty("ticket").GetString(); return new Bot(await realm.App.Server.CreateWebSocketClient().ConnectAsync(new($"ws://localhost/ws?ticket={ticket}"), CancellationToken.None), Map); }
        using var me = await Connect(p, c); var hello = await me.UntilAsync("hello"); Assert.Equal(HomeService.Gate(lot).X, me.X, 1); Assert.Equal(HomeService.Gate(lot).Z, me.Z, 1);
        Assert.Contains(hello.GetProperty("homes").EnumerateArray(), h => h[0].GetInt32() == Map.IndexOf(lot.ParcelId));
        await me.EnterAsync(lot); var stations = me.Room!.Stations;
        var chair = stations.First(s => s.Action == "sit"); await me.ToAsync(chair.X, chair.Z); await me.SendAsync(new { t = "u" }); await me.UntilAsync("seat");
        await me.UntilAsync("s"); me.X = chair.X; me.Z = chair.Z;   // standing up puts a person beside the chair again
        // Whichever way the person turns first, they step out in front of the chair and never between it and the wall.
        var turn = 8000; foreach (var seat in stations.Where(s => s.Action == "sit")) foreach (var (dx, dz) in new[] { (1, 0), (-1, 0), (0, 1), (0, -1) })
        {
            await me.ToAsync(seat.X, seat.Z); await me.SendAsync(new { t = "u" }); await me.UntilAsync("seat"); var step = ++turn; await me.SendAsync(new { t = "i", q = step, x = dx, z = dz, p = 1 });
            var stood = await me.UntilAsync("s", m => m.GetProperty("q").GetInt32() == step); me.X = stood.GetProperty("x").GetDouble(); me.Z = stood.GetProperty("z").GetDouble(); me.Continue(step); turn += 200; Assert.InRange(Math.Sqrt(Math.Pow(me.X - seat.X, 2) + Math.Pow(me.Z - seat.Z, 2)), 0, 0.1);
        }
        var light = stations.Single(s => s.Action == "light");
        await me.ToAsync(light.X, light.Z); await me.SendAsync(new { t = "u" }); Assert.False((await me.UntilAsync("light")).GetProperty("on").GetBoolean()); await me.UntilAsync("s");
        for (var i = 0; i < 20 && await RealmFixture.ScalarAsync<bool>("SELECT lights_on FROM homes WHERE parcel_id = $1", lot.ParcelId); i++) await Task.Delay(100);
        Assert.False(await RealmFixture.ScalarAsync<bool>("SELECT lights_on FROM homes WHERE parcel_id = $1", lot.ParcelId));
        // Another player stays outside.
        var (guest, _, _) = await ArriveAsync(lot); using var _g = guest; await guest.SendAsync(new { t = "u" }); Assert.Contains("nhà riêng", (await guest.UntilAsync("notice")).GetProperty("text").GetString());
    }

    [Fact]
    public async Task A_new_house_appears_for_people_already_in_the_city()
    {
        var (watcher, _, _) = await ArriveAsync(Map.Lots.Single(l => l.Kind == "bank")); using var _w = watcher; var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); var lot = Map.IndexOf((await HomeAsync(p, c)).GetProperty("parcelId").GetGuid());
        await watcher.UntilAsync("home", m => m.GetProperty("home")[0].GetInt32() == lot);
    }

    [Fact]
    public async Task Bank_money_moves_only_as_the_server_allows()
    {
        var (a, b) = (await realm.RegisterAsync(), await realm.RegisterAsync()); var (ca, cb) = (await RealmFixture.CreateCharacterAsync(a), await RealmFixture.CreateCharacterAsync(b)); var cash = await CashAsync(ca); var key = Guid.NewGuid().ToString();
        await Task.WhenAll(Enumerable.Range(0, 5).Select(_ => BankAsync(a, ca, "deposit", new { amount = 30_000 }, key).DataAsync())); Assert.Equal((cash - 30_000, 30_000L), (await CashAsync(ca), await SavingsAsync(a, ca)));   // one key, one movement
        await BankAsync(a, ca, "deposit", new { amount = 31_000 }, key).FailsAsync(409, "idempotency_mismatch");
        await BankAsync(a, ca, "withdraw", new { amount = 30_001 }).FailsAsync(409, "insufficient_funds"); await BankAsync(a, ca, "deposit", new { amount = -500 }).FailsAsync(400, "invalid_request"); await BankAsync(a, ca, "withdraw", new { amount = 5_000 }).DataAsync();
        var number = (await b.Http.GetAsync($"/api/v1/characters/{cb}/bank").DataAsync()).GetProperty("accountNumber").GetString();
        await BankAsync(a, ca, "transfer", new { accountNumber = number, amount = 10_000, note = "tiền cà phê" }).DataAsync(); Assert.Equal((15_000L, 10_000L), (await SavingsAsync(a, ca), await SavingsAsync(b, cb)));
        await BankAsync(a, ca, "transfer", new { accountNumber = number, amount = 15_001 }).FailsAsync(409, "insufficient_funds"); await BankAsync(a, ca, "transfer", new { accountNumber = "970400000000", amount = 100 }).FailsAsync(404, "not_found"); await BankAsync(b, ca, "withdraw", new { amount = 100 }).FailsAsync(404, "not_found");
        // Twenty withdrawals at once cannot take more than there is.
        var results = await Task.WhenAll(Enumerable.Range(0, 20).Select(_ => BankAsync(a, ca, "withdraw", new { amount = 1_000 }))); Assert.Equal(15, results.Count(r => r.IsSuccessStatusCode)); Assert.Equal(0, await SavingsAsync(a, ca));
        Assert.Equal(10_000, (await b.Http.GetAsync($"/api/v1/characters/{cb}/bank").DataAsync()).GetProperty("week").GetProperty("income").GetInt64());
        Assert.Equal(0m, await RealmFixture.ScalarAsync<decimal>("SELECT sum(balance) FROM ledger_accounts"));
    }

    [Fact]
    public async Task The_database_refuses_free_land_without_a_grant()
    {
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p);
        var error = await Assert.ThrowsAsync<PostgresException>(() => RealmFixture.ExecuteAsync(RealmFixture.AppConnection, $"""
            WITH o AS (SELECT o.id, o.parcel_id FROM parcel_ownership o JOIN property_listings l ON l.parcel_id = o.parcel_id AND l.status = 'active' WHERE o.released_at IS NULL AND o.owner_type = 'government' ORDER BY o.id LIMIT 1) SELECT set_config('realm.from', id::text, true), set_config('realm.parcel', parcel_id::text, true) FROM o;
            UPDATE parcel_ownership SET released_at = now() WHERE id = current_setting('realm.from')::uuid;
            INSERT INTO parcel_ownership(id, parcel_id, owner_type, character_id) VALUES ('{c}', current_setting('realm.parcel')::uuid, 'character', '{c}');
            INSERT INTO property_transactions(parcel_id, type, from_ownership_id, to_ownership_id, price, tax) VALUES (current_setting('realm.parcel')::uuid, 'starter_grant', current_setting('realm.from')::uuid, '{c}', 0, 0);
            """)); Assert.Equal("23514", error.SqlState);
        await Assert.ThrowsAsync<PostgresException>(() => RealmFixture.ExecuteAsync(RealmFixture.AppConnection, $"UPDATE starter_grants SET character_id = character_id WHERE character_id = '{c}'"));
    }
}
