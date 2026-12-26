using Dapper;
using Npgsql;
using Realm.Api.Jobs;
using Realm.Api.Realtime;
using Realm.Api.Residents;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.Safety;

public sealed record CallResult(string Outcome, string Text);

/// <summary>Trouble in the streets: it begins near players, somebody calls, help comes on foot from round the corner, and the caller is thanked. Used by the simulation loop only, except for what it saves.</summary>
public sealed class Incidents(WorldMap map, NpgsqlDataSource source, IConfiguration settings, ILogger<Incidents> logger)
{
    private const double Nearest = 20, Farthest = 48, Told = 130, HelpSpeed = 3.3, HelpNear = 32, HelpFar = 85, SceneSeconds = 9, GoodbyeSeconds = 5, OverSeconds = 60, CryEvery = 11, CallPause = 3;
    private const int MostAtOnce = 6;
    /// <summary>Seconds a player is outdoors before something happens near them, and how long it waits for a call before a resident makes it.</summary>
    private double every = 420, waits = 240; private string? only;
    /// <summary>0 seconds: nothing ever happens. Read again now and then, because tests change it.</summary>
    private void Configure() { every = settings.GetValue("Realm:IncidentSeconds", 420.0); waits = settings.GetValue("Realm:IncidentWaits", 240.0); only = settings["Realm:IncidentKind"]; }
    private readonly List<Case> cases = [];
    private readonly Dictionary<Guid, double> quiet = [], calls = [];
    private readonly Crowd nobody = new();
    private int nextId; private double clock;

    private enum State { Open, Coming, Helping, Over }
    /// <param name="door">The door in front of which it happens, on the pavement.</param>
    private sealed class Case(int id, Trouble what, Doorstep door, double x, double z)
    {
        public Doorstep Door { get; } = door;
        public int Id { get; } = id; public Guid Key { get; } = Guid.NewGuid(); public Trouble What { get; } = what; public double X { get; } = x; public double Z { get; } = z;
        public State State = State.Open; public double Age, Cry; public int Cries;
        public List<Actor> People { get; } = []; public Actor? Helper; public Stroll? Way; public List<(Actor Who, Stroll Way)>? Leaving;
        public (Guid User, Guid Character)? Caller; public HashSet<int> Told { get; } = [];
    }

    public IEnumerable<Actor> People => cases.SelectMany(c => c.Helper is null ? c.People : c.People.Append(c.Helper)).Where(a => a.Space == 0);
    public int Count => cases.Count;

    /// <summary>Every step of the simulation.</summary>
    public void Tick(double dt, double minute, IReadOnlyCollection<Client> clients, Population city, Traffic traffic, Func<string, string, string[]?, Actor> cast)
    {
        if (Math.Floor(clock) != Math.Floor(clock += dt)) Configure(); foreach (var c in cases.ToArray()) Live(c, dt, minute, clients, city, traffic, cast);
        if (every > 0) foreach (var c in clients)
        {
            // Nobody is disturbed indoors, at the wheel, at work or while the guide still explains the city.
            if (c.Actor.Space != 0 || c.Car is not null || c.Shift is not null || c.Guide?.Progress.Status == "active") continue;
            var been = quiet[c.CharacterId] = quiet.GetValueOrDefault(c.CharacterId, every * 0.4) + dt; if (been < every) continue; quiet[c.CharacterId] = every - 5;   // looked for again in a moment if no place fits
            if (cases.Count < MostAtOnce && !cases.Any(o => Away(o, c.Actor) < 200) && Begin(c, city, cast)) foreach (var n in clients) if (Math.Abs(n.Actor.X - c.Actor.X) + Math.Abs(n.Actor.Z - c.Actor.Z) < 250) quiet[n.CharacterId] = 0;
        }
        foreach (var o in cases) foreach (var c in clients) if (!o.Told.Contains(c.Actor.Id) && Away(o, c.Actor) < Told) { o.Told.Add(c.Actor.Id); c.Send(Message(o)); }
    }
    private static double Away(Case o, Actor a) => Math.Sqrt(Math.Pow(o.X - a.X, 2) + Math.Pow(o.Z - a.Z, 2));
    private static object Message(Case o) => new { t = "incident", id = o.Id, kind = o.What.Code, service = o.What.Service, title = o.What.Title, x = Math.Round(o.X, 2), z = Math.Round(o.Z, 2), state = o.State.ToString().ToLowerInvariant(), text = o.State == State.Over ? o.Caller is null ? "Có người gọi giúp rồi, mọi chuyện đã xong." : o.What.Solved : null };
    private static void Tell(Case o, IEnumerable<Client> clients, object message) { foreach (var c in clients) if (o.Told.Contains(c.Actor.Id)) c.Send(message); }

