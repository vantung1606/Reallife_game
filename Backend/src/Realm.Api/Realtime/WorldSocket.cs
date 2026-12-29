using System.Buffers;
using System.Net.WebSockets;
using System.Text.Json;
using Dapper;
using Npgsql;
using Realm.Api.Common;
using Realm.Api.Homes;
using Realm.Api.Tutorials;
using Realm.Api.World;
using Realm.Domain;

using Realm.Api.Social;

namespace Realm.Api.Realtime;

public static class WorldSocket
{
    private const int MaxMessage = 1024, MaxMessagesPerSecond = 60;
    private sealed record PlayerRow { public Guid UserId { get; init; } public string? TitleCode { get; init; } public string Name { get; init; } = ""; public string Gender { get; init; } = ""; public string Appearance { get; init; } = "{}"; public string[] Items { get; init; } = []; public double? LastX { get; init; } public double? LastZ { get; init; } public decimal Energy { get; init; } public decimal Health { get; init; } public decimal[] Needs { get; init; } = []; }

    public static void MapWorldSocket(this WebApplication app) => app.Map("/ws", async (HttpContext http, string? ticket, IEphemeralStore store, NpgsqlDataSource source, WorldServer world, WorldMap map, HomeService homes, TutorialService tutorial, Clinic clinic, Safety.Police police, SocialService social, ILogger<WorldServer> logger) =>
    {
        if (!http.WebSockets.IsWebSocketRequest) throw AppException.Invalid("This address accepts WebSocket connections only.");
        // Browsers always send Origin; refusing other sites stops them from using a visitor's connection.
        if (http.Request.Headers.Origin.ToString() is { Length: > 0 } origin && Uri.TryCreate(origin, UriKind.Absolute, out var o) && !AllowedOrigin(o, http)) throw new AppException(403, "forbidden_origin", "Origin is not allowed.");
        if (await store.TakeAsync(RealtimeEndpoints.Key(ticket ?? "")) is not { } characterId) throw new AppException(401, "invalid_ticket", "Ticket is invalid, used or expired.");
        PlayerRow row;
        await using (var db = await source.OpenConnectionAsync())
            row = await db.QuerySingleOrDefaultAsync<PlayerRow>("""
                SELECT c.user_id, c.title_code, c.name::text, c.display_gender AS gender, a.parameters::text AS appearance, c.last_x, c.last_z,
                  coalesce((SELECT value FROM character_stats s WHERE s.character_id = c.id AND s.stat_key = 'energy'), 100) AS energy, coalesce((SELECT value FROM character_stats s WHERE s.character_id = c.id AND s.stat_key = 'health'), 100) AS health,
                  (SELECT array_agg(s.value ORDER BY array_position(@keys, s.stat_key)) FROM character_stats s WHERE s.character_id = c.id AND s.stat_key = ANY(@keys)) AS needs,
                  coalesce((SELECT array_agg(i.item_code) FROM character_outfits o JOIN character_outfit_items i ON i.outfit_id = o.id WHERE o.character_id = c.id AND o.is_equipped), '{}') AS items
                FROM characters c JOIN character_appearances a ON a.character_id = c.id JOIN users u ON u.id = c.user_id WHERE c.id = @id AND c.deleted_at IS NULL AND u.status = 'active'
                """, new { id = Guid.Parse(characterId), keys = Needs.Keys }) ?? throw AppException.NotFound("Character");
        using var socket = await http.WebSockets.AcceptWebSocketAsync();
        // The first day begins in front of one's own house.
        var arrival = (X: WorldMap.SpawnX, Z: WorldMap.SpawnZ); var known = row is { LastX: { } lastX, LastZ: { } lastZ } && map.Inside(lastX, lastZ); if (!known && await homes.LotAsync(row.UserId) is { } own) arrival = HomeService.Gate(own);
        var (x, z) = known ? map.Resolve(row.LastX!.Value, row.LastZ!.Value) : map.Resolve(arrival.X, arrival.Z);
        var actor = world.NewActor(row.Name, new(row.Gender, JsonDocument.Parse(row.Appearance).RootElement, row.Items), x, z, Guid.Parse(characterId)); actor.Title = Feats.All.FirstOrDefault(f => f.Code == row.TitleCode)?.Title;
        var client = new Client(actor, row.UserId, Guid.Parse(characterId), socket) { Energy = (double)row.Energy, Health = (double)row.Health, Needs = row.Needs is [var a, var b, var h, var m] ? new((double)a, (double)b, (double)h, (double)m) : Needs.Fresh };
        client.Muted = await social.MutedAsync(client.CharacterId);
        if (!world.Join(client)) { await socket.CloseAsync(WebSocketCloseStatus.PolicyViolation, "full", CancellationToken.None); return; }
        var sending = SendLoop(client);
        try { await tutorial.OpenAsync(client); await clinic.RemindAsync(client); await police.ReturnAsync(client); await ReceiveLoop(client, world, tutorial, http.RequestAborted); }
        catch (Exception e) when (e is WebSocketException or OperationCanceledException or JsonException or InvalidOperationException) { logger.LogInformation("Connection ended: {Reason}", e.GetType().Name); }
        finally { await world.LeaveAsync(client); await sending; }
    }).AllowAnonymous();

