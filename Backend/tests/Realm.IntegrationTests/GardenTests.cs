using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using Realm.Api.Goods;
using Realm.Api.Realtime;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.IntegrationTests;

/// <summary>The vegetable beds behind the houses.</summary>
public sealed partial class WorldTests
{
    [Fact]
    public void Every_garden_can_be_walked_along_from_bed_to_bed()
    {
        var world = Get<WorldMap>(); var gardens = 0;
        foreach (var lot in world.Lots.Where(l => l.Building?.Style == "cottage"))
        {
            var (middle, z) = WorldMap.Beds(lot)!.Value; var (b, f, up) = (lot.Bounds, lot.Building!.Footprint, lot.Building.Facing > 0 ? 1 : -1); gardens++;
            Assert.True(middle - WorldMap.BedRow > b.X0 + 0.8 && middle + WorldMap.BedRow < b.X1 - 0.8 && z - WorldMap.BedDeep > b.Z0 + 0.5 && z + WorldMap.BedDeep < b.Z1 - 0.5, lot.Code);
            Assert.True((up > 0 ? f.Z0 - z : z - f.Z1) - WorldMap.BedDeep > 0.8, $"{lot.Code}: no way between the house and the beds");
            // Along the row, a step in front of the beds, from the first to the last.
            double x = middle - 2.5 * WorldMap.BedStep, y = z + up * 1.05; Assert.Equal((x, y), world.Resolve(x, y)); for (var bed = 0; bed < Gardening.Beds; bed++) { for (; x < middle + (bed - 2.5) * WorldMap.BedStep - 0.01; x += 0.1) { var (ax, az) = world.Resolve(x, y); Assert.True(Math.Abs(ax - x) < 1e-6 && Math.Abs(az - y) < 1e-6, $"{lot.Code}: {x}"); } Assert.Equal(bed, WorldMap.BedAt(lot, x, y)); }
            // Where a house stands nobody walks over the beds, and from the street none is in reach.
            var (_, pz) = Walk(world, middle, y, 0, -up, 40); Assert.True(!world.Stands(world.IndexOf(lot.ParcelId)) || (pz - z) * up > WorldMap.BedDeep, lot.Code); Assert.Null(WorldMap.BedAt(lot, middle, up > 0 ? b.Z1 : b.Z0)); Assert.Null(WorldMap.BedAt(lot, middle, z));
        }
        Assert.True(gardens > 700);
    }

    /// <summary>The browser draws the beds and shows what the action key does; both sides must agree on the places in WebClient/tests/beds.json.</summary>
    [Fact]
    public void The_browser_knows_the_same_beds()
    {
        var world = Get<WorldMap>(); var cases = JsonDocument.Parse(File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "../../../../../../WebClient/tests/beds.json"))).RootElement.EnumerateArray().ToArray(); Assert.True(cases.Length >= 20);
        foreach (var c in cases)
        {
            var lot = world.Lots.Single(l => l.Code == c.GetProperty("code").GetString()) with { }; var f = c.GetProperty("footprint"); lot = lot with { Building = lot.Building! with { Footprint = new(f.GetProperty("x0").GetDouble(), f.GetProperty("z0").GetDouble(), f.GetProperty("x1").GetDouble(), f.GetProperty("z1").GetDouble()) } };
            var (middle, z) = WorldMap.Beds(lot)!.Value; Assert.Equal(c.GetProperty("middle").GetDouble(), middle, 6); Assert.Equal(c.GetProperty("z").GetDouble(), z, 6);
            foreach (var at in c.GetProperty("at").EnumerateArray()) Assert.Equal(at[2].ValueKind == JsonValueKind.Null ? null : at[2].GetInt32(), WorldMap.BedAt(lot, at[0].GetDouble(), at[1].GetDouble()));
        }
    }
}

