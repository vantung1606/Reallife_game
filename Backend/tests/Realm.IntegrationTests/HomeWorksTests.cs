using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Realm.Api.City;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Realm.IntegrationTests;

/// <summary>Styles, tall houses, diamonds that shorten the work, and the handbook.</summary>
public sealed partial class WorkTests
{
    private static Task GiveGemsAsync(Guid c, int gems) => SqlAsync($"INSERT INTO gem_wallets(user_id) SELECT user_id FROM characters WHERE id = '{c}' ON CONFLICT DO NOTHING; INSERT INTO gem_entries(user_id, character_id, amount, kind, key) SELECT user_id, id, {gems}, 'top_up', 'test-' || gen_random_uuid() FROM characters WHERE id = '{c}'");
    private static Task GiveMoneyAsync(Guid c, long cents) => SqlAsync($"WITH t AS (INSERT INTO ledger_transactions(kind, idempotency_scope, idempotency_key, description) VALUES ('starting_grant', 'test', gen_random_uuid()::text, 'test') RETURNING id) INSERT INTO ledger_entries(transaction_id, account_id, amount, balance_after) SELECT t.id, a.id, CASE a.code WHEN 'ISSUANCE' THEN -{cents} ELSE {cents} END, 0 FROM t, ledger_accounts a WHERE a.code = 'ISSUANCE' OR a.id = (SELECT ledger_account_id FROM wallets WHERE character_id = '{c}')");
    private static Task<JsonElement> SpeedAsync(Player p, Guid c) => p.Http.GetAsync($"/api/v1/characters/{c}/home/speed").DataAsync();
    private static object Hurry(JsonElement view, int percent, int? gems = null) { var w = view.GetProperty("work"); return new { percent, expectedGems = gems ?? w.GetProperty("options").EnumerateArray().Single(o => o.GetProperty("percent").GetInt32() == percent).GetProperty("gems").GetInt32(), endsAt = w.GetProperty("endsAt").GetString() }; }
    private void Slowly(string? seconds) => realm.App.Services.GetRequiredService<IConfiguration>()["Realm:BuildSeconds"] = seconds;
    private static double Left(JsonElement view) { var w = view.GetProperty("work"); return (w.GetProperty("endsAt").GetDateTime() - w.GetProperty("now").GetDateTime()).TotalSeconds; }

    [Fact]
    public async Task Diamonds_shorten_the_work_and_are_taken_once()
    {
        var (p, c, home) = await OwnerAsync(); Assert.Equal(JsonValueKind.Null, (await SpeedAsync(p, c)).GetProperty("work").ValueKind); Slowly("7200");
        try { await BuildAsync(p, c, "upgrade", new { expectedPrice = 30_000 }).DataAsync(); } finally { Slowly("1"); }
        var view = await SpeedAsync(p, c); Assert.Equal(0, view.GetProperty("balance").GetInt32()); Assert.InRange(Left(view), 7100, 7200); Assert.Equal(4, view.GetProperty("work").GetProperty("options").GetArrayLength());
        // Without diamonds nothing happens, and the player hears how many are missing.
        await BuildAsync(p, c, "speed", Hurry(view, 50)).FailsAsync(409, "insufficient_gems"); Assert.InRange(Left(await SpeedAsync(p, c)), 7000, 7200);
        await GiveGemsAsync(c, 100); view = await SpeedAsync(p, c); await BuildAsync(p, c, "speed", Hurry(view, 25, 1)).FailsAsync(409, "price_changed"); await BuildAsync(p, c, "speed", new { percent = 33, expectedGems = 99, endsAt = view.GetProperty("work").GetProperty("endsAt").GetString() }).FailsAsync(400, "invalid_request");
        // Pressed again and again, with one key or with many: one payment.
        var gems = view.GetProperty("work").GetProperty("options")[1].GetProperty("gems").GetInt32(); var key = Guid.NewGuid().ToString();
        var presses = await Task.WhenAll(Enumerable.Range(0, 8).Select(k => BuildAsync(p, c, "speed", Hurry(view, 50), k < 4 ? key : null))); Assert.All(presses, r => Assert.True(r.StatusCode is HttpStatusCode.OK or HttpStatusCode.Conflict));
        view = await SpeedAsync(p, c); Assert.Equal(100 - gems, view.GetProperty("balance").GetInt32()); Assert.InRange(Left(view), 3500, 3601); Assert.Equal(1L, await RealmFixture.ScalarAsync<long>($"SELECT count(*) FROM work_speedups s JOIN home_works w ON w.id = s.home_work_id WHERE w.character_id = '{c}'"));
        // Nobody else touches it.
        var stranger = await realm.RegisterAsync(); var other = await RealmFixture.CreateCharacterAsync(stranger); await BuildAsync(stranger, c, "speed", Hurry(view, 100)).FailsAsync(404, "not_found"); await GiveGemsAsync(other, 500); await BuildAsync(stranger, other, "speed", Hurry(view, 100)).FailsAsync(409, "finished");
        // The rest at once; the house is handed over by the same people who would have finished it later.
        var rest = view.GetProperty("work").GetProperty("options")[3].GetProperty("gems").GetInt32(); await BuildAsync(p, c, "speed", Hurry(view, 100)).DataAsync(); await WaitForLevelAsync(p, c, 2); Assert.Equal(100 - gems - rest, (await SpeedAsync(p, c)).GetProperty("balance").GetInt32());
        await BuildAsync(p, c, "speed", Hurry(view, 100)).FailsAsync(409, "finished");
        var office = await p.Http.GetAsync($"/api/v1/characters/{c}/home/works").DataAsync(); var done = office.GetProperty("history")[0]; Assert.Equal(2, done.GetProperty("boosts").GetArrayLength()); Assert.NotEqual(JsonValueKind.Null, done.GetProperty("finishedAt").ValueKind); Assert.Equal(home.GetProperty("furniture").GetArrayLength(), (await HomeAsync(p, c)).GetProperty("furniture").GetArrayLength());
    }