    /// <summary>On the pavement, on the side of the houses, so that others can pass.</summary>
    private static (double X, double Z) Aside(Population city, Doorstep door) { var (x, z) = city.Ways.Before(door); return (x + 1.6, z + door.Side * 0.6); }
    private bool Begin(Client c, Population city, Func<string, string, string[]?, Actor> cast)
    {
        var places = Enumerable.Range(0, map.Lots.Count).Where(i => map.Lots[i] is { Building: not null, Site: null }).Select(i => city.Door(i, 1.2)).Select(d => (Door: d, At: Aside(city, d))).Where(p => Math.Sqrt(Math.Pow(p.At.X - c.Actor.X, 2) + Math.Pow(p.At.Z - c.Actor.Z, 2)) is > Nearest and < Farthest).ToArray(); if (places.Length == 0) return false;
        var (door, at) = places[Random.Shared.Next(places.Length)]; var what = only is { Length: > 0 } ? Trouble.Of(only) : Trouble.All[Random.Shared.Next(Trouble.All.Length)]; var o = new Case(++nextId, what, door, at.X, at.Z);
        void Add(string name, string gender, double dx, double yaw, string motion) { var a = cast(name, gender, null); (a.X, a.Z, a.Yaw, a.Space, a.Motion) = (at.X + dx, at.Z, yaw, 0, motion); o.People.Add(a); }
        var woman = Random.Shared.Next(2) == 0; string gender = woman ? "female" : "male";
        switch (what.Code)
        {
            case "quarrel": Add("Anh Hùng", "male", -0.7, Math.PI / 2, "angry"); Add(woman ? "Chị Loan" : "Anh Lâm", gender, 0.7, -Math.PI / 2, "refuse"); break;
            case "faint": Add(woman ? "Cô Thu" : "Chú Bình", gender, 0, door.Side > 0 ? Math.PI : 0, "groundSit"); break;
            case "fire": Add(woman ? "Chị Hà" : "Anh Sơn", gender, 2.6, -Math.PI / 2, "phone"); break;
            default: Add(woman ? "Chị Ngọc" : "Anh Phúc", gender, 0, door.Side > 0 ? Math.PI : 0, "confused"); break;
        }
        cases.Add(o); Save(db => db.ExecuteAsync("INSERT INTO public_incidents(id, kind, severity, position, about) VALUES (@Key, @Record, @Severity, point(@X, @Z), @Title)", new { o.Key, what.Record, what.Severity, o.X, o.Z, what.Title })); return true;
    }

