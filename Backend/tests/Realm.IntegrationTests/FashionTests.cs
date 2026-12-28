using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Realm.Domain;

namespace Realm.IntegrationTests;

/// <summary>The VIP shop: diamonds only, everything of a set or nothing, and never paid twice.</summary>
public sealed partial class WorldTests
{
    private static Task GiveGemsAsync(Guid c, int gems) => OwnerSqlAsync($"INSERT INTO gem_wallets(user_id) SELECT user_id FROM characters WHERE id = '{c}' ON CONFLICT DO NOTHING; INSERT INTO gem_entries(user_id, amount, kind, key) SELECT user_id, {gems}, 'weekly', 'test-' || gen_random_uuid() FROM characters WHERE id = '{c}'");
    private static async Task<JsonElement> FashionAsync(Player p, Guid c) => await p.Http.GetAsync($"/api/v1/characters/{c}/fashion").DataAsync();
    private static JsonElement SetOf(JsonElement shop, string code) => shop.GetProperty("collections").EnumerateArray().Single(s => s.GetProperty("code").GetString() == code);
    private static async Task<string?[]> WardrobeAsync(Player p, Guid c) => [.. (await p.Http.GetAsync($"/api/v1/characters/{c}/wardrobe").DataAsync()).GetProperty("items").EnumerateArray().Select(i => i.GetString())];

