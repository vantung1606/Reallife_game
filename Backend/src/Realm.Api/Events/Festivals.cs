using System.Text.Json;
using Dapper;
using Npgsql;
using Realm.Api.Jobs;
using Realm.Api.Realtime;
using Realm.Api.Residents;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.Events;

/// <summary>Runs the festivals: opens and closes them, knows who took part, and counts the litter. Used by the simulation loop only, except for what it saves.</summary>
public sealed class Festivals(WorldMap map, NpgsqlDataSource source, IConfiguration settings, ILogger<Festivals> logger)
{
    /// <summary>Seconds near the stage after which somebody was at the concert, and how near.</summary>
    private readonly double listening = settings.GetValue("Realm:ListenSeconds", 20.0); private const double Earshot = 18, MoodEvery = 10, PickSeconds = 1.6, ThanksMood = 18; private const decimal Respect = 2;
    private readonly Dictionary<Guid, double> heard = []; private readonly HashSet<Guid> visited = [], helpers = [];
    private readonly List<(int Id, double X, double Z)> litter = [];
    private Festival? now; private bool rains; private int lot = -1; private (double X, double Z, double Yaw) stage;
    private Actor[] players = [];

    public Festival? Now => now;
    /// <summary>The stage while music is played; people walk around it.</summary>
    public (double X, double Z)? Stage => now?.Kind == Festival.Music && lot >= 0 ? (stage.X, stage.Z) : null;
    /// <summary>The park with a concert, or -1.</summary>
    private int Concert => now is { Kind: Festival.Music } && !rains ? lot : -1;
    /// <summary>City minutes before the concert at which residents set off.</summary>
    private const double Lead = 60;
    /// <summary>The park residents go to, a while before the music starts, and since when; -1 when there is none.</summary>
    public (int Lot, double Since) Gathering(DateTimeOffset time) => !rains && Festival.At(time.AddSeconds(Lead / CityClock.Rate)) is { Kind: Festival.Music } f ? (ParkFor(f), f.Start - Lead) : Concert is >= 0 and var here ? (here, now!.Start - Lead) : (-1, 0);
    /// <summary>The musicians.</summary>
    public IEnumerable<Actor> Performers => Concert >= 0 ? players : [];

    /// <summary>Parks with paths and no lake, large enough; the festival goes from one to the next.</summary>
    private int ParkFor(Festival f)
    {
        var parks = Enumerable.Range(0, map.Lots.Count).Where(i => map.Lots[i] is { Kind: "park" } l && l.Site is null && Fits(l)).ToArray(); return parks.Length == 0 ? -1 : parks[f.Day % parks.Length];
    }
    public bool Fits(Lot l) => l.Bounds.X1 - l.Bounds.X0 >= 30 && l.Bounds.Z1 - l.Bounds.Z0 >= 36 && !map.Lakes.Any(w => w.X > l.Bounds.X0 && w.X < l.Bounds.X1 && w.Z > l.Bounds.Z0 && w.Z < l.Bounds.Z1);
    /// <summary>1 when the gate is on the side of the smaller z.</summary>
    public double North(Lot l) => map.Roads.First(r => r.Name == l.Street).Z0 > l.Bounds.Z0 ? -1 : 1;
    public static Area Ground(Lot l) => new(l.Bounds.X0, l.Bounds.Z0, l.Bounds.X1, l.Bounds.Z1);

    /// <summary>Once a second. True when everybody has to be told about a change.</summary>
    public bool Watch(DateTimeOffset time, bool raining, double dt, IEnumerable<Client> clients, Func<string, int, Actor> cast)
    {
        var next = Festival.At(time); var changed = next?.Kind != now?.Kind || next?.Day != now?.Day || (now is { Outdoors: true } && raining != rains); rains = raining;
        if (next?.Kind != now?.Kind || next?.Day != now?.Day) Open(next, cast);
        if (now is { Kind: Festival.Music } && lot >= 0 && !rains) foreach (var c in clients) Listen(c, dt);
        return changed;
    }
    private void Open(Festival? next, Func<string, int, Actor> cast)
    {
        now = next; heard.Clear(); visited.Clear(); helpers.Clear(); litter.Clear(); lot = next is { Outdoors: true } ? ParkFor(next) : -1; if (next is not null && next.Outdoors && lot < 0) { now = null; return; }
        if (lot < 0) return; var ground = Ground(map.Lots[lot]);
        if (next!.Kind == Festival.Cleanup) { litter.AddRange(FestivalGround.Litter(ground, next.Day).Select((p, i) => (i, p.X, p.Z))); return; }
        stage = FestivalGround.Stage(ground, North(map.Lots[lot])); if (players.Length == 0) players = [cast("Mai Ca", 0), cast("Tú Nhảy", 1), cast("Bin Nhảy", 2)];
        for (var i = 0; i < players.Length; i++) { var side = i == 0 ? 0 : i == 1 ? -1.25 : 1.25; var front = i == 0 ? 0.75 : -0.35; var a = players[i]; (a.X, a.Z, a.Yaw, a.Space, a.Motion) = (stage.X + side, stage.Z + Math.Cos(stage.Yaw) * front, stage.Yaw, 0, i == 0 ? "talk" : "dance"); }
    }