    private void Live(Case o, double dt, double minute, IReadOnlyCollection<Client> clients, Population city, Traffic traffic, Func<string, string, string[]?, Actor> cast)
    {
        o.Age += dt; o.Cry += dt;
        switch (o.State)
        {
            case State.Open or State.Coming:
                if (o.Cry > CryEvery) { o.Cry = 0; var cry = o.What.Cries[o.Cries++ % o.What.Cries.Length]; var who = o.People[o.Cries % o.People.Count]; foreach (var c in clients) if (Away(o, c.Actor) < 45 && c.Actor.Space == 0) c.Send(new { t = "say", id = who.Id, text = cry }); }
                if (o.State == State.Open) { if (o.Age > waits) Send(o, null, clients, city, cast); return; }
                var h = o.Helper!; if (o.Way is { Done: false } way && Math.Sqrt(Math.Pow(h.X - o.X, 2) + Math.Pow(h.Z - o.Z, 2)) > 1.5 && o.Age < 60) { way.Advance(dt, minute, traffic, nobody); (h.X, h.Z, h.Yaw, h.Motion) = (way.X, way.Z, way.Yaw, way.Walking ? "jog" : "idle"); return; }
                if (Math.Abs(h.X - o.X) + Math.Abs(h.Z - o.Z) > 3) (h.X, h.Z) = (o.X - 1.4, o.Z);   // held up for too long on the way
                h.Yaw = Math.Atan2(o.X - h.X, o.Z - h.Z); h.Motion = o.What.Service switch { "police" => "talk", "fire" => "use", _ => "fix" }; foreach (var p in o.People) if (o.What.Code != "faint") { p.Motion = "listen"; p.Yaw = Math.Atan2(h.X - p.X, h.Z - p.Z); }
                o.State = State.Helping; o.Age = 0; Tell(o, clients, Message(o)); return;
            case State.Helping:
                if (o.Age < SceneSeconds) return; o.State = State.Over; o.Age = 0; foreach (var p in o.People) p.Motion = "idle"; o.Helper!.Motion = "wave"; Tell(o, clients, Message(o)); Thank(o, clients); return;
            default:
                if (o.Age < GoodbyeSeconds) return; o.Leaving ??= Leave(o, city); var home = true; foreach (var (who, back) in o.Leaving) if (who.Space == 0) { back.Advance(dt, minute, traffic, nobody); (who.X, who.Z, who.Yaw, who.Motion) = (back.X, back.Z, back.Yaw, back.Walking ? "walk" : "idle"); if (back.Done) who.Space = Neighbours.Away; else home = false; }
                if (home || o.Age > OverSeconds) cases.Remove(o); return;
        }
    }

    /// <summary>The doors round the corner.</summary>
    private Doorstep[] Doors(Case o, Population city) => Enumerable.Range(0, map.Lots.Count).Where(i => map.Lots[i].Building is not null).Select(i => city.Door(i)).Where(d => Math.Sqrt(Math.Pow(d.X - o.X, 2) + Math.Pow(d.Z - o.Z, 2)) is > HelpNear and < HelpFar).ToArray();
    /// <summary>Everybody goes their way and disappears behind some door.</summary>
    private List<(Actor, Stroll)> Leave(Case o, Population city)
    {
        var away = Doors(o, city); var list = new List<(Actor, Stroll)>();
        foreach (var a in o.Helper is null ? o.People : o.People.Append(o.Helper))
        {
            var way = away.Length == 0 ? [] : Footways.KeepRight(city.Ways.Route(o.Door, away[Random.Shared.Next(away.Length)]), 0.3); way = [new Footstep(a.X, a.Z), .. way.Skip(1)]; list.Add((a, new(a.Id, way, 1.3)));
        }
        return list;
    }
    /// <summary>Help sets out from a door round the corner: the one with the shortest way, and rather one without a street to cross, because nobody likes to wait for help.</summary>
    private static IReadOnlyList<Footstep> Shortest(Case o, IEnumerable<Doorstep> doors, Population city) => doors.OrderBy(d => Math.Abs(d.X - o.X) + Math.Abs(d.Z - o.Z)).Take(12).Select(d => Footways.KeepRight(city.Ways.Route(d, o.Door), 0.3))
        .Where(w => w.Count > 1).OrderBy(w => w.Any(p => p.Over is not null)).ThenBy(Stroll.Length).FirstOrDefault() ?? [new(o.X, o.Z)];
    private void Send(Case o, Client? caller, IEnumerable<Client> clients, Population city, Func<string, string, string[]?, Actor> cast)
    {
        var way = Shortest(o, Doors(o, city), city); way = [.. way.SkipLast(1), new Footstep(o.X, o.Z)]; var (name, role, woman) = o.What.Service switch { "police" => ("Công an phường", "police", false), "fire" => ("Lính cứu hỏa", "fire", false), _ => ("Bác sĩ cấp cứu", "hospital", Random.Shared.Next(2) == 0) };
        // An odd number: a doctor in white, whether man or woman.
        o.Helper = cast(name, woman ? "female" : "male", Uniforms.For(role, woman, 1)); o.Way = way.Count > 1 ? new(o.Helper.Id, way, HelpSpeed) : null; (o.Helper.X, o.Helper.Z, o.Helper.Space) = (way[0].X, way[0].Z, 0); o.State = State.Coming; o.Age = 0; if (caller is not null) o.Caller = (caller.UserId, caller.CharacterId);
        Tell(o, clients, Message(o)); Save(db => db.ExecuteAsync("UPDATE public_incidents SET status = 'responding' WHERE id = @Key", new { o.Key }));
    }

