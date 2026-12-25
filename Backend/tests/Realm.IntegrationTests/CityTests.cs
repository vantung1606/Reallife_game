using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Realm.Api.City;
using Realm.Api.Realtime;
using Realm.Api.World;

namespace Realm.IntegrationTests;

/// <summary>Building on whole plots, votes about the city, and the city growing by itself.</summary>
public sealed partial class WorkTests
{
    private T Get<T>() where T : notnull => realm.App.Services.GetRequiredService<T>();
    private void Set(string key, string value) => Get<IConfiguration>()[key] = value;
    private static async Task GiveAsync(Guid c, long amount) => await SqlAsync($"WITH t AS (INSERT INTO ledger_transactions(kind, idempotency_scope, idempotency_key, description) VALUES ('starting_grant', 'test', gen_random_uuid()::text, 'test') RETURNING id) INSERT INTO ledger_entries(transaction_id, account_id, amount, balance_after) SELECT t.id, a.id, CASE a.code WHEN 'ISSUANCE' THEN -{amount} ELSE {amount} END, 0 FROM t, ledger_accounts a WHERE a.code = 'ISSUANCE' OR a.id = (SELECT ledger_account_id FROM wallets WHERE character_id = '{c}')");
    private static async Task<HttpResponseMessage> PostAsync(Player p, string path, object body, string? key = null) { using var request = new HttpRequestMessage(HttpMethod.Post, "/api/v1" + path) { Content = JsonContent.Create(body) }; request.Headers.Add("Idempotency-Key", key ?? Guid.NewGuid().ToString()); return await p.Http.SendAsync(request); }
    private async Task<(Player P, Guid C, Lot Lot)> LandlordAsync(string zone, string style)
    {
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); await GiveAsync(c, 20_000_000);
        var ids = Map.Lots.Where(l => l.Building?.Style == style && l.Zone == zone && !Developments.Protected(l) && l.Site is null).Select(l => l.ParcelId).ToHashSet(); var offers = (await p.Http.GetAsync("/api/v1/city/lots").DataAsync()).EnumerateArray().Select((r, i) => (r, i)).Where(x => x.r[0].GetInt32() == 0 && x.r[2].ValueKind == JsonValueKind.Number && ids.Contains(Map.Lots[x.i].ParcelId)).Select(x => x.i).ToArray();
        var lot = Map.Lots[offers[^1]]; var listing = (await p.Http.GetAsync($"/api/v1/parcels/{lot.ParcelId}").DataAsync()).GetProperty("listing");
        await PostAsync(p, $"/listings/{listing.GetProperty("id").GetGuid()}/purchase", new { characterId = c, expectedPrice = listing.GetProperty("price").GetInt64() }).DataAsync(); return (p, c, lot);
    }
    private static async Task UntilAsync(Func<bool> done, string what) { for (var i = 0; i < 150; i++) { if (done()) return; await Task.Delay(100); } Assert.Fail(what); }
    private static object Body(BuildRequest b, long price) => new { b.Type, b.Floors, b.X0, b.Z0, b.X1, b.Z1, expectedPrice = price };

    [Fact]
    public async Task An_owner_replaces_a_building_and_earns_rent()
    {
        var (p, c, lot) = await LandlordAsync("R1", "house"); var index = Map.IndexOf(lot.ParcelId); var works = Get<Developments>(); var rule = new Realm.Domain.ZoneRule("R1", 4, 60); var type = Realm.Domain.BuildingType.Of("townhouses")!; var (g, floors) = CityOffice.Best(works.PlotOf(lot), rule, type)!.Value;
        var plan = new BuildRequest("townhouses", floors, g.X0, g.Z0, g.X1, g.Z1, 0); var price = Realm.Domain.LandRules.Cost(type, g, floors); var path = $"/characters/{c}/estate/{lot.ParcelId}"; var cash = await CashAsync(c); Set("Realm:BuildSeconds", "2");
        await PostAsync(p, path + "/build", Body(plan, price - 1)).FailsAsync(409, "price_changed"); await PostAsync(p, path + "/build", Body(plan with { Type = "office" }, price)).FailsAsync(409, "land_rule"); await PostAsync(p, path + "/build", Body(plan with { X0 = lot.Bounds.X0 }, price)).FailsAsync(409, "land_rule"); await PostAsync(p, path + "/build", Body(plan with { Type = "school" }, price)).FailsAsync(409, "public_only");
        var stranger = await realm.RegisterAsync(); var other = await RealmFixture.CreateCharacterAsync(stranger); await PostAsync(stranger, $"/characters/{other}/estate/{lot.ParcelId}/build", Body(plan, price)).FailsAsync(403, "not_owner"); Assert.Equal(cash, await CashAsync(c));
        // Somebody is inside, and residents live there, when the builders arrive.
        var (me, _, _) = await ArriveAsync(lot, p, c); using var _me = me; await me.EnterAsync(lot); var residents = Get<WorldServer>().Residents; var key = Guid.NewGuid().ToString();
        await PostAsync(p, path + "/build", Body(plan, price), key).DataAsync(); await PostAsync(p, path + "/build", Body(plan, price), key).DataAsync(); Assert.Equal(cash - price, await CashAsync(c));
        Assert.Equal(JsonValueKind.Null, (await me.UntilAsync("room")).GetProperty("room").ValueKind); var site = await me.UntilAsync("lots"); Assert.Equal(index, site.GetProperty("lots")[0].GetProperty("i").GetInt32()); Assert.Equal("townhouses", site.GetProperty("lots")[0].GetProperty("site").GetProperty("type").GetString());
        Assert.DoesNotContain(residents.All, r => r.Life.Home == index || r.Life.Work == index); var middle = ((g.X0 + g.X1) / 2, (g.Z0 + g.Z1) / 2); Assert.NotEqual(middle, Map.Resolve(middle.Item1, middle.Item2));
        await UntilAsync(() => Map.Lots[index].Building is not null, "The building was not finished."); Assert.Equal("shophouse", Map.Lots[index].Building!.Style); Assert.NotNull((await me.UntilAsync("lots", m => m.GetProperty("lots")[0].GetProperty("building").ValueKind == JsonValueKind.Object)).ToString());
        await me.CloseAsync(); await PlaceAsync(c, middle.Item1, Map.Lots[index].Building!.Facing > 0 ? g.Z1 + 1 : g.Z0 - 1); using (var again = (await ArriveAsync(Map.Lots[index], p, c)).Bot) { await again.EnterAsync(Map.Lots[index]); Assert.Equal("cafe", again.Room!.Style); await again.CloseAsync(); }
        // Rent grows with time, is paid once, and only to the owner.
        Set("Realm:CityDaySeconds", "0.1"); await Task.Delay(1300);
        var estate = await p.Http.GetAsync("/api/v1" + path).DataAsync(); var due = estate.GetProperty("due").GetInt64(); Assert.Equal(estate.GetProperty("daily").GetInt64() * CityEndpoints.RentDays, due); Assert.True(due > 1000); cash = await CashAsync(c); await PostAsync(stranger, $"/characters/{other}/estate/{lot.ParcelId}/rent", new { }).FailsAsync(403, "not_owner"); var rent = Guid.NewGuid().ToString(); await Task.WhenAll(Enumerable.Range(0, 4).Select(_ => PostAsync(p, path + "/rent", new { }, rent).DataAsync())); Assert.InRange(await CashAsync(c) - cash, due - 1, due + 1); Set("Realm:CityDaySeconds", "2880");
        Assert.Equal(0m, await RealmFixture.ScalarAsync<decimal>("SELECT sum(balance) FROM ledger_accounts"));
    }

    [Fact]
    public async Task Changes_for_everybody_need_a_vote()
    {
        Set("Realm:VoteSeconds", "2"); Set("Realm:BuildSeconds", "1"); var visitor = await realm.RegisterAsync(); var v = await RealmFixture.CreateCharacterAsync(visitor); await PostAsync(visitor, "/city/proposals", new { characterId = v, kind = "service", ward = 0, service = "water" }).FailsAsync(403, "rank");
        var (p, c, lot) = await LandlordAsync("R1", "house"); var parcel = lot.ParcelId; var free = Map.Lots.First(l => l.Zone == "R1" && l.Building?.Style == "house" && l.ParcelId != parcel && !Developments.Protected(l) && l.Site is null);
        await PostAsync(p, "/city/proposals", new { characterId = c, kind = "rezone", parcelId = free.ParcelId, zone = "RM" }).FailsAsync(403, "rank"); await PostAsync(p, "/city/proposals", new { characterId = c, kind = "rezone", parcelId = parcel, zone = "G1" }).FailsAsync(409, "private_land"); await PostAsync(p, "/city/proposals", new { characterId = c, kind = "rezone", parcelId = parcel, zone = "R1" }).FailsAsync(409, "same_zone");
        var cash = await CashAsync(c); var id = (await PostAsync(p, "/city/proposals", new { characterId = c, kind = "rezone", parcelId = parcel, zone = "RM", reason = "Thêm nhà ở" }).DataAsync(201)).GetProperty("id").GetGuid(); Assert.Equal(cash - Proposals.Fee, await CashAsync(c));
        await PostAsync(p, "/city/proposals", new { characterId = c, kind = "rezone", parcelId = parcel, zone = "C1" }).FailsAsync(409, "already_open"); await PostAsync(visitor, $"/city/proposals/{id}/veto", new { }).FailsAsync(403, "rank");
        await PostAsync(p, $"/city/proposals/{id}/vote", new { inFavour = true }).DataAsync(); await PostAsync(p, $"/city/proposals/{id}/vote", new { inFavour = true }).FailsAsync(409, "already_voted"); await SqlAsync($"UPDATE city_proposals SET residents_yes = 10 WHERE id = '{id}'");   // the owner's vote decides
        await UntilAsync(() => Map.Lots[Map.IndexOf(parcel)].Zone == "RM", "The zone did not change."); await PostAsync(visitor, $"/city/proposals/{id}/vote", new { inFavour = false }).FailsAsync(409, "vote_closed");
        // The other way round: neighbours are against it, so nothing changes.
        id = (await PostAsync(p, "/city/proposals", new { characterId = c, kind = "rezone", parcelId = parcel, zone = "C1" }).DataAsync(201)).GetProperty("id").GetGuid(); await SqlAsync($"UPDATE city_proposals SET residents_yes = 10 WHERE id = '{id}'"); await PostAsync(visitor, $"/city/proposals/{id}/vote", new { inFavour = false }).DataAsync();
        for (var i = 0; i < 80 && await RealmFixture.ScalarAsync<string>("SELECT status FROM city_proposals WHERE id = $1", id) == "open"; i++) await Task.Delay(100); Assert.Equal("rejected", await RealmFixture.ScalarAsync<string>("SELECT status FROM city_proposals WHERE id = $1", id)); Assert.Equal("RM", Map.Lots[Map.IndexOf(parcel)].Zone);
        // City management may propose for city land: a park that the treasury pays for.
        var user = await RealmFixture.ScalarAsync<Guid>("SELECT user_id FROM characters WHERE id = $1", c); await SqlAsync($"INSERT INTO user_roles(user_id, role_code) VALUES ('{user}', 'moderator')"); var b = free.Bounds; var park = new { type = "park", floors = 0, x0 = b.X0 + 3, z0 = b.Z0 + 3, x1 = b.X1 - 3, z1 = b.Z1 - 3 }; var state = Get<CityState>(); var green = state.Stock(free.Ward).Parks;
        id = (await PostAsync(p, "/city/proposals", new { characterId = c, kind = "public", parcelId = free.ParcelId, building = park }).DataAsync(201)).GetProperty("id").GetGuid(); await SqlAsync($"UPDATE city_proposals SET residents_yes = 15 WHERE id = '{id}'"); await UntilAsync(() => Map.Lots[Map.IndexOf(free.ParcelId)].Grounds is not null, "The park was not built.");
        Assert.True(state.Stock(free.Ward).Parks > green + 1000); var at = ((b.X0 + b.X1) / 2, (b.Z0 + b.Z1) / 2); Assert.Equal(at, Map.Resolve(at.Item1, at.Item2)); Assert.Equal(0m, await RealmFixture.ScalarAsync<decimal>("SELECT sum(balance) FROM ledger_accounts"));
        id = (await PostAsync(p, "/city/proposals", new { characterId = c, kind = "service", ward = 3, service = "water" }).DataAsync(201)).GetProperty("id").GetGuid(); await PostAsync(p, $"/city/proposals/{id}/veto", new { }).DataAsync(); Assert.Equal("vetoed", await RealmFixture.ScalarAsync<string>("SELECT status FROM city_proposals WHERE id = $1", id));
        Set("Realm:VoteSeconds", "1200");
    }

    [Fact]
    public async Task A_new_lane_opens_when_people_agree()
    {
        var (p, c, _) = await LandlordAsync("R1", "house"); var user = await RealmFixture.ScalarAsync<Guid>("SELECT user_id FROM characters WHERE id = $1", c); await SqlAsync($"INSERT INTO user_roles(user_id, role_code) VALUES ('{user}', 'moderator') ON CONFLICT DO NOTHING"); Set("Realm:VoteSeconds", "2"); Set("Realm:BuildSeconds", "1");
        var home = Map.Lots.First(l => l.Kind == "home"); await PostAsync(p, "/city/proposals", new { characterId = c, kind = "lane", parcelId = home.ParcelId }).FailsAsync(409, "land_rule"); LanePlan? lane = null;
        await using (var db = await Get<Npgsql.NpgsqlDataSource>().OpenConnectionAsync()) foreach (var l in Map.Lots.Where(l => l.Zone == "R1")) if ((lane = (await Proposals.LaneAsync(db, Map, l)).Lane) is not null) break; Assert.NotNull(lane);
        var estate = await p.Http.GetAsync($"/api/v1/characters/{c}/estate/{lane.South.ParcelId}").DataAsync(); Assert.Equal(lane.Cost, estate.GetProperty("lane").GetProperty("cost").GetInt64()); var land = estate.GetProperty("land").GetInt64(); var residents = Get<WorldServer>().Residents; Assert.Empty(Map.Passages());
        var id = (await PostAsync(p, "/city/proposals", new { characterId = c, kind = "lane", parcelId = lane.South.ParcelId }).DataAsync(201)).GetProperty("id").GetGuid(); await SqlAsync($"UPDATE city_proposals SET residents_yes = 15 WHERE id = '{id}'");
        await UntilAsync(() => Map.Passages().Count == 1, "The lane was not opened."); Assert.Equal((lane.X, lane.Z0, lane.Z1), (Map.Passages()[0].X, Map.Passages()[0].Z0, Map.Passages()[0].Z1));
        // Nothing is in the way from one street to the other, people on foot know the lane, and the land beside it is worth more.
        for (var z = lane.Z0; z <= lane.Z1; z += 0.5) Assert.Equal((lane.X, z), Map.Resolve(lane.X, z, 1.2)); var ways = residents.Population.Ways; var way = ways.Route(ways.At(lane.X, lane.Z0 + 20, -1), ways.At(lane.X, lane.Z1 - 20, 1)); Assert.True(Realm.Domain.Stroll.Length(way) < lane.Length + 40);
        Assert.True((await p.Http.GetAsync($"/api/v1/characters/{c}/estate/{lane.South.ParcelId}").DataAsync()).GetProperty("land").GetInt64() > land); Assert.All(residents.All, r => Assert.NotNull(Map.Lots[r.Life.Home].Building));
        await PostAsync(p, "/city/proposals", new { characterId = c, kind = "public", parcelId = lane.North.ParcelId, building = new { type = "park", floors = 0, x0 = 0, z0 = 0, x1 = 1, z1 = 1 } }).FailsAsync(409, "protected"); Assert.Equal(0, await RealmFixture.ScalarAsync<int>("SELECT count(*)::int FROM property_listings WHERE parcel_id = $1 AND status = 'active'", lane.North.ParcelId));
        Assert.Single((await WorldMap.LoadAsync(Get<Npgsql.NpgsqlDataSource>())).Passages()); var flow = await p.Http.GetAsync("/api/v1/city/traffic").DataAsync(); Assert.True(flow.GetArrayLength() > 40); Assert.Equal(0m, await RealmFixture.ScalarAsync<decimal>("SELECT sum(balance) FROM ledger_accounts")); Set("Realm:VoteSeconds", "1200");
    }

    [Fact]
    public async Task Days_pass_and_the_city_builds_where_people_need_it()
    {
        var office = Get<CityOffice>(); await office.Ready; var state = Get<CityState>(); Set("Realm:BuildSeconds", "0"); Set("Realm:VoteSeconds", "0.01"); var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); var day = state.Day; const string finished = "SELECT count(*)::int FROM developments WHERE finished_at IS NOT NULL"; var before = await RealmFixture.ScalarAsync<int>(finished);
        var clock = System.Diagnostics.Stopwatch.StartNew(); for (var i = 0; i < 12; i++) { await office.PassDayAsync(); await Task.Delay(1100); } Assert.Equal(day + 12, state.Day); Set("Realm:VoteSeconds", "1200");
        var view = await p.Http.GetAsync($"/api/v1/city?character={c}").DataAsync(); output.WriteLine($"{clock.Elapsed.TotalSeconds:0.0} s; {view.GetProperty("population")} people, {view.GetProperty("housing")} homes, {view.GetProperty("jobs")} jobs, quality {view.GetProperty("quality")}, work for {view.GetProperty("employment")}");
        foreach (var w in view.GetProperty("wards").EnumerateArray()) output.WriteLine($"{w.GetProperty("name")}: {w.GetProperty("population")}/{w.GetProperty("housing")}, {w.GetProperty("jobs")} jobs, q {w.GetProperty("quality")}, value {w.GetProperty("value")}, {w.GetProperty("coverage")} {w.GetProperty("levels")}"); foreach (var n in view.GetProperty("news").EnumerateArray()) output.WriteLine(n.GetProperty("body").GetString());
        Assert.Equal(11, view.GetProperty("zones").GetArrayLength()); Assert.Equal("resident", view.GetProperty("me").GetProperty("rank").GetString()); Assert.True(view.GetProperty("days").GetArrayLength() >= 12); Assert.NotEmpty(view.GetProperty("news").EnumerateArray()); Assert.True(await RealmFixture.ScalarAsync<int>(finished) > before, "Nothing was built.");
        // After all that, every resident still has a home and a job that exist.
        var residents = Get<WorldServer>().Residents; Assert.All(residents.All, r => { Assert.NotNull(Map.Lots[r.Life.Home].Building); if (r.Life.Work >= 0) Assert.NotNull(Map.Lots[r.Life.Work].Building); }); Assert.Equal(0m, await RealmFixture.ScalarAsync<decimal>("SELECT sum(balance) FROM ledger_accounts"));
        await using var db = await Get<Npgsql.NpgsqlDataSource>().OpenConnectionAsync(); var loaded = await WorldMap.LoadAsync(Get<Npgsql.NpgsqlDataSource>()); Assert.All(loaded.Lots.Zip(Map.Lots), pair => Assert.Equal(pair.Second.Starter ? pair.First.Building : pair.Second.Building, pair.First.Building));   // a restart shows the same city
    }
}
