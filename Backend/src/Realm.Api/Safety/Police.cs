using System.Text.Json;
using Dapper;
using Npgsql;
using Realm.Api.Realtime;
using Realm.Api.Residents;
using Realm.Api.Vehicles;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.Safety;

/// <summary>Somebody who is held at the station. Serving: seconds of waiting that are left, for those who cannot pay.</summary>
public sealed class Custody { public double? Serving; public double Whole; internal double Told; public bool Settling; }

/// <summary>From the call of a resident to the desk at the station: a car is sent out and drives there by the streets, two officers look for the player, ask them to stop, follow them, and arrest them. Runs on the simulation loop, except for what it saves.</summary>
public sealed class Police(WorldMap map, Garage garage, BicycleFleet bicycles, NpgsqlDataSource source, ILogger<Police> logger)
{
    /// <summary>Police cars the city has: so many players can be looked for at once.</summary>
    public const int Cars = 3;
    private const double Sight = 38, CarSight = 46, OnFoot = 5.4, Hurry = 3.6, Calm = 2, HaltSeconds = 7, Slack = 3.2, Grab = 1.25, ArrestSeconds = 3.4, LostAfter = 40, GiveUpAfter = 300, FarFromCar = 48, NearStart = 80;
    private enum Stage { Sent, Driving, Boarding, Searching, Halting, Chasing, Arresting, Leaving }
    private sealed class Officer(Actor who) { public Actor Who { get; } = who; public List<(double X, double Z)>? Way; public (double X, double Z) For; public double Again, Hurt, Climb; public (double X, double Z) Door; }
    private sealed class Case(Client who, Spree spree, double x, double z)
    {
        public Client Who = who; public Spree Spree { get; } = spree; public Stage Stage = Stage.Sent; public Vehicle? Car; public List<Officer> Officers { get; } = []; public (double X, double Z) Last = (x, z); public (double X, double Z) From, Wander, Post;
        public double Age, Left = 2.5, Unseen, Still, Steer, Shout; public int Fled; public bool Yields, Booked, Gone; public Officer? Taker; public (double X, double Z) Was;
    }
    private readonly List<Case> cases = []; private readonly List<(Actor Actor, int Lot)> desk = []; private Func<string, string, string[]?, Actor> cast = null!; private Traffic Traffic => garage.Traffic;
    private int station = -1;
    /// <summary>The player has been arrested, or came back while they were held: takes them to the station.</summary>
    public event Action<Client, int>? Lodge;

    public IEnumerable<Actor> People => cases.SelectMany(c => c.Officers).Select(o => o.Who).Concat(desk.Select(d => d.Actor));
    public bool Wanted(Guid character) => cases.Any(c => c.Who.CharacterId == character && !c.Gone && c.Stage != Stage.Leaving);
    public int Station => station;

    /// <summary>The people behind the desk of the station, and the cars before it.</summary>
    public void Open(Func<int, Interior> room, Func<string, string, string[]?, Actor> people)
    {
        cast = people; Traffic.AddPatrols(Cars); station = Enumerable.Range(0, map.Lots.Count).FirstOrDefault(i => map.Lots[i] is { Kind: "police", Building: not null }, -1); if (station < 0) return; var names = new[] { "Thiếu tá Dũng", "Đại úy Hạnh" }; var n = 0;
        foreach (var (role, x, z, yaw) in room(station + 1).Medics) { var woman = n % 2 == 1; var a = people(names[n++ % names.Length], woman ? "female" : "male", Uniforms.For("police", woman, 1)); (a.X, a.Z, a.Yaw, a.Space, a.Motion) = (x, z, yaw, station + 1, role == "desk" ? "idle" : "idle2"); desk.Add((a, station)); }
    }

    // --- what players are told
    private static void Tell(Case c, string state, string text, double seconds = 0) { if (!c.Who.Gone) c.Who.Send(new { t = "wanted", state, text, seconds }); }
    private static void Clear(Case c, string text) => Tell(c, "none", text);
    private void Say(Case c, string text) { if (c.Officers.Count > 0) { var who = c.Officers[0].Who; foreach (var p in seen) if (p.Known.Contains(who.Id)) p.Send(new { t = "say", id = who.Id, text }); } }
    private IReadOnlyCollection<Client> seen = [];

