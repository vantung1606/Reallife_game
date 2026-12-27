using System.Net.Http.Json;
using System.Text.Json;
using Realm.Api.Fishing;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.IntegrationTests;

/// <summary>The waters of the city and the places to fish from.</summary>
public sealed partial class WorldTests
{
    [Fact]
    public void Every_pier_can_be_walked_and_stands_in_its_water()
    {
        var world = Get<WorldMap>(); Assert.Equal(["lake", "pond", "river", "sea", "stream"], world.Piers.Select(p => p.Kind).Order());
        foreach (var p in world.Piers)
        {
            // The end of the deck is reached from the land, and nobody falls off on the way.
            var first = p.Decks[0]; double x = (first.X0 + first.X1) / 2, z = first.Z0 - 1; if (p.Kind == "stream") (x, z) = (first.X0 - 1, (first.Z0 + first.Z1) / 2); Assert.Equal((x, z), world.Resolve(x, z)); Assert.Null(world.WaterAt(x, z));
            foreach (var d in p.Decks) { double tx = (d.X0 + d.X1) / 2, tz = (d.Z0 + d.Z1) / 2; if (d != p.Decks[^1] || !p.Boat) (x, z) = Walk(world, x, z, 0, Math.Sign(tz - z), (int)(Math.Abs(tz - z) / 0.4)); (x, z) = Walk(world, x, z, Math.Sign(tx - x), 0, (int)(Math.Abs(tx - x) / 0.4)); Assert.True(Math.Abs(x - tx) < 0.9 && Math.Abs(z - tz) < 0.9, $"{p.Name}: {x},{z} is not {tx},{tz}"); Assert.Null(world.WaterAt(x, z)); }
            for (var a = 0.0; a < 6.2; a += 0.3) { var (ex, ez) = Walk(world, x, z, Math.Sin(a), Math.Cos(a), 80); Assert.True(world.WaterAt(ex, ez) is null, $"{p.Name}: into the water at {ex},{ez}"); }
            for (var yaw = 0.0; yaw < 6.2; yaw += 0.4) { var at = world.CastAt(x, z, yaw, 6.5); Assert.NotNull(at); Assert.Equal(p.Kind, at.Value.Kind); Assert.Equal(p.Kind, world.WaterAt(at.Value.X, at.Value.Z)); }
            // The stall stands on dry, free ground and has room in front of it.
            Assert.Null(world.WaterAt(p.X, p.Z, -2)); double fx = p.X + Math.Sin(p.Yaw) * 1.6, fz = p.Z + Math.Cos(p.Yaw) * 1.6; Assert.Equal((fx, fz), world.Resolve(fx, fz)); Assert.All(world.Lots.Where(l => l.Building is not null), l => { var f = l.Building!.Footprint; Assert.False(p.Stall.X0 < f.X1 && p.Stall.X1 > f.X0 && p.Stall.Z0 < f.Z1 && p.Stall.Z1 > f.Z0, $"{p.Name} {l.Code}"); });
            Assert.All(world.Roads, r => Assert.False(p.X > Math.Min(r.X0, r.X1) - r.Width / 2 && p.X < Math.Max(r.X0, r.X1) + r.Width / 2 && p.Z > Math.Min(r.Z0, r.Z1) - r.Width / 2 && p.Z < Math.Max(r.Z0, r.Z1) + r.Width / 2, $"{p.Name} on {r.Name}"));
        }
    }

    [Fact]
    public void The_beach_is_open_and_the_sea_is_not()
    {
        var world = Get<WorldMap>(); foreach (var avenue in world.Roads.Where(r => r.X0 == r.X1)) { var (_, z) = Walk(world, avenue.X0, WorldMap.TownZ - 20, 0, 1, 400); if (Math.Abs(avenue.X0 - world.Piers[4].Decks[0].X0) > 5) Assert.InRange(z, WorldMap.TownZ + 30, world.Sea.Middle(avenue.X0) - world.Sea.Half); }
        for (var x = world.Limits.X0 + 1; x < world.Limits.X1; x += 7.3) { if (world.Piers.Any(p => p.Decks.Any(d => x > d.X0 - 1 && x < d.X1 + 1))) continue; var (ex, ez) = Walk(world, x, 1610, 0, 1, 200); Assert.True(world.WaterAt(ex, ez) is null, $"in the sea at {ex},{ez}"); Assert.Equal("sea", world.WaterAt(x, world.Limits.Z1 + 5)); }
        Assert.Null(world.CastAt(WorldMap.SpawnX, WorldMap.SpawnZ, 0, 12));   // no water in front of the first house
    }

