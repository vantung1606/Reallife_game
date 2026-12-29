using System.Text.Json;
using Realm.Api.Community;
using Realm.Api.Realtime;
using Xunit;

namespace Realm.IntegrationTests;

/// <summary>Clubs, rooms, the market between players, rankings, savings and loans.</summary>
public sealed partial class WorkTests
{
    private async Task<(Player P, Guid C)> CitizenAsync() { var p = await realm.RegisterAsync(); return (p, await RealmFixture.CreateCharacterAsync(p)); }
    private static Task<HttpResponseMessage> SendAsync(Player p, Guid c, string path, object body, string? key = null) => PostAsync(p, $"/characters/{c}/{path}", body, key ?? Guid.NewGuid().ToString());
    private static Task<JsonElement> SeeAsync(Player p, Guid c, string path) => p.Http.GetAsync($"/api/v1/characters/{c}/{path}").DataAsync();
    private static Task FriendsAsync(Guid a, Guid b) => SqlAsync($"INSERT INTO friendships(character_a, character_b, requested_by, status) VALUES (least('{a}'::uuid, '{b}'::uuid), greatest('{a}'::uuid, '{b}'::uuid), '{a}', 'accepted')");
    private static Task<decimal> TotalAsync() => RealmFixture.ScalarAsync<decimal>("SELECT sum(balance) FROM ledger_accounts");

    [Fact]
    public async Task A_club_has_a_leader_a_purse_and_a_room_of_its_own()
    {
        var (a, ca) = await CitizenAsync(); var (b, cb) = await CitizenAsync(); var (d, cd) = await CitizenAsync(); var name = "Hội " + Guid.NewGuid().ToString("N")[..8]; var cash = await CashAsync(ca);
        await SendAsync(a, ca, "clubs", new { @do = "found", name = "Hội địt", motto = "", emblem = 1, open = false }).FailsAsync(400, "invalid_request"); var key = Guid.NewGuid().ToString(); var tries = await Task.WhenAll(Enumerable.Range(0, 3).Select(_ => SendAsync(a, ca, "clubs", new { @do = "found", name, motto = "Câu cá cuối tuần", emblem = 3, open = false }, key))); Assert.Equal(1, tries.Count(t => t.IsSuccessStatusCode)); Assert.Equal(cash - ClubService.Price, await CashAsync(ca));
        var club = (await SeeAsync(a, ca, "clubs")).GetProperty("mine").GetProperty("id").GetGuid(); await SendAsync(b, cb, "clubs", new { @do = "found", name, motto = "", emblem = 1, open = true }).FailsAsync(409, "name_taken"); await SendAsync(b, cb, "rooms/club", new { text = "cho vào với" }).FailsAsync(409, "no_club");
        // A closed club: one asks, an officer lets in.
        await SendAsync(b, cb, $"clubs/{club}", new { @do = "join" }).DataAsync(); await SendAsync(b, cb, $"clubs/{club}", new { @do = "accept", who = cb }).FailsAsync(403, "not_allowed"); await SendAsync(a, ca, $"clubs/{club}", new { @do = "accept", who = cb }).DataAsync(); await SendAsync(a, ca, $"clubs/{club}", new { @do = "accept", who = cb }).FailsAsync(404, "not_found");
        await SendAsync(b, cb, "rooms/club", new { text = "Chào cả hội, đéo hiểu sao vui thế" }).DataAsync(); var heard = await SeeAsync(a, ca, "rooms/club"); Assert.Equal("Chào cả hội, *** hiểu sao vui thế", heard[0].GetProperty("text").GetString()); await d.Http.GetAsync($"/api/v1/characters/{cd}/rooms/club").FailsAsync(409, "no_club");
        // The purse: everybody gives, only the leader awards, never more than there is.
        await SendAsync(b, cb, $"clubs/{club}", new { @do = "give", amount = 30_000 }).DataAsync(); await SendAsync(b, cb, $"clubs/{club}", new { @do = "award", who = ca, amount = 1_000 }).FailsAsync(403, "not_allowed"); await SendAsync(a, ca, $"clubs/{club}", new { @do = "award", who = cb, amount = 90_000 }).FailsAsync(409, "insufficient_funds"); cash = await CashAsync(cb); await SendAsync(a, ca, $"clubs/{club}", new { @do = "award", who = cb, amount = 10_000 }).DataAsync(); Assert.Equal(cash + 10_000, await CashAsync(cb)); await SendAsync(d, cd, $"clubs/{club}", new { @do = "give", amount = 1_000 }).FailsAsync(403, "not_allowed");
        await SendAsync(a, ca, $"clubs/{club}", new { @do = "leave" }).FailsAsync(409, "leader"); await SendAsync(a, ca, $"clubs/{club}", new { @do = "role", who = cb, role = "leader" }).DataAsync(); await SendAsync(b, cb, $"clubs/{club}", new { @do = "kick", who = ca }).DataAsync(); cash = await CashAsync(cb); await SendAsync(b, cb, $"clubs/{club}", new { @do = "leave" }).DataAsync(); Assert.Equal(cash + 20_000, await CashAsync(cb)); Assert.Equal(JsonValueKind.Null, (await SeeAsync(b, cb, "clubs")).GetProperty("mine").ValueKind); Assert.Equal(0m, await TotalAsync());
    }