    /// <summary>A resident has called. The same player is looked for only once, however many call.</summary>
    public void Report(Client c, Spree spree, double x, double z)
    {
        if (c.Held is not null || c.Cuffed) return; if (cases.FirstOrDefault(q => q.Who.CharacterId == c.CharacterId && q.Stage != Stage.Leaving) is { } known) { known.Last = (x, z); return; }
        var made = new Case(c, spree, x, z); cases.Add(made); Tell(made, "called", "Một người dân đã báo cảnh sát!");
        Save(db => db.ExecuteAsync("INSERT INTO public_incidents(kind, severity, position, about, status) VALUES ('crime', 2, point(@x, @z), 'Có người bị đánh', 'responding')", new { x, z }));
    }
    /// <summary>A blow that lands on an officer. True when it did.</summary>
    public bool Hit(Client c, Actor by, double yaw, Func<double, double, bool> free, Spree spree)
    {
        foreach (var q in cases) foreach (var o in q.Officers)
        {
            if (o.Who.Space != by.Space || !Fists.Hits(by.X, by.Z, yaw, o.Who.X, o.Who.Z) || !Fists.Clear(by.X, by.Z, o.Who.X, o.Who.Z, free)) continue;
            o.Hurt = 0.6; spree.Blows++; spree.OfficersHit++; spree.Reported = true; foreach (var p in seen) if (p.Known.Contains(o.Who.Id)) p.Send(new { t = "hit", id = o.Who.Id, by = by.Id, x = Math.Round(o.Who.X, 2), z = Math.Round(o.Who.Z, 2), fell = false, feels = "angry" });
            if (q.Who == c && q.Stage == Stage.Halting) { q.Stage = Stage.Chasing; q.Yields = false; q.Fled++; Tell(q, "chase", "Bạn đánh cả công an! Họ sẽ bắt bạn ngay."); } else if (!Wanted(c.CharacterId)) { var next = new Case(c, spree, by.X, by.Z) { Stage = Stage.Chasing, Car = q.Car, Post = q.Post }; next.Officers.AddRange(q.Officers); q.Officers.Clear(); q.Car = null; q.Gone = true; cases.Add(next); Tell(next, "chase", "Bạn đánh cả công an! Họ sẽ bắt bạn ngay."); }
            return true;
        }
        return false;
    }
    /// <summary>The player raises their hands.</summary>
    public void Yield(Client c) { foreach (var q in cases) if (q.Who == c && q.Stage is Stage.Halting or Stage.Chasing or Stage.Searching or Stage.Driving) { q.Yields = true; Tell(q, "yield", "Bạn đứng yên chờ công an lại gần."); } }