    private static bool AllowedOrigin(Uri origin, HttpContext http) => origin.Host == http.Request.Host.Host || (origin.IsLoopback && http.Connection.RemoteIpAddress is { } ip && System.Net.IPAddress.IsLoopback(ip));

    private static async Task SendLoop(Client c)
    {
        try
        {
            await foreach (var message in c.Outbox.Reader.ReadAllAsync())
            {
                using var limit = new CancellationTokenSource(TimeSpan.FromSeconds(10));
                await c.Socket.SendAsync(message, WebSocketMessageType.Text, true, limit.Token);
            }
            if (c.Socket.State is WebSocketState.Open or WebSocketState.CloseReceived) { using var limit = new CancellationTokenSource(2000); await c.Socket.CloseOutputAsync(WebSocketCloseStatus.NormalClosure, null, limit.Token); }
        }
        catch (Exception e) when (e is WebSocketException or OperationCanceledException or ObjectDisposedException) { c.Socket.Abort(); }
    }

    private static async Task ReceiveLoop(Client c, WorldServer world, TutorialService tutorial, CancellationToken aborted)
    {
        var buffer = new byte[MaxMessage]; long second = 0; var count = 0;
        while (c.Socket.State == WebSocketState.Open)
        {
            var r = await c.Socket.ReceiveAsync(buffer, aborted);
            if (r.MessageType != WebSocketMessageType.Text || !r.EndOfMessage) return;
            var now = Environment.TickCount64 / 1000;
            if (now != second) (second, count) = (now, 0);
            if (++count > MaxMessagesPerSecond) return;
            using var json = JsonDocument.Parse(new ReadOnlySequence<byte>(buffer, 0, r.Count));
            var m = json.RootElement;
            if (m.ValueKind != JsonValueKind.Object || !m.TryGetProperty("t", out var type) || type.ValueKind != JsonValueKind.String) return;
            switch (type.GetString())
            {
                case "i" when Number(m, "q") is { } q && Number(m, "x") is { } x && Number(m, "z") is { } z && Number(m, "p") is >= 0 and <= 3 and var p:
                    c.Inputs.Enqueue(new((int)Math.Clamp(q, 0, int.MaxValue), Math.Clamp(x, -1, 1), Math.Clamp(z, -1, 1), (int)p)); break;
                case "j" when c.Commands.Count < 4: c.Commands.Enqueue("jump"); break;
                case "p" when Number(m, "yaw") is { } swing: c.Swings = swing; break;
                case "yield" when c.Commands.Count < 4: c.Commands.Enqueue("yield"); break;
                case "post" when c.Commands.Count < 4 && Number(m, "x") is { } px && Number(m, "z") is { } pz: c.Commands.Enqueue(FormattableString.Invariant($"post:{px}:{pz}")); break;
                case "pet" when c.Commands.Count < 4 && Text(m, "a") is { } order && Pets.Walks.Orders.Contains(order): c.Commands.Enqueue("pet:" + order); break;
                case "u" when c.Commands.Count < 4: c.Commands.Enqueue("use"); break;
                case "door" when c.Commands.Count < 4: c.Commands.Enqueue("door"); break;
                case "w" when c.Commands.Count < 4 && m.TryGetProperty("a", out var a) && a.ValueKind == JsonValueKind.String && a.GetString() is "start" or "stop" or "courier": c.Commands.Enqueue(a.GetString()!); break;
                case "answer" when c.Commands.Count < 4 && m.TryGetProperty("picks", out var picks) && picks.ValueKind == JsonValueKind.Array && picks.GetArrayLength() <= 12 && picks.EnumerateArray().All(p => p.ValueKind == JsonValueKind.Number && p.TryGetInt32(out _)): c.Commands.Enqueue("answer:" + string.Join(',', picks.EnumerateArray().Select(p => p.GetInt32()))); break;
                case "floor" when c.Commands.Count < 4 && Number(m, "n") is >= 0 and < 100 and var floor: c.Commands.Enqueue("floor:" + (int)floor); break;
                case "take" when c.Commands.Count < 4 && m.TryGetProperty("code", out var good) && good.ValueKind == JsonValueKind.String && good.GetString()!.Length <= 40: c.Commands.Enqueue("take:" + good.GetString()); break;
                case "bench" when c.Commands.Count < 4 && Number(m, "x") is { } bx && Number(m, "z") is { } bz && Number(m, "yaw") is { } turn: c.Commands.Enqueue(FormattableString.Invariant($"bench:{bx}:{bz}:{turn}")); break;
                case "v" when c.Commands.Count < 4 && m.TryGetProperty("a", out var v) && v.ValueKind == JsonValueKind.String && v.GetString() is "lock" or "horn" or "bell" or "fares" or "drop": c.Commands.Enqueue(v.GetString()!); break;
                case "t" when c.Talks.Count < 4 && Number(m, "id") is { } who && m.TryGetProperty("topic", out var topic) && topic.ValueKind == JsonValueKind.String: c.Talks.Enqueue(((int)Math.Clamp(who, 0, int.MaxValue), topic.GetString()!)); break;
                case "e" when m.TryGetProperty("name", out var e) && e.ValueKind == JsonValueKind.String: if (c.Activity is null && c.Actor.Line is null) c.Emote = WorldServer.Emotes.Contains(e.GetString()!) ? e.GetString() : null; if (c.Emote == "wave") tutorial.Note(c, "wave"); break;
                case "sow" when c.Seeds.Count < 2 && Text(m, "crop") is { } seed: c.Seeds.Enqueue(seed); break;
                case "farm" when c.FarmMoves.Count < 4 && Text(m, "a") is { } field: c.FarmMoves.Enqueue(new(field, Text(m, "crop") ?? "")); break;
                case "fish" when c.Angler.Count < 8 && Text(m, "a") is "cast" or "strike" or "reel" or "stop": c.Angler.Enqueue(new(Text(m, "a")!, Math.Clamp(Number(m, "power") ?? 0, 0, 1), Number(m, "yaw") ?? 0, Text(m, "rod") ?? "", Text(m, "bait") ?? "", m.TryGetProperty("on", out var on) && on.ValueKind == JsonValueKind.True)); break;
                case "fb" when c.Moves.Count < 12 && Text(m, "a") is { } football: c.Moves.Enqueue(new(football, (int)Math.Clamp(Number(m, "n") ?? 0, -1, 99), Text(m, "text") ?? "", Math.Clamp(Number(m, "power") ?? 0, 0, 1), Math.Clamp(Number(m, "x") ?? 0, -1, 1), Math.Clamp(Number(m, "z") ?? 0, -1, 1), Math.Clamp(Number(m, "curl") ?? 0, -1, 1), (int)Math.Clamp(Number(m, "q") ?? 0, 0, int.MaxValue - 9))); break;
                case "rd" when c.Race is not null && c.Drives.Count < 40 && Number(m, "q") is { } step && Number(m, "s") is { } wheel && Number(m, "g") is { } gas && Number(m, "b") is { } brake: c.Drives.Enqueue(new((int)Math.Clamp(step, 0, int.MaxValue), new(Math.Clamp(wheel, -1, 1), Math.Clamp(gas, 0, 1), Math.Clamp(brake, 0, 1), (int)Math.Clamp(Number(m, "f") ?? 0, 0, 31)))); break;
                case "rc" when c.RaceMoves.Count < 8 && Text(m, "a") is { } racing: c.RaceMoves.Enqueue(new(racing, (int)Math.Clamp(Number(m, "n") ?? 0, -1, 1_000_000), Text(m, "text") ?? "")); break;
                case "bd" when c.RacketMoves.Count < 8 && Text(m, "a") is { } play: c.RacketMoves.Enqueue(new(play, (int)Math.Clamp(Number(m, "n") ?? 0, -1, 99), Text(m, "text") ?? "", Math.Clamp(Number(m, "x") ?? 0, -1, 1), Math.Clamp(Number(m, "z") ?? 0, -1, 1))); break;
                case "tl" when c.CardMoves.Count < 8 && Text(m, "a") is { } cards: c.CardMoves.Enqueue(new(cards, (int)Math.Clamp(Number(m, "n") ?? 0, -1, 1_000_000), Text(m, "text") ?? "")); break;
                case "bi" when c.PoolMoves.Count < 8 && Text(m, "a") is { } pool: c.PoolMoves.Enqueue(new(pool, (int)Math.Clamp(Number(m, "n") ?? 0, -1, 99), Text(m, "text") ?? "", Number(m, "angle") ?? 0, Math.Clamp(Number(m, "power") ?? 0, 0, 1), Number(m, "x") ?? 0, Number(m, "z") ?? 0)); break;
                case "ui" when m.TryGetProperty("name", out var screen) && screen.ValueKind == JsonValueKind.String && Tutorial.ScreenFacts.Contains("ui:" + screen.GetString()): tutorial.Note(c, "ui:" + screen.GetString()); break;
                case "quest" when m.TryGetProperty("a", out var act) && act.ValueKind == JsonValueKind.String: tutorial.Choose(c, act.GetString()!, (int)Math.Clamp(Number(m, "id") ?? 0, 0, 99)); break;
                case "c" when m.TryGetProperty("text", out var t) && t.ValueKind == JsonValueKind.String: await world.ChatAsync(c, t.GetString()!); break;
            }
        }
    }
    private static string? Text(JsonElement m, string name) => m.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String && v.GetString() is { Length: <= 40 } s ? s : null;
    private static double? Number(JsonElement m, string name) => m.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.Number && v.TryGetDouble(out var d) && double.IsFinite(d) ? d : null;
}
