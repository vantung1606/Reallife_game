using System.Net.Http.Json;
using System.Text.Json;
using Realm.Domain;

namespace Realm.IntegrationTests;

/// <summary>Festivals: litter that is collected together, a concert people come to, and a market with lower prices.</summary>
public sealed partial class WorkTests
{
    private static bool On(JsonElement festival, string kind) => festival.GetProperty("now") is { ValueKind: JsonValueKind.Object } n && n.GetProperty("kind").GetString() == kind;
    private async Task FestiveAsync(string kind, Func<Task> scene)
    {
        _ = Map;   // the server reads its own settings when it starts, so it has to run before they are changed here
        (Festival.Fixed, Weather.Fixed) = (kind, Weather.Clear); try { await scene(); } finally { (Festival.Fixed, Weather.Fixed) = ("none", null); }
    }
    private static Task<long> VisitsAsync(Guid c, string kind) => RealmFixture.ScalarAsync<long>("SELECT count(*) FROM event_visits WHERE character_id = $1 AND kind = $2", c, kind);
    private static async Task HoldsAsync(Func<Task<bool>> fact) { for (var i = 0; i < 50; i++) { if (await fact()) return; await Task.Delay(100); } Assert.Fail("It did not happen within five seconds."); }

    /// <summary>What is told on arrival, or a moment later when the festival has only just begun.</summary>
    private async Task<JsonElement> FestivalAsync(Player p, Guid c, string kind)
    {
        using var me = await ConnectAsync(p, c); var told = (await me.UntilAsync("hello")).GetProperty("festival"); if (!On(told, kind)) told = await me.UntilAsync("festival", m => On(m, kind)); await me.CloseAsync(); return told;
    }

    [Fact]
    public Task Litter_is_collected_once_and_the_park_is_clean_in_the_end() => FestiveAsync(Festival.Cleanup, async () =>
    {
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); JsonElement[] litter; litter = [.. (await FestivalAsync(p, c, Festival.Cleanup)).GetProperty("litter").EnumerateArray()];
        Assert.Equal(FestivalGround.Pieces, litter.Length); var left = litter.Select(l => (Id: l[0].GetInt32(), X: l[1].GetDouble(), Z: l[2].GetDouble())).ToList(); await PlaceAsync(c, left[0].X + 0.5, left[0].Z);
        using var me = await ConnectAsync(p, c); var hello = await me.UntilAsync("hello"); Assert.True(On(hello.GetProperty("festival"), Festival.Cleanup)); (me.X, me.Z) = (hello.GetProperty("x").GetDouble(), hello.GetProperty("z").GetDouble());
        while (left.Count > 0)
        {
            var next = left.MinBy(l => Math.Pow(l.X - me.X, 2) + Math.Pow(l.Z - me.Z, 2)); await me.ToAsync(next.X, next.Z); await me.SendAsync(new { t = "u" }); await me.SendAsync(new { t = "u" });   // twice, but it is picked up once
            var told = await me.UntilAsync("litter"); Assert.Equal(1, left.RemoveAll(l => l.Id == told.GetProperty("id").GetInt32())); Assert.Equal(left.Count, told.GetProperty("left").GetInt32());
        }
        Assert.Equal(1, (await me.UntilAsync("cleaned")).GetProperty("people").GetInt32()); await HoldsAsync(async () => await RealmFixture.ScalarAsync<decimal>("SELECT value FROM character_stats WHERE character_id = $1 AND stat_key = 'reputation'", c) == 2); Assert.Equal(1L, await VisitsAsync(c, Festival.Cleanup));
    });

    [Fact]
    public Task Music_draws_neighbours_and_counts_who_listens() => FestiveAsync(Festival.Music, async () =>
    {
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); JsonElement place; place = (await FestivalAsync(p, c, Festival.Music)).GetProperty("now").GetProperty("place");
        double x = place.GetProperty("x").GetDouble(), z = place.GetProperty("z").GetDouble(), yaw = place.GetProperty("yaw").GetDouble(); await PlaceAsync(c, x, z + Math.Cos(yaw) * 3);
        using var me = await ConnectAsync(p, c); var hello = await me.UntilAsync("hello"); (me.X, me.Z) = (hello.GetProperty("x").GetDouble(), hello.GetProperty("z").GetDouble());
        var singer = await me.UntilAsync("actor", a => a.TryGetProperty("busy", out var b) && b.ValueKind == JsonValueKind.True); Assert.Equal("Mai Ca", singer.GetProperty("name").GetString());
        // The stage is solid: walking at it stops at its edge.
        for (var i = 0; i < 40; i++) { await me.SendAsync(new { t = "i", q = i + 1, x = 0, z = -Math.Cos(yaw), p = 1 }); if (i % 8 == 7) await Task.Delay(400); }
        var at = await me.UntilAsync("s", s => s.GetProperty("q").GetInt32() == 40); Assert.Equal(FestivalGround.Radius, Math.Abs(at.GetProperty("z").GetDouble() - z), 1);
        await HoldsAsync(async () => await VisitsAsync(c, Festival.Music) == 1);
        // They set off one after the other, as each finishes what they were doing.
        int Coming() => Get<Realm.Api.Realtime.WorldServer>().Residents.All.Count(r => r.Errand.What == "show"); await HoldsAsync(() => Task.FromResult(Coming() >= 5)); Assert.InRange(Coming(), 5, 24); // As many as the bigger parks have places before the stage.
    });

    [Fact]
    public Task The_market_lowers_prices_in_shops_of_the_city() => FestiveAsync(Festival.Market, async () =>
    {
        var shop = Map.Lots.First(l => l.Kind == "cafe"); var (me, p, c) = await ArriveAsync(shop); using var _ = me; await me.EnterAsync(shop);
        var water = (await p.Http.GetAsync($"/api/v1/characters/{c}/bag").DataAsync()).EnumerateArray().Single(g => g.GetProperty("code").GetString() == "nuoc_suoi"); long usual = water.GetProperty("usual").GetInt64(), price = water.GetProperty("price").GetInt64(); Assert.Equal(usual * 8 / 10, price);
        var before = await CashAsync(c); await p.Http.SendAsync(Basket(c, "nuoc_suoi", 2, usual * 2, Guid.NewGuid().ToString())).FailsAsync(409, "price_changed"); (await p.Http.SendAsync(Basket(c, "nuoc_suoi", 2, price * 2, Guid.NewGuid().ToString()))).EnsureSuccessStatusCode();
        Assert.Equal(before - 2 * price, await CashAsync(c)); Assert.Equal(1L, await VisitsAsync(c, Festival.Market));
    });
}
