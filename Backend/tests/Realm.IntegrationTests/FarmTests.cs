using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using Realm.Api.Farming;
using Realm.Api.Realtime;
using Realm.Domain.Farming;

namespace Realm.IntegrationTests;

/// <summary>The farm land as people walk through it.</summary>
public sealed partial class WorldTests
{
    [Fact]
    public void People_and_cars_reach_every_farm_from_the_village()
    {
        var world = Get<Realm.Api.World.WorldMap>(); void Free(double x, double z, double r) { var (ax, az) = world.Resolve(x, z, r); Assert.True(Math.Abs(ax - x) < 1e-6 && Math.Abs(az - z) < 1e-6, $"{x} {z}"); }
        for (var x = 0.0; x > FarmGround.WestX; x -= 1) Free(x, FarmGround.BoulevardZ, 1.2); foreach (var l in FarmGround.Lanes) { double mx = (l.X0 + l.X1) / 2, mz = (l.Z0 + l.Z1) / 2; if (l.X1 - l.X0 > l.Z1 - l.Z0) for (var x = Math.Max(l.X0, FarmGround.WestX) + 1; x < l.X1 - 6; x += 1) Free(x, mz, 1.2); else for (var z = l.Z0 + 2; z < l.Z1 - 1; z += 1) Free(mx, z, 1.2); }
        foreach (var e in FarmGround.Estates) { for (var d = 2.0; d > -5; d -= 0.25) Free(e.GateX, e.Line + e.Front * d, 0.35); foreach (var p in FarmGround.Plots.Where(p => p.Estate == e.Number)) for (var k = 0; k < p.Cells; k++) { var (x, z) = p.Middle(k); Free(x, z, 0.35); } }
        var b = FarmGround.Bounds; Assert.True(world.Inside(-300, 1300)); var (_, south) = world.Resolve(-300, 1557); Assert.True(south <= b.Z1); var (west, _) = world.Resolve(-900, 1300); Assert.True(west >= b.X0); foreach (var s in FarmGround.Stations) Free(s.X, s.Z, 0.35);
    }
}