    private void Listen(Client c, double dt)
    {
        if (c.Actor.Space != 0 || c.Car is not null || Math.Pow(c.Actor.X - stage.X, 2) + Math.Pow(c.Actor.Z - stage.Z, 2) > Earshot * Earshot) return;
        var had = heard.GetValueOrDefault(c.CharacterId); var have = heard[c.CharacterId] = had + dt; if (Math.Floor(have / MoodEvery) > Math.Floor(had / MoodEvery)) Activities.Feel(c, c.Needs.Plus(mood: 2));
        if (have >= listening && visited.Add(c.CharacterId)) { Visit(c.CharacterId, now!); c.Send(new { t = "notice", text = "Bạn đã có mặt ở đêm nhạc công viên." }); }
    }

    /// <summary>Picks up litter if some lies in reach. Begin starts the movement and calls back when it is done.</summary>
    public bool Pick(Client c, Action<double, Action> begin, Action<object> tell)
    {
        if (now is not { Kind: Festival.Cleanup } festival || rains || Near(c.Actor) is not { } near) return false;
        begin(PickSeconds, () =>
        {
            if (now != festival || litter.RemoveAll(p => p.Id == near) == 0) return;   // somebody else was faster
            Activities.Feel(c, c.Needs.Plus(mood: 2)); helpers.Add(c.CharacterId); if (visited.Add(c.CharacterId)) Visit(c.CharacterId, festival); tell(new { t = "litter", id = near, left = litter.Count, name = c.Actor.Name });
            if (litter.Count == 0) Thank(tell);
        });
        return true;
    }
    private int? Near(Actor a) { var best = litter.Where(p => Math.Pow(p.X - a.X, 2) + Math.Pow(p.Z - a.Z, 2) < FestivalGround.Reach * FestivalGround.Reach).OrderBy(p => Math.Pow(p.X - a.X, 2) + Math.Pow(p.Z - a.Z, 2)).Select(p => (int?)p.Id).FirstOrDefault(); return best; }
    private void Thank(Action<object> tell)
    {
        var who = helpers.ToArray(); tell(new { t = "cleaned", people = who.Length }); Cleaned?.Invoke(who);
        Save(async db => { foreach (var id in who) await JobService.ChangeStatAsync(db, id, "reputation", Respect); });
    }
    /// <summary>The park is clean, thanks to these characters.</summary>
    public event Action<Guid[]>? Cleaned;
    public const double Thanks = ThanksMood;

    private void Visit(Guid character, Festival f) => Save(db => VisitAsync(db, character, f));
    public static Task VisitAsync(NpgsqlConnection db, Guid character, Festival f) => db.ExecuteAsync("INSERT INTO event_visits(character_id, day, kind) VALUES (@character, @Day, @Kind) ON CONFLICT DO NOTHING", new { character, f.Day, f.Kind });
    private void Save(Func<NpgsqlConnection, Task> work) => _ = Task.Run(async () =>
    {
        try { await using var db = await source.OpenConnectionAsync(); await work(db); }
        catch (Exception e) { logger.LogError(e, "A visit to a festival could not be saved"); }
    });

    private object? Place(Festival f, int at)
    {
        if (!f.Outdoors) return null; if (at < 0) return null; var l = map.Lots[at]; var s = FestivalGround.Stage(Ground(l), North(l)); double cx = (l.Bounds.X0 + l.Bounds.X1) / 2, cz = (l.Bounds.Z0 + l.Bounds.Z1) / 2;
        return f.Kind == Festival.Music ? new { x = s.X, z = s.Z, yaw = s.Yaw, gx = cx, gz = s.Z + Math.Cos(s.Yaw) * 6, address = $"Công viên {l.Number} {l.Street}" } : new { x = cx, z = cz, yaw = 0.0, gx = cx, gz = cz, address = $"Công viên {l.Number} {l.Street}" };
    }
    private static object Words(Festival f, double seconds, object? place) => new { kind = f.Kind, title = f.Title, about = f.About, seconds = Math.Round(seconds), place };
    /// <summary>What is on now and what comes next, in real seconds from now.</summary>
    public object Message(DateTimeOffset time)
    {
        var t = Festival.Total(time); return new
        {
            t = "festival", now = now is { } f ? Words(f, (f.End - t) / CityClock.Rate, Place(f, lot)) : null, paused = now is { Outdoors: true } && rains, litter = litter.Select(p => new[] { p.Id, p.X, p.Z }),
            next = Festival.After(time, 4).Select(n => Words(n, (n.Start - t) / CityClock.Rate, n.Outdoors ? Place(n, ParkFor(n)) : null))
        };
    }
}
