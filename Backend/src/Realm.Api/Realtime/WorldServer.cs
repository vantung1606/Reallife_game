using System.Collections.Concurrent;
using System.Diagnostics;
using System.Net.WebSockets;
using System.Text.Json;
using System.Threading.Channels;
using Dapper;
using Npgsql;
using Realm.Api.Business;
using Realm.Api.Common;
using Realm.Api.Events;
using Realm.Api.Homes;
using Realm.Api.Jobs;
using Realm.Api.Pets;
using Realm.Api.Residents;
using Realm.Api.Safety;
using Realm.Api.Tutorials;
using Realm.Api.Vehicles;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.Realtime;

public sealed record Look(string Gender, JsonElement Appearance, string[] Items);

/// <summary>Anything that moves through the city. Changed only by the simulation loop.</summary>
public sealed class Actor(int id, string name, Look look, bool npc)
{
    public int Id { get; } = id;
    public string Name { get; } = name;
    /// <summary>Changed by the simulation loop only, when somebody puts on a uniform.</summary>
    public Look Look { get; set; } = look;
    public bool Npc { get; } = npc;
    /// <summary>The character of a player; nobody for residents.</summary>
    public Guid? Key { get; init; }
    /// <summary>What a player wants to be called, earned by an achievement.</summary>
    public volatile string? Title;
    /// <summary>On stage: not somebody to talk to.</summary>
    public bool Performs { get; init; }
    public double X, Z, Yaw;
    /// <summary>0 is the open city; otherwise the building the actor is in.</summary>
    public int Space;
    public string Motion = "idle";
    /// <summary>The line this actor has in the water.</summary>
    public Line? Line;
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
    public int LastSeq; internal bool Greeted;
    public double Budget = 4;
    public double Quiet;
    public string? Emote;
    /// <summary>The free spot in front of the seat, from which the first step after sitting starts.</summary>
    public (double X, double Z)? Rise;
    public double Energy = 100;
    /// <summary>Experience last told to the player.</summary>
    public int Xp = -1;
    /// <summary>Changed by the simulation loop only, saved with the position.</summary>
    public Needs Needs = Needs.Fresh;
    /// <summary>0 to 100; saved like the needs.</summary>
    public double Health = 100;
    /// <summary>A checkup that has begun; it waits while the player walks about.</summary>
    public Exam? Exam;
    internal double NeedsTold;
    /// <summary>Seconds until the player may jump again, and a jump others have not been told of.</summary>
    internal double HopRest; internal bool Hops;
    /// <summary>A swing that was asked for and which way it goes; seconds until the blow lands and until the next swing.</summary>
    internal double? Swings; internal double SwingYaw, Landing, SwingRest;
    /// <summary>In the hands of the police, and held at the station until a fine is settled.</summary>
    public bool Cuffed; public Custody? Held;
    /// <summary>The pet that is out with this player.</summary>
    public WalkingPet? Pet;
    /// <summary>People this player does not hear, and who do not hear this player. Replaced as a whole.</summary>
    public volatile IReadOnlySet<Guid> Muted = new HashSet<Guid>();
    // Used by the simulation loop only, except for the queues.
    public Interior? Room;
    public bool OwnsRoom, Busy;
    public volatile bool Talking;
    public volatile bool Gone;
    public double DoorX, DoorZ;
    /// <summary>The house whose front door stands open for this player, who may walk in and out of it.</summary>
    internal Threshold? Threshold; internal double DoorRest; internal (int Lot, double Left) Refused; internal bool Knocking; internal int StairFrom;
    public Shift? Shift;
    /// <summary>The car this player sits in.</summary>
    public OwnedCar? Car;
    /// <summary>The public bicycle this player rides.</summary>
    public Bicycle? Bike;
    /// <summary>A passenger or a parcel that is under way with this player.</summary>
    public Trip? Trip;
    public Activity? Activity;
    public Guide? Guide;
    public ConcurrentQueue<string> Commands { get; } = new();
    public ConcurrentQueue<(int Id, string Topic)> Talks { get; } = new();
    public ConcurrentQueue<AnglerMove> Angler { get; } = new();
    /// <summary>What the player wants to sow in the bed in front of them.</summary>
    public ConcurrentQueue<string> Seeds { get; } = new();
    /// <summary>What the player wants to do on a farm, the seed they sow there, the plots whose plants they have been told of, and whether they were welcomed.</summary>
    public ConcurrentQueue<FarmMove> FarmMoves { get; } = new(); internal string FarmSeed = ""; internal HashSet<int> FarmPlots { get; } = []; internal bool FarmMet;
    public ConcurrentQueue<PitchMove> Moves { get; } = new(); internal int Waits;
    /// <summary>The pitch this player is on and the footballer they steer; and whether the controls go to whoever gets the ball.</summary>
    public (Court Court, int Index)? Pitch; public bool Follows;
    /// <summary>What the player wants at Racing World, the steps they drive there, and the car they sit in.</summary>
    public ConcurrentQueue<RaceMove> RaceMoves { get; } = new(); public ConcurrentQueue<DriveInput> Drives { get; } = new(); public (RaceRoom Room, Realm.Domain.Racing.Racer Racer)? Race;
    /// <summary>What the player wants at the badminton courts, and the court and side they play on.</summary>
    public ConcurrentQueue<RacketMove> RacketMoves { get; } = new(); public (RallyCourt Court, int Side)? Rally;
    /// <summary>What the player wants at a card table.</summary>
    public ConcurrentQueue<CardMove> CardMoves { get; } = new();
    public ConcurrentQueue<PoolMove> PoolMoves { get; } = new();
    public ConcurrentQueue<Action> Results { get; } = new();
    // A slow client loses old snapshots instead of growing server memory.
    public Channel<byte[]> Outbox { get; } = Channel.CreateBounded<byte[]>(new BoundedChannelOptions(64) { FullMode = BoundedChannelFullMode.DropOldest, SingleReader = true });
    private readonly Queue<long> chatTimes = new();