/// <summary>A farm from the first plot to the money for the harvest.</summary>
public sealed partial class WorkTests
{
    private static async Task<JsonElement> FarmPostAsync(Player p, string url, object body, string? key = null) { var m = new HttpRequestMessage(HttpMethod.Post, url) { Content = JsonContent.Create(body) }; m.Headers.Add("Idempotency-Key", key ?? Guid.NewGuid().ToString()); return await p.Http.SendAsync(m).DataAsync(); }
    private static async Task RefusedAsync(Player p, string url, object body, string code) { var m = new HttpRequestMessage(HttpMethod.Post, url) { Content = JsonContent.Create(body) }; m.Headers.Add("Idempotency-Key", Guid.NewGuid().ToString()); await p.Http.SendAsync(m).FailsAsync(409, code); }
    private static string Url(Guid c, string rest = "") => $"/api/v1/characters/{c}/farm{rest}";
    private static Task<JsonElement> FarmAsync(Player p, Guid c) => p.Http.GetAsync(Url(c)).DataAsync();
    private static Task<long> ItemsAsync(Guid c, string code) => RealmFixture.ScalarAsync<long>("SELECT coalesce((SELECT i.quantity FROM farm_items i JOIN farms f ON f.id = i.farm_id WHERE f.character_id = $1 AND i.code = $2), 0)::bigint", c, code);
    /// <summary>Somebody with a farm, standing in front of one square of the first plot.</summary>
    private async Task<(Bot Bot, Player Player, Guid Character, FarmPlot Plot)> FarmerAsync(int cell = 5, int xp = 0)
    {
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); var estate = (await FarmAsync(p, c)).GetProperty("estate").GetInt32(); var plot = FarmGround.Starter(estate); if (xp > 0) await XpAsync(c, xp);
        var (x, z) = plot.Middle(cell); await PlaceAsync(c, x, z - FarmGround.Reach); return (await EnterAsync(p, c), p, c, plot);
    }
    private sealed class Undo(Action back) : IDisposable { public void Dispose() => back(); }
    /// <summary>Experience as if it had been earned, in the database and in the running game.</summary>
    private async Task XpAsync(Guid c, int xp) { await SqlAsync($"UPDATE farms SET xp = {xp} WHERE character_id = '{c}'"); await realm.App.Services.GetRequiredService<Farms>().LoadAsync(); }
    private static async Task<JsonElement> DoAsync(Bot b, string what, string crop = "") { await b.SendAsync(new { t = "farm", a = what, crop }); return await b.UntilAsync("farmed", null, 12, "notice"); }

    [Fact]
    public async Task Everybody_gets_one_farm_of_their_own()
    {
        var (a, pa, ca, la) = await FarmerAsync(); using var _ = a; var (b, pb, cb, lb) = await FarmerAsync(); using var __ = b; Assert.NotEqual(la.Id, lb.Id);
        var fa = await FarmAsync(pa, ca); Assert.Equal(1, fa.GetProperty("plots").GetArrayLength()); Assert.Equal(100, fa.GetProperty("area").GetDouble()); Assert.True(fa.GetProperty("plots")[0].GetProperty("starter").GetBoolean()); Assert.Equal(20, fa.GetProperty("crops").GetArrayLength()); Assert.Equal(la.Estate, (await FarmAsync(pa, ca)).GetProperty("estate").GetInt32());
        // Nobody reads or changes the farm of somebody else.
        await pb.Http.GetAsync(Url(ca)).FailsAsync(404, "not_found"); var shown = await a.UntilAsync("plot", m => m.GetProperty("id").GetInt32() == la.Id); Assert.True(shown.GetProperty("all").GetBoolean());
        Assert.Equal("Đồng Quê 9", (await pa.Http.PutAsJsonAsync(Url(ca, "/name"), new { name = "  Đồng   Quê 9 " }).DataAsync()).GetProperty("name").GetString()); var told = await b.UntilAsync("farms", m => m.GetProperty("farms")[0].GetProperty("name").GetString() == "Đồng Quê 9"); Assert.Equal(la.Estate, told.GetProperty("farms")[0].GetProperty("estate").GetInt32()); await pa.Http.PutAsJsonAsync(Url(ca, "/name"), new { name = "<script>" }).FailsAsync(400, "invalid_request");
    }

    [Fact]
    public async Task From_wild_ground_to_a_harvest_in_the_store_and_money()
    {
        Realm.Domain.Weather.Fixed = Realm.Domain.Weather.Cloudy; using var dry = new Undo(() => Realm.Domain.Weather.Fixed = null);   // rain would water the seed
        var (bot, p, c, plot) = await FarmerAsync(); using var _ = bot; Assert.Equal("notice", (await DoAsync(bot, "sow", "rau_muong")).GetProperty("t").GetString());   // wild ground takes no seed
        await bot.SendAsync(new { t = "u" }); Assert.Equal("clear", (await bot.UntilAsync("farmed")).GetProperty("what").GetString()); Assert.Equal("till", (await DoAsync(bot, "auto")).GetProperty("what").GetString());
        Assert.Contains("cần cấp nông nghiệp", (await DoAsync(bot, "sow", "ca_phe")).GetProperty("text").GetString()); var seeds = await ItemsAsync(c, "seed:rau_muong");
        Assert.Equal("sow", (await DoAsync(bot, "sow", "rau_muong")).GetProperty("what").GetString()); Assert.Equal(seeds - 1, await ItemsAsync(c, "seed:rau_muong")); Assert.Equal("water", (await DoAsync(bot, "auto")).GetProperty("what").GetString());
        // It grows while nobody plays, and is still there after the next login.
        await bot.CloseAsync(); await Task.Delay(3500); using var again = await EnterAsync(p, c); var shown = await again.UntilAsync("plot", m => m.GetProperty("id").GetInt32() == plot.Id); Assert.Contains(shown.GetProperty("cells").EnumerateArray(), k => k[0].GetInt32() == 5 && k.GetArrayLength() > 2 && k[2].GetString() == "rau_muong");
        JsonElement done; for (var n = 0; ; n++) { done = await DoAsync(again, "pick"); if (done.GetProperty("t").GetString() == "farmed") break; Assert.True(n < 6, "it never ripened"); await Task.Delay(700); }
        var picked = done.GetProperty("picked").GetInt32(); Assert.InRange(picked, 2, 4); var farm = await FarmAsync(p, c); var row = farm.GetProperty("store")[0]; Assert.Equal(("rau_muong", picked), (row.GetProperty("crop").GetString(), row.GetProperty("quantity").GetInt32())); Assert.Equal(picked, farm.GetProperty("stored").GetInt32());
        // The market is the place to sell; the same request sent twice is paid once.
        var sale = new { crop = "rau_muong", quality = row.GetProperty("quality").GetInt32(), quantity = picked }; await RefusedAsync(p, Url(c, "/sales"), sale, "not_here"); await again.CloseAsync(); await Task.Delay(300); await PlaceAsync(c, -113, 1206); using var market = await EnterAsync(p, c); var cash = await CashAsync(c); var key = Guid.NewGuid().ToString();
        var paid = (await FarmPostAsync(p, Url(c, "/sales"), sale, key)).GetProperty("paid").GetInt64(); Assert.Equal(row.GetProperty("price").GetInt64() * picked, paid); Assert.Equal(paid, (await FarmPostAsync(p, Url(c, "/sales"), sale, key)).GetProperty("paid").GetInt64()); Assert.Equal(cash + paid, await CashAsync(c)); await RefusedAsync(p, Url(c, "/sales"), sale, "none_left");
        var history = await p.Http.GetAsync(Url(c, "/history")).DataAsync(); Assert.Equal(["sale", "harvest", "land_grant"], history.GetProperty("rows").EnumerateArray().Select(r => r.GetProperty("kind").GetString()));
    }

    [Fact]
    public async Task Land_is_paid_for_once_and_has_one_owner()
    {
        var (a, pa, ca, la) = await FarmerAsync(xp: FarmRules.Start(8)); using var _ = a; var (b, pb, cb, _) = await FarmerAsync(xp: FarmRules.Start(8)); using var __ = b; var next = la.Id + 1; await SqlAsync($"UPDATE farms SET xp = {FarmRules.Start(8)} WHERE character_id IN ('{ca}','{cb}')"); await SqlAsync("UPDATE farm_land_prices SET price = 48000 WHERE kind = 'canh_dong_rau'"); realm.App.Services.GetRequiredService<FarmService>().Forget();
        await RefusedAsync(pb, Url(cb, $"/plots/{next}/buy"), new { }, "not_next"); var cash = await CashAsync(ca); var key = Guid.NewGuid().ToString(); var farm = await FarmPostAsync(pa, Url(ca, $"/plots/{next}/buy"), new { }, key); await FarmPostAsync(pa, Url(ca, $"/plots/{next}/buy"), new { }, key); Assert.Equal(cash - 50_000, await CashAsync(ca)); Assert.Equal(250, farm.GetProperty("area").GetDouble()); await RefusedAsync(pa, Url(ca, $"/plots/{next}/buy"), new { }, "taken"); await RefusedAsync(pa, Url(ca, $"/plots/{la.Id + 4}/buy"), new { }, "level");
        // Both want the same open field at the same moment: one gets it, the other keeps the money.
        var field = FarmGround.Plots.First(p => p.Zone == "rau" && RealmFixture.ScalarAsync<bool>("SELECT NOT EXISTS (SELECT 1 FROM farm_plots WHERE plot = $1)", p.Id).Result).Id; long ma = await CashAsync(ca), mb = await CashAsync(cb);
        async Task<int> Try(Player p, Guid c) { var m = new HttpRequestMessage(HttpMethod.Post, Url(c, $"/plots/{field}/buy")) { Content = JsonContent.Create(new { }) }; m.Headers.Add("Idempotency-Key", Guid.NewGuid().ToString()); return (int)(await p.Http.SendAsync(m)).StatusCode; }
        var codes = await Task.WhenAll(Try(pa, ca), Try(pb, cb)); Assert.Equal([200, 409], codes.Order()); Assert.Equal(ma + mb - 48_000, await CashAsync(ca) + await CashAsync(cb)); Assert.Equal(1L, await RealmFixture.ScalarAsync<long>("SELECT count(*) FROM farm_plots WHERE plot = $1", field));
        // Selling: never the first plot; with a warning while something grows; for less than was paid.
        await RefusedAsync(pa, Url(ca, $"/plots/{la.Id}/sell"), new { confirm = true }, "starter"); await SqlAsync($"INSERT INTO farm_cells(plot, cell, soil, crop_code, sown_at) VALUES ({next}, 3, 2, 'ca_rot', now())"); await RefusedAsync(pa, Url(ca, $"/plots/{next}/sell"), new { confirm = false }, "in_use"); cash = await CashAsync(ca);
        await FarmPostAsync(pa, Url(ca, $"/plots/{next}/sell"), new { confirm = true }); Assert.Equal(cash + FarmRules.Resale(50_000), await CashAsync(ca)); Assert.Equal(0L, await RealmFixture.ScalarAsync<long>("SELECT count(*) FROM farm_cells WHERE plot = $1", next)); await RefusedAsync(pb, Url(cb, $"/plots/{next}/sell"), new { confirm = true }, "not_yours");
        // Buying the same land again teaches nothing.
        var xp = await RealmFixture.ScalarAsync<int>("SELECT xp FROM farms WHERE character_id = $1", ca); await FarmPostAsync(pa, Url(ca, $"/plots/{next}/buy"), new { }); Assert.Equal(xp, await RealmFixture.ScalarAsync<int>("SELECT xp FROM farms WHERE character_id = $1", ca));
    }

    [Fact]
    public async Task Nobody_works_on_the_land_of_somebody_else_and_a_brush_works_many_squares()
    {
        var (a, _, ca, la) = await FarmerAsync(xp: FarmRules.Start(9)); using var __ = a; var (b, pb, cb, _) = await FarmerAsync(); await b.CloseAsync(); await Task.Delay(300); var (x, z) = la.Middle(9); await PlaceAsync(cb, x, z - FarmGround.Reach); using var guest = await EnterAsync(pb, cb);
        foreach (var what in (string[])["clear", "till", "pick", "uproot"]) Assert.Equal("Khu đất này không phải của bạn.", (await DoAsync(guest, what)).GetProperty("text").GetString());
        Assert.Equal(9, (await DoAsync(a, "clear")).GetProperty("cells").GetArrayLength()); Assert.Equal(9, (await DoAsync(a, "till")).GetProperty("cells").GetArrayLength()); var sown = await DoAsync(a, "sow", "rau_muong"); Assert.Equal(8, sown.GetProperty("cells").GetArrayLength()); Assert.Equal(0, await ItemsAsync(ca, "seed:rau_muong"));   // no more plants than seeds
        Assert.Contains("Hết hạt", (await DoAsync(a, "sow", "rau_muong")).GetProperty("text").GetString());
    }

    [Fact]
    public async Task Buildings_need_room_money_and_time()
    {
        var (bot, p, c, plot) = await FarmerAsync(cell: 0, xp: FarmRules.Start(10)); using var _ = bot; var cash = await CashAsync(c); await RefusedAsync(p, Url(c, "/works"), new { kind = "nha_kho", plot = plot.Id, cell = 2 }, "no_room"); await RefusedAsync(p, Url(c, "/works"), new { kind = "gieng", plot = plot.Id + 1, cell = 0 }, "not_yours");
        var farm = await FarmPostAsync(p, Url(c, "/works"), new { kind = "nha_kho", plot = plot.Id, cell = 8 }); Assert.Equal(cash - 40_000, await CashAsync(c)); Assert.Equal(200, farm.GetProperty("capacity").GetInt32()); await RefusedAsync(p, Url(c, "/works"), new { kind = "gieng", plot = plot.Id, cell = 9 }, "not_free"); await RefusedAsync(p, Url(c, "/works"), new { kind = "nha_kho", plot = plot.Id, cell = 0 }, "enough"); var id = farm.GetProperty("works")[0].GetProperty("id").GetGuid(); await RefusedAsync(p, Url(c, $"/works/{id}/upgrade"), new { }, "busy");
        await Task.Delay(2600); farm = await FarmAsync(p, c); Assert.Equal(600, farm.GetProperty("capacity").GetInt32()); var (x, z) = plot.Middle(9); var at = Map.Resolve(x, z); Assert.NotEqual((x, z), at);   // the house stands in the way now
        cash = await CashAsync(c); await FarmPostAsync(p, Url(c, $"/works/{id}/scrap"), new { }); Assert.Equal(cash + 16_000, await CashAsync(c)); Assert.Equal((x, z), Map.Resolve(x, z));
    }

    [Fact]
    public async Task Tasks_are_rewarded_once_and_levels_bring_presents()
    {
        var (bot, p, c, _) = await FarmerAsync(); using var __ = bot; await RefusedAsync(p, Url(c, "/quests/gieo_rau_muong/claim"), new { }, "not_done"); await SqlAsync($"INSERT INTO farm_counters SELECT id, 'sow:rau_muong', 5 FROM farms WHERE character_id = '{c}'"); await SqlAsync($"UPDATE farms SET xp = {FarmRules.Start(2) - 5} WHERE character_id = '{c}'"); var cash = await CashAsync(c); var feed = await ItemsAsync(c, "phan_bon");
        await FarmPostAsync(p, Url(c, "/quests/gieo_rau_muong/claim"), new { }); var (money, bags) = FarmRules.Reward(2); Assert.Equal(cash + 3_000 + money, await CashAsync(c)); Assert.Equal(feed + 5 + bags, await ItemsAsync(c, "phan_bon")); Assert.Equal(2, (await bot.UntilAsync("farmlevel")).GetProperty("level").GetInt32()); await RefusedAsync(p, Url(c, "/quests/gieo_rau_muong/claim"), new { }, "claimed");
    }

    [Fact]
    public async Task Higher_crops_take_longer_and_bring_less_for_each_hour_but_more_for_each_visit()
    {
        var crops = (await realm.App.Services.GetRequiredService<FarmService>().CropsAsync()).Values.ToArray(); Assert.True(crops.Length >= 20); Assert.True(crops.Select(c => c.Seconds).Distinct().Count() == crops.Length); double Gain(FarmCrop c) => (c.Least + c.Most) / 2.0 * c.Harvests * c.Price - c.SeedPrice; double Hours(FarmCrop c) => (c.Seconds + (c.Harvests - 1) * c.Again) / 3600;
        foreach (var (low, high) in crops.Zip(crops.Skip(1))) { Assert.True(high.MinLevel >= low.MinLevel, high.Code); Assert.True(Gain(high) > 0, high.Code); Assert.True(high.Price >= low.Price, high.Code); }
        var first = crops[0]; foreach (var c in crops.Skip(1)) Assert.True(Gain(c) / Hours(c) < Gain(first) / Hours(first), c.Code); Assert.True(Gain(crops[^1]) > 20 * Gain(first)); foreach (var c in crops) Assert.True(c.Harvests == 1 || c.Back >= FarmPlant.Stages[4], c.Code);
    }

    [Fact]
    public async Task Rain_waters_the_fields_and_a_storm_takes_only_a_little()
    {
        var (bot, _, _, plot) = await FarmerAsync(); using var __ = bot; await SqlAsync($"INSERT INTO farm_cells(plot, cell, soil, crop_code, health, sown_at) VALUES ({plot.Id}, 1, 2, 'nhan_sam', 80, now()), ({plot.Id}, 2, 2, 'nhan_sam', 60, now())"); var farms = realm.App.Services.GetRequiredService<Farms>(); await farms.LoadAsync(); farms.Rain(DateTimeOffset.UtcNow.AddMinutes(5), true);
        for (var n = 0; n < 30 && !await RealmFixture.ScalarAsync<bool>("SELECT wet_until > now() + interval '9 minutes' FROM farm_cells WHERE plot = $1 AND cell = 1", plot.Id); n++) await Task.Delay(100); double Health(int cell) => RealmFixture.ScalarAsync<double>("SELECT health FROM farm_cells WHERE plot = $1 AND cell = $2", plot.Id, (short)cell).Result; Assert.InRange(Health(1), 65, 79); Assert.InRange(Health(2), 45, 60);
    }
}
