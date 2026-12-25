using System.Net.Http.Json;
using System.Text.Json;
using Realm.Api.World;

namespace Realm.IntegrationTests;

public sealed partial class WorkTests
{
    private static Func<JsonElement, bool> At(int mission, int step) => m => m.GetProperty("mission").ValueKind == JsonValueKind.Number && m.GetProperty("mission").GetInt32() == mission && m.GetProperty("step").GetInt32() == step;
    private static Task<string> TutorialAsync(Guid c) => RealmFixture.ScalarAsync<string>("SELECT mission || ':' || step || ':' || done || ':' || status FROM tutorial_progress WHERE character_id = $1", c);
    private async Task<Bot> ConnectAsync(Player p, Guid c)
    {
        var ticket = (await p.Http.PostAsJsonAsync("/api/v1/realtime/tickets", new { characterId = c }).DataAsync(201)).GetProperty("ticket").GetString();
        return new(await realm.App.Server.CreateWebSocketClient().ConnectAsync(new($"ws://localhost/ws?ticket={ticket}"), CancellationToken.None), Map);
    }

    [Fact]
    public async Task The_tutorial_follows_what_the_player_really_does()
    {
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); var lot = Map.Lots[Map.IndexOf((await HomeAsync(p, c)).GetProperty("parcelId").GetGuid())]; var before = await CashAsync(c);
        using (var me = await ConnectAsync(p, c))
        {
            Assert.Equal(7, (await me.UntilAsync("quest", At(1, 0))).GetProperty("missions").GetArrayLength());
            await me.SendAsync(new { t = "ui", name = "paid" }); await me.SendAsync(new { t = "ui", name = "map" });   // unknown, and known but not asked for yet
            await me.SendAsync(new { t = "ui", name = "look" }); await me.UntilAsync("quest", At(1, 1));
            // Pushing against the front of the house is not walking; only ground really covered counts.
            var dir = lot.Building!.Facing; var q = 0; async Task Go(int n, double dz, int pace) { for (var i = 0; i < n; i++) { await me.SendAsync(new { t = "i", q = ++q, x = 0, z = dz, p = pace }); if (i % 8 == 7) await Task.Delay(400); } }
            await Go(50, dir, 2); await me.UntilAsync("quest", At(1, 2)); await Go(24, -dir, 3); await Go(40, dir, 3); await me.UntilAsync("quest", At(1, 3));
            await me.SendAsync(new { t = "ui", name = "map" }); var next = await me.UntilAsync("quest", At(2, 0)); Assert.NotEqual(JsonValueKind.Null, next.GetProperty("praise").ValueKind); Assert.Equal("Nhà của bạn", next.GetProperty("target").GetProperty("label").GetString());
            await me.CloseAsync();
        }
        Assert.Equal("2:0:1:active", await TutorialAsync(c)); Assert.Equal(before, await CashAsync(c));
        var f = lot.Building.Footprint; await PlaceAsync(c, (f.X0 + f.X1) / 2, lot.Building.Facing > 0 ? f.Z1 + 1 : f.Z0 - 1);
        using (var me = await ConnectAsync(p, c))
        {
            await me.UntilAsync("quest", At(2, 0)); await me.EnterAsync(lot); await me.UntilAsync("quest", At(2, 1));
            async Task Use(string action) { var s = me.Room!.Stations.First(s => s.Action == action); await me.ToAsync(s.X, s.Z); await me.SendAsync(new { t = "u" }); }
            await Use("light"); await Use("sit"); await me.UntilAsync("quest", At(2, 2));   // switching the light too early does not count
            var chair = me.Room!.Stations.First(s => s.Action == "sit"); (me.X, me.Z) = (chair.X, chair.Z);
            await Use("light"); await me.UntilAsync("quest", At(2, 3)); await me.SendAsync(new { t = "quest", a = "skip" }); await me.UntilAsync("quest", At(3, 0)); await me.CloseAsync();
        }
        Assert.Equal("3:0:1:active", await TutorialAsync(c));
    }

    [Fact]
    public async Task A_mission_pays_once_however_often_it_is_repeated()
    {
        var shop = Map.Lots.First(l => l.Kind == "cafe"); var (me, p, c) = await ArriveAsync(shop); using var _ = me; var before = await CashAsync(c);
        async Task Mission5()
        {
            await me.SendAsync(new { t = "quest", a = "start", id = 5 }); await me.UntilAsync("quest", At(5, 0)); await me.SendAsync(new { t = "ui", name = "bank" }); await me.UntilAsync("quest", At(5, 1));
            await p.Http.SendAsync(new(HttpMethod.Post, $"/api/v1/characters/{c}/bank/deposit") { Content = JsonContent.Create(new { amount = 100 }), Headers = { { "Idempotency-Key", Guid.NewGuid().ToString() } } }).DataAsync();
            if (me.Room is null) { await me.UntilAsync("quest", At(5, 2)); await me.EnterAsync(shop); }
            await me.UntilAsync("quest", At(5, 3));   // the second time the player is already inside
            var counter = me.Room!.Stations.First(s => s.Action == "eat"); await me.ToAsync(counter.X, counter.Z); await me.SendAsync(new { t = "u" }); await me.UntilAsync("quest", At(5, 4)); await me.SendAsync(new { t = "ui", name = "ledger" });
        }
        await Mission5(); Assert.Equal(2000, (await me.UntilAsync("reward")).GetProperty("amount").GetInt64()); Assert.Equal(before - 100 - 1500 + 2000, await CashAsync(c));
        await Mission5(); await me.UntilAsync("quest", m => m.GetProperty("mission").GetInt32() == 6); await me.SendAsync(new { t = "quest", a = "stop" }); await me.UntilAsync("quest", m => m.GetProperty("status").GetString() == "skipped"); await me.CloseAsync();
        Assert.Equal(before - 200 - 3000 + 2000, await CashAsync(c)); Assert.Equal("6:0:16:skipped", await TutorialAsync(c));
    }
}