    public void Send(byte[] message) => Outbox.Writer.TryWrite(message);
    public void Send(object message) => Outbox.Writer.TryWrite(JsonSerializer.SerializeToUtf8Bytes(message, WorldServer.Json));
    /// <summary>Does something slow away from the simulation loop. What it returns runs on the loop; meanwhile the player can begin nothing else.</summary>
    internal void Run(ILogger logger, Func<Task<Action>> work)
    {
        Busy = true;
        _ = Task.Run(async () =>
        {
            Action result;
            try { result = await work(); }
            catch (AppException e) { result = () => Send(new { t = "notice", text = e.Message }); }
            catch (Exception e) { logger.LogError(e, "Activity failed"); result = () => Send(new { t = "notice", text = "Có lỗi, hãy thử lại." }); }
            Results.Enqueue(() => { Busy = false; result(); });
        });
    }
    public bool MayChat() { var now = Environment.TickCount64; while (chatTimes.TryPeek(out var t) && now - t > 10_000) chatTimes.Dequeue(); if (chatTimes.Count >= 5) return false; chatTimes.Enqueue(now); return true; }
}

/// <summary>Authoritative simulation: clients send intentions; positions, speed and collision are decided here.</summary>
public sealed class WorldServer(WorldMap map, Shops shops, HomeRegistry homes, Activities activities, Angling angling, Gardens gardens, Farms farms, Matches matches, Races races, Conversations conversations, TutorialService tutorial, Garage garage, BicycleFleet bicycles, Trips trips, Festivals festivals, Incidents incidents, Clinic clinic, Party party, Police police, Brawls brawls, Crashes crashes, Walks walks, ParkLife park, Rallies rallies, CardTables cards, PoolTables pools, Realm.Api.Travel.Buses buses, Realm.Api.Homes.SuiteBook suites, Indoors indoors, Passers passers, NpgsqlDataSource source, IConfiguration settings, ILogger<WorldServer> logger) : BackgroundService
{
    public const double Step = 0.05;
    public const double TopSpeed = 5.8; public static readonly double[] Speeds = [0, 1.5, 3.4, TopSpeed], CourtSpeeds = [0, 3.6, 5.8, 7.2];   // m/s: stand, walk, jog, sprint
    public static readonly HashSet<string> Emotes = ["wave", "talk", "phone", "clap", "dance", "together", "bow", "celebrate", "nod", "sit"];
    public static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    public static byte[] Pack(object message) => JsonSerializer.SerializeToUtf8Bytes(message, Json);
    private const double ViewDistance = 110, ForgetDistance = 130, ChatDistance = 30;
    private const int InputLimit = 40, MaxClients = 200, MaxSeen = 60;
    private readonly ConcurrentDictionary<Guid, Client> clients = new();
    private readonly Neighbours residents = new(map, lot => activities.Room(lot + 1), garage.Traffic);
    private readonly Traffic traffic = garage.Traffic;
    public const int DefaultResidents = 150;
    private const double VehicleView = 170, HornDistance = 70;
    private int nextId;

    public int Online => clients.Count;
    public IEnumerable<Client> Players => clients.Values;
    /// <summary>Tells a player about new experience, and only then.</summary>
    public void Grew(Guid characterId, int xp, int level)
    {
        foreach (var c in clients.Values) if (c.CharacterId == characterId && Interlocked.Exchange(ref c.Xp, xp) != xp) c.Send(new { t = "level", level, xp, from = LifeLevel.Start(level), next = level < LifeLevel.Max ? LifeLevel.Start(level + 1) : (int?)null });
    }
    /// <summary>A player goes by another title: everybody who knows the player hears of it.</summary>
    public void Entitle(Guid characterId, string? title)
    {
        foreach (var c in clients.Values) if (c.CharacterId == characterId) { c.Actor.Title = title; Tell(new { t = "title", id = c.Actor.Id, title }); }
    }
    public Client? Playing(Guid characterId) => clients.Values.FirstOrDefault(c => c.CharacterId == characterId);
    public Neighbours Residents => residents;
    /// <summary>Milliseconds one simulation step takes, smoothed, and the longest since the last look.</summary>
    /// <summary>Milliseconds after which a step is written down, with the moment every part of it was done. One step has 50.</summary>
    private const double Slow = 60;
    public (double Usual, double Worst) Load { get; private set; }
    public void ResetLoad() => Load = (Load.Usual, 0);
    public Actor NewActor(string name, Look look, double x, double z, Guid? key = null) => new(Interlocked.Increment(ref nextId), name, look, false) { X = x, Z = z, Key = key };

    public bool Join(Client client)
    {
        if (clients.Count >= MaxClients && !clients.ContainsKey(client.UserId)) return false;
        // One live connection per account: a new one replaces the old.
        clients.AddOrUpdate(client.UserId, client, (_, old) => { old.Send(new { t = "bye", reason = "replaced" }); old.Outbox.Writer.TryComplete(); return client; });
        client.Send(new { t = "hello", dents = crashes.Dents, festival = festivals.Message(DateTimeOffset.UtcNow), id = client.Actor.Id, x = client.Actor.X, z = client.Actor.Z, step = Step, speeds = Speeds, minute = Math.Round(CityClock.Minute(DateTimeOffset.UtcNow), 2), energy = Math.Round(client.Energy, 1), needs = client.Needs.Values.Select(v => Math.Round(v, 1)), health = Math.Round(client.Health), tired = ShiftPay.Tired, vehicles = traffic.Vehicles.Select(v => new[] { Array.IndexOf(Traffic.Kinds, v.Kind), v.Color }), homes = homes.All.Select(h => h.Message()), crops = gardens.Crops, beds = gardens.All, farms = farms.All, farmcrops = farms.Catalogue, farmland = farms.Prices, shops = shops.List(), weather = garage.Weather.Kind, now = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(), lots = map.Lots.Select((l, i) => (l, i)).Where(p => !p.l.Starter && !ReferenceEquals(p.l, map.Founded[p.i])).Select(p => LotMessage(p.i)) });
        return true;
    }

