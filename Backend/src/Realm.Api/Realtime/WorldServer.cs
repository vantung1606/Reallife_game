using System.Collections.Concurrent;
using System.Diagnostics;
using System.Net.WebSockets;
using System.Text.Json;
using System.Threading.Channels;
using Dapper;
using Npgsql;
using Realm.Api.Homes;
using Realm.Api.Jobs;
using Realm.Api.Tutorials;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.Realtime;

public sealed record Look(string Gender, JsonElement Appearance, string[] Items);

/// <summary>Anything that moves through the city. Changed only by the simulation loop.</summary>
public sealed class Actor(int id, string name, Look look, bool npc)
{
    public int Id { get; } = id;
    public string Name { get; } = name;
    public Look Look { get; } = look;
    public bool Npc { get; } = npc;
    public double X, Z, Yaw;
    /// <summary>0 is the open city; otherwise the building the actor is in.</summary>
    public int Space;
    public string Motion = "idle";
}

public sealed record MoveInput(int Seq, double Dx, double Dz, int Pace);

public sealed class Client(Actor actor, Guid userId, Guid characterId, WebSocket socket)
{
    public Actor Actor { get; } = actor;
    public Guid UserId { get; } = userId;
    public Guid CharacterId { get; } = characterId;
    public WebSocket Socket { get; } = socket;
    public ConcurrentQueue<MoveInput> Inputs { get; } = new();
    public HashSet<int> Known { get; } = [];
    public int LastSeq;
    public double Budget = 4;
    public double Quiet;
    public string? Emote;
    /// <summary>The free spot in front of the seat, from which the first step after sitting starts.</summary>
    public (double X, double Z)? Rise;
    public double Energy = 100;
    // Used by the simulation loop only, except for the queues.
    public Interior? Room;
    public bool OwnsRoom, Busy;
    public volatile bool Talking;
    public volatile bool Gone;
    public double DoorX, DoorZ;
    public Shift? Shift;
    public Activity? Activity;
    public Guide? Guide;
    public ConcurrentQueue<string> Commands { get; } = new();
    public ConcurrentQueue<(int Id, string Topic)> Talks { get; } = new();
    public ConcurrentQueue<Action> Results { get; } = new();
    // A slow client loses old snapshots instead of growing server memory.
    public Channel<byte[]> Outbox { get; } = Channel.CreateBounded<byte[]>(new BoundedChannelOptions(64) { FullMode = BoundedChannelFullMode.DropOldest, SingleReader = true });
    private readonly Queue<long> chatTimes = new();

    public void Send(object message) => Outbox.Writer.TryWrite(JsonSerializer.SerializeToUtf8Bytes(message, WorldServer.Json));
    public bool MayChat() { var now = Environment.TickCount64; while (chatTimes.TryPeek(out var t) && now - t > 10_000) chatTimes.Dequeue(); if (chatTimes.Count >= 5) return false; chatTimes.Enqueue(now); return true; }
}

/// <summary>Authoritative simulation: clients send intentions; positions, speed and collision are decided here.</summary>
public sealed class WorldServer(WorldMap map, HomeRegistry homes, Activities activities, Conversations conversations, TutorialService tutorial, NpgsqlDataSource source, ILogger<WorldServer> logger) : BackgroundService
{
    public const double Step = 0.05;
    public static readonly double[] Speeds = [0, 1.5, 3.4, 5.8];   // m/s: stand, walk, jog, sprint
    public static readonly HashSet<string> Emotes = ["wave", "talk", "phone", "clap", "dance", "nod", "sit"];
    public static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    private const double ViewDistance = 110, ForgetDistance = 130, ChatDistance = 30;
    private const int InputLimit = 40, MaxClients = 200;
    private readonly ConcurrentDictionary<Guid, Client> clients = new();
    private readonly List<Resident> npcs = [];
    private readonly Traffic traffic = new(map.Roads.Where(r => r.Width >= 10).Select(r => new TrafficRoad(r.X0, r.Z0, r.X1, r.Z1, r.Width)).ToArray(), VehicleCount, 2026);
    private const int VehicleCount = 230;
    private const double VehicleView = 170, HornDistance = 70;
    private int nextId;

    public int Online => clients.Count;
    public Actor NewActor(string name, Look look, double x, double z) => new(Interlocked.Increment(ref nextId), name, look, false) { X = x, Z = z };