    // --- every step
    public void Tick(double dt, IReadOnlyCollection<Client> clients)
    {
        seen = clients; foreach (var c in clients) Guard(c, dt); foreach (var c in cases.ToArray()) { Live(c, dt, clients); if (c.Gone) { if (c.Car is { Off: false } car) Traffic.TakeOff(car); cases.Remove(c); } }
    }
    private void Live(Case c, double dt, IReadOnlyCollection<Client> clients)
    {
        c.Age += dt; var who = c.Who; foreach (var o in c.Officers) { o.Hurt -= dt; o.Again -= dt; }
        if (c.Stage != Stage.Leaving)
        {
            // Somebody who leaves the game is not forgotten: the witnesses know who it was.
            if (who.Gone && clients.FirstOrDefault(p => p.CharacterId == who.CharacterId) is { } again) { c.Who = who = again; Tell(c, "chase", "Bạn vẫn đang bị cảnh sát truy tìm!"); }
            if (who.Gone && (c.Unseen += dt) > 20 && c.Stage != Stage.Arresting || c.Age > GiveUpAfter && c.Stage != Stage.Arresting) { ByPost(c); return; }
            if (!who.Gone && Sees(c)) { c.Last = Where(who); c.Unseen = 0; } else if (c.Stage is Stage.Searching or Stage.Chasing or Stage.Halting) c.Unseen += dt;
        }
        switch (c.Stage)
        {
            case Stage.Sent: if ((c.Left -= dt) <= 0 && !SendCar(c)) c.Left = 1.5; return;
            case Stage.Driving: Drive(c, dt); return;
            case Stage.Boarding: if (Board(c, dt)) { c.Stage = Stage.Driving; c.Steer = 0; c.Car!.Siren = true; } return;
            case Stage.Searching: Search(c, dt); return;
            case Stage.Halting: Halt(c, dt); return;
            case Stage.Chasing: Chase(c, dt); return;
            case Stage.Arresting: Arrest(c, dt); return;
            default: Leave(c, dt, clients); return;
        }
    }
    private static (double X, double Z) Where(Client c) => c.Actor.Space > 0 ? (c.DoorX, c.DoorZ) : (c.Actor.X, c.Actor.Z);
    private static double Away((double X, double Z) a, double x, double z) => Math.Sqrt(Math.Pow(a.X - x, 2) + Math.Pow(a.Z - z, 2));
    private bool Clear(double x, double z, double tx, double tz) => Fists.Clear(x, z, tx, tz, (px, pz) => map.Resolve(px, pz, 0.05) == (px, pz));
    private bool Sees(Case c)
    {
        var a = c.Who.Actor; foreach (var o in c.Officers) if (o.Who.Space == a.Space && (a.Space > 0 || Away((a.X, a.Z), o.Who.X, o.Who.Z) < Sight && Clear(o.Who.X, o.Who.Z, a.X, a.Z))) return true;
        return a.Space == 0 && c.Officers.Count == 0 && c.Car is { Off: false } car && Away((a.X, a.Z), car.X, car.Z) < CarSight && Clear(car.X, car.Z, a.X, a.Z);
    }

    // --- by car
    private bool SendCar(Case c)
    {
        if (Traffic.Vehicles.FirstOrDefault(v => v.Patrol && v.Off && cases.All(q => q.Car != v)) is not { } car) return false; var post = station < 0 ? (X: WorldMap.SpawnX, Z: WorldMap.SpawnZ) : Front(station); c.Post = post; var (goal, at, _) = Traffic.Nearest(c.Last.X, c.Last.Z); var (gate, s0, _) = Traffic.Nearest(post.X, post.Z);
        bool Unseen(Piece lane, double s) { var (x, z) = lane.At(s); return seen.All(p => Away((p.Actor.X, p.Actor.Z), x, z) > NearStart); }
        // From the station when that is not far to drive; otherwise a car on its round, out of everybody's sight, that is nearer.
        var spots = Traffic.From(goal, at, 60, 520).Where(p => p.Lane == gate && Math.Abs(p.S - s0) < 30).Concat(Traffic.From(goal, at, 170, 900).Take(60)).Where(p => Unseen(p.Lane, p.S)).Select(p => (p.Lane, p.S)).Take(12).ToArray();
        foreach (var (lane, s) in spots) if (Traffic.SendOut(car, lane, s)) { c.Car = car; car.Siren = true; c.Stage = Stage.Driving; Guide(c); Tell(c, "coming", "Cảnh sát đang trên đường tới vị trí của bạn!"); return true; }
        return false;
    }
    private (double X, double Z) Front(int lot) { var b = map.Lots[lot].Building!; return ((b.Footprint.X0 + b.Footprint.X1) / 2, b.Facing > 0 ? b.Footprint.Z1 + 2 : b.Footprint.Z0 - 2); }
    private void Guide(Case c) { var to = Traffic.Nearest(c.Last.X, c.Last.Z); if (c.Car!.Goal is not { } g || g.Lane != to.Lane || Math.Abs(g.S - to.S) > 7) Traffic.Lead(c.Car, to.Lane, to.S); }
    private void Drive(Case c, double dt)
    {
        var car = c.Car!; if ((c.Steer -= dt) <= 0) { c.Steer = 0.8; Guide(c); } var a = c.Who.Actor; var near = a.Space == 0 && !c.Who.Gone && Away((a.X, a.Z), car.X, car.Z) < 13 && c.Unseen == 0;
        if (near && car.Speed > 2.5) { var (lane, s, _) = Traffic.Nearest(car.X + Math.Sin(car.Yaw) * 7, car.Z + Math.Cos(car.Yaw) * 7); if (lane == car.Piece) Traffic.Lead(car, lane, s); c.Steer = 3; }
        if (!(car.There || car.Speed < 0.3 && (near || Away(c.Last, car.X, car.Z) < 60 && c.Age > 100))) return;
        car.Siren = false; car.Hold = 1e9; for (var k = 0; k < 2; k++) StepOut(c, k); c.Unseen = 0; c.Wander = c.Last; if (Sees(c)) Challenge(c); else { c.Stage = Stage.Searching; Tell(c, "search", "Cảnh sát đã tới và đang tìm bạn!"); }
    }
    private void StepOut(Case c, int k)
    {
        var car = c.Car!; double sin = Math.Sin(car.Yaw), cos = Math.Cos(car.Yaw), side = k == 0 ? 1.55 : -1.55; var a = cast(k == 0 ? "Công an Nam" : "Công an Phong", "male", Uniforms.For("police", false, 1)); (double x, double z) = (car.X + sin * 0.3 - cos * side, car.Z + cos * 0.3 + sin * side);
        (x, z) = Traffic.PushOut(x, z); (a.X, a.Z) = map.Resolve(x, z); a.Space = 0; a.Yaw = car.Yaw; c.Officers.Add(new(a) { For = (a.X, a.Z) });
    }
    /// <summary>Back to the car on foot. True when everybody sits in it.</summary>
    private bool Board(Case c, double dt)
    {
        var car = c.Car!; c.Left -= dt; foreach (var o in c.Officers.ToArray()) { if (o.Who.Space > 0) { (o.Who.X, o.Who.Z, o.Who.Space, o.Way) = (o.Door.X, o.Door.Z, 0, null); } if (Away((car.X, car.Z), o.Who.X, o.Who.Z) < 2.4) c.Officers.Remove(o); else Walk(o, car.X, car.Z, c.Stage == Stage.Leaving ? Calm : OnFoot, dt, 1.9); }
        if (c.Officers.Count > 0) return false; car.Hold = 0; return true;
    }