    [Fact]
    public async Task What_is_offered_is_sold_once_and_a_present_arrives()
    {
        var (a, ca) = await CitizenAsync(); var (b, cb) = await CitizenAsync(); var (d, cd) = await CitizenAsync(); await SqlAsync($"INSERT INTO character_goods VALUES ('{ca}', 'dua_hau', 10)"); int Bag(JsonElement m, string code) => m.GetProperty("bag").EnumerateArray().Where(x => x.GetProperty("code").GetString() == code).Sum(x => x.GetProperty("quantity").GetInt32());
        object Offer(int quantity, long price, Guid? to = null) => new { kind = "goods", code = "dua_hau", quality = 1, quantity, price, @for = to }; await SendAsync(a, ca, "market", Offer(11, 60_000)).FailsAsync(409, "not_enough"); await SendAsync(a, ca, "market", Offer(1, 99_000)).FailsAsync(409, "bad_price"); await SendAsync(a, ca, "market", Offer(-3, 5_000)).FailsAsync(400, "invalid_request"); await SendAsync(a, ca, "market", Offer(1, 0)).FailsAsync(400, "invalid_request"); await SendAsync(a, ca, "market", Offer(1, 0, cb)).FailsAsync(409, "not_friends");
        var key = Guid.NewGuid().ToString(); foreach (var r in await Task.WhenAll(Enumerable.Range(0, 4).Select(_ => SendAsync(a, ca, "market", Offer(4, 20_000), key)))) r.EnsureSuccessStatusCode(); var seen = await SeeAsync(a, ca, "market"); Assert.Equal(6, Bag(seen, "dua_hau")); var offer = (await SeeAsync(b, cb, "market")).GetProperty("offers").EnumerateArray().First(o => o.GetProperty("code").GetString() == "dua_hau").GetProperty("id").GetGuid();
        await SendAsync(a, ca, $"market/{offer}/buy", new { expected = 20_000 }).FailsAsync(409, "own_offer"); await SendAsync(b, cb, $"market/{offer}/buy", new { expected = 10_000 }).FailsAsync(409, "price_changed"); var (sa, sb, sd) = (await CashAsync(ca), await CashAsync(cb), await CashAsync(cd));
        var race = await Task.WhenAll(SendAsync(b, cb, $"market/{offer}/buy", new { expected = 20_000 }), SendAsync(d, cd, $"market/{offer}/buy", new { expected = 20_000 }), SendAsync(d, cd, $"market/{offer}/buy", new { expected = 20_000 })); Assert.Contains(race, r => r.IsSuccessStatusCode); Assert.Equal(sa + 19_000, await CashAsync(ca)); Assert.Equal(sb + sd - 20_000, await CashAsync(cb) + await CashAsync(cd)); Assert.Equal(4, Bag(await SeeAsync(b, cb, "market"), "dua_hau") + Bag(await SeeAsync(d, cd, "market"), "dua_hau")); await a.Http.DeleteAsync($"/api/v1/characters/{ca}/market/{offer}").FailsAsync(409, "gone");
        // A present to a friend; an offer for one person is hidden from others; taking an offer back returns the goods.
        await FriendsAsync(ca, cb); var had = Bag(await SeeAsync(b, cb, "market"), "dua_hau"); await SendAsync(a, ca, "market", Offer(2, 0, cb)).DataAsync(); Assert.Equal(had + 2, Bag(await SeeAsync(b, cb, "market"), "dua_hau")); await SendAsync(a, ca, "market", Offer(1, 6_000, cb)).DataAsync(); JsonElement Mine(JsonElement m) => m.GetProperty("offers").EnumerateArray().FirstOrDefault(o => o.GetProperty("code").GetString() == "dua_hau"); Assert.Equal(JsonValueKind.Undefined, Mine(await SeeAsync(d, cd, "market")).ValueKind); var mine = Mine(await SeeAsync(b, cb, "market")).GetProperty("id").GetGuid(); await SendAsync(d, cd, $"market/{mine}/buy", new { expected = 6_000 }).FailsAsync(409, "gone"); await a.Http.DeleteAsync($"/api/v1/characters/{ca}/market/{mine}").DataAsync(); Assert.Equal(4, Bag(await SeeAsync(a, ca, "market"), "dua_hau"));
        // A fish: gone from the basket while it is offered, in the ranking of whoever caught it.
        var fish = await RealmFixture.ScalarAsync<Guid>("INSERT INTO fish_catches(character_id, species_code, water, length_mm, weight_g, price) SELECT $1, code, waters[1], 900, 99000000, 5000 FROM fish_species LIMIT 1 RETURNING id", ca); await SendAsync(a, ca, "market", new { kind = "fish", quality = 1, fish, quantity = 1, price = 6_000 }).DataAsync(); await SendAsync(a, ca, "market", new { kind = "fish", quality = 1, fish, quantity = 1, price = 6_000 }).FailsAsync(409, "not_enough"); var f = (await SeeAsync(b, cb, "market")).GetProperty("offers").EnumerateArray().First(o => o.GetProperty("kind").GetString() == "fish").GetProperty("id").GetGuid(); await SendAsync(b, cb, $"market/{f}/buy", new { expected = 6_000 }).DataAsync(); Assert.Contains((await SeeAsync(b, cb, "market")).GetProperty("bag").EnumerateArray(), x => x.GetProperty("kind").GetString() == "fish");
        var best = (await SeeAsync(a, ca, "rankings")).GetProperty("boards").EnumerateArray().First(x => x.GetProperty("code").GetString() == "fish").GetProperty("best")[0]; Assert.True(best.GetProperty("me").GetBoolean()); Assert.Equal(0m, await TotalAsync());
        // Last week is closed once and pays the first three.
        await SqlAsync($"UPDATE fish_catches SET caught_at = date_trunc('week', now() AT TIME ZONE 'Asia/Ho_Chi_Minh') AT TIME ZONE 'Asia/Ho_Chi_Minh' - interval '1 day' WHERE id = '{fish}'; DELETE FROM weekly_prizes; DELETE FROM weekly_closed"); sa = await CashAsync(ca); await Task.WhenAll(Get<Rankings>().CloseAsync(), Get<Rankings>().CloseAsync()); await Get<Rankings>().CloseAsync(); Assert.Equal(sa + Rankings.Prizes[0], await CashAsync(ca)); await SqlAsync($"DELETE FROM market_offers WHERE fish_id = '{fish}'; DELETE FROM fish_catches WHERE id = '{fish}'");
    }