    public bool Join(Client client)
    {
        if (clients.Count >= MaxClients && !clients.ContainsKey(client.UserId)) return false;
        // One live connection per account: a new one replaces the old.
        clients.AddOrUpdate(client.UserId, client, (_, old) => { old.Send(new { t = "bye", reason = "replaced" }); old.Outbox.Writer.TryComplete(); return client; });
        client.Send(new { t = "hello", id = client.Actor.Id, x = client.Actor.X, z = client.Actor.Z, step = Step, speeds = Speeds, minute = Math.Round(CityClock.Minute(DateTimeOffset.UtcNow), 2), energy = Math.Round(client.Energy, 1), tired = ShiftPay.Tired, vehicles = traffic.Vehicles.Select(v => new[] { Array.IndexOf(Traffic.Kinds, v.Kind), v.Color }), homes = homes.All.Select(h => new[] { h.Lot, h.Level, h.Wall, h.Roof }) });
        return true;
    }

    public async Task LeaveAsync(Client client)
    {
        // Saved before the socket closes, so an immediate reconnect starts from the right place.
        await SaveAsync([client]); await activities.SettleLeavingAsync(client); await tutorial.CloseAsync(client);
        clients.TryRemove(new(client.UserId, client));
        client.Outbox.Writer.TryComplete();
    }

    public async Task ChatAsync(Client from, string text)
    {
        text = text.Trim();
        if (text.Length is 0 or > 200 || text.Any(char.IsControl)) return;
        if (!from.MayChat()) { from.Send(new { t = "notice", text = "Bạn gửi tin quá nhanh." }); return; }
        await using (var db = await source.OpenConnectionAsync())
            await db.ExecuteAsync("INSERT INTO chat_messages(channel, sender_character_id, body) VALUES ('nearby', @CharacterId, @text)", new { from.CharacterId, text });
        foreach (var c in clients.Values) if (c.Actor.Space == from.Actor.Space && Distance(c.Actor, from.Actor) <= ChatDistance) c.Send(new { t = "chat", id = from.Actor.Id, name = from.Actor.Name, text });
    }