    // --- on foot
    private Func<double, double, bool> Free(Officer o, Client who) => o.Who.Space > 0 && who.Room is { } r && who.Actor.Space == o.Who.Space ? (x, z) => r.Resolve(x, z, 0.28) == (x, z) : (x, z) => map.Resolve(x, z, 0.3) == (x, z) && Traffic.PushOut(x, z, 0.32) == (x, z);
    private Client subject = null!;
    /// <summary>One step towards a place: straight when nothing is in the way, otherwise along a way that is searched now and then. Nobody walks through walls or cars.</summary>
    private void Walk(Officer o, double tx, double tz, double speed, double dt, double stop = 0.6)
    {
        var a = o.Who; if (o.Hurt > 0) { a.Motion = "hit"; return; } var far = Away((tx, tz), a.X, a.Z); if (far <= stop) { a.Motion = "idle"; return; } var free = Free(o, subject); double gx = tx, gz = tz;
        if (o.Way is not null || !Fists.Clear(a.X, a.Z, a.X + (tx - a.X) * Math.Min(1, 12 / far) * (1 - stop / Math.Max(far, stop)), a.Z + (tz - a.Z) * Math.Min(1, 12 / far) * (1 - stop / Math.Max(far, stop)), free))
        {
            if (o.Again <= 0 && (o.Way is null or { Count: 0 } || Away(o.For, tx, tz) > 2.5)) { o.Again = 0.9 + Random.Shared.NextDouble() * 0.4; o.For = (tx, tz); o.Way = FootSearch.Find(a.X, a.Z, tx, tz, free, a.Space > 0 ? 0.4 : 0.8); }
            if (o.Way is { Count: > 0 } way) { while (way.Count > 1 && Away(way[0], a.X, a.Z) < 0.35) way.RemoveAt(0); if (Away(way[0], a.X, a.Z) < 0.35) o.Way = null; else (gx, gz) = way[0]; } else if (o.Way is { Count: 0 }) o.Way = null;
        }
        double dx = gx - a.X, dz = gz - a.Z, left = Math.Max(0.01, Math.Sqrt(dx * dx + dz * dz)), go = Math.Min(left, speed * dt), x = a.X + dx / left * go, z = a.Z + dz / left * go;
        if (a.Space > 0) { if (subject.Room is { } r && subject.Actor.Space == a.Space) (x, z) = r.Resolve(x, z, 0.28); } else { (x, z) = Traffic.PushOut(x, z, 0.32); (x, z) = map.Resolve(x, z, 0.3); }
        var moved = Away((x, z), a.X, a.Z); (a.X, a.Z) = moved > speed * dt * 1.8 ? (a.X + (x - a.X) / moved * speed * dt * 1.8, a.Z + (z - a.Z) / moved * speed * dt * 1.8) : (x, z); if (moved > 0.005) a.Yaw = Math.Atan2(dx, dz); a.Motion = moved < 0.01 ? "idle" : speed > 4.5 ? "sprint" : speed > 2.4 ? "jog" : "walk"; if (moved < go * 0.2) o.Again = Math.Min(o.Again, 0.2);
    }
    /// <summary>Follows the player through a door, if it is one that is open to everybody. False when the officer has to stay outside.</summary>
    private bool Follow(Case c, Officer o, double dt)
    {
        var s = c.Who.Actor.Space; var a = o.Who; if (a.Space == s) return true;
        if (a.Space > 0 && (s == 0 || Activities.LotOf(s) != Activities.LotOf(a.Space))) { (a.X, a.Z) = o.Door; a.Space = 0; o.Way = null; return s == 0; }
        if (c.Who.Room is not { } room || room.IsPrivate) return false;
        if (a.Space > 0) { a.Motion = "idle"; if ((o.Climb += dt) < 5) return false; o.Climb = 0; a.Space = s; (a.X, a.Z) = room.Inside; o.Way = null; return true; }   // the stairs take a moment
        if (Away((c.Who.DoorX, c.Who.DoorZ), a.X, a.Z) > 1.4) { Walk(o, c.Who.DoorX, c.Who.DoorZ, OnFoot, dt, 1.1); return false; }
        o.Door = (c.Who.DoorX, c.Who.DoorZ); a.Space = s; (a.X, a.Z) = room.Inside; o.Way = null; return true;
    }
    private void Search(Case c, double dt)
    {
        subject = c.Who; if (!c.Who.Gone && Sees(c)) { Challenge(c); return; } if (c.Unseen > LostAfter) { ByPost(c); return; } if (Boards(c)) return;
        if (c.Who.Actor.Space > 0 && Away(c.Last, c.Who.DoorX, c.Who.DoorZ) < 14) { foreach (var o in c.Officers) if (!Follow(c, o, dt) && o.Who.Space == 0 && Away((c.Who.DoorX, c.Who.DoorZ), o.Who.X, o.Who.Z) <= 1.4) o.Who.Motion = "idle2"; return; }
        if ((c.Left -= dt) <= 0) { c.Left = 6; var turn = Random.Shared.NextDouble() * 6.28; c.Wander = map.Resolve(c.Last.X + Math.Sin(turn) * Math.Min(14, 3 + c.Unseen * 0.5), c.Last.Z + Math.Cos(turn) * Math.Min(14, 3 + c.Unseen * 0.5), 0.4); }
        for (var k = 0; k < c.Officers.Count; k++) { var o = c.Officers[k]; if (o.Who.Space > 0) { (o.Who.X, o.Who.Z) = o.Door; o.Who.Space = 0; o.Way = null; } var to = k == 0 ? c.Wander : (X: c.Last.X * 2 - c.Wander.X, Z: c.Last.Z * 2 - c.Wander.Z); Walk(o, to.X, to.Z, Hurry, dt, 0.9); if (o.Who.Motion == "idle") o.Who.Motion = "idle2"; }
    }
    /// <summary>Too far for legs: the officers fetch the car.</summary>
    private bool Boards(Case c)
    {
        if (c.Car is not { Off: false } car || c.Who.Actor.Space > 0 || c.Who.Gone) return false; var by = c.Who.Car is not null || c.Who.Bike is not null; var gap = c.Officers.Count == 0 ? 0 : c.Officers.Min(o => Away(c.Last, o.Who.X, o.Who.Z)); if (gap < (by ? 16 : FarFromCar)) return false;
        c.Stage = Stage.Boarding; foreach (var o in c.Officers) o.Way = null; return true;
    }
    private void Challenge(Case c)
    {
        c.Stage = Stage.Halting; c.Left = HaltSeconds; c.Still = 0; c.From = c.Was = (c.Who.Actor.X, c.Who.Actor.Z); Say(c, "Công an đây! Đứng lại!"); Tell(c, "halt", "Công an yêu cầu bạn dừng lại! Đứng yên hoặc bấm Hợp tác.", HaltSeconds);
    }
    private void Halt(Case c, double dt)
    {
        subject = c.Who; c.Left -= dt; if (c.Who.Gone) return; var a = c.Who.Actor; if (!Sees(c) && c.Unseen > 1.5) { Flee(c); return; }
        var moved = Away(c.From, a.X, a.Z); var nearest = c.Officers.MinBy(o => Away((a.X, a.Z), o.Who.X, o.Who.Z)); if (moved > Slack + (c.Left > HaltSeconds - 1.2 ? 2 : 0)) { Flee(c); return; }
        foreach (var o in c.Officers) { if (!Follow(c, o, dt)) continue; Walk(o, a.X, a.Z, o == nearest ? Hurry : Calm, dt, o == nearest && (c.Yields || c.Left <= 0) ? 0.8 : 2.4); if (o.Who.Motion == "idle") { o.Who.Motion = o == nearest ? "halt" : "idle"; o.Who.Yaw = Math.Atan2(a.X - o.Who.X, a.Z - o.Who.Z); } }
        // Time to answer: by standing still, or at once by raising the hands.
        if ((c.Yields || c.Left <= 0) && nearest is not null && Reached(c, nearest)) Seize(c, nearest);
    }
    private void Flee(Case c) { c.Stage = Stage.Chasing; c.Fled++; c.Yields = false; c.Still = 0; c.Shout = 5; Say(c, "Đứng lại ngay!"); Tell(c, "chase", "Bạn đang bị cảnh sát truy tìm! Bỏ chạy sẽ bị phạt nặng hơn."); }
    private bool Reached(Case c, Officer o)
    {
        var a = c.Who.Actor; if (o.Who.Space != a.Space) return false; var reach = c.Who.Car is not null ? 2.7 : Grab; if (Away((a.X, a.Z), o.Who.X, o.Who.Z) > reach) return false; if (c.Who.Car is { } car && Math.Abs(car.Body.Speed) > 0.6) return false;
        return a.Space > 0 || c.Who.Car is not null || Clear(o.Who.X, o.Who.Z, a.X, a.Z);
    }
    private void Chase(Case c, double dt)
    {
        subject = c.Who; if (c.Who.Gone) return; if (c.Unseen > 5) { c.Stage = Stage.Searching; c.Wander = c.Last; c.Left = 4; Tell(c, "search", "Cảnh sát mất dấu bạn và đang tìm quanh đây."); return; } if (Boards(c)) return;
        var a = c.Who.Actor; c.Still = Away(c.Was, a.X, a.Z) < 0.4 * dt ? c.Still + dt : 0; c.Was = (a.X, a.Z); if ((c.Shout -= dt) <= 0) { c.Shout = 9; Say(c, Random.Shared.Next(2) == 0 ? "Đứng lại!" : "Bạn không chạy thoát đâu!"); }
        foreach (var o in c.Officers)
        {
            if (!Follow(c, o, dt)) continue; double ahead = c.Still > 0.3 ? 0 : 0.35, tx = a.X + Math.Sin(a.Yaw) * ahead, tz = a.Z + Math.Cos(a.Yaw) * ahead; Walk(o, tx, tz, OnFoot, dt, 0.7); if (Reached(c, o)) { Seize(c, o); return; }
        }
    }

