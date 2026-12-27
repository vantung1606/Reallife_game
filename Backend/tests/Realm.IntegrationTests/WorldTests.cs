using System.Net.Http.Json;
using System.Net.WebSockets;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Realm.Api.World;

namespace Realm.IntegrationTests;

[Collection("realm")]
public sealed partial class WorldTests(RealmFixture realm)
{
    private async Task<string> TicketAsync(Player p, Guid character) => (await p.Http.PostAsJsonAsync("/api/v1/realtime/tickets", new { characterId = character }).DataAsync(201)).GetProperty("ticket").GetString()!;
    private Task<WebSocket> ConnectAsync(string ticket) => realm.App.Server.CreateWebSocketClient().ConnectAsync(new($"ws://localhost/ws?ticket={ticket}"), CancellationToken.None);
    private async Task<WebSocket> EnterAsync() 
    {
        // Everybody starts at their own house, so people who should meet are placed on the main square.
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); await RealmFixture.ExecuteAsync(RealmFixture.OwnerConnection + ";Search Path=realm,public", FormattableString.Invariant($"UPDATE characters SET last_x = {WorldMap.SpawnX}, last_z = {WorldMap.SpawnZ} WHERE id = '{c}'"));
        return await ConnectAsync(await TicketAsync(p, c));
    }
    private static Task SendAsync(WebSocket s, object m) => s.SendAsync(JsonSerializer.SerializeToUtf8Bytes(m), WebSocketMessageType.Text, true, CancellationToken.None);

    private static async Task<JsonElement> UntilAsync(WebSocket s, Func<JsonElement, bool> match, int seconds = 8)
    {
        using var limit = new CancellationTokenSource(TimeSpan.FromSeconds(seconds));
        var buffer = new byte[64 * 1024]; var last = "nothing";
        while (true)
        {
            var n = 0; ValueWebSocketReceiveResult r;
            try { do { r = await s.ReceiveAsync(buffer.AsMemory(n), limit.Token); n += r.Count; } while (!r.EndOfMessage); }
            catch (OperationCanceledException) { throw new TimeoutException($"Not received within {seconds} s. Last: {last}"); }
            if (r.MessageType == WebSocketMessageType.Close) throw new InvalidOperationException("closed");
            last = Encoding.UTF8.GetString(buffer, 0, n); var m = JsonDocument.Parse(last).RootElement;
            if (match(m)) return m;
        }
    }
    private static Func<JsonElement, bool> Is(string type) => m => m.GetProperty("t").GetString() == type;

    [Fact]
    public async Task Map_contains_every_parcel_and_buildings_stay_inside_their_lots()
    {
        var map = await realm.App.CreateClient().GetAsync("/api/v1/world/map").DataAsync();
        Assert.Equal(await RealmFixture.ScalarAsync<long>("SELECT count(*) FROM land_parcels"), map.GetProperty("lots").GetArrayLength());
        var world = realm.App.Services.GetRequiredService<WorldMap>();
        Assert.All(world.Lots.Where(l => l.Building is not null), l =>
        {
            var f = l.Building!.Footprint;
            Assert.True(f.X0 >= l.Bounds.X0 && f.X1 <= l.Bounds.X1 && f.Z0 >= l.Bounds.Z0 && f.Z1 <= l.Bounds.Z1, l.Code);
        });
        var spawn = world.Resolve(WorldMap.SpawnX, WorldMap.SpawnZ);
        Assert.Equal((WorldMap.SpawnX, WorldMap.SpawnZ), spawn);
    }

    [Fact]
    public void Nobody_can_stand_inside_a_building_or_leave_the_city()
    {
        var world = realm.App.Services.GetRequiredService<WorldMap>();
        foreach (var b in world.Lots.Where(l => l.Building is not null && !l.Starter).Select(l => l.Building!.Footprint))
        {
            var (x, z) = world.Resolve(b.X0 + 0.2, (b.Z0 + b.Z1) / 2);
            Assert.False(x > b.X0 && x < b.X1 && z > b.Z0 && z < b.Z1);
        }
        Assert.Equal((world.Limits.X0, world.Limits.Z0), world.Resolve(-9999, -9999)); var (_, south) = world.Resolve(300, 9999); Assert.True(south <= world.Limits.Z1);
        // Nor walk on water.
        foreach (var lake in world.Lakes) for (var z = lake.Z - lake.Rz - 3; z < lake.Z + lake.Rz + 3; z += 0.7)
        {
            var x = lake.X - lake.Rx - 5; for (var k = 0; k < 400; k++) (x, _) = world.Resolve(x + 0.3, z);
            if (Math.Abs(z - lake.Z) < lake.Rz - 2) Assert.True(x < lake.X, $"{z}");
        }
    }

    [Fact]
    public async Task Server_moves_the_player_and_flooding_inputs_gives_no_extra_speed()
    {
        using var s = await EnterAsync();
        var hello = await UntilAsync(s, Is("hello"));
        Assert.InRange(hello.GetProperty("minute").GetDouble(), 0, 1440);
        for (var q = 1; q <= 35; q++) await SendAsync(s, new { t = "i", q, x = 1, z = 0, p = 1 });
        var early = await UntilAsync(s, m => Is("s")(m) && m.GetProperty("q").GetInt32() > 0);
        // 35 steps are 1.75 s of walking; only a small burst may be applied at once.
        Assert.InRange(early.GetProperty("q").GetInt32(), 1, 20);
        var end = await UntilAsync(s, m => Is("s")(m) && m.GetProperty("q").GetInt32() == 35);
        Assert.InRange(end.GetProperty("x").GetDouble() - hello.GetProperty("x").GetDouble(), 2.5, 2.7);
    }

    [Fact]
    public async Task Ticket_works_once_and_a_wrong_origin_is_refused()
    {
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p);
        var ticket = await TicketAsync(p, c);
        using (await ConnectAsync(ticket)) { }
        await Assert.ThrowsAnyAsync<Exception>(() => ConnectAsync(ticket));
        var client = realm.App.Server.CreateWebSocketClient();
        client.ConfigureRequest = r => r.Headers.Origin = "https://evil.example";
        var fresh = await TicketAsync(p, c);
        await Assert.ThrowsAnyAsync<Exception>(() => client.ConnectAsync(new($"ws://localhost/ws?ticket={fresh}"), CancellationToken.None));
    }

    [Fact]
    public async Task Players_see_each_other_and_nearby_chat_is_delivered()
    {
        using var a = await EnterAsync(); using var b = await EnterAsync();
        var idA = (await UntilAsync(a, Is("hello"))).GetProperty("id").GetInt32();
        await UntilAsync(b, m => Is("actor")(m) && m.GetProperty("id").GetInt32() == idA);
        await SendAsync(a, new { t = "c", text = "Xin chào" });
        var chat = await UntilAsync(b, Is("chat"));
        Assert.Equal("Xin chào", chat.GetProperty("text").GetString());
        Assert.Equal(idA, chat.GetProperty("id").GetInt32());
    }

    [Fact]
    public async Task A_jump_is_seen_by_others_but_not_more_often_than_people_can_jump()
    {
        using var a = await EnterAsync(); using var b = await EnterAsync();
        var idA = (await UntilAsync(a, Is("hello"))).GetProperty("id").GetInt32(); await UntilAsync(b, m => Is("actor")(m) && m.GetProperty("id").GetInt32() == idA);
        // The second jump comes while the first is still in the air; the chat after it marks the end.
        await SendAsync(a, new { t = "j" }); await Task.Delay(150); await SendAsync(a, new { t = "j" }); await Task.Delay(150); await SendAsync(a, new { t = "c", text = "hop" });
        var seen = 0; await UntilAsync(b, m => { if (Is("jump")(m) && m.GetProperty("id").GetInt32() == idA) seen++; return Is("chat")(m); }); Assert.Equal(1, seen);
        await Task.Delay(700); await SendAsync(a, new { t = "j" }); await UntilAsync(b, Is("jump"));
    }

    [Fact]
    public async Task Chat_spam_is_limited_and_malformed_messages_end_only_that_connection()
    {
        using var a = await EnterAsync(); using var b = await EnterAsync();
        for (var i = 0; i < 6; i++) await SendAsync(a, new { t = "c", text = $"tin {i}" });
        await UntilAsync(a, Is("notice"));
        await a.SendAsync("[not json"u8.ToArray(), WebSocketMessageType.Text, true, CancellationToken.None);
        await Assert.ThrowsAnyAsync<Exception>(() => UntilAsync(a, _ => false));
        await UntilAsync(b, Is("s"));
    }
}