    protected override async Task ExecuteAsync(CancellationToken stop)
    {
        await LoadNpcsAsync();
        activities.RoomMessage += (space, message) => { foreach (var c in clients.Values) if (c.Actor.Space == space) c.Send(message); };
        homes.Built += h => { foreach (var c in clients.Values) c.Send(new { t = "home", home = new[] { h.Lot, h.Level, h.Wall, h.Roof } }); };
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(Step));
        var clock = Stopwatch.StartNew();
        for (long tick = 1; await timer.WaitForNextTickAsync(stop); tick++)
        {
            try
            {
                var dt = Math.Min(0.25, clock.Elapsed.TotalSeconds); clock.Restart();
                foreach (var c in clients.Values) { activities.Tick(c, dt); Talk(c); Move(c, dt); }
                if (!clients.IsEmpty)
                {
                    foreach (var r in npcs) r.Live(dt, traffic);
                    traffic.Step(dt, CityClock.Minute(DateTimeOffset.UtcNow), clients.Values.Select(c => c.Actor).Concat(npcs.Select(n => n.Actor)).Where(a => a.Space == 0).Select(OnFoot).ToArray());
                    foreach (var v in traffic.Horns) foreach (var c in clients.Values) if (Math.Abs(c.Actor.X - v.X) + Math.Abs(c.Actor.Z - v.Z) < HornDistance) c.Send(new { t = "horn", x = Math.Round(v.X, 1), z = Math.Round(v.Z, 1) });
                }
                if (tick % 2 == 0) foreach (var c in clients.Values) Snapshot(c);
                if (tick % 600 == 0) _ = SaveAsync(clients.Values.ToArray());
            }
            catch (Exception e) { logger.LogError(e, "Simulation tick failed"); }
        }
    }

    private static Walker OnFoot(Actor a) { var speed = a.Motion switch { "walk" => Speeds[1], "jog" => Speeds[2], "sprint" => Speeds[3], _ => 0 }; return new(a.X, a.Z, Math.Sin(a.Yaw) * speed, Math.Cos(a.Yaw) * speed); }

    private void Talk(Client c)
    {
        while (c.Talks.TryDequeue(out var t)) if (npcs.Find(n => n.Actor.Id == t.Id) is { } resident) conversations.Say(c, resident, t.Topic, Online);
    }

    public void Move(Client c, double elapsed)
    {
        // Movement is paid for with real time, so sending inputs faster does not move a player faster.
        c.Budget = Math.Min(c.Budget + elapsed / Step, 8);
        // Clients send nothing while standing still.
        if (c.Inputs.IsEmpty) { c.Quiet += elapsed; if (c.Quiet > 0.25) c.Actor.Motion = c.Emote ?? "idle"; return; }
        c.Quiet = 0;
        while (c.Budget >= 1 && c.Inputs.TryDequeue(out var i))
        {
            c.Budget--; c.LastSeq = i.Seq;
            var length = Math.Sqrt(i.Dx * i.Dx + i.Dz * i.Dz);
            if (length < 0.01 || i.Pace == 0) { c.Actor.Motion = c.Emote ?? "idle"; continue; }
            activities.Cancel(c); c.Emote = null; if (c.Rise is { } rise) { (c.Actor.X, c.Actor.Z) = rise; c.Rise = null; }
            // Tired people cannot sprint.
            var pace = c.Energy < ShiftPay.Tired ? Math.Min(i.Pace, 2) : i.Pace; var speed = Speeds[pace] * Step / length; double x = c.Actor.X + i.Dx * speed, z = c.Actor.Z + i.Dz * speed;
            if (c.Room is null) (x, z) = traffic.PushOut(x, z);
            var (fromX, fromZ) = (c.Actor.X, c.Actor.Z); (c.Actor.X, c.Actor.Z) = c.Room is { } room ? room.Resolve(x, z) : map.Resolve(x, z);
            tutorial.Note(c, pace == 3 ? "run" : "walk", Math.Sqrt(Math.Pow(c.Actor.X - fromX, 2) + Math.Pow(c.Actor.Z - fromZ, 2)));
            c.Actor.Yaw = Math.Atan2(i.Dx, i.Dz);
            c.Actor.Motion = pace switch { 1 => "walk", 2 => "jog", _ => "sprint" };
        }
        while (c.Inputs.Count > InputLimit) c.Inputs.TryDequeue(out _);
    }

    private void Snapshot(Client c)
    {
        var seen = new List<object>();
        foreach (var a in clients.Values.Select(x => x.Actor).Concat(npcs.Select(n => n.Actor)))
        {
            if (a == c.Actor) continue;
            var known = c.Known.Contains(a.Id);
            if (!Shares(c.Actor, a) || Distance(a, c.Actor) > (known ? ForgetDistance : ViewDistance)) { if (known) { c.Known.Remove(a.Id); c.Send(new { t = "gone", id = a.Id }); } continue; }
            if (!known) { c.Known.Add(a.Id); c.Send(new { t = "actor", id = a.Id, name = a.Name, npc = a.Npc, look = a.Look }); }
            seen.Add(new object[] { a.Id, Math.Round(a.X, 2), Math.Round(a.Z, 2), Math.Round(a.Yaw, 2), a.Motion });
        }
        var live = clients.Values.Select(x => x.Actor.Id).Concat(npcs.Select(n => n.Actor.Id)).ToHashSet();
        foreach (var id in c.Known.Where(k => !live.Contains(k)).ToArray()) { c.Known.Remove(id); c.Send(new { t = "gone", id }); }
        c.Send(new { t = "s", q = c.LastSeq, x = Math.Round(c.Actor.X, 3), z = Math.Round(c.Actor.Z, 3), n = clients.Count, a = seen,
            v = traffic.Vehicles.Where(v => Math.Abs(v.X - c.Actor.X) < VehicleView && Math.Abs(v.Z - c.Actor.Z) < VehicleView).Select(v => new[] { v.Id, Math.Round(v.X, 2), Math.Round(v.Z, 2), Math.Round(v.Yaw, 3) }) });
    }

    // From inside, people passing the windows are visible; from outside, nobody can look in.
    private static bool Shares(Actor viewer, Actor other) => other.Space == viewer.Space || other.Space == 0;
    private static double Distance(Actor a, Actor b) => Math.Sqrt((a.X - b.X) * (a.X - b.X) + (a.Z - b.Z) * (a.Z - b.Z));

    private async Task SaveAsync(IReadOnlyCollection<Client> list)
    {
        try
        {
            await using var db = await source.OpenConnectionAsync();
            foreach (var c in list) await db.ExecuteAsync("UPDATE characters SET last_x = @X, last_z = @Z WHERE id = @CharacterId", c.Actor.Space == 0 ? new { c.Actor.X, c.Actor.Z, c.CharacterId } : new { X = c.DoorX, Z = c.DoorZ, c.CharacterId });
        }
        catch (Exception e) { logger.LogError(e, "Positions could not be saved"); }
    }

    private sealed record NpcRow { public Guid Id { get; init; } public string Name { get; init; } = ""; public string Gender { get; init; } = ""; public string Appearance { get; init; } = "{}"; public string[] Clothing { get; init; } = []; public Guid? Home { get; init; } }
    private async Task LoadNpcsAsync()
    {
        await using var db = await source.OpenConnectionAsync();
        var rows = (await db.QueryAsync<NpcRow>("SELECT n.id, n.name, n.gender, n.appearance::text, n.clothing, p.id AS home FROM npc_profiles n LEFT JOIN land_parcels p ON p.location_id = n.home_location_id WHERE n.role = 'civilian' AND n.is_active ORDER BY p.id IS NOT NULL, n.name, n.id")).ToArray();
        // Every fourth resident works behind a counter in a public building; the others walk the streets.
        var local = new Queue<Lot>(map.Lots.Where(l => l.Kind is "cafe" or "shop"));
        var posts = new Queue<Lot>(map.Lots.Where(l => l.Name is not null && l.Building is not null && l.Kind is not ("cafe" or "shop")).Concat(map.Lots.Where(l => l.Building?.Style is "shophouse" or "tower")));
        for (var i = 0; i < rows.Length; i++)
        {
            var ward = rows[i].Home is { } home && map.IndexOf(home) is >= 0 and var at ? map.Lots[at].Ward : -1;
            if (i % 4 == 3 && (ward < 0 ? posts : local).TryDequeue(out var lot) && activities.Room(activities.SpaceOf(lot)).Staff is { } post)
            {
                npcs.Add(new(rows[i].Id, lot, new Actor(Interlocked.Increment(ref nextId), rows[i].Name, new(rows[i].Gender, JsonDocument.Parse(rows[i].Appearance).RootElement, rows[i].Clothing), true) { X = post.X, Z = post.Z, Yaw = post.Yaw, Space = activities.SpaceOf(lot), Motion = i % 8 == 3 ? "idle" : "idle2" }, null)); continue;
            }
            var route = NpcRoute.Around(map.Wards[ward >= 0 ? ward : i % 2 == 0 ? 0 : i / 2 % map.Wards.Count], i);
            var actor = new Actor(Interlocked.Increment(ref nextId), rows[i].Name, new(rows[i].Gender, JsonDocument.Parse(rows[i].Appearance).RootElement, rows[i].Clothing), true);
            route.Place(actor); npcs.Add(new(rows[i].Id, null, actor, route));
        }
    }
}