    // --- the arrest
    private void Seize(Case c, Officer by)
    {
        var who = c.Who; if (who.Car is { } car) garage.StepOut(who, car); if (who.Bike is { } bike) bicycles.StepOff(who, bike); c.Stage = Stage.Arresting; c.Left = ArrestSeconds; c.Taker = by; who.Cuffed = true; who.Inputs.Clear(); who.Rise = null; who.Emote = null; who.Activity = null;
        Say(c, c.Fled > 0 ? "Bắt được rồi! Bạn đã bỏ chạy, về đồn làm việc." : "Mời bạn về đồn làm việc với chúng tôi."); Tell(c, "arrest", "Bạn đã bị bắt.", ArrestSeconds);
    }
    private void Arrest(Case c, double dt)
    {
        subject = c.Who; var a = c.Who.Actor; var o = c.Taker!; c.Left -= dt; a.Motion = "cuffed";
        // The officer stands behind and holds the wrists.
        double bx = a.X - Math.Sin(a.Yaw) * 0.55, bz = a.Z - Math.Cos(a.Yaw) * 0.55; if (Away((bx, bz), o.Who.X, o.Who.Z) > 0.12 && c.Left > ArrestSeconds - 1.2) Walk(o, bx, bz, 2.6, dt, 0.08); else { o.Who.Yaw = a.Yaw; o.Who.Motion = "arrest"; }
        foreach (var other in c.Officers) if (other != o) { Walk(other, a.X, a.Z, Hurry, dt, 1.9); if (other.Who.Motion == "idle") other.Who.Yaw = Math.Atan2(a.X - other.Who.X, a.Z - other.Who.Z); }
        if (c.Left > 0 || c.Booked) return; c.Booked = true; var (law, amount) = Penalty.For(c.Spree.Blows, Math.Max(1, c.Spree.Victims.Count), c.Spree.OfficersHit, c.Fled); var reason = Penalty.Reason(law, c.Spree.Blows, c.Spree.Victims.Count, c.Fled); var who = c.Who;
        _ = Task.Run(async () =>
        {
            var written = true; try { await BookAsync(who.CharacterId, law, amount, reason, true, c.Spree); } catch (Exception e) { written = false; logger.LogError(e, "An arrest could not be written down"); }
            _ = garage.Ask(() => { who.Cuffed = false; Forgiven?.Invoke(who.CharacterId); if (written) { Hold(who); if (!who.Gone) who.Send(new { t = "jailed", law, reason, amount }); } else Tell(c, "none", "Công an lập biên bản nhắc nhở và cho bạn đi."); c.Stage = Stage.Leaving; c.Left = 200; Clear(c, ""); return true; });
        });
    }
    public event Action<Guid>? Forgiven;
    /// <summary>Lost out of sight, or gone from the game: witnesses know the player, so the fine comes by post. Running away never makes it smaller.</summary>
    private void ByPost(Case c)
    {
        c.Stage = Stage.Leaving; c.Left = 200; var who = c.Who; var (law, amount) = Penalty.For(c.Spree.Blows, Math.Max(1, c.Spree.Victims.Count), c.Spree.OfficersHit, c.Fled + 1); var reason = Penalty.Reason(law, c.Spree.Blows, c.Spree.Victims.Count, c.Fled + 1); Clear(c, $"Cảnh sát không tìm thấy bạn, nhưng nhân chứng nhận ra bạn. Bạn nhận phạt nguội {amount / 100} RC."); Forgiven?.Invoke(who.CharacterId); var spree = c.Spree;
        Save(_ => BookAsync(who.CharacterId, law, amount, reason, false, spree)); if (!who.Gone) who.Send(new { t = "fined" });
    }
    private void Leave(Case c, double dt, IReadOnlyCollection<Client> clients)
    {
        subject = c.Who; c.Left -= dt; if (c.Car is not { Off: false } car) { c.Officers.Clear(); c.Gone = true; return; } if (c.Officers.Count > 0 && !Board(c, dt)) { if (c.Left > 100) return; if (c.Officers.All(o => clients.All(p => Away((p.Actor.X, p.Actor.Z), o.Who.X, o.Who.Z) > 45))) c.Officers.Clear(); return; }
        car.Hold = 0; car.Siren = false; if (!c.Yields) { c.Yields = true; var (lane, s, _) = Traffic.Nearest(c.Post.X, c.Post.Z); Traffic.Lead(car, lane, s); }
        // Into the yard of the station; or, after a long way, round a corner where nobody looks.
        if (car.There || clients.Count == 0 || c.Left < 60 && clients.All(p => Away((p.Actor.X, p.Actor.Z), car.X, car.Z) > 90)) c.Gone = true;
    }

