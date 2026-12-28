using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Realm.IntegrationTests;

/// <summary>Changing one's own house: rooms, furniture, paint and levels.</summary>
public sealed partial class WorkTests
{
    private static async Task<HttpResponseMessage> BuildAsync(Player p, Guid c, string action, object body, string? key = null)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, $"/api/v1/characters/{c}/home/{action}") { Content = JsonContent.Create(body) }; request.Headers.Add("Idempotency-Key", key ?? Guid.NewGuid().ToString()); return await p.Http.SendAsync(request);
    }
    /// <summary>A drawing of the floor as it is now, which tests then change.</summary>
    private sealed class Drawing(JsonElement home, int floor)
    {
        public readonly List<object> Items = [.. home.GetProperty("furniture").EnumerateArray().Where(f => f.GetProperty("parcelId").ValueKind != JsonValueKind.Null && f.GetProperty("floor").GetInt32() == floor).Select(f => Keep(f))];
        public readonly List<double[]> Walls = Numbers(home, floor, "walls"), Doors = Numbers(home, floor, "doors"); public Guid[] Sell = []; public long Cost; public int Wall = home.GetProperty("look").GetProperty("wall").GetInt32(), Fence = home.GetProperty("look").GetProperty("fence").GetInt32();
        private static List<double[]> Numbers(JsonElement h, int f, string what) => [.. h.GetProperty("plans")[f].GetProperty(what).EnumerateArray().Select(w => w.EnumerateArray().Select(n => n.GetDouble()).ToArray())];
        public static object Keep(JsonElement f, double? x = null, double? z = null) => new { id = f.GetProperty("id").GetGuid(), x = x ?? f.GetProperty("x").GetDouble(), z = z ?? f.GetProperty("z").GetDouble(), turn = f.GetProperty("turn").ValueKind == JsonValueKind.Null ? 0 : f.GetProperty("turn").GetInt32(), color = 1 };
        public static object New(string code, double x, double z, int turn = 0) => new { code, x, z, turn, color = 2 };
        public object Body() { var l = home.GetProperty("look"); return new { floor, items = Items, walls = Walls, doors = Doors, sell = Sell, wall = Wall, roof = l.GetProperty("roof").GetInt32(), door = 0, fence = Fence, floorStyle = 0, roomColor = 0, expectedCost = Cost }; }
    }
    private static JsonElement Piece(JsonElement home, string code) => home.GetProperty("furniture").EnumerateArray().First(f => f.GetProperty("code").GetString() == code);
    private static async Task WaitForLevelAsync(Player p, Guid c, int level) { for (var i = 0; i < 100; i++) { if ((await HomeAsync(p, c)).GetProperty("level").GetInt32() == level) return; await Task.Delay(100); } Assert.Fail($"The house did not reach level {level}."); }
    private async Task<(Player P, Guid C, JsonElement Home)> OwnerAsync() { var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); return (p, c, await HomeAsync(p, c)); }

    [Fact]
    public async Task A_drawing_is_paid_for_and_applied_as_a_whole()
    {
        var (p, c, home) = await OwnerAsync(); var cash = await CashAsync(c); var key = Guid.NewGuid().ToString(); var catalogue = await p.Http.GetAsync("/api/v1/world/home-catalogue").DataAsync(); Assert.True(catalogue.GetProperty("items").GetArrayLength() >= 20); Assert.Equal(7, catalogue.GetProperty("levels").GetArrayLength()); Assert.Equal(13, catalogue.GetProperty("styles").GetArrayLength());
        var draw = new Drawing(home, 0); draw.Items.Add(Drawing.New("picture", -2.6, -0.11)); draw.Walls.Add([-4.2, 1.7, -2.2, 1.7]); draw.Wall = (draw.Wall + 1) % 8;
        var plant = Piece(home, "plant"); draw.Items.RemoveAll(i => i.ToString()!.Contains(plant.GetProperty("id").GetString()!)); draw.Sell = [plant.GetProperty("id").GetGuid()]; draw.Cost = 4000 + 3000 + 4000 - 1750;
        await BuildAsync(p, c, "design", draw.Body()).FailsAsync(409, "bad_design");   // the armchair stands in the way of the new wall
        var chair = home.GetProperty("furniture").EnumerateArray().First(f => f.GetProperty("code").GetString() == "chair" && f.GetProperty("x").GetDouble() < -3); draw.Items.RemoveAll(i => i.ToString()!.Contains(chair.GetProperty("id").GetString()!)); draw.Items.Add(Drawing.Keep(chair, -3.7, 2.1));
        draw.Cost--; await BuildAsync(p, c, "design", draw.Body()).FailsAsync(409, "price_changed"); draw.Cost++; Assert.Equal(cash, await CashAsync(c));
        var after = (await Task.WhenAll(Enumerable.Range(0, 4).Select(_ => BuildAsync(p, c, "design", draw.Body(), key).DataAsync())))[0]; Assert.Equal(cash - draw.Cost, await CashAsync(c));   // one key, one payment
        Assert.Equal(3, after.GetProperty("plans")[0].GetProperty("walls").GetArrayLength()); Assert.Equal(home.GetProperty("furniture").GetArrayLength(), after.GetProperty("furniture").GetArrayLength());
        Assert.Equal(-2.6, Piece(after, "picture").GetProperty("x").GetDouble()); Assert.DoesNotContain(after.GetProperty("furniture").EnumerateArray(), f => f.GetProperty("code").GetString() == "plant");
        // What is left out of the drawing goes to storage and can come back.
        var bare = new Drawing(after, 0); bare.Items.Clear(); after = await BuildAsync(p, c, "design", bare.Body()).DataAsync(); Assert.All(after.GetProperty("furniture").EnumerateArray(), f => Assert.Equal(JsonValueKind.Null, f.GetProperty("parcelId").ValueKind));
        var back = new Drawing(after, 0); back.Items.Add(Drawing.Keep(Piece(after, "singlebed"), -3.6, -2.6)); after = await BuildAsync(p, c, "design", back.Body()).DataAsync(); Assert.Equal(1, after.GetProperty("furniture").EnumerateArray().Count(f => f.GetProperty("parcelId").ValueKind != JsonValueKind.Null));
        Assert.Equal(0m, await RealmFixture.ScalarAsync<decimal>("SELECT sum(balance) FROM ledger_accounts"));
    }

    [Fact]
    public async Task Nobody_furnishes_with_things_of_others_or_without_money()
    {
        var (a, ca, home) = await OwnerAsync(); var (b, cb, other) = await OwnerAsync(); var cash = await CashAsync(ca);
        var theft = new Drawing(home, 0); theft.Items.Add(Drawing.Keep(Piece(other, "plant"), -2, 3)); await BuildAsync(a, ca, "design", theft.Body()).FailsAsync(409, "not_owned"); theft.Items.Clear(); theft.Sell = [Piece(other, "plant").GetProperty("id").GetGuid()]; theft.Cost = -1750; await BuildAsync(a, ca, "design", theft.Body()).FailsAsync(409, "not_owned");
        await BuildAsync(b, ca, "design", new Drawing(home, 0).Body()).FailsAsync(404, "not_found");
        var twice = new Drawing(home, 0); twice.Items.Add(twice.Items[0]); await BuildAsync(a, ca, "design", twice.Body()).FailsAsync(400, "invalid_request");
        var rich = new Drawing(home, 0) { Cost = 46_000 }; rich.Items.Add(Drawing.New("tv", -2, 3.4, 2)); await BankAsync(a, ca, "deposit", new { amount = cash - 40_000 }).DataAsync(); await BuildAsync(a, ca, "design", rich.Body()).FailsAsync(409, "insufficient_funds"); Assert.Equal(40_000, await CashAsync(ca));
        await BuildAsync(a, ca, "design", new { floor = 1, expectedCost = 0 }).FailsAsync(409, "bad_design"); await BuildAsync(a, ca, "upgrade", new { expectedPrice = 1 }).FailsAsync(409, "price_changed");
        await BuildAsync(a, ca, "upgrade", new { expectedPrice = 30_000 }, "same-key-1").DataAsync(); await BuildAsync(a, ca, "upgrade", new { expectedPrice = 30_000 }).FailsAsync(409, "already_building"); Assert.Equal(10_000, await CashAsync(ca));
        Assert.Equal(1, (await HomeAsync(a, ca)).GetProperty("level").GetInt32());   // paid for, but not built yet
        await RealmFixture.ExecuteAsync(RealmFixture.OwnerConnection, $"DELETE FROM home_works WHERE character_id = '{ca}'");
    }

    [Fact]
    public async Task A_house_grows_while_its_owner_is_inside_and_gets_stairs()
    {
        var (p, c, home) = await OwnerAsync(); var index = Map.IndexOf(home.GetProperty("parcelId").GetGuid()); var before = Map.Lots[index]; realm.App.Services.GetRequiredService<IConfiguration>()["Realm:BuildSeconds"] = "1";
        var ticket = (await p.Http.PostAsJsonAsync("/api/v1/realtime/tickets", new { characterId = c }).DataAsync(201)).GetProperty("ticket").GetString();
        using var me = new Bot(await realm.App.Server.CreateWebSocketClient().ConnectAsync(new($"ws://localhost/ws?ticket={ticket}"), CancellationToken.None), Map); await me.UntilAsync("hello"); await me.EnterAsync(before);
        foreach (var (level, price) in new[] { (2, 30_000), (3, 90_000) })
        {
            await BuildAsync(p, c, "upgrade", new { expectedPrice = price }).DataAsync(); await me.UntilAsync("home", m => m.GetProperty("home")[0].GetInt32() == index && m.GetProperty("home")[6].GetInt32() == level);
            var room = await me.UntilAsync("room", m => m.GetProperty("room").GetProperty("level").GetInt32() == level); Assert.True(room.GetProperty("again").GetBoolean()); await WaitForLevelAsync(p, c, level);
        }
        var grown = Map.Lots[index]; Assert.Equal(11.5, grown.Building!.Footprint.Depth, 6); Assert.Equal(before.Building!.Footprint.Width, grown.Building.Footprint.Width); Assert.Equal(Realm.Api.Homes.HomeService.Gate(before), Realm.Api.Homes.HomeService.Gate(grown));
        // The rear wall is where the house now ends.
        var f = grown.Building.Footprint; double middle = (f.X0 + f.X1) / 2, behind = grown.Building.Facing > 0 ? f.Z0 + 1 : f.Z1 - 1; Assert.NotEqual((middle, behind), Map.Resolve(middle, behind));
        // Upstairs belongs to the same house, can be furnished, and people get there by the stairs.
        home = await HomeAsync(p, c); Assert.Equal(2, home.GetProperty("plans").GetArrayLength()); var up = new Drawing(home, 1) { Cost = 34_000 }; up.Items.Add(Drawing.New("bed", 2, 0, 0)); await BuildAsync(p, c, "design", up.Body()).DataAsync();
        var plan = realm.App.Services.GetRequiredService<Realm.Api.Realtime.Activities>(); var ground = plan.Room(index + 1); var stairs = ground.Stations.Single(s => s.Action == "up"); me.Room = ground;
        await me.ToAsync(stairs.X, stairs.Z);   // through the bedroom into the new room and round the stairs
        await me.SendAsync(new { t = "u" }); var upstairs = await me.UntilAsync("room", m => m.GetProperty("room").GetProperty("floor").GetInt32() == 1); Assert.Contains(upstairs.GetProperty("room").GetProperty("items").EnumerateArray(), i => i[0].GetString() == "bed");
        me.X = upstairs.GetProperty("x").GetDouble(); me.Z = upstairs.GetProperty("z").GetDouble(); await me.SendAsync(new { t = "u" }); Assert.Equal(0, (await me.UntilAsync("room")).GetProperty("room").GetProperty("floor").GetInt32());
    }
}