    [Fact]
    public async Task Another_style_changes_the_house_and_nothing_in_it()
    {
        var (p, c, home) = await OwnerAsync(); var index = Map.IndexOf(home.GetProperty("parcelId").GetGuid()); Slowly("1"); Assert.Equal(0, home.GetProperty("style").GetInt32()); var cash = await CashAsync(c);
        await BuildAsync(p, c, "style", new { style = 99, expectedPrice = 1 }).FailsAsync(404, "not_found"); await BuildAsync(p, c, "style", new { style = 0, expectedPrice = 8000 }).FailsAsync(409, "same_style"); await BuildAsync(p, c, "style", new { style = 8, expectedPrice = 40_000 }).FailsAsync(409, "not_ready"); await BuildAsync(p, c, "style", new { style = 2, expectedPrice = 1 }).FailsAsync(409, "price_changed"); Assert.Equal(cash, await CashAsync(c));
        var during = await BuildAsync(p, c, "style", new { style = 2, expectedPrice = 18_000 }).DataAsync(); Assert.Equal("style", during.GetProperty("work").GetProperty("kind").GetString()); Assert.Equal(0, during.GetProperty("style").GetInt32()); await BuildAsync(p, c, "upgrade", new { expectedPrice = 30_000 }).FailsAsync(409, "already_building");
        async Task<JsonElement> StyledAsync(int style) { for (var i = 0; i < 100; i++) { var h = await HomeAsync(p, c); if (h.GetProperty("style").GetInt32() == style) return h; await Task.Delay(100); } Assert.Fail("The style did not change."); return default; }
        var after = await StyledAsync(2); Assert.Equal(cash - 18_000, await CashAsync(c)); Assert.Equal(home.GetProperty("furniture").ToString(), after.GetProperty("furniture").ToString()); Assert.Equal(home.GetProperty("plans").ToString(), after.GetProperty("plans").ToString()); Assert.Equal(home.GetProperty("look").ToString(), after.GetProperty("look").ToString());
        await UntilAsync(() => Get<Realm.Api.Homes.HomeRegistry>().Of(index)!.Style == 2, "Others do not see the new style.");
        // The style stays when the house grows, and may be given up again.
        await BuildAsync(p, c, "upgrade", new { expectedPrice = 30_000 }).DataAsync(); await WaitForLevelAsync(p, c, 2); Assert.Equal(2, (await HomeAsync(p, c)).GetProperty("style").GetInt32()); await BuildAsync(p, c, "style", new { style = 0, expectedPrice = 8_000 }).DataAsync(); await StyledAsync(0);
        Assert.Equal(0m, await RealmFixture.ScalarAsync<decimal>("SELECT sum(balance) FROM ledger_accounts"));
    }