/// <summary>Someone who lives in the city: behind a counter, or walking a route. Stops for a chat.</summary>
public sealed class Resident(Guid id, Lot? post, Actor actor, NpcRoute? route)
{
    private readonly (double Yaw, string Motion) habit = (actor.Yaw, actor.Motion);
    private double attention, speaking;
    public Guid Id { get; } = id;
    /// <summary>The place whose counter this resident works at.</summary>
    public Lot? Post { get; } = post;
    public Actor Actor { get; } = actor;
    public void Listen(double yaw, double seconds, double talk) { Actor.Yaw = yaw; (attention, speaking) = (seconds, talk); }
    public void Live(double dt, Traffic traffic)
    {
        if (attention > 0)
        {
            attention -= dt; speaking -= dt; Actor.Motion = speaking > 0 ? "talk" : "idle"; if (attention > 0) return;
            if (route is null) (Actor.Yaw, Actor.Motion) = habit;
        }
        if (route is null) return;
        var (x, z) = (Actor.X, Actor.Z); route.Advance(Actor, dt);
        // Nobody walks through a vehicle: wait until it has gone.
        if ((Actor.X, Actor.Z) != (x, z) && traffic.PushOut(Actor.X, Actor.Z) != (Actor.X, Actor.Z)) (Actor.X, Actor.Z, Actor.Motion) = (x, z, "idle");
    }
}

/// <summary>A pedestrian's loop along the pavements of one ward's two streets.</summary>
public sealed class NpcRoute((double X, double Z)[] points, double speed, int start, double pause)
{
    private int target = (start + 1) % points.Length;
    private double wait;

    public static NpcRoute Around(Ward w, int n)
    {
        double side = n % 4 < 2 ? 13.6 : -13.6, near = w.Bounds.Z0 + 115 + side, far = w.Bounds.Z0 + 345 - side, inset = 18 + n % 5 * 24;
        double left = w.Bounds.X0 - 8.2, right = w.Bounds.X1 + 8.2,   // the zebra crossings
             middle = w.Bounds.X0 + inset + 120;
        (double, double)[] loop = n % 3 == 0 ? [(left, near), (middle, near), (right, near), (right, far), (middle, far), (left, far)] : [(left + inset, near), (middle, near), (right - inset, near), (middle + 60, near)];
        return new(n % 2 == 0 ? loop : loop.Reverse().ToArray(), 1.15 + n % 7 * 0.06, n % loop.Length, 2 + n % 6);
    }
    public void Place(Actor a) { var (p, q) = (points[start], points[target]); var k = 0.13 * (start * 5 % 7 + 1); (a.X, a.Z) = (p.X + (q.X - p.X) * k, p.Z + (q.Z - p.Z) * k); }
    public void Advance(Actor a, double dt)
    {
        if (wait > 0) { wait -= dt; return; }
        var (x, z) = points[target]; double dx = x - a.X, dz = z - a.Z, left = Math.Sqrt(dx * dx + dz * dz), go = speed * dt;
        if (left <= go) { (a.X, a.Z) = (x, z); target = (target + 1) % points.Length; wait = pause; a.Motion = target % 3 == 0 ? "phone" : "idle"; return; }
        a.X += dx / left * go; a.Z += dz / left * go; a.Yaw = Math.Atan2(dx, dz); a.Motion = "walk";
    }
}