    [Fact]
    public async Task Savings_earn_and_a_loan_is_paid_back()
    {
        var (a, c) = await CitizenAsync(); var cash = await CashAsync(c); await SendAsync(a, c, "credit", new { @do = "withdraw", amount = 1_000 }).FailsAsync(409, "no_savings"); await SendAsync(a, c, "credit", new { @do = "save", amount = 100_000 }).DataAsync(); await SqlAsync($"UPDATE bank_accounts SET interest_since = now() - interval '4 days' WHERE character_id = '{c}' AND type = 'savings'"); Assert.Equal(2_000, (await SeeAsync(a, c, "credit")).GetProperty("interest").GetInt64());
        var key = Guid.NewGuid().ToString(); await Task.WhenAll(Enumerable.Range(0, 4).Select(_ => SendAsync(a, c, "credit", new { @do = "withdraw", amount = 100_000 }, key))); var v = await SeeAsync(a, c, "credit"); Assert.Equal((2_000, 0), (v.GetProperty("savings").GetInt64(), v.GetProperty("interest").GetInt64())); Assert.Equal(cash, await CashAsync(c)); Assert.Equal(CreditService.Interest(CreditService.MostEarning, CreditService.MostDays), CreditService.Interest(900_000_000, 400));
        for (var i = 0; i < 4; i++) await CitizenAsync(); // Their starting money is what the five wages below stand on.
        // No work, no loan; then one loan at a time, and overdue money is taken from purse and savings.
        await SendAsync(a, c, "credit", new { @do = "borrow", amount = 10_000 }).FailsAsync(409, "no_credit"); await SqlAsync($"WITH e AS (INSERT INTO employment(character_id, job_title, hourly_wage) VALUES ('{c}', 'Thử', 100) RETURNING id) INSERT INTO salaries(employment_id, period_start, period_end, gross, tax, ledger_transaction_id) SELECT e.id, now() - interval '40 days' - n * interval '1 day', now() - interval '39 days' - n * interval '1 day', 100, 0, (SELECT id FROM ledger_transactions t WHERE NOT EXISTS (SELECT 1 FROM salaries x WHERE x.ledger_transaction_id = t.id) ORDER BY id OFFSET n LIMIT 1) FROM e, generate_series(1, 5) n");
        await SendAsync(a, c, "credit", new { @do = "borrow", amount = 60_000 }).FailsAsync(409, "bad_amount"); await SendAsync(a, c, "credit", new { @do = "borrow", amount = 50_000 }).DataAsync(); Assert.Equal(cash + 50_000, await CashAsync(c)); await SendAsync(a, c, "credit", new { @do = "borrow", amount = 20_000 }).FailsAsync(409, "has_loan"); await SendAsync(a, c, "credit", new { @do = "repay", amount = 12_500 }).DataAsync(); Assert.Equal(40_000, (await SeeAsync(a, c, "credit")).GetProperty("loan").GetProperty("outstanding").GetInt64());
        await SqlAsync($"UPDATE loans SET due_at = now() - interval '1 hour' WHERE borrower_character_id = '{c}'"); await Task.WhenAll(Get<CreditService>().CollectAsync(), Get<CreditService>().CollectAsync()); Assert.Equal(JsonValueKind.Null, (await SeeAsync(a, c, "credit")).GetProperty("loan").ValueKind); Assert.Equal(cash + 50_000 - 12_500 - 40_000, await CashAsync(c)); Assert.Equal(0m, await TotalAsync());
    }