    /// <summary>The browser shows where the float will come down before the line is thrown; both sides must agree on the places in WebClient/tests/cast.json.</summary>
    [Fact]
    public void The_browser_aims_where_the_line_comes_down()
    {
        var world = Get<WorldMap>(); var cases = JsonDocument.Parse(File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "../../../../../../WebClient/tests/cast.json"))).RootElement.GetProperty("casts").EnumerateArray().ToArray(); Assert.True(cases.Length > 200);
        foreach (var c in cases)
        {
            var at = world.CastAt(c[0].GetDouble(), c[1].GetDouble(), c[2].GetDouble(), c[3].GetDouble()); Assert.Equal(c[4].GetString(), at?.Kind);
            if (at is { } a) Assert.All(new[] { c[5].GetDouble() - a.X, c[6].GetDouble() - a.Z, c[7].GetDouble() - a.Yaw }, off => Assert.InRange(off, -0.0002, 0.0002));
        }
    }

    [Fact]
    public async Task The_map_tells_about_the_sea_and_the_piers()
    {
        var map = await realm.App.CreateClient().GetAsync("/api/v1/world/map").DataAsync(); Assert.Equal(5, map.GetProperty("piers").GetArrayLength()); Assert.Equal(1580, map.GetProperty("town").GetProperty("z1").GetDouble()); Assert.Equal(1676, map.GetProperty("limits").GetProperty("z1").GetDouble()); Assert.True(map.GetProperty("sea").GetProperty("line").GetArrayLength() > 10);
        Assert.Contains(map.GetProperty("lakes").EnumerateArray(), l => l.GetProperty("kind").GetString() == "pond");
    }
}