    /// <summary>A player calls 113, 114 or 115. False when there is nothing near that this service comes for.</summary>
    public (Trouble? What, string? Refusal) Call(Client c, string service, IEnumerable<Client> clients, Population city, Func<string, string, string[]?, Actor> cast)
    {
        if (calls.TryGetValue(c.CharacterId, out var last) && clock - last < CallPause) return (null, "Tổng đài đang nghe máy, bạn chờ vài giây nhé."); calls[c.CharacterId] = clock;
        var near = cases.Where(o => Away(o, c.Actor) < Trouble.Sight && c.Actor.Space == 0).OrderBy(o => Away(o, c.Actor)).ToArray();
        if (near.FirstOrDefault(o => o.State == State.Open && o.What.Service == service) is { } o)
        {
            Send(o, c, clients, city, cast); Save(db => db.ExecuteAsync("INSERT INTO emergency_calls(caller_character_id, incident_id, service, position, status) VALUES (@CharacterId, @Key, @service, point(@X, @Z), 'dispatched')", new { c.CharacterId, o.Key, service, c.Actor.X, c.Actor.Z })); return (o.What, null);
        }
        if (near.FirstOrDefault(o => o.State is State.Coming or State.Helping) is not null) return (null, "Đã có người tới rồi, cảm ơn bạn đã để ý.");
        if (near.FirstOrDefault(o => o.State == State.Open) is { } other) return (null, $"Việc này phải gọi {Trouble.Number(other.What.Service)} mới đúng. Bạn gọi lại nhanh nhé."); return (null, null);
    }

    private void Thank(Case o, IEnumerable<Client> clients)
    {
        var caller = o.Caller; foreach (var c in clients) if (c.CharacterId == caller?.Character || Away(o, c.Actor) < Trouble.Sight) c.Send(new { t = "notice", text = caller is null ? "Có người gọi giúp rồi, mọi chuyện đã xong." : o.What.Solved });
        Save(async db =>
        {
            await using var tx = await db.BeginTransactionAsync(); await db.ExecuteAsync("UPDATE public_incidents SET status = 'resolved', resolved_at = now() WHERE id = @Key; UPDATE emergency_calls SET status = 'closed' WHERE incident_id = @Key", new { o.Key });
            if (caller is not { } who) { await tx.CommitAsync(); return; }
            var paid = true; await db.ExecuteAsync("SAVEPOINT thanks"); try { await JobService.TransferAsync(db, who.User, who.Character, Trouble.Thanks, "reward", $"incident:{o.Key}", $"Cảm ơn người báo tin: {o.What.Title.ToLowerInvariant()}"); } catch (Common.AppException) { paid = false; await db.ExecuteAsync("ROLLBACK TO SAVEPOINT thanks"); }
            await JobService.ChangeStatAsync(db, who.Character, "reputation", 1); await tx.CommitAsync(); if (paid) Thanked?.Invoke(who.Character, o.What);
        });
    }
    /// <summary>A caller has received the thanks of the city.</summary>
    public event Action<Guid, Trouble>? Thanked;

    private void Save(Func<NpgsqlConnection, Task> work) => pending = pending.ContinueWith(async _ =>
    {
        try { await using var db = await source.OpenConnectionAsync(); await work(db); }
        catch (Exception e) { logger.LogError(e, "An incident could not be saved"); }
    }, TaskScheduler.Default).Unwrap();
    // One after the other, because a call refers to an incident that was written just before.
    private Task pending = Task.CompletedTask;
}