    [Fact]
    public async Task A_motorbike_is_owned_beside_a_bicycle()
    {
        var bank = Map.Lots.First(l => l.Kind == "bank"); var (x, a, c) = await ArriveAsync(bank); using var _x = x; var cash = await CashAsync(c); Assert.True(cash >= 40_000);
        foreach (var model in new[] { "bike_urban", "moto_cub" }) (await SendAsync(a, c, "vehicle/buy", new { model, color = 1 })).EnsureSuccessStatusCode(); await SendAsync(a, c, "vehicle/buy", new { model = "moto_scooter", color = 1 }).FailsAsync(409, "already_owned"); Assert.Equal(cash - 2_500 - 14_500, await CashAsync(c));
        (await SendAsync(a, c, "vehicle/fetch", new { to = "here", category = "motorbike" })).EnsureSuccessStatusCode(); var v = await SeeAsync(a, c, "vehicle"); Assert.Equal(("bike_urban", "moto_cub"), (v.GetProperty("bike").GetProperty("model").GetString(), v.GetProperty("moto").GetProperty("model").GetString()));
        var at = v.GetProperty("moto").GetProperty("position"); var me = Get<Realm.Api.Realtime.WorldServer>().WhereIs(c)!.Value; Assert.True(Math.Abs(at.GetProperty("x").GetDouble() - me.X) + Math.Abs(at.GetProperty("z").GetDouble() - me.Z) < 100);
        // Somebody else sits down behind the owner, rides along and gets off again without stopping the owner's ride.
        var (y, _, d) = await ArriveAsync(bank); using var _y = y; var world = Get<Realm.Api.Realtime.WorldServer>(); var fleet = Get<Realm.Api.Vehicles.BicycleFleet>(); var (one, two, own) = (world.Playing(c)!, world.Playing(d)!, fleet.Of(c, true)!); var done = new TaskCompletionSource<(bool, bool, bool)>();
        one.Results.Enqueue(() => { foreach (var q in new[] { two, one }) (q.Actor.X, q.Actor.Z) = (own.State.X, own.State.Z); var early = fleet.TryMount(two); done.SetResult((early, fleet.TryMount(one), fleet.TryMount(two))); }); Assert.Equal((false, true, true), await done.Task.WaitAsync(TimeSpan.FromSeconds(10))); Assert.Same(two, own.Pillion);
        two.Results.Enqueue(() => fleet.Leave(two)); await UntilAsync(() => two.Bike is null, "Still behind the rider."); Assert.Same(one, own.Rider); one.Results.Enqueue(() => fleet.Leave(one)); await UntilAsync(() => own.Rider is null, "Still riding.");
        (await SendAsync(a, c, "vehicle/sell?category=motorbike", new { })).EnsureSuccessStatusCode(); v = await SeeAsync(a, c, "vehicle"); Assert.Equal((JsonValueKind.Null, JsonValueKind.Object), (v.GetProperty("moto").ValueKind, v.GetProperty("bike").ValueKind));
    }