    private object LotMessage(int i) { var l = map.Lots[i]; return new { i, l.Kind, l.Zone, l.Building, l.Grounds, l.Site }; }
    /// <summary>Everybody sees what stands on a plot now.</summary>
    public void ShowLot(int index) => Tell(new { t = "lots", now = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(), lots = new[] { LotMessage(index) } });
    /// <summary>Whether any character of an account plays, and heard it.</summary>
    public bool TellUser(Guid user, object message) { var any = false; foreach (var c in clients.Values) if (c.UserId == user) { c.Send(message); any = true; } return any; }
    public void Tell(object message) { foreach (var c in clients.Values) c.Send(message); }
    /// <summary>To every character of an account that is playing now.</summary>
    public void TellAccount(Guid userId, object message) { foreach (var c in clients.Values) if (c.UserId == userId) c.Send(message); }
    public void Tell(Guid characterId, object message)
    {
        foreach (var c in clients.Values) if (c.CharacterId == characterId) c.Send(message);
        if (NoticeStore.Extract(message) is { } entry)
            _ = Task.Run(async () => { try { await NoticeStore.SaveAsync(source, characterId, entry); } catch (Exception e) { logger.LogWarning(e, "Notification for {Character} could not be saved", characterId); } });
    }
    /// <summary>The building is about to be cleared: whoever is inside goes out.</summary>
    /// <summary>The rooms on a plot get other furniture: whoever is inside steps out first.</summary>
    public Task RefitAsync(int lot) => garage.Ask(() => { TurnOut(lot, "Nơi này đang được sắp xếp lại, mời bạn ra ngoài một chút."); activities.Forget(lot); residents.Adopt(residents.Population, new Dictionary<int, Residents.Life>(), lot, CityClock.Minute(DateTimeOffset.UtcNow)); return true; });
    public void TurnOut(int lot, string why = "Tòa nhà này sắp được xây lại, mời bạn ra ngoài.") { foreach (var c in clients.Values) if (c.Actor.Space > 0 && Activities.LotOf(c.Actor.Space) == lot) { activities.Leave(c); c.Send(new { t = "notice", text = why }); } }

    public async Task LeaveAsync(Client client)
    {
        // Saved before the socket closes, so an immediate reconnect starts from the right place.
        if (client.Pet is not null) walks.End(client);
        await SaveAsync([client]); await activities.SettleLeavingAsync(client); await tutorial.CloseAsync(client);
        clients.TryRemove(new(client.UserId, client));
        client.Outbox.Writer.TryComplete();
    }

    public async Task ChatAsync(Client from, string text)
    {
        text = text.Trim();
        if (text.Length is 0 or > 200 || text.Any(char.IsControl)) return; text = Community.Words.Clean(text);
        if (!from.MayChat()) { from.Send(new { t = "notice", text = "Bạn gửi tin quá nhanh." }); return; }
        await using (var db = await source.OpenConnectionAsync())
            await db.ExecuteAsync("INSERT INTO chat_messages(channel, sender_character_id, body) VALUES ('nearby', @CharacterId, @text)", new { from.CharacterId, text });
        foreach (var c in clients.Values) if (c.Actor.Space == from.Actor.Space && !c.Muted.Contains(from.CharacterId) && Distance(c.Actor, from.Actor) <= ChatDistance) c.Send(new { t = "chat", id = from.Actor.Id, name = from.Actor.Name, text });
    }

    /// <summary>Says something for a player who is in the city. False when the player is not.</summary>
    public async Task<bool> SayAsync(Guid characterId, string text) { if (clients.Values.FirstOrDefault(c => c.CharacterId == characterId) is not { } c) return false; await ChatAsync(c, text); return true; }