    [Fact]
    public async Task A_collection_is_bought_once_for_the_price_that_was_shown()
    {
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); var shop = await FashionAsync(p, c); Assert.True(shop.GetProperty("collections").GetArrayLength() >= 15);
        var set = SetOf(shop, "old_money"); var items = set.GetProperty("items").EnumerateArray().ToArray(); var prices = items.Select(i => i.GetProperty("gems").GetInt32()).ToArray(); int gems = set.GetProperty("gems").GetInt32(); Assert.Equal(prices.Sum(), set.GetProperty("full").GetInt32()); Assert.Equal(Gems.ForSet(prices), gems); Assert.True(gems < prices.Sum());
        await KeyedAsync(p, $"{c}/fashion/old_money", new { expected = gems }).FailsAsync(409, "insufficient_gems"); Assert.DoesNotContain("vip_polo_len-1", await WardrobeAsync(p, c));
        await GiveGemsAsync(c, gems + 7); await KeyedAsync(p, $"{c}/fashion/old_money", new { expected = 1 }).FailsAsync(409, "price_changed"); await KeyedAsync(p, $"{c}/fashion/nothing", new { expected = 1 }).FailsAsync(404, "not_found"); Assert.Equal(gems + 7, await GemsAsync(p, c));
        // Five presses at once, with one key and with different ones.
        var key = Guid.NewGuid().ToString(); var answers = await Task.WhenAll(Enumerable.Range(0, 5).Select(k => KeyedAsync(p, $"{c}/fashion/old_money", new { expected = gems }, k < 3 ? key : null))); Assert.All(answers, a => Assert.Equal(HttpStatusCode.OK, a.StatusCode));
        Assert.Equal(7, await GemsAsync(p, c)); var owned = await WardrobeAsync(p, c); Assert.All(items, i => Assert.Contains(i.GetProperty("code").GetString(), owned));
        shop = await FashionAsync(p, c); Assert.Equal(0, SetOf(shop, "old_money").GetProperty("gems").GetInt32()); var bought = Assert.Single(shop.GetProperty("history").EnumerateArray()); Assert.Equal("Old Money", bought.GetProperty("collection").GetString()); Assert.Equal(items.Length, bought.GetProperty("names").GetArrayLength()); Assert.Equal(gems, bought.GetProperty("gems").GetInt32());
        // The same trousers in another set are not paid for again.
        var stranger = await realm.RegisterAsync(); await stranger.Http.GetAsync($"/api/v1/characters/{c}/fashion").FailsAsync(404, "not_found"); await KeyedAsync(stranger, $"{c}/fashion/nightclub", new { expected = 1 }).FailsAsync(404, "not_found");
    }

    [Fact]
    public async Task Vip_pieces_cost_diamonds_and_can_only_be_worn_when_they_are_owned()
    {
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); await GiveGemsAsync(c, 2_000);
        object Look(params string[] items) => new { displayGender = "male", appearance = new Dictionary<string, decimal>(), items }; Task<HttpResponseMessage> WearAsync(params string[] items) => p.Http.PutAsJsonAsync($"/api/v1/characters/{c}/look", Look(items));
        await WearAsync("vip_mang_to-1", "quan_jean-1").FailsAsync(400, "invalid_request"); Assert.DoesNotContain(await WardrobeAsync(p, c), i => i!.StartsWith("vip_", StringComparison.Ordinal));
        var coat = (await p.Http.GetAsync($"/api/v1/characters/{c}/outfits/shop").DataAsync()).EnumerateArray().Single(o => o.GetProperty("code").GetString() == "vip_mang_to-1"); Assert.True(coat.GetProperty("vip").GetBoolean()); int gems = coat.GetProperty("gems").GetInt32();
        await KeyedAsync(p, $"{c}/outfits/shop", new { code = "vip_mang_to-1", withGems = false, expected = coat.GetProperty("price").GetInt64() }).FailsAsync(400, "invalid_request");
        var before = SetOf(await FashionAsync(p, c), "black_luxury"); (await KeyedAsync(p, $"{c}/outfits/shop", new { code = "vip_mang_to-1", withGems = true, expected = gems })).EnsureSuccessStatusCode(); (await WearAsync("vip_mang_to-1", "quan_jean-1")).EnsureSuccessStatusCode();
        // What is owned already is taken out of the price of the set.
        var after = SetOf(await FashionAsync(p, c), "black_luxury"); Assert.Equal(before.GetProperty("full").GetInt32() - gems, after.GetProperty("full").GetInt32()); (await KeyedAsync(p, $"{c}/fashion/black_luxury", new { expected = after.GetProperty("gems").GetInt32() })).EnsureSuccessStatusCode();
        (await WearAsync("vip_mang_to-1", "vip_quan_au-1", "vip_giay_oxford-1", "vip_dong_ho-2")).EnsureSuccessStatusCode(); Assert.Equal(2_000 - gems - after.GetProperty("gems").GetInt32(), await GemsAsync(p, c)); Assert.Equal(2, (await FashionAsync(p, c)).GetProperty("history").GetArrayLength());
    }

    [Fact]
    public async Task A_limited_collection_is_over_after_its_last_day_but_stays_with_its_owner()
    {
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); var late = await realm.RegisterAsync(); var other = await RealmFixture.CreateCharacterAsync(late); await GiveGemsAsync(c, 2_000); await GiveGemsAsync(other, 2_000);
        await OwnerSqlAsync("""
            INSERT INTO clothing_items(code, slot, name, reference_price, vip, sold_until, asset_status) VALUES ('vip_thu-1', 'hat', 'Mũ thử', 100000, true, current_date + 5, 'final') ON CONFLICT DO NOTHING;
            INSERT INTO fashion_collections(code, name, about, rarity, style, worn_by, sold_until, sort_order) VALUES ('test_limited', 'Thử', 'Thử', 'limited', 'luxury', 'all', current_date + 5, 900) ON CONFLICT DO NOTHING;
            INSERT INTO fashion_collection_items VALUES ('test_limited', 'vip_thu-1', 1) ON CONFLICT DO NOTHING
            """);
        try
        {
            (await KeyedAsync(p, $"{c}/fashion/test_limited", new { expected = 50 })).EnsureSuccessStatusCode();
            await OwnerSqlAsync("UPDATE fashion_collections SET sold_until = current_date - 2 WHERE code = 'test_limited'; UPDATE clothing_items SET sold_until = current_date - 2 WHERE code = 'vip_thu-1'");
            await KeyedAsync(late, $"{other}/fashion/test_limited", new { expected = 50 }).FailsAsync(409, "not_for_sale"); await KeyedAsync(late, $"{other}/outfits/shop", new { code = "vip_thu-1", withGems = true, expected = 50 }).FailsAsync(404, "not_found"); Assert.Equal(2_000, await GemsAsync(late, other));
            Assert.DoesNotContain((await FashionAsync(late, other)).GetProperty("collections").EnumerateArray(), s => s.GetProperty("code").GetString() == "test_limited"); Assert.False(SetOf(await FashionAsync(p, c), "test_limited").GetProperty("open").GetBoolean()); Assert.Contains("vip_thu-1", await WardrobeAsync(p, c));
        }
        finally { await OwnerSqlAsync("UPDATE clothing_items SET asset_status = 'missing' WHERE code = 'vip_thu-1'"); }
    }

    [Fact]
    public async Task A_kept_look_has_a_name()
    {
        var p = await realm.RegisterAsync(); object Look(string? name) => new { gender = "female", appearance = new Dictionary<string, decimal>(), items = new[] { "dam_hoa-1" }, name };
        async Task<string?> NameAsync() => (await p.Http.GetAsync("/api/v1/character-creator/looks").DataAsync()).EnumerateArray().Single().GetProperty("name").GetString();
        (await p.Http.PutAsJsonAsync("/api/v1/character-creator/looks/2", Look("  Đi tiệc "))).EnsureSuccessStatusCode(); Assert.Equal("Đi tiệc", await NameAsync()); await p.Http.PutAsJsonAsync("/api/v1/character-creator/looks/2", Look(new string('x', 25))).FailsAsync(400, "invalid_request");
        (await p.Http.PutAsJsonAsync("/api/v1/character-creator/looks/2", Look("  "))).EnsureSuccessStatusCode(); Assert.Null(await NameAsync());
    }
}