    [Fact]
    public async Task A_passenger_and_a_parcel_arrive_and_are_paid_once()
    {
        var bank = Map.Lots.First(l => l.Kind == "bank"); var (x, a, c) = await ArriveAsync(bank); using var _x = x; var world = Get<Realm.Api.Realtime.WorldServer>(); var trips = Get<Realm.Api.Realtime.Trips>(); var me = world.Playing(c)!; var cash = await CashAsync(c); Task Act(Action what) { var done = new TaskCompletionSource(); me.Results.Enqueue(() => { what(); done.SetResult(); }); return done.Task.WaitAsync(TimeSpan.FromSeconds(10)); }
        // On foot nobody can be taken along; a parcel can be carried, and somewhere else it does not count.
        await Act(() => trips.Toggle(me)); Assert.Null(me.Trip); var from = Get<Realm.Api.Realtime.WorldServer>().Residents.All[0].Id; var lot = trips.Errand(me.Actor.X, me.Actor.Z)!.Value; await Act(() => trips.Carry(me, from, lot)); var p = me.Trip!; Assert.Equal("parcel", p.Kind); await Task.Delay(500); Assert.Same(p, me.Trip); await Act(() => (me.Actor.X, me.Actor.Z) = (p.X, p.Z)); await HoldsAsync(async () => await CashAsync(c) == cash + p.Fare + p.Fare / 5); Assert.Null(me.Trip); cash += p.Fare + p.Fare / 5;
        // A motorbike with a passenger: called, fetched, brought to the door.
        (await SendAsync(a, c, "vehicle/buy", new { model = "moto_cub", color = 1 })).EnsureSuccessStatusCode(); cash -= 14_500; var fleet = Get<Realm.Api.Vehicles.BicycleFleet>(); var own = fleet.Of(c, true)!; await Act(() => { (me.Actor.X, me.Actor.Z) = (own.State.X, own.State.Z); Assert.True(fleet.TryMount(me)); trips.Toggle(me); }); await UntilAsync(() => me.Trip is not null, "Nobody called."); var t = me.Trip!; Assert.Contains(t.Guest!, trips.People); Assert.InRange(t.Fare, 500, 4_000);
        await Act(() => (own.State.X, own.State.Z) = (t.Guest!.X + 3, t.Guest.Z)); await UntilAsync(() => t.Aboard, "The passenger did not get on."); Assert.Same(t.Guest, own.Guest); await Act(() => (own.State.X, own.State.Z) = (t.X, t.Z)); await HoldsAsync(async () => await CashAsync(c) == cash + t.Fare + t.Fare / 5); Assert.Null(own.Guest); await Act(() => trips.Toggle(me)); Assert.Null(me.Trip);
        Assert.Equal(2L, await RealmFixture.ScalarAsync<long>($"SELECT count(*) FROM trips WHERE character_id = '{c}'")); Assert.Equal(0m, await TotalAsync());
        // Both count for the week of the club, which is rewarded once.
        await SendAsync(a, c, "clubs", new { @do = "found", name = "Hội " + Guid.NewGuid().ToString()[..8], motto = "", emblem = 1, open = true }).DataAsync(); var goal = (await SeeAsync(a, c, "clubs")).GetProperty("mine"); Assert.Equal(0, goal.GetProperty("goal").GetProperty("points").GetInt32()); var club = goal.GetProperty("id").GetString(); await SendAsync(a, c, $"clubs/{club}", new { @do = "goal" }).FailsAsync(409, "not_yet");
        await SqlAsync($"INSERT INTO trips(id, character_id, kind, metres, fare) SELECT gen_random_uuid(), '{c}', 'ride', 100, 700 FROM generate_series(1, 30)"); await Task.WhenAll(Enumerable.Range(0, 3).Select(_ => SendAsync(a, c, $"clubs/{club}", new { @do = "goal" }))); Assert.Equal(15_000, (await SeeAsync(a, c, "clubs")).GetProperty("mine").GetProperty("fund").GetInt64());
    }