    protected override async Task ExecuteAsync(CancellationToken stop)
    {
        await LoadResidentsAsync(); residents.Tick(0, CityClock.Minute(DateTimeOffset.UtcNow), []); SpawnStoryNpcs(); clinic.Open(activities.Room, Cast); clinic.Said += (who, text) => { foreach (var c in clients.Values) if (c.Known.Contains(who.Id)) c.Send(new { t = "say", id = who.Id, text }); }; await suites.LoadAsync(); indoors.Open(activities.Room, Double); passers.Said += (who, text) => { foreach (var c in clients.Values) if (c.Known.Contains(who.Id)) c.Send(new { t = "say", id = who.Id, text }); }; indoors.Said += (who, text) => { foreach (var c in clients.Values) if (c.Known.Contains(who.Id)) c.Send(new { t = "say", id = who.Id, text }); }; await garage.LoadAsync(); await bicycles.LoadAsync(); police.Open(activities.Room, Cast); party.Open(activities.Room, Cast); police.Lodge += Lodge; police.Forgiven += brawls.Forgive; brawls.Join(residents, traffic); crashes.Open();   // everybody is in place before the first player comes, who would wait for it otherwise
        await gardens.LoadAsync(); await matches.LoadAsync(); await rallies.LoadAsync(); gardens.Changed += Tell; gardens.Told += Tell; await farms.LoadAsync(); farms.Changed += Tell; farms.Told += Tell; await angling.LoadAsync(); angling.Seen += (actor, message) => { foreach (var c in clients.Values) if (c.Actor == actor || c.Known.Contains(actor.Id)) c.Send(message); };
        garage.Horn += car => { Honk(car.Body.X, car.Body.Z); walks.Noise(car.Body.X, car.Body.Z); }; garage.Struck += (car, blow, _) => { if (blow.Speed > 2) walks.Noise(car.Body.X, car.Body.Z); };
        bicycles.Bell += (bx, bz, moto) => { if (moto) { Honk(bx, bz); walks.Noise(bx, bz); } else RingBell(bx, bz); };
        activities.RoomMessage += (space, message) => { foreach (var c in clients.Values) if (c.Actor.Space == space) c.Send(message); };
        activities.Everybody += Tell; festivals.Cleaned += who => { foreach (var c in clients.Values.Where(c => who.Contains(c.CharacterId))) { Activities.Feel(c, c.Needs.Plus(mood: Festivals.Thanks)); c.Send(new { t = "notice", text = "Công viên sạch rồi. Cả khu phố cảm ơn bạn!" }); } };
        homes.Built += h => { foreach (var c in clients.Values) c.Send(new { t = "home", home = h.Message() }); };
        suites.Changed += (lot, code) => { activities.Refit(lot, code); foreach (var c in clients.Values) if (c.Actor.Space > 0 && Activities.LotOf(c.Actor.Space) == lot && Activities.SuiteOf(c.Actor.Space) == code) c.Results.Enqueue(() => activities.Recheck(c)); };
        activities.Rebuilt += lot => { foreach (var c in clients.Values) if (c.Actor.Space > 0 && Activities.LotOf(c.Actor.Space) == lot) activities.Reenter(c); };
        residents.Dressed += a => { foreach (var c in clients.Values) c.Known.Remove(a.Id); };   // shown again as they look now
        incidents.Thanked += (who, what) => Tell(who, new { t = "reward", amount = Trouble.Thanks, from = "Thành phố cảm ơn bạn", title = "gọi giúp kịp lúc, thêm 1 uy tín" });
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(Step));
        var clock = Stopwatch.StartNew(); var marks = new List<(string What, double At)>();
        for (long tick = 1; await timer.WaitForNextTickAsync(stop); tick++)
        {
            try
            {
                var dt = Math.Min(0.25, clock.Elapsed.TotalSeconds); clock.Restart(); marks.Clear(); void Mark(string what) => marks.Add((what, clock.Elapsed.TotalMilliseconds));
                foreach (var c in clients.Values) { activities.Tick(c, dt); angling.Tick(c, dt); Talk(c); activities.Approach(c, dt); Move(c, dt); Feel(c, dt); Hop(c, dt); if (!c.Greeted) { c.Greeted = true; matches.Greet(c); races.Greet(c); rallies.Greet(c); cards.Greet(c); pools.Greet(c); } } matches.Tick(clients.Values.ToArray(), dt, Cast); races.Tick(clients.Values.ToArray(), dt, Cast); rallies.Tick(clients.Values.ToArray(), dt, Cast); cards.Tick(clients.Values.ToArray(), dt); pools.Tick(clients.Values.ToArray(), dt); brawls.Tick(dt, clients.Values.ToArray()); police.Tick(dt, clients.Values.ToArray()); walks.Tick(dt, clients.Values.ToArray()); park.Tick(clients.Values.ToArray(), dt); indoors.Tick(dt, clients.Values.ToArray()); buses.Tick(clients.Values.ToArray(), BringAsync, who => Kept(who) is null && !Working(who)); farms.Tick(clients.Values.ToArray(), dt, garage.Weather.Kind); Mark("players");
                if (tick % 20 == 1) { Look(Weather.At(DateTimeOffset.UtcNow)); if (garage.Weather.Rains) { gardens.Rain(DateTimeOffset.UtcNow); farms.Rain(DateTimeOffset.UtcNow, garage.Weather.Kind == "storm"); } Celebrate(DateTimeOffset.UtcNow); } garage.Tick(dt); bicycles.Tick(dt); Mark("cars");
                if (!clients.IsEmpty)
                {
                    var minute = CityClock.Minute(DateTimeOffset.UtcNow); var onFoot = clients.Values.Where(c => c.Car is null).Select(c => c.Actor).ToArray();
                    residents.Tick(dt, minute, onFoot.Concat(passers.People)); passers.Tick(dt, minute, garage.Weather.Rains, clients.Values.ToArray(), residents, traffic, Double); trips.Tick(dt, clients.Values.ToArray(), Double); Mark("residents"); incidents.Tick(dt, minute, clients.Values.ToArray(), residents.Population, traffic, Cast);
                    garage.People = onFoot.Where(a => a.Space == 0).Concat(residents.Outdoors).Concat(passers.People).Concat(incidents.People).Concat(police.People.Where(a => a.Space == 0)).Select(OnFoot).ToArray();
                    traffic.Step(dt, minute, garage.People); crashes.Tick(dt, clients.Values.ToArray()); garage.Flow.Watch(dt); Mark("traffic");
                    foreach (var v in traffic.Horns) Honk(v.X, v.Z);
                }
                else residents.Sleep(dt);
                if (tick % 2 == 0) { var visible = clients.Values.Select(c => c.Actor).Concat(residents.All.Select(r => r.Actor).Where(a => a.Space != Neighbours.Away)).Concat(story).Concat(festivals.Performers).Concat(rallies.Performers).Concat(incidents.People).Concat(clinic.People).Concat(indoors.People).Concat(passers.People).Concat(trips.People).Concat(police.People).Concat(party.People).ToArray(); foreach (var c in clients.Values) Snapshot(c, visible); }
                var spent = clock.Elapsed.TotalMilliseconds; if (spent > Slow) logger.LogWarning("Step {Tick} took {Spent:0} ms: {Parts}", tick, spent, string.Join(", ", marks.Select(m => $"{m.What} {m.At:0}"))); Load = (Load.Usual * 0.98 + spent * 0.02, Math.Max(Load.Worst, spent));
                if (tick % 600 == 0) _ = SaveAsync(clients.Values.ToArray());
            }
            catch (Exception e) { logger.LogError(e, "Simulation tick failed"); }
        }
    }

    public override async Task StopAsync(CancellationToken cancellationToken) { await base.StopAsync(cancellationToken); await garage.SaveAllAsync(); await bicycles.SaveAllAsync(); }
    public bool IsPlaying(Guid characterId) => clients.Values.Any(c => c.CharacterId == characterId);
    /// <summary>Two people stop hearing each other, or hear each other again.</summary>
    public void Mute(Guid a, Guid b, bool on)
    {
        foreach (var c in clients.Values) if ((c.CharacterId == a ? b : c.CharacterId == b ? a : (Guid?)null) is { } other) c.Muted = on ? new HashSet<Guid>(c.Muted) { other } : c.Muted.Where(m => m != other).ToHashSet();
    }
    /// <summary>Guests of a house, or one of them, go back to the street.</summary>
    public void SendHome(Guid parcel, Guid? guest)
    {
        var lot = map.IndexOf(parcel); foreach (var c in clients.Values) if (guest is null || c.CharacterId == guest) c.Results.Enqueue(() => { if (c.Actor.Space > 0 && !c.OwnsRoom && Activities.LotOf(c.Actor.Space) == lot) { activities.Leave(c); c.Send(new { t = "notice", text = "Chủ nhà đã tiễn khách." }); } });
    }
    /// <summary>The kind of room a character is in, or null in the open city.</summary>
    public string? RoomOf(Guid characterId) => clients.Values.FirstOrDefault(c => c.CharacterId == characterId)?.Room?.Style;
    /// <summary>The space a character is in, 0 in the open city, or null when they do not play.</summary>
    public int? SpaceOf(Guid characterId) => clients.Values.FirstOrDefault(c => c.CharacterId == characterId)?.Actor.Space;
    /// <summary>The building a character is in, or null in the open city.</summary>
    public int? LotOf(Guid characterId) => clients.Values.FirstOrDefault(c => c.CharacterId == characterId) is { Actor.Space: > 0 } c ? Activities.LotOf(c.Actor.Space) : null;
    private void Look(Weather now)
    {
        races.Wet = 1 - (1 - now.Grip) * 0.7; if (now == garage.Weather) return; garage.Weather = now; traffic.Pace = now.Pace; residents.Rains = now.Rains; Tell(new { t = "weather", kind = now.Kind });
    }
    /// <summary>Opens and closes festivals, and tells everybody.</summary>
    private void Celebrate(DateTimeOffset now)
    {
        party.Tick(CityClock.Minute(now)); var changed = festivals.Watch(now, garage.Weather.Rains, 1, clients.Values, Cast); var (park, since) = festivals.Gathering(now); residents.Gather(park, since); if (changed) Tell(festivals.Message(now));
    }
    /// <summary>Somebody who appears at festivals only, dressed like one of the residents.</summary>
    /// <summary>Tells everybody who plays, apart from one person and those who blocked them.</summary>
    public void TellAll(Guid from, object message) { foreach (var c in clients.Values) if (c.CharacterId != from && !c.Muted.Contains(from)) c.Send(message); }
    internal Guid[] Users => [.. clients.Values.Select(c => c.UserId).Distinct()];
    internal void Expel(Guid user) { foreach (var c in clients.Values) if (c.UserId == user) c.Socket.Abort(); }
    public int Passing => passers.Count;
    private Actor Cast(string name, int n) { var look = residents.All.Where(r => r.Actor.Look.Gender == (n == 2 ? "male" : "female")).Skip(n * 7).FirstOrDefault()?.Actor.Look ?? new("female", JsonDocument.Parse("{}").RootElement, []); return new(Interlocked.Increment(ref nextId), name, look, true) { Performs = true }; }
    /// <summary>Somebody who appears where something has happened. clothes: null for what people wear every day.</summary>
    private Actor Cast(string name, string gender, string[]? clothes)
    {
        var alike = residents.All.Where(r => r.Actor.Look.Gender == gender).ToArray(); var look = new Look(gender, JsonDocument.Parse("{}").RootElement, clothes ?? []);
        if (alike.Length > 0) { var r = alike[Random.Shared.Next(alike.Length)]; look = r.Actor.Look with { Items = clothes ?? r.Own ?? r.Actor.Look.Items }; }
        return new(Interlocked.Increment(ref nextId), name, look, true) { Performs = true };
    }
    private readonly ConcurrentDictionary<int, Resident> doubles = new();
    private readonly List<Actor> story = [];
    /// <summary>Places 5 permanent named guide NPCs at key landmarks so newcomers always find welcoming anchors.</summary>
    private void SpawnStoryNpcs()
    {
        if (story.Count > 0 || residents.All.Count == 0) return;
        void PlaceAt(string name, string gender, string role, double x, double z, double yaw)
        {
            var r = Double("=" + name, gender, null, role);
            var (rx, rz) = map.Resolve(x, z, 0.4);
            (r.Actor.X, r.Actor.Z, r.Actor.Yaw, r.Actor.Space, r.Actor.Motion) = (rx, rz, yaw, 0, "idle");
            story.Add(r.Actor);
        }
        void AtLot(string kind, string name, string gender, string role)
        {
            if (map.Lots.FirstOrDefault(l => l.Kind == kind && l.Building is not null) is not { Building: { } b }) return;
            PlaceAt(name, gender, role, (b.Footprint.X0 + b.Footprint.X1) / 2 + 2.2, b.Facing > 0 ? b.Footprint.Z1 + 2.4 : b.Footprint.Z0 - 2.4, b.Facing > 0 ? 0 : Math.PI);
        }
        AtLot("city_hall", "Chị Hạnh", "female", "story_hanh");
        AtLot("garage", "Bác Tám", "male", "story_tam");
        AtLot("bar", "Anh Khải", "male", "story_khai");
        PlaceAt("Chú Năm", "male", "story_nam", Realm.Domain.Farming.FarmGround.Bounds.X1 - 4, (Realm.Domain.Farming.FarmGround.Gate0 + Realm.Domain.Farming.FarmGround.Gate1) / 2, Math.PI / 2);
        PlaceAt("HLV Tuấn", "male", "story_tuan", (Realm.Domain.Football.SportsGround.SouthGate0 + Realm.Domain.Football.SportsGround.SouthGate1) / 2, Realm.Domain.Football.SportsGround.Z1 - 3, 0);
    }
    /// <summary>A resident who is at home or away just now, seen in a street or a hall near a player: the same face, name and memory of the player. role: a code of TalkRoles, or null for somebody who is busy.</summary>
    private Resident Double(string title, string gender, string[]? clothes, string? role)
    {
        if (doubles.Count > 400) { var here = story.Concat(passers.People).Concat(trips.People).Concat(indoors.People).Select(a => a.Id).ToHashSet(); foreach (var id in doubles.Keys) if (!here.Contains(id)) doubles.TryRemove(id, out _); }
        var lent = doubles.Values.Select(d => d.Number).ToHashSet(); var free = residents.All.Where(r => r.Actor.Look.Gender == gender && r.Post is null && !r.Patrols && !lent.Contains(r.Number) && (r.Actor.Space != 0 || !r.AtPlace && !clients.Values.Any(c => Distance(c.Actor, r.Actor) < 150))).ToArray(); if (free.Length == 0) free = [.. residents.All];
        var of = free[Random.Shared.Next(free.Length)]; var look = of.Actor.Look with { Items = clothes ?? of.Own ?? of.Actor.Look.Items }; var made = new Resident(of.Number, of.Id, new(Interlocked.Increment(ref nextId), title.StartsWith('=') ? title[1..] : title + of.Actor.Name, look, true) { Performs = role is null }, of.Life) { Role = role }; if (role is not null) doubles[made.Actor.Id] = made; return made;
    }
    /// <summary>A player calls 113, 114 or 115. Null when the player is not in the city; both parts are null when nothing has happened there.</summary>
    public Task<(Trouble? What, string? Refusal)?> CallHelpAsync(Guid characterId, string service) => garage.Ask<(Trouble?, string?)?>(() => clients.Values.FirstOrDefault(c => c.CharacterId == characterId) is { } c ? incidents.Call(c, service, clients.Values, residents.Population, Cast) : null);
    private const double TellNeedsEvery = 20;
    /// <summary>Time makes people hungry; the screen is told now and then.</summary>
    private static void Feel(Client c, double dt)
    {
        var was = Health.State(c.Health); c.Needs = c.Needs.After(dt / 3600); c.Health = Health.After(c.Health, c.Needs, c.Energy, dt / 3600);
        if (c.Health < Health.Fair && Health.State(c.Health) != was) c.Send(new { t = "notice", text = c.Health < Health.Weak ? "Bạn ốm rồi, lương ca giảm 10%. Tới bệnh viện khám ngay nhé." : "Bạn thấy trong người hơi yếu. Ăn uống, nghỉ ngơi, hoặc tới bệnh viện khám." });
        if ((c.NeedsTold += dt) >= TellNeedsEvery) { c.NeedsTold = 0; Activities.TellNeeds(c); }
    }
    private const double HopEvery = 0.85;
    /// <summary>A jump is only seen: it carries nobody over a fence. Those who see the player see the jump.</summary>
    private void Hop(Client c, double dt)
    {
        c.HopRest = Math.Max(0, c.HopRest - dt); if (!c.Hops) return; c.Hops = false;
        if (c.HopRest > 0 || c.Pitch is not null || c.Race is not null || c.Car is not null || c.Activity is not null || c.Rise is not null || c.Actor.Line is not null || Swims(c)) return;
        c.HopRest = HopEvery; var told = new { t = "jump", id = c.Actor.Id }; foreach (var o in clients.Values) if (o != c && o.Known.Contains(c.Actor.Id)) o.Send(told);
    }
    private void Honk(double x, double z) { foreach (var c in clients.Values) if (Math.Abs(c.Actor.X - x) + Math.Abs(c.Actor.Z - z) < HornDistance) c.Send(new { t = "horn", x = Math.Round(x, 1), z = Math.Round(z, 1) }); }
    private void RingBell(double x, double z) { foreach (var c in clients.Values) if (Math.Abs(c.Actor.X - x) + Math.Abs(c.Actor.Z - z) < 42) c.Send(new { t = "bell", x = Math.Round(x, 1), z = Math.Round(z, 1) }); }
    /// <summary>A player gets somewhere without walking. Out of the car, the room or the work first; the car stays where it is.</summary>
    public async Task<bool> BringAsync(Guid characterId, double x, double z, double? yaw) => await BringAsync(characterId, [new Stop(x, z)], _ => yaw, false) is not null;
    /// <summary>To the first of these stops that nothing stands on now. Null when the player is not here or no stop is free; then nothing happens.</summary>
    public Task<Stop?> BringAsync(Guid characterId, IReadOnlyList<Stop> stops, Func<Stop, double> yaw) => BringAsync(characterId, stops, s => yaw(s), true);
    private Task<Stop?> BringAsync(Guid characterId, IReadOnlyList<Stop> stops, Func<Stop, double?> yaw, bool strict) => garage.Ask<Stop?>(() =>
    {
        if (strict) { stops = [.. stops.Where(s => SafePosition.Free(map, s) && garage.Traffic.PushOut(s.X, s.Z, 0.35) == (s.X, s.Z))]; if (stops.Count == 0) return null; }
        if (clients.Values.FirstOrDefault(c => c.CharacterId == characterId) is not { } c || c.Held is not null || c.Cuffed) return null;
        if (c.Car is { } car) garage.StepOut(c, car); if (c.Bike is { } bike) bicycles.StepOff(c, bike); matches.Leave(c); races.Leave(c); rallies.Leave(c); activities.Cancel(c); angling.Stop(c); if (c.Room is not null) activities.Leave(c);
        c.Emote = null; c.Rise = null; c.Inputs.Clear(); var a = c.Actor; (a.X, a.Z) = map.Resolve(stops[0].X, stops[0].Z); a.Yaw = yaw(stops[0]) ?? a.Yaw; a.Motion = "idle";
        c.Send(new { t = "room", x = a.X, z = a.Z, yaw = a.Yaw, room = (object?)null }); return new Stop(a.X, a.Z);
    });
    /// <summary>Whether the police hold a player or look for them: then nobody is carried away.</summary>
    public string? Kept(Guid characterId) => clients.Values.FirstOrDefault(c => c.CharacterId == characterId) is not { } c ? null : c.Held is not null || c.Cuffed ? "Bạn đang bị tạm giữ ở đồn công an." : police.Wanted(characterId) ? "Cảnh sát đang truy tìm bạn, không đi như vậy được." : null;
    /// <summary>Brings somebody who was arrested into the waiting room of the station.</summary>
    private void Lodge(Client c, int lot)
    {
        if (c.Car is { } car) garage.StepOut(c, car); if (c.Bike is { } bike) bicycles.StepOff(c, bike); matches.Leave(c); races.Leave(c); rallies.Leave(c); activities.Cancel(c); angling.Stop(c); if (c.Room is not null) activities.Leave(c, true); c.Emote = null; c.Rise = null; c.Inputs.Clear(); activities.Lodge(c, lot);
    }
    public bool Working(Guid characterId) => clients.Values.Any(c => c.CharacterId == characterId && c.Shift is not null);
    /// <summary>Where a player is in the open city, or the door of the building they are in.</summary>
    public (double X, double Z)? WhereIs(Guid characterId) => clients.Values.FirstOrDefault(c => c.CharacterId == characterId) is { } c ? c.Actor.Space == 0 ? (c.Actor.X, c.Actor.Z) : (c.DoorX, c.DoorZ) : null;
    private static Walker OnFoot(Actor a) { var speed = a.Motion switch { "walk" => Speeds[1], "jog" => Speeds[2], "sprint" => Speeds[3], _ => 0 }; return new(a.X, a.Z, Math.Sin(a.Yaw) * speed, Math.Cos(a.Yaw) * speed); }

    private void Talk(Client c)
    {
        while (c.Talks.TryDequeue(out var t)) if ((residents.Find(t.Id) ?? doubles.GetValueOrDefault(t.Id)) is { } resident) conversations.Say(c, resident, t.Topic, Online, c.Actor.Space == 0 ? 0 : residents.All.Count(r => r.Actor.Space == c.Actor.Space));
    }

    private bool Swims(Client c) => c.Room is null && c.Rally is null && map.Deep(c.Actor.X, c.Actor.Z);
    public void Move(Client c, double elapsed)
    {
        // Movement is paid for with real time, so sending inputs faster does not move a player faster.
        c.Budget = Math.Min(c.Budget + elapsed / Step, 8); if (c.Cuffed) { while (c.Inputs.TryDequeue(out var held)) c.LastSeq = held.Seq; c.Actor.Motion = "cuffed"; return; }
        if (c.Car is { } car) { garage.Drive(c, car, elapsed); return; } if (c.Bike is { } bike) { bicycles.Ride(c, bike, elapsed); return; } if (c.Pitch is not null) { Matches.Drive(c); return; } if (c.Race is not null) { Races.Drive(c, elapsed); return; }
        // Clients send nothing while standing still.
        if (c.Inputs.IsEmpty) { c.Quiet += elapsed; if (c.Quiet > 0.25) c.Actor.Motion = Swims(c) ? "float" : c.Emote ?? "idle"; return; }
        c.Quiet = 0;
        while (c.Budget >= 1 && c.Inputs.TryDequeue(out var i))
        {
            c.Budget--; c.LastSeq = i.Seq;
            var length = Math.Sqrt(i.Dx * i.Dx + i.Dz * i.Dz);
            if (length < 0.01 || i.Pace == 0) { c.Actor.Motion = c.Emote ?? "idle"; continue; }
            activities.Cancel(c); angling.Stop(c); c.Emote = null; if (c.Rise is { } rise) { (c.Actor.X, c.Actor.Z) = rise; c.Rise = null; }
            // Tired people cannot sprint.
            var pace = c.Energy < ShiftPay.Tired ? Math.Min(i.Pace, 2) : i.Pace; var speed = (c.Rally is null ? Speeds : CourtSpeeds)[pace] * (Swims(c) ? WorldMap.SwimPace : 1) * Step / length; double x = c.Actor.X + i.Dx * speed, z = c.Actor.Z + i.Dz * speed;
            if (c.Room is null) { (x, z) = traffic.PushOut(x, z); (x, z) = FestivalGround.PushOut(x, z, festivals.Stage); }
            var (fromX, fromZ) = (c.Actor.X, c.Actor.Z); (c.Actor.X, c.Actor.Z) = c.Threshold is { } door && (c.Room is null || c.Room == door.Room) ? door.Resolve(map, x, z, fromX, fromZ) : c.Room is { } room ? room.Resolve(x, z) : map.Resolve(x, z, swims: true); if (c.Rally is { } rally) (c.Actor.X, c.Actor.Z) = rally.Court.Hold(rally.Side, c.Actor.X, c.Actor.Z, fromX, fromZ);
            if (c.Threshold is not null) activities.Cross(c);
            if (c.Room?.Passing(c.Actor.X, c.Actor.Z, fromX, fromZ, ref c.StairFrom) is { } by and not 0) activities.Pass(c, by);
            tutorial.Note(c, pace == 3 ? "run" : "walk", Math.Sqrt(Math.Pow(c.Actor.X - fromX, 2) + Math.Pow(c.Actor.Z - fromZ, 2)));
            c.Actor.Yaw = Math.Atan2(i.Dx, i.Dz);
            c.Actor.Motion = Swims(c) ? "swim" : pace switch { 1 => "walk", 2 => "jog", _ => "sprint" };
        }
        while (c.Inputs.Count > InputLimit) c.Inputs.TryDequeue(out _);
    }

    /// <summary>What one player sees: everybody close by, but of a crowd only the nearest, so that a busy square stays within what a phone can draw.</summary>
    private void Snapshot(Client c, Actor[] visible)
    {
        var near = new List<(Actor Actor, double Away)>();
        foreach (var a in visible) { if (a == c.Actor || !Shares(c.Actor, a)) continue; var away = Distance(a, c.Actor); if (away <= (c.Known.Contains(a.Id) ? ForgetDistance : ViewDistance)) near.Add((a, away)); }
        // Those already shown count as a little closer, so nobody at the edge comes and goes.
        if (near.Count > MaxSeen) near = [.. near.OrderBy(p => p.Away - (p.Actor.Npc ? 0 : 1000) - (c.Known.Contains(p.Actor.Id) ? 12 : 0)).Take(MaxSeen)];
        var now = near.Select(p => p.Actor.Id).ToHashSet(); foreach (var id in c.Known.Where(k => !now.Contains(k)).ToArray()) { c.Known.Remove(id); c.Send(new { t = "gone", id }); }
        var seen = new List<object>();
        foreach (var (a, _) in near)
        {
            if (c.Known.Add(a.Id)) { c.Send(new { t = "actor", id = a.Id, name = a.Name, npc = a.Npc, key = a.Key, title = a.Title, busy = a.Performs, look = a.Look }); if (a.Line is { } line) c.Send(line.View(a.Id)); }
            seen.Add(new object[] { a.Id, Math.Round(a.X, 2), Math.Round(a.Z, 2), Math.Round(a.Yaw, 2), a.Motion });
        }
        c.Send(new { t = "s", q = c.LastSeq, x = Math.Round(c.Actor.X, 3), z = Math.Round(c.Actor.Z, 3), n = clients.Count, a = seen,
            o = garage.Cars.Where(o => Math.Abs(o.Body.X - c.Actor.X) < VehicleView && Math.Abs(o.Body.Z - c.Actor.Z) < VehicleView).Select(o => new[] { o.Id, Array.IndexOf(CarModel.All, o.Body.Model), o.Color, Math.Round(o.Body.X, 2), Math.Round(o.Body.Z, 2), Math.Round(o.Body.Yaw, 3), o.Braking ? 4 : 0, o.Driver?.Actor.Id ?? 0, o.Passenger?.Actor.Id ?? o.Guest?.Id ?? 0, (o.Locked ? 1 : 0) + (o.Owner == c.CharacterId ? 2 : 0) + (o.RepairUntil is null ? 0 : 4), o.Damage.Any ? o.Damage.Parts.Aggregate(0d, (n, p) => n * 101 + p) : 0 }),
            bk = bicycles.Snapshot().Where(p => Math.Abs(p.State.X - c.Actor.X) < VehicleView && Math.Abs(p.State.Z - c.Actor.Z) < VehicleView).Select(p => new[] { p.State.Id, p.State.Color, Math.Round(p.State.X, 2), Math.Round(p.State.Z, 2), Math.Round(p.State.Yaw, 3), Math.Round(p.State.Speed, 2), Math.Round(p.State.Steer, 3), p.State.Braking ? 1 : 0, p.Rider?.Actor.Id ?? 0, (p.Owner == c.CharacterId ? 2 : 0) + 4 * Array.IndexOf(BikeModel.All, p.State.Model), p.Pillion?.Actor.Id ?? p.Guest?.Id ?? 0 }),
            myb = c.Bike is { } mb ? new[] { mb.X, mb.Z, mb.Yaw, mb.Speed, mb.Steer }.Select(n => Math.Round(n, 4)) : null,
            c = c.Car is { } mine ? new[] { mine.Body.X, mine.Body.Z, mine.Body.Yaw, mine.Body.Speed, mine.Body.Steer }.Select(n => Math.Round(n, 4)) : null,
            pt = walks.Around(c, ViewDistance), v = traffic.Vehicles.Where(v => !v.Off && Math.Abs(v.X - c.Actor.X) < VehicleView && Math.Abs(v.Z - c.Actor.Z) < VehicleView).Select(v => new[] { v.Id, Math.Round(v.X, 2), Math.Round(v.Z, 2), Math.Round(v.Yaw, 3), v.Lamps + (v.Siren ? 8 : 0) }) });
    }

    // From inside, people passing the windows are visible; from outside, nobody can look in.
    // Footballers are drawn by the match itself; from the pitch one still sees everybody around it.
    private static bool Shares(Actor viewer, Actor other) => other.Space == 0 || other.Space == viewer.Space && !Matches.OnPitch(other.Space) && other.Space != Races.Space;
    private static double Distance(Actor a, Actor b) => Math.Sqrt((a.X - b.X) * (a.X - b.X) + (a.Z - b.Z) * (a.Z - b.Z));

    private async Task SaveAsync(IReadOnlyCollection<Client> list)
    {
        try
        {
            await using var db = await source.OpenConnectionAsync();
            foreach (var c in list) await db.ExecuteAsync("UPDATE character_stats s SET value = v.value, updated_at = now() FROM unnest(@keys, @values) AS v(key, value) WHERE s.character_id = @CharacterId AND s.stat_key = v.key", new { keys = (string[])[.. Needs.Keys, Health.Key], values = c.Needs.Values.Append(c.Health).Select(v => Math.Round((decimal)v, 2)).ToArray(), c.CharacterId });
            foreach (var c in list) await db.ExecuteAsync("UPDATE characters SET last_x = @X, last_z = @Z WHERE id = @CharacterId", c.Actor.Space == 0 ? c.Car is { } car && garage.Beside(c, car) is var at ? new { at.X, at.Z, c.CharacterId } : c.Bike is { } bike && bicycles.Beside(bike) is var bt ? new { bt.X, bt.Z, c.CharacterId } : new { c.Actor.X, c.Actor.Z, c.CharacterId } : new { X = c.DoorX, Z = c.DoorZ, c.CharacterId });
        }
        catch (Exception e) { logger.LogError(e, "Positions could not be saved"); }
    }

    private sealed record NpcRow { public Guid Id { get; init; } public int Arrival { get; init; } public string Name { get; init; } = ""; public string Gender { get; init; } = ""; public string Appearance { get; init; } = "{}"; public string[] Clothing { get; init; } = []; public Guid? Home { get; init; } }
    private async Task LoadResidentsAsync()
    {
        await using var db = await source.OpenConnectionAsync();
        var rows = await db.QueryAsync<NpcRow>("SELECT n.id, n.arrival, n.name, n.gender, n.appearance::text, n.clothing, p.id AS home FROM npc_profiles n LEFT JOIN land_parcels p ON p.location_id = n.home_location_id WHERE n.arrival < @limit AND n.is_active ORDER BY n.arrival", new { limit = settings.GetValue("Realm:Residents", DefaultResidents) });
        foreach (var r in rows) residents.Add(r.Arrival, r.Id, new(Interlocked.Increment(ref nextId), r.Name, new(r.Gender, JsonDocument.Parse(r.Appearance).RootElement, r.Clothing), true), r.Home is { } home ? map.Find(home) : null);
        logger.LogInformation("{Count} residents live in the city", residents.All.Count);
    }
}