/// <summary>From the seed to the money for what was picked.</summary>
public sealed partial class WorkTests
{
    private Gardens Beds => realm.App.Services.GetRequiredService<Gardens>();
    /// <summary>Somebody at home, in front of one bed of the own garden.</summary>
    private async Task<(Bot Bot, Player Player, Guid Character, int Lot)> GardenerAsync(int bed = 0)
    {
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); var lot = Map.IndexOf((await p.Http.GetAsync($"/api/v1/characters/{c}/home").DataAsync()).GetProperty("parcelId").GetGuid());
        await StandAsync(c, lot, bed); return (await EnterAsync(p, c), p, c, lot);
    }
    private Task StandAsync(Guid c, int lot, int bed) { var l = Map.Lots[lot]; var (middle, z) = WorldMap.Beds(l)!.Value; return PlaceAsync(c, middle + (bed - 2.5) * WorldMap.BedStep, z + (l.Building!.Facing > 0 ? 1.1 : -1.1)); }
    /// <summary>The next news about one bed: what grows there, the seconds grown and how long the soil is moist.</summary>
    private static async Task<(string? Crop, double Grown, long Since, long Wet)> BedAsync(Bot b, int lot, int bed)
    {
        while (true) { var m = await b.UntilAsync("beds"); foreach (var r in m.GetProperty("beds").EnumerateArray()) if (r[0].GetInt32() == lot && r[1].GetInt32() == bed) return (r[2].GetString(), r[3].GetDouble(), r[4].GetInt64(), r[5].GetInt64()); }
    }
    private static Task<JsonElement> GardenAsync(Player p, Guid c) => p.Http.GetAsync($"/api/v1/characters/{c}/garden").DataAsync();
    private static JsonElement CropOf(JsonElement garden, string code) => garden.GetProperty("crops").EnumerateArray().Single(k => k.GetProperty("code").GetString() == code);
    private static Task GiveAsync(Guid c, string good, int quantity) => SqlAsync($"INSERT INTO character_goods(character_id, good_code, quantity) VALUES ('{c}', '{good}', {quantity}) ON CONFLICT (character_id, good_code) DO UPDATE SET quantity = excluded.quantity");

    [Fact]
    public async Task A_seed_is_sown_watered_grows_and_is_picked()
    {
        var (bot, p, c, lot) = await GardenerAsync(2); using var _ = bot; var cash = await CashAsync(c); var energy = await StatAsync(c, "energy");
        await bot.SendAsync(new { t = "u" }); Assert.Equal("garden", (await bot.UntilAsync("open")).GetProperty("panel").GetString());   // an empty bed asks what to sow
        await bot.SendAsync(new { t = "sow", crop = "rau_muong" }); Assert.Equal("sow", (await bot.UntilAsync("act")).GetProperty("motion").GetString()); var sown = await BedAsync(bot, lot, 2); Assert.Equal(("rau_muong", 0.0), (sown.Crop, sown.Grown)); Assert.Equal(sown.Since, sown.Wet); Assert.Equal(cash - 200, await CashAsync(c));
        await bot.SendAsync(new { t = "u" }); Assert.Equal("water", (await bot.UntilAsync("act")).GetProperty("motion").GetString()); var wet = await BedAsync(bot, lot, 2); Assert.InRange(wet.Wet - wet.Since, 299_000, 301_000);
        await Task.Delay(1700); await bot.SendAsync(new { t = "u" }); Assert.Equal("pick", (await bot.UntilAsync("act")).GetProperty("motion").GetString()); var got = await bot.UntilAsync("picked"); var many = got.GetProperty("quantity").GetInt32(); Assert.InRange(many, 3, 5); Assert.Equal(4, got.GetProperty("total").GetInt32());
        var garden = await GardenAsync(p, c); Assert.Equal(many, CropOf(garden, "rau_muong").GetProperty("quantity").GetInt32()); Assert.Equal(many, CropOf(garden, "rau_muong").GetProperty("picked").GetInt32()); Assert.Equal(4m, await StatAsync(c, "gardening_xp")); Assert.Equal(energy - 2.5m, await StatAsync(c, "energy"));
        // Whoever comes later is told what grows: nothing in this bed any more.
        await bot.SendAsync(new { t = "sow", crop = "ca_rot" }); await BedAsync(bot, lot, 2); var (late, _, _, _) = await GardenerAsync(); using (late) Assert.Equal(["ca_rot"], (await HelloAsync(late)).GetProperty("beds").EnumerateArray().Where(b => b[0].GetInt32() == lot).Select(b => b[2].GetString()));
        async Task<JsonElement> HelloAsync(Bot b) { await b.CloseAsync(); var q = await realm.RegisterAsync(); var d = await RealmFixture.CreateCharacterAsync(q); using var again = await ConnectAsync(q, d); return await again.UntilAsync("hello"); }
    }

    [Fact]
    public async Task One_bed_takes_one_seed_and_high_seeds_need_a_level()
    {
        var (bot, p, c, lot) = await GardenerAsync(); using var _ = bot; var cash = await CashAsync(c);
        await bot.SendAsync(new { t = "sow", crop = "dua_hau" }); Assert.Contains("cấp làm vườn 10", (await bot.UntilAsync("notice")).GetProperty("text").GetString()); Assert.Equal(cash, await CashAsync(c));
        await bot.SendAsync(new { t = "sow", crop = "vang" }); await bot.SendAsync(new { t = "sow", crop = "ca_rot" }); await bot.SendAsync(new { t = "sow", crop = "ca_rot" }); await BedAsync(bot, lot, 0); await bot.SendAsync(new { t = "sow", crop = "ca_rot" }); Assert.Contains("đang có cây", (await bot.UntilAsync("notice")).GetProperty("text").GetString()); Assert.Equal(cash - 400, await CashAsync(c));
        Assert.Equal(1L, await RealmFixture.ScalarAsync<long>("SELECT count(*) FROM garden_beds WHERE sown_by = $1", c));
        // Walking away while sowing sows nothing.
        await bot.CloseAsync(); await Task.Delay(300); await StandAsync(c, lot, 1); using var again = await EnterAsync(p, c); await again.SendAsync(new { t = "sow", crop = "ca_rot" }); await again.UntilAsync("act"); await again.SendAsync(new { t = "i", q = 1, x = 0, z = -Map.Lots[lot].Building!.Facing, p = 1 }); await Task.Delay(2500); Assert.Equal(cash - 400, await CashAsync(c));
    }

    [Fact]
    public async Task A_neighbour_may_water_but_neither_sow_nor_pick()
    {
        var (bot, _, c, lot) = await GardenerAsync(3); using var __ = bot; await bot.SendAsync(new { t = "sow", crop = "ca_rot" }); await BedAsync(bot, lot, 3);
        var q = await realm.RegisterAsync(); var d = await RealmFixture.CreateCharacterAsync(q); await StandAsync(d, lot, 3); using var guest = await EnterAsync(q, d); await guest.SendAsync(new { t = "u" }); Assert.Equal("water", (await guest.UntilAsync("act")).GetProperty("motion").GetString()); await BedAsync(guest, lot, 3); Assert.Contains("tưới vườn giúp", (await bot.UntilAsync("notice")).GetProperty("text").GetString());
        await Task.Delay(3700); await guest.SendAsync(new { t = "u" }); await Task.Delay(400); await guest.SendAsync(new { t = "sow", crop = "ca_rot" }); Assert.Contains("vườn nhà bạn", (await guest.UntilAsync("notice")).GetProperty("text").GetString());
        await bot.SendAsync(new { t = "u" }); Assert.Equal("ca_rot", (await bot.UntilAsync("picked")).GetProperty("code").GetString()); Assert.Equal(0L, await RealmFixture.ScalarAsync<long>("SELECT count(*) FROM garden_harvests WHERE character_id = $1", d)); Assert.Equal(1L, await RealmFixture.ScalarAsync<long>("SELECT count(*) FROM garden_harvests WHERE character_id = $1", c));
    }

    [Fact]
    public async Task Rain_waters_every_garden()
    {
        var (bot, _, _, lot) = await GardenerAsync(5); using var __ = bot; await bot.SendAsync(new { t = "sow", crop = "ca_rot" }); await BedAsync(bot, lot, 5);
        Beds.Rain(DateTimeOffset.UtcNow.AddHours(1)); var wet = await BedAsync(bot, lot, 5); Assert.InRange(wet.Wet - wet.Since, 599_000, 601_000);
        await Task.Delay(3700); Beds.Rain(DateTimeOffset.UtcNow.AddHours(2)); var later = await BedAsync(bot, lot, 5); Assert.InRange(later.Grown, 3.6, 30);
    }

    [Fact]
    public async Task Produce_is_sold_once_at_home_and_only_so_much_a_day()
    {
        var (bot, p, c, _) = await GardenerAsync(); using var __ = bot; var path = $"/api/v1/characters/{c}/garden/sales"; await GiveAsync(c, "dua_hau", 8); await GiveAsync(c, "ca_rot", 4); var cash = await CashAsync(c); var key = Guid.NewGuid().ToString();
        var paid = await Task.WhenAll(Enumerable.Range(0, 4).Select(_ => SendAsync(p, path, new { code = "dua_hau", quantity = 2 }, key).DataAsync())); Assert.All(paid, r => Assert.Equal(13_000, r.GetProperty("paid").GetInt64())); Assert.Equal(cash + 13_000, await CashAsync(c));
        await SendAsync(p, path, new { code = "dua_hau", quantity = 3 }).FailsAsync(409, "market_full"); await SendAsync(p, path, new { code = "ca_rot", quantity = 5 }).FailsAsync(409, "none_left"); await SendAsync(p, path, new { code = "ca_rot", quantity = 0 }).FailsAsync(400, "invalid_request"); await SendAsync(p, path, new { code = "vang", quantity = 1 }).FailsAsync(404, "not_found");
        (await SendAsync(p, path, new { code = "ca_rot", quantity = 4 })).EnsureSuccessStatusCode(); Assert.Equal(cash + 14_200, await CashAsync(c)); var garden = await GardenAsync(p, c); Assert.Equal(14_200, garden.GetProperty("sold").GetInt64()); Assert.Equal(6, CropOf(garden, "dua_hau").GetProperty("quantity").GetInt32()); Assert.Equal(0m, await RealmFixture.ScalarAsync<decimal>("SELECT sum(balance) FROM ledger_accounts"));
        var (far, q, d) = await ArriveAsync(Map.Lots.First(l => l.Kind == "cafe")); using (far) { await GiveAsync(d, "ca_rot", 2); await SendAsync(q, $"/api/v1/characters/{d}/garden/sales", new { code = "ca_rot", quantity = 1 }).FailsAsync(409, "not_here"); await SendAsync(p, $"/api/v1/characters/{d}/garden/sales", new { code = "ca_rot", quantity = 1 }).FailsAsync(409, "not_here"); }
        await p.Http.GetAsync($"/api/v1/characters/{d}/garden").FailsAsync(404, "not_found");
    }

    [Fact]
    public async Task Three_vegetables_make_a_meal_like_a_bag_of_groceries()
    {
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); var goods = realm.App.Services.GetRequiredService<GoodsService>(); await GiveAsync(c, "ngo", 1); await GiveAsync(c, "rau_muong", 1); await GiveAsync(c, "ca_rot", 9);
        var refused = await Assert.ThrowsAsync<Realm.Api.Common.AppException>(() => goods.CookAsync(c)); Assert.Equal("none_left", refused.Code); await GiveAsync(c, "ngo", 2); Assert.True((await goods.CookAsync(c)).Skill > 0);
        var bag = await goods.BagAsync(c); Assert.Equal(["ca_rot"], bag.Keys); Assert.Equal(9, bag["ca_rot"]);   // what is eaten raw stays
    }
}