    [Fact]
    public async Task A_fourth_and_fifth_storey_need_more_than_money()
    {
        var (p, c, home) = await OwnerAsync(); var parcel = home.GetProperty("parcelId").GetGuid(); Slowly("1"); await GiveMoneyAsync(c, 5_000_000);
        foreach (var (level, price) in new[] { (2, 30_000), (3, 90_000), (4, 200_000), (5, 450_000) }) { await BuildAsync(p, c, "upgrade", new { expectedPrice = price }).DataAsync(); await WaitForLevelAsync(p, c, level); }
        home = await HomeAsync(p, c); Assert.Equal(3, home.GetProperty("plans").GetArrayLength());
        // A chair where the new stairs will begin, and too few walls on the second floor.
        var top = new Drawing(home, 2) { Cost = await RealmFixture.ScalarAsync<long>("SELECT reference_price FROM household_items WHERE code = 'chair'") }; top.Items.Add(Drawing.New("chair", 3.8, -4.5)); await BuildAsync(p, c, "design", top.Body()).DataAsync();
        var bare = new Drawing(home, 1); bare.Walls.Clear(); bare.Doors.Clear(); await BuildAsync(p, c, "design", bare.Body()).DataAsync();
        async Task<Dictionary<string, JsonElement>> ChecksAsync() => (await p.Http.GetAsync($"/api/v1/characters/{c}/home/works").DataAsync()).GetProperty("next").GetProperty("checks").EnumerateArray().ToDictionary(k => k.GetProperty("code").GetString()!);
        var checks = await ChecksAsync(); Assert.False(checks["structure"].GetProperty("ok").GetBoolean()); Assert.False(checks["life"].GetProperty("ok").GetBoolean()); Assert.True(checks["floors"].GetProperty("ok").GetBoolean()); Assert.Contains("1 món", checks["keep"].GetProperty("text").GetString());
        var cash = await CashAsync(c); await BuildAsync(p, c, "upgrade", new { expectedPrice = 700_000 }).FailsAsync(409, "not_ready");
        home = await HomeAsync(p, c); var walls = new Drawing(home, 1); walls.Walls.Add([-4.2, -3, 4.2, -3]); walls.Walls.Add([0, -3, 0, 3.7]); walls.Doors.Add([-2.1, -3]); walls.Doors.Add([2.1, -3]); walls.Cost = (long)Math.Round(15.1 * 1500) + 6000; await BuildAsync(p, c, "design", walls.Body()).DataAsync(); await BuildAsync(p, c, "upgrade", new { expectedPrice = 700_000 }).FailsAsync(409, "not_ready"); Assert.Equal(cash - walls.Cost, await CashAsync(c));
        await SqlAsync($"UPDATE character_stats SET value = 1500 WHERE character_id = '{c}' AND stat_key = 'career_xp'"); await BuildAsync(p, c, "upgrade", new { expectedPrice = 700_000 }).DataAsync(); await WaitForLevelAsync(p, c, 6);
        home = await HomeAsync(p, c); Assert.Equal(4, home.GetProperty("plans").GetArrayLength()); var chairs = home.GetProperty("furniture").EnumerateArray().Where(f => f.GetProperty("code").GetString() == "chair").ToArray(); Assert.Equal(4, chairs.Length); Assert.Single(chairs, f => f.GetProperty("parcelId").ValueKind == JsonValueKind.Null);   // in storage, not gone
        for (var k = 0; k < 50 && Map.Lots[Map.IndexOf(parcel)].Building!.Floors != 4; k++) await Task.Delay(50); /* the map follows the database a moment later */ Assert.Equal(4, Map.Lots[Map.IndexOf(parcel)].Building!.Floors);
        // The rules of the city decide about the fifth.
        await SqlAsync($"UPDATE zoning_rules SET max_floors = 3 WHERE code = 'R1'"); try { await BuildAsync(p, c, "upgrade", new { expectedPrice = 1_000_000 }).FailsAsync(409, "not_ready"); await SqlAsync("UPDATE zoning_rules SET max_floors = 5 WHERE code = 'R1'"); await BuildAsync(p, c, "upgrade", new { expectedPrice = 1_000_000 }).DataAsync(); await WaitForLevelAsync(p, c, 7); } finally { await SqlAsync("UPDATE zoning_rules SET max_floors = 4 WHERE code = 'R1'"); }
        await BuildAsync(p, c, "upgrade", new { expectedPrice = 0 }).FailsAsync(409, "top_level"); home = await HomeAsync(p, c); var attic = new Drawing(home, 4) { Cost = 34_000 }; attic.Items.Add(Drawing.New("bed", 2, 0)); await BuildAsync(p, c, "design", attic.Body()).DataAsync();
        // Every storey has its stairs and can be entered from the one below.
        var rooms = realm.App.Services.GetRequiredService<Realm.Api.Realtime.Activities>(); for (var f = 0; f < 5; f++) { var actions = rooms.Room(Map.IndexOf(parcel) + 1 + f * 10_000).Stations.Select(s => s.Action).ToArray(); Assert.Equal(f < 4, actions.Contains("up")); Assert.Equal(f > 0, actions.Contains("down")); }
    }

