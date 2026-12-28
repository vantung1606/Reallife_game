using System.Net.Http.Json;
using Realm.Domain;

namespace Realm.IntegrationTests;

/// <summary>The dressing room: what people look like and what they wear.</summary>
public sealed partial class WorldTests
{
    private static Task<HttpResponseMessage> ChangeLookAsync(Player p, Guid c, string gender, object appearance, params string[] items) => p.Http.PutAsJsonAsync($"/api/v1/characters/{c}/look", new { displayGender = gender, appearance, items });
    private static async Task<string[]> WornAsync(Player p, Guid c) => [.. (await p.Http.GetAsync($"/api/v1/characters/{c}/wardrobe").DataAsync()).GetProperty("outfits").EnumerateArray().Single(o => o.GetProperty("isEquipped").GetBoolean()).GetProperty("items").EnumerateArray().Select(i => i.GetString()!)];

    [Fact]
    public async Task Somebody_is_created_with_the_clothes_they_chose()
    {
        var p = await realm.RegisterAsync(); var name = "Bé Na " + string.Concat(Guid.NewGuid().ToString("N")[..16].Select(k => (char)('a' + k % 26)));
        var made = await p.Http.PostAsJsonAsync("/api/v1/characters", new { name, age = 22, displayGender = "female", appearance = new Dictionary<string, decimal> { ["hair.style"] = 22, ["eyes.iris"] = 8 }, items = new[] { "dam_hoa-2", "giay_bup_be-1" } }).DataAsync(201);
        Assert.Equal(22, made.GetProperty("appearance").GetProperty("hair.style").GetInt32()); Assert.Equal(["dam_hoa-2", "giay_bup_be-1"], await WornAsync(p, made.GetProperty("character").GetProperty("id").GetGuid()));
        // What nobody owns yet cannot be put on, and then nobody is created at all.
        await p.Http.PostAsJsonAsync("/api/v1/characters", new { name = name + "x", age = 22, displayGender = "female", items = new[] { "dam_cong_chua-1" } }).FailsAsync(400, "invalid_request");
        Assert.Equal(1, (await p.Http.GetAsync("/api/v1/characters").DataAsync()).GetArrayLength());
    }

    [Fact]
    public async Task A_new_look_is_taken_over_whole_or_not_at_all()
    {
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p);
        var changed = await ChangeLookAsync(p, c, "male", new Dictionary<string, decimal> { ["hair.style"] = 4, ["body.height_cm"] = 181 }, "ao_thun-1", "quan_jean-2", "mu_rom-1").DataAsync();
        Assert.Equal("male", changed.GetProperty("character").GetProperty("displayGender").GetString()); Assert.Equal(181, changed.GetProperty("appearance").GetProperty("body.height_cm").GetInt32()); Assert.Equal(["ao_thun-1", "mu_rom-1", "quan_jean-2"], await WornAsync(p, c));
        foreach (var bad in new[] { ["ao_thun-1"], ["ao_thun-1", "ao_thun-2", "quan_jean-1"], ["dam_hoa-1", "quan_jean-1"], ["ao_vest-1", "quan_dai-1"], ["fit_m05", "quan_dai-1"], Array.Empty<string>() }) await ChangeLookAsync(p, c, "female", new { }, bad).FailsAsync(400, "invalid_request");
        await ChangeLookAsync(p, c, "female", new Dictionary<string, decimal> { ["hair.style"] = 900 }, "dam_hoa-1").FailsAsync(400, "invalid_request"); await ChangeLookAsync(p, c, "robot", new { }, "dam_hoa-1").FailsAsync(400, "invalid_request");
        var still = await p.Http.GetAsync($"/api/v1/characters/{c}").DataAsync(); Assert.Equal("male", still.GetProperty("character").GetProperty("displayGender").GetString()); Assert.Equal(["ao_thun-1", "mu_rom-1", "quan_jean-2"], await WornAsync(p, c));
    }

    [Fact]
    public async Task Six_looks_are_kept_for_the_whole_account()
    {
        var p = await realm.RegisterAsync(); object look = new { gender = "female", appearance = new Dictionary<string, decimal> { ["hair.dye"] = 11 }, items = new[] { "dam_cong_chua-1" } };
        foreach (var place in new[] { 1, 6, 1 }) await p.Http.PutAsJsonAsync($"/api/v1/character-creator/looks/{place}", look).DataAsync();
        foreach (var place in new[] { 0, 7 }) await p.Http.PutAsJsonAsync($"/api/v1/character-creator/looks/{place}", look).FailsAsync(404, "not_found");
        await p.Http.PutAsJsonAsync("/api/v1/character-creator/looks/2", new { gender = "female", appearance = new { }, items = new[] { "khong_co-1" } }).FailsAsync(400, "invalid_request");
        var kept = (await p.Http.GetAsync("/api/v1/character-creator/looks").DataAsync()).EnumerateArray().ToArray(); Assert.Equal([1, 6], kept.Select(k => k.GetProperty("place").GetInt32())); Assert.Equal(11, kept[0].GetProperty("appearance").GetProperty("hair.dye").GetInt32());
        Assert.Equal(0, (await (await realm.RegisterAsync()).Http.GetAsync("/api/v1/character-creator/looks").DataAsync()).GetArrayLength());
        Assert.Equal(1, (await p.Http.DeleteAsync("/api/v1/character-creator/looks/1").DataAsync()).GetArrayLength());
        // Keeping a look gives nobody the clothes in it.
        var c = await RealmFixture.CreateCharacterAsync(p); await ChangeLookAsync(p, c, "female", new { }, "dam_cong_chua-1").FailsAsync(400, "invalid_request");
    }

    [Fact]
    public async Task Every_uniform_and_every_gift_exists()
    {
        string[] codes = [.. Feats.All.SelectMany(f => f.Clothes ?? []), .. from role in new[] { "police", "fire", "hospital", "bank", "hall", "cafe", "bar", "factory" } from woman in new[] { true, false } from n in Enumerable.Range(0, 6) from code in Uniforms.For(role, woman, n)! select code];
        foreach (var code in codes.Distinct()) Assert.True(await RealmFixture.ScalarAsync<bool>($"SELECT EXISTS (SELECT 1 FROM clothing_items WHERE code = '{code}' AND asset_status = 'final')"), code);
        Assert.Equal(0L, await RealmFixture.ScalarAsync<long>("SELECT count(*) FROM npc_profiles n WHERE (SELECT count(*) <> count(DISTINCT i.slot) OR NOT (bool_or(i.slot = 'dress') OR (bool_or(i.slot = 'top') AND bool_or(i.slot = 'bottom'))) FROM clothing_items i WHERE i.code = ANY(n.clothing))"));
    }
}