    // --- held at the station
    /// <summary>Takes a player to the station and keeps them there until their case is settled. On the simulation loop only.</summary>
    public void Hold(Client c) { if (station < 0) return; c.Held = new(); Lodge?.Invoke(c, station); }
    private void Guard(Client c, double dt)
    {
        if (c.Held is not { Serving: { } left } h || h.Settling) return; h.Serving = left - dt; if ((h.Told += dt) >= 5) { h.Told = 0; c.Send(new { t = "serving", left = Math.Ceiling(Math.Max(0, h.Serving.Value)), whole = h.Whole }); } if (h.Serving > 0) return; h.Settling = true;
        _ = Task.Run(async () =>
        {
            try { await using var db = await source.OpenConnectionAsync(); await db.ExecuteAsync("UPDATE fines SET status = 'cancelled', served = true, custody = false, settled_at = now() WHERE character_id = @CharacterId AND custody AND status = 'unpaid'", new { c.CharacterId }); await garage.Ask(() => { Release(c, "Bạn đã chấp hành xong. Lần sau đừng gây chuyện nữa nhé."); return true; }); }
            catch (Exception e) { logger.LogError(e, "Time served could not be written down"); h.Settling = false; }
        });
    }
    /// <summary>Lets somebody go, who then walks out by themselves.</summary>
    public static void Release(Client c, string text) { if (c.Held is null) return; c.Held = null; c.Send(new { t = "released", text }); }
    /// <summary>Whoever left the game while they were held is still held when they come back.</summary>
    public async Task ReturnAsync(Client c)
    {
        await using var db = await source.OpenConnectionAsync(); var (held, open) = await db.QuerySingleAsync<(long, long)>("SELECT count(*) FILTER (WHERE custody), count(*) FROM fines WHERE character_id = @CharacterId AND status = 'unpaid'", new { c.CharacterId });
        if (held > 0) c.Results.Enqueue(() => { Hold(c); c.Send(new { t = "jailed", law = "", reason = "", amount = 0 }); }); else if (open > 0) c.Send(new { t = "notice", text = $"Bạn còn {open} khoản phạt chưa nộp. Mở Khẩn cấp hoặc tới đồn công an để nộp." });
    }