    [Fact]
    public async Task Diamonds_also_hurry_a_building_on_ones_own_land()
    {
        var (p, c, lot) = await LandlordAsync("R1", "house"); var index = Map.IndexOf(lot.ParcelId); var works = Get<Developments>(); var type = Realm.Domain.BuildingType.Of("townhouses")!; var (g, floors) = CityOffice.Best(works.PlotOf(lot), new Realm.Domain.ZoneRule("R1", 4, 60), type)!.Value; var path = $"/characters/{c}/estate/{lot.ParcelId}"; Slowly("3600");
        try { await PostAsync(p, path + "/build", Body(new BuildRequest("townhouses", floors, g.X0, g.Z0, g.X1, g.Z1, 0), Realm.Domain.LandRules.Cost(type, g, floors))).DataAsync(); } finally { Slowly("1"); }
        await GiveGemsAsync(c, 500); Task<JsonElement> LookAsync() => p.Http.GetAsync($"/api/v1{path}/speed").DataAsync(); var view = await LookAsync(); var end = Map.Lots[index].Site!.End;
        var stranger = await realm.RegisterAsync(); var other = await RealmFixture.CreateCharacterAsync(stranger); await GiveGemsAsync(other, 500); await PostAsync(stranger, $"/characters/{other}/estate/{lot.ParcelId}/speed", Hurry(view, 100)).FailsAsync(409, "finished"); Assert.Equal(500, (await SpeedAsync(stranger, other)).GetProperty("balance").GetInt32());
        await PostAsync(p, path + "/speed", Hurry(view, 50)).DataAsync(); view = await LookAsync(); Assert.InRange(Left(view), 1750, 1801); Assert.InRange(end - Map.Lots[index].Site!.End, 1_750_000, 1_801_000);   // everybody near sees the new end
        await PostAsync(p, path + "/speed", Hurry(view, 100)).DataAsync(); await UntilAsync(() => Map.Lots[index].Building is not null, "The building was not finished."); await PostAsync(p, path + "/speed", Hurry(view, 100)).FailsAsync(409, "finished");
    }

    [Fact]
    public async Task The_handbook_remembers_what_was_explained()
    {
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); var url = $"/api/v1/characters/{c}/guides"; async Task<(string, int)> OfAsync(string code) { var g = (await p.Http.GetAsync(url).DataAsync()).EnumerateArray().Single(q => q.GetProperty("code").GetString() == code); return (g.GetProperty("status").GetString()!, g.GetProperty("step").GetInt32()); }
        Assert.Equal(("new", 0), await OfAsync("floor")); await p.Http.PutAsJsonAsync($"{url}/floor", new { status = "active", step = 2 }).DataAsync(); Assert.Equal(("active", 2), await OfAsync("floor")); await p.Http.PutAsJsonAsync($"{url}/floor", new { status = "done", step = 5 }).DataAsync();
        await p.Http.PutAsJsonAsync($"{url}/floor", new { status = "active", step = 0 }).DataAsync(); Assert.Equal("done", (await OfAsync("floor")).Item1); Assert.Equal(("new", 0), await OfAsync("speed"));
        await p.Http.PutAsJsonAsync($"{url}/nothing", new { status = "done", step = 0 }).FailsAsync(404, "not_found"); await p.Http.PutAsJsonAsync($"{url}/speed", new { status = "maybe", step = 0 }).FailsAsync(400, "invalid_request"); await (await realm.RegisterAsync()).Http.GetAsync(url).FailsAsync(404, "not_found");
    }
}