    [Fact]
    public async Task A_feast_gives_one_present_a_day()
    {
        var was = Realm.Domain.Holiday.Fixed; try
        {
            var (a, c) = await CitizenAsync(); var cash = await CashAsync(c); Realm.Domain.Holiday.Fixed = "tet"; var h = await SeeAsync(a, c, "holiday"); Assert.Equal(("tet", false), (h.GetProperty("code").GetString(), h.GetProperty("taken").GetBoolean()));
            await Task.WhenAll(Enumerable.Range(0, 4).Select(_ => SendAsync(a, c, "holiday", new { }))); Assert.Equal(cash + h.GetProperty("gift").GetInt64(), await CashAsync(c)); await SendAsync(a, c, "holiday", new { }).FailsAsync(409, "taken"); Realm.Domain.Holiday.Fixed = "none"; await SendAsync(a, c, "holiday", new { }).FailsAsync(409, "no_holiday"); Assert.Equal(0m, await TotalAsync());
        }
        finally { Realm.Domain.Holiday.Fixed = was; }
    }

    [Fact]
    public async Task A_visitor_leaves_one_heart_and_a_bicycle_gets_a_new_colour()
    {
        var (host, h) = await CitizenAsync(); var bank = Map.Lots.First(l => l.Kind == "bank"); var (x, a, c) = await ArriveAsync(bank); using var _x = x; Assert.Equal(JsonValueKind.Null, (await SeeAsync(a, c, "hearts")).ValueKind); await SendAsync(a, c, "hearts", new { }).FailsAsync(409, "no_host");
        var lot = Map.IndexOf(await RealmFixture.ScalarAsync<Guid>($"SELECT parcel_id FROM starter_grants WHERE character_id = '{h}'")); var me = Get<Realm.Api.Realtime.WorldServer>().Playing(c)!; var done = new TaskCompletionSource(); me.Results.Enqueue(() => { me.Actor.Space = lot + 1; done.SetResult(); }); await done.Task;
        Assert.Equal(0, (await SeeAsync(a, c, "hearts")).GetProperty("hearts").GetInt32()); await Task.WhenAll(Enumerable.Range(0, 3).Select(_ => SendAsync(a, c, "hearts", new { }))); var seen = await SeeAsync(a, c, "hearts"); Assert.Equal((1, true), (seen.GetProperty("hearts").GetInt32(), seen.GetProperty("given").GetBoolean())); me.Results.Enqueue(() => me.Actor.Space = 0);
        var board = (await SeeAsync(host, h, "rankings")).GetProperty("boards").EnumerateArray().First(b => b.GetProperty("code").GetString() == "home"); Assert.Equal(1, board.GetProperty("mine").GetProperty("score").GetInt64());
        (await SendAsync(a, c, "vehicle/buy", new { model = "bike_urban", color = 1 })).EnsureSuccessStatusCode(); var cash = await CashAsync(c); var key = Guid.NewGuid().ToString(); await Task.WhenAll(Enumerable.Range(0, 3).Select(_ => SendAsync(a, c, "vehicle/paint", new { category = "bicycle", color = 5 }, key)));
        Assert.Equal(cash - 3_000, await CashAsync(c)); Assert.Equal(5, (await SeeAsync(a, c, "vehicle")).GetProperty("bike").GetProperty("color").GetInt32()); Assert.Equal(5, Get<Realm.Api.Vehicles.BicycleFleet>().Of(c, false)!.State.Color); await SendAsync(a, c, "vehicle/paint", new { category = "bicycle", color = 5 }).FailsAsync(409, "same_color"); Assert.Equal(cash - 3_000, await CashAsync(c));
    }

