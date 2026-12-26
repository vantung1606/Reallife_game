using System.Net.Http.Json;
using System.Text.Json;
using Realm.Api.Growth;

namespace Realm.IntegrationTests;

/// <summary>Achievements follow from what the city has recorded, are given once, and carry titles others can see.</summary>
public sealed partial class WorkTests
{
    private static Task<JsonElement> GrowthAsync(Player p, Guid c) => p.Http.GetAsync($"/api/v1/characters/{c}/growth").DataAsync();
    private static JsonElement FeatOf(JsonElement growth, string code) => growth.GetProperty("feats").EnumerateArray().Single(f => f.GetProperty("code").GetString() == code);
    private static bool Done(JsonElement growth, string code) => FeatOf(growth, code).GetProperty("earnedAt").ValueKind != JsonValueKind.Null;
    private static Task RunAsync(string sql) => RealmFixture.ExecuteAsync(RealmFixture.OwnerConnection + ";Search Path=realm,public", sql);

    [Fact]
    public async Task Achievements_come_from_records_and_are_given_once()
    {
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); var fresh = await GrowthAsync(p, c);
        Assert.Equal(1, fresh.GetProperty("level").GetInt32()); Assert.Equal(0, fresh.GetProperty("xp").GetInt32()); Assert.All(fresh.GetProperty("feats").EnumerateArray(), f => Assert.Equal(JsonValueKind.Null, f.GetProperty("earnedAt").ValueKind));   // furniture and money of the first day are not achievements
        await RunAsync($"UPDATE tutorial_progress SET done = 127 WHERE character_id = '{c}'; INSERT INTO tutorial_progress(character_id, done) VALUES ('{c}', 127) ON CONFLICT DO NOTHING");
        var service = Get<GrowthService>(); await Task.WhenAll(Enumerable.Range(0, 6).Select(_ => service.CheckAsync(c)));
        var after = await GrowthAsync(p, c); Assert.True(Done(after, "first_day") && Done(after, "settled")); Assert.Equal(7 * 15 + 20 + 60, after.GetProperty("xp").GetInt32()); Assert.Equal(3, after.GetProperty("level").GetInt32());
        Assert.Equal(1L, await RealmFixture.ScalarAsync<long>("SELECT count(*) FROM character_furniture WHERE character_id = $1 AND item_code = 'plant' AND parcel_id IS NULL", c));
        Assert.False(Done(after, "first_piece"));   // a present is not a purchase
        await RunAsync($"INSERT INTO character_furniture(character_id, item_code) VALUES ('{c}', 'chair')"); Assert.True(Done(await GrowthAsync(p, c), "first_piece"));
        // What was reached once stays, even when the figures go back.
        await RunAsync($"UPDATE tutorial_progress SET done = 0 WHERE character_id = '{c}'"); Assert.True(Done(await GrowthAsync(p, c), "settled"));
        await (await realm.RegisterAsync()).Http.GetAsync($"/api/v1/characters/{c}/growth").FailsAsync(404, "not_found");
    }

    [Fact]
    public async Task A_title_has_to_be_earned_and_others_see_it()
    {
        var (me, p, c) = await ArriveAsync(Map.Lots.First(l => l.Kind == "cafe")); using var _ = me; Task<HttpResponseMessage> Wear(string? code) => p.Http.PostAsJsonAsync($"/api/v1/characters/{c}/title", new { code });
        await Wear("first_day").FailsAsync(409, "not_earned"); await Wear("nobody").FailsAsync(404, "not_found"); await Wear("first_shift").FailsAsync(404, "not_found");   // the last one has no title
        await RunAsync($"UPDATE tutorial_progress SET done = 1 WHERE character_id = '{c}'"); await Get<GrowthService>().CheckAsync(c);
        var feat = await me.UntilAsync("feat"); Assert.Equal("Người mới đến", feat.GetProperty("title").GetString()); Assert.Equal(35, (await me.UntilAsync("level", m => m.GetProperty("xp").GetInt32() > 0)).GetProperty("xp").GetInt32());
        (await Wear("first_day")).EnsureSuccessStatusCode(); Assert.Equal("Người mới đến", (await me.UntilAsync("title")).GetProperty("title").GetString());
        var (other, _, _) = await ArriveAsync(Map.Lots.First(l => l.Kind == "cafe")); using (other) Assert.Equal("Người mới đến", (await other.UntilAsync("actor", a => a.TryGetProperty("key", out var k) && k.ValueKind == JsonValueKind.String && k.GetGuid() == c)).GetProperty("title").GetString());
        (await Wear(null)).EnsureSuccessStatusCode(); Assert.Equal(JsonValueKind.Null, (await GrowthAsync(p, c)).GetProperty("title").ValueKind);
    }
}