/// <summary>Fishing from the first cast to the money for the fish.</summary>
public sealed partial class WorkTests
{
    private Pier PierAt(string kind) => Map.Piers.Single(p => p.Kind == kind);
    /// <summary>Somebody on the deck of a pier, a step from its last edge.</summary>
    private async Task<(Bot Bot, Player Player, Guid Character)> AnglerAsync(string kind, bool atStall = false)
    {
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); var pier = PierAt(kind); var d = pier.Decks[pier.Boat ? ^2 : ^1];
        await PlaceAsync(c, atStall ? pier.X + Math.Sin(pier.Yaw) * 2 : (d.X0 + d.X1) / 2, atStall ? pier.Z + Math.Cos(pier.Yaw) * 2 : (d.Z0 + d.Z1) / 2); return (await EnterAsync(p, c), p, c);
    }
    /// <summary>Connected and standing in the city.</summary>
    private async Task<Bot> EnterAsync(Player p, Guid c) { var bot = await ConnectAsync(p, c); await bot.UntilAsync("hello"); return bot; }
    private static Task CastAsync(Bot b, string rod = "can_truc", string bait = "giun") => b.SendAsync(new { t = "fish", a = "cast", power = 0.6, yaw = 0, rod, bait });
    private static Task<JsonElement> LineAsync(Bot b, params string[] phases) => b.UntilAsync("line", m => phases.Contains(m.GetProperty("p").GetString()));
    /// <summary>One attempt, played with care: reels while the line is easy.</summary>
    private static async Task<JsonElement?> FishAsync(Bot b)
    {
        await CastAsync(b); await LineAsync(b, "bite"); await b.SendAsync(new { t = "fish", a = "strike" }); await LineAsync(b, "fight"); var reeling = false;
        while (true)
        {
            var m = await b.UntilAsync("any", null, 40, "pull", "catch", "line"); var t = m.GetProperty("t").GetString(); if (t == "catch") return m; if (t == "line") { if (m.GetProperty("p").GetString() == "end") return null; continue; }
            var want = m.GetProperty("k").GetDouble() < 0.6; if (want != reeling) { reeling = want; await b.SendAsync(new { t = "fish", a = "reel", on = want }); }
        }
    }
    private static async Task<JsonElement> CatchAsync(Bot b) { for (var k = 0; k < 6; k++) if (await FishAsync(b) is { } got) return got; throw new InvalidOperationException("Six fish in a row got away."); }
    private static Task<JsonElement> TackleAsync(Player p, Guid c) => p.Http.GetAsync($"/api/v1/characters/{c}/fishing").DataAsync();
    private static int Quantity(JsonElement tackle, string code) => tackle.GetProperty("gear").EnumerateArray().Single(g => g.GetProperty("code").GetString() == code).GetProperty("quantity").GetInt32();
    private static Task<HttpResponseMessage> SendAsync(Player p, string path, object body, string? key = null) { var r = new HttpRequestMessage(HttpMethod.Post, path) { Content = JsonContent.Create(body) }; r.Headers.Add("Idempotency-Key", key ?? Guid.NewGuid().ToString()); return p.Http.SendAsync(r); }
    /// <summary>Puts fish into a basket as if they had been caught before.</summary>
    private static Task GiveFishAsync(Guid c, string code, int count, long price) => SqlAsync($"INSERT INTO fish_catches(character_id, species_code, water, length_mm, weight_g, price) SELECT '{c}', '{code}', 'lake', 300 + n, 900 + n, {price} FROM generate_series(1, {count}) n; INSERT INTO fish_book(character_id, species_code, caught, best_mm, best_g) VALUES ('{c}', '{code}', {count}, {300 + count}, {900 + count})");

    [Fact]
    public async Task A_fish_is_hooked_landed_and_written_into_the_book()
    {
        var (bot, p, c) = await AnglerAsync("lake"); using var _ = bot; var (other, _, _) = await AnglerAsync("lake"); using var __ = other;
        var before = await TackleAsync(p, c); Assert.Equal(1, Quantity(before, "can_truc")); Assert.Equal(10, Quantity(before, "giun")); Assert.Equal(1, before.GetProperty("level").GetInt32()); Assert.All(before.GetProperty("book").EnumerateArray(), b => Assert.Equal(JsonValueKind.Null, b.GetProperty("name").ValueKind));
        var got = await CatchAsync(bot); var code = got.GetProperty("code").GetString()!; var kind = (await Get<FishingService>().KindsAsync()).Single(k => k.Code == code); Assert.Contains("lake", kind.Waters); Assert.InRange(got.GetProperty("mm").GetInt32(), kind.MinCm * 10, kind.MaxCm * 10); Assert.True(got.GetProperty("first").GetBoolean());
        // Whoever stands by sees the line and what comes out of the water.
        var shown = await LineAsync(other, "show"); Assert.Equal(code, shown.GetProperty("fish").GetString()); Assert.Equal(kind.Xp * Realm.Domain.Fishing.FirstBonus, got.GetProperty("xp").GetInt32()); Assert.Equal(got.GetProperty("total").GetInt32(), (int)await StatAsync(c, "fishing_xp"));
        var after = await TackleAsync(p, c); Assert.InRange(Quantity(after, "giun"), 4, 9); var kept = Assert.Single(after.GetProperty("basket").EnumerateArray()); Assert.Equal(got.GetProperty("id").GetGuid(), kept.GetProperty("id").GetGuid()); Assert.Equal(Realm.Domain.Fishing.Price(kind, got.GetProperty("mm").GetInt32() / 10.0), kept.GetProperty("price").GetInt64(), 3.0);
        var page = after.GetProperty("book").EnumerateArray().Single(b => b.GetProperty("caught").GetInt32() == 1); Assert.Equal(kind.Name, page.GetProperty("name").GetString()); Assert.Equal(got.GetProperty("g").GetInt32(), page.GetProperty("bestG").GetInt32());
        // The next cast begins at once, while the fish is still being shown.
        await CastAsync(bot); await LineAsync(bot, "wait"); await p.Http.GetAsync($"/api/v1/characters/{Guid.NewGuid()}/fishing").FailsAsync(404, "not_found");
    }

    [Fact]
    public async Task Pulling_early_waiting_too_long_and_walking_away_catch_nothing()
    {
        var (bot, p, c) = await AnglerAsync("pond"); using var _ = bot; await bot.SendAsync(new { t = "fish", a = "strike" }); await bot.SendAsync(new { t = "fish", a = "reel", on = true });   // no line yet: ignored
        await CastAsync(bot); var cast = await LineAsync(bot, "cast"); Assert.Equal("pond", Map.WaterAt(cast.GetProperty("x").GetDouble(), cast.GetProperty("z").GetDouble()));
        Assert.Equal("missed", (await LineAsync(bot, "end")).GetProperty("why").GetString()); await bot.UntilAsync("tackle"); Assert.Equal(9, Quantity(await TackleAsync(p, c), "giun"));   // the fish took the bait
        await CastAsync(bot); await LineAsync(bot, "wait"); await bot.SendAsync(new { t = "fish", a = "stop" }); Assert.Equal("stop", (await LineAsync(bot, "end")).GetProperty("why").GetString()); Assert.Equal(9, Quantity(await TackleAsync(p, c), "giun"));
        await CastAsync(bot); await LineAsync(bot, "bite"); await bot.SendAsync(new { t = "fish", a = "strike" }); await LineAsync(bot, "fight"); await bot.SendAsync(new { t = "i", q = 1, x = 0, z = -1, p = 1 }); Assert.Equal("ran", (await LineAsync(bot, "end")).GetProperty("why").GetString());
        await bot.UntilAsync("tackle"); await SqlAsync($"UPDATE character_fishing_gear SET quantity = 0 WHERE character_id = '{c}' AND gear_code = 'giun'"); await CastAsync(bot); Assert.Contains("Hết giun", (await bot.UntilAsync("notice")).GetProperty("text").GetString());
        await CastAsync(bot, "can_bien"); Assert.Contains("chưa có", (await bot.UntilAsync("notice")).GetProperty("text").GetString()); Assert.Empty((await TackleAsync(p, c)).GetProperty("basket").EnumerateArray());
    }

    [Fact]
    public async Task Fish_are_sold_once_at_a_stall_and_only_so_many_a_day()
    {
        var (bot, p, c) = await AnglerAsync("river", true); using var _ = bot; var path = $"/api/v1/characters/{c}/fishing"; await GiveFishAsync(c, "ca_koi", 6, 7_000); var cash = await CashAsync(c);
        Guid[] ids = [.. (await TackleAsync(p, c)).GetProperty("basket").EnumerateArray().Select(f => f.GetProperty("id").GetGuid())]; var key = Guid.NewGuid().ToString();
        var paid = await Task.WhenAll(Enumerable.Range(0, 4).Select(_ => SendAsync(p, path + "/sales", new { ids = ids[..2] }, key).DataAsync())); Assert.All(paid, r => Assert.Equal(14_000, r.GetProperty("paid").GetInt64())); Assert.Equal(cash + 14_000, await CashAsync(c));
        await SendAsync(p, path + "/sales", new { ids = ids[..2] }).FailsAsync(409, "not_in_basket"); await SendAsync(p, path + "/sales", new { ids = ids[2..5] }).FailsAsync(409, "market_full"); await SendAsync(p, path + "/sales", new { ids = Array.Empty<Guid>() }).FailsAsync(400, "invalid_request");
        (await SendAsync(p, path + "/sales", new { ids = ids[2..4] })).EnsureSuccessStatusCode(); Assert.Equal(cash + 28_000, await CashAsync(c)); (await SendAsync(p, path + "/releases", new { ids = ids[4..] })).EnsureSuccessStatusCode(); await SendAsync(p, path + "/releases", new { ids = ids[4..] }).FailsAsync(409, "not_in_basket");
        var after = await TackleAsync(p, c); Assert.Empty(after.GetProperty("basket").EnumerateArray()); Assert.Equal(28_000, after.GetProperty("sold").GetInt64()); Assert.Equal(0m, await RealmFixture.ScalarAsync<decimal>("SELECT sum(balance) FROM ledger_accounts"));
        // Nobody sells the fish of somebody else, and nobody sells far from a stall.
        var (far, q, d) = await ArriveAsync(Map.Lots.First(l => l.Kind == "cafe")); using (far) { await GiveFishAsync(d, "ca_me", 1, 500); var own = (await TackleAsync(q, d)).GetProperty("basket")[0].GetProperty("id").GetGuid(); await SendAsync(q, $"/api/v1/characters/{d}/fishing/sales", new { ids = new[] { own } }).FailsAsync(409, "not_here"); await SendAsync(p, path + "/sales", new { ids = new[] { own } }).FailsAsync(409, "not_in_basket"); }
    }

    [Fact]
    public async Task Tackle_needs_a_level_and_money_and_a_full_basket_stops_the_fun()
    {
        var (bot, p, c) = await AnglerAsync("sea", true); using var _ = bot; var path = $"/api/v1/characters/{c}/fishing/gear"; var cash = await CashAsync(c); var key = Guid.NewGuid().ToString();
        await SendAsync(p, path, new { code = "can_may" }).FailsAsync(409, "level"); await SendAsync(p, path, new { code = "can_truc" }).FailsAsync(409, "owned"); await SendAsync(p, path, new { code = "vang" }).FailsAsync(404, "not_found");
        await Task.WhenAll(Enumerable.Range(0, 4).Select(_ => SendAsync(p, path, new { code = "tep" }, key).DataAsync())); Assert.Equal(cash - 600, await CashAsync(c)); Assert.Equal(10, Quantity(await TackleAsync(p, c), "tep"));
        await SqlAsync($"UPDATE character_stats SET value = 80 WHERE character_id = '{c}' AND stat_key = 'fishing_xp'"); (await SendAsync(p, path, new { code = "can_may" })).EnsureSuccessStatusCode(); Assert.Equal(cash - 18_600, await CashAsync(c)); await SendAsync(p, path, new { code = "can_may" }).FailsAsync(409, "owned");
        await GiveFishAsync(c, "ca_me", Realm.Domain.Fishing.Basket, 300); await bot.CloseAsync(); await Task.Delay(300); var d = PierAt("sea").Decks[1]; await PlaceAsync(c, (d.X0 + d.X1) / 2, (d.Z0 + d.Z1) / 2); using var again = await EnterAsync(p, c); await CastAsync(again, "can_may", "tep"); Assert.Contains("Giỏ đã đầy", (await again.UntilAsync("notice")).GetProperty("text").GetString());
    }

    [Fact]
    public async Task The_best_anglers_are_listed_and_a_catch_can_be_told_to_others()
    {
        var (bot, p, c) = await AnglerAsync("stream"); using var _ = bot; await GiveFishAsync(c, "ca_anh_trang", 900, 15_000); await GiveFishAsync(c, "ca_ro", 100, 200); var path = $"/api/v1/characters/{c}/fishing";
        foreach (var (by, value) in new[] { ("count", 1000L), ("size", 1800), ("rare", 900), ("book", 2) }) { var rows = (await p.Http.GetAsync($"{path}/ranks?by={by}").DataAsync()).EnumerateArray().ToArray(); var mine = Assert.Single(rows, r => r.GetProperty("mine").GetBoolean()); Assert.Equal(value, mine.GetProperty("value").GetInt64()); if (by == "count") Assert.Equal(1, mine.GetProperty("place").GetInt64()); }
        await p.Http.GetAsync($"{path}/ranks?by=money").FailsAsync(400, "invalid_request");
        var (other, _, _) = await AnglerAsync("stream"); using (other) { (await p.Http.PostAsJsonAsync($"{path}/boasts", new { code = "ca_anh_trang" })).EnsureSuccessStatusCode(); Assert.Contains("cá ánh trăng dài 120 cm, nặng 1,8 kg", (await other.UntilAsync("chat")).GetProperty("text").GetString()); }
        await p.Http.PostAsJsonAsync($"{path}/boasts", new { code = "sua" }).FailsAsync(409, "not_caught"); var growth = await GrowthAsync(p, c); foreach (var code in new[] { "first_fish", "fish_100", "fish_legend" }) Assert.True(Done(growth, code), code); Assert.False(Done(growth, "fish_kinds_10"));
    }

    [Fact]
    public async Task Every_kind_can_be_caught_somewhere_at_any_time_and_every_bait_is_liked()
    {
        var kinds = await Get<FishingService>().KindsAsync(); Assert.Equal(24, kinds.Count); var baits = kinds.SelectMany(k => k.Baits).Distinct().ToArray(); Assert.Equal(4L, await RealmFixture.ScalarAsync<long>("SELECT count(*) FROM fishing_gear WHERE kind = 'bait' AND code = ANY($1)", (object)baits));
        foreach (var water in new[] { "pond", "lake", "river", "stream", "sea" }) for (var hour = 0; hour < 24; hour++) { var feeding = kinds.Where(k => k.Waters.Contains(water) && k.Feeds(hour)).ToArray(); Assert.True(feeding.Length > 0, $"nothing feeds in the {water} at {hour}"); }
        // With the best rod no fish is too strong; with the first one the common ones are not.
        var best = new Rod("can_bien", 2.6, 1.5, 12, 1.35); Assert.All(kinds, k => Assert.True(Realm.Domain.Fishing.Strain(k, k.MaxCm, best) <= 1, k.Name)); Assert.All(kinds.Where(k => k.Rarity == 1), k => Assert.True(Realm.Domain.Fishing.Strain(k, k.MaxCm, new("can_truc", 1, 1, 6.5, 1)) <= 1, k.Name));
    }
}