    [Fact]
    public async Task The_whole_city_hears_and_a_banned_player_leaves()
    {
        var bank = Map.Lots.First(l => l.Kind == "bank"); var (x, p, c) = await ArriveAsync(bank); using var _x = x; var (y, q, d) = await ArriveAsync(bank); using var _y = y; await SendAsync(p, c, "rooms/city", new { text = "Có ai đi câu không?" }).DataAsync(); Assert.Equal("Có ai đi câu không?", (await y.UntilAsync("said")).GetProperty("text").GetString());
        for (var i = 0; i < 7; i++) (await SendAsync(p, c, "rooms/city", new { text = $"tin {i}" })).EnsureSuccessStatusCode(); await SendAsync(p, c, "rooms/city", new { text = "tin 9" }).FailsAsync(429, "rate_limited"); var world = Get<Realm.Api.Realtime.WorldServer>(); Assert.NotNull(world.Playing(d)); await SqlAsync($"UPDATE user_sessions SET revoked_at = now(), revoke_reason = 'logout' WHERE user_id = (SELECT user_id FROM characters WHERE id = '{d}')"); await Get<Realm.Api.Realtime.Doorman>().CheckAsync(); await UntilAsync(() => world.Playing(d) is null, "The player is still in the city."); Assert.NotNull(world.Playing(c));
    }

    [Fact]
    public async Task Somebody_in_the_street_answers_and_remembers()
    {
        var bank = Map.Lots.First(l => l.Kind == "bank"); var (bot, _, c) = await ArriveAsync(bank); using var _b = bot; var world = Get<WorldServer>(); var passers = Get<Passers>(); await UntilAsync(() => passers.People.Any(), "Nobody walks by.");
        // Put in front of somebody, whoever that is by now; they stop and answer.
        JsonElement said = default; for (var k = 0; k < 20 && said.ValueKind == JsonValueKind.Undefined; k++) { if (passers.People.Where(p => !p.Performs).MinBy(p => Math.Abs(p.X - bot.X) + Math.Abs(p.Z - bot.Z)) is not { } a) { await Task.Delay(500); continue; } var me = world.Playing(c)!.Actor; (me.X, me.Z) = (a.X + 0.8, a.Z); await TalkAsync(bot, a.Id, "hello"); try { said = await bot.UntilAsync("talk", null, 2); } catch (Exception e) when (e is TimeoutException or Xunit.Sdk.XunitException or OperationCanceledException) { } }
        Assert.Contains("chưa gặp nhau", said.GetProperty("text").GetString()); Assert.True(said.GetProperty("topics").GetArrayLength() >= 3); Assert.Equal(1L, await RealmFixture.ScalarAsync<long>("SELECT count(*) FROM npc_acquaintances WHERE character_id = $1", c)); await TalkAsync(bot, said.GetProperty("id").GetInt32(), "who"); Assert.Contains("Tôi sống ở", (await bot.UntilAsync("talk")).GetProperty("text").GetString());
    }
}