    private async Task BookAsync(Guid character, string law, long amount, string reason, bool custody, Spree spree)
    {
        await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync(); var violation = await db.ExecuteScalarAsync<Guid>("INSERT INTO violations(law_code, suspect_character_id, status) VALUES (@law, @character, 'convicted') RETURNING id", new { law, character });
        await db.ExecuteAsync("INSERT INTO evidence_records(violation_id, type, data) VALUES (@violation, 'server_event', @data::jsonb)", new { violation, data = JsonSerializer.Serialize(new { blows = spree.Blows, victims = spree.Victims, officers = spree.OfficersHit }) });
        await db.ExecuteAsync("INSERT INTO fines(violation_id, character_id, amount, due_at, custody, reason) VALUES (@violation, @character, @amount, now() + interval '3 days', @custody, @reason)", new { violation, character, amount, custody, reason });
        await Jobs.JobService.ChangeStatAsync(db, character, "reputation", law == Penalty.Assault ? -3 : -1); await tx.CommitAsync();
    }
    private void Save(Func<NpgsqlConnection, Task> work) => _ = Task.Run(async () => { try { await using var db = await source.OpenConnectionAsync(); await work(db); } catch (Exception e) { logger.LogError(e, "A police record could not be saved"); } });
    /// <summary>For tests: what is going on for one player.</summary>
    public (string Stage, int Officers, bool Car)? Look(Guid character) => cases.FirstOrDefault(c => c.Who.CharacterId == character) is { } c ? (c.Stage.ToString(), c.Officers.Count, c.Car is { Off: false }) : null;
}
