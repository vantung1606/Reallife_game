using Dapper;
using Npgsql;
using Realm.Api.Realtime;
using Realm.Api.Vehicles;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.Pets;

/// <summary>A pet that is out with its owner. Changed by the simulation loop only.</summary>
public sealed class WalkingPet(Guid key, int id, Breed breed, string name, PetNeeds needs)
{
    public Guid Key { get; } = key; public int Id { get; } = id; public Breed Breed { get; } = breed; public string Name { get; set; } = name; public PetNeeds Needs = needs;
    public double X, Z, Yaw; public int Space; public string Motion = "stand", Order = "follow"; public bool Hidden;
    /// <summary>Where the owner has walked and the pet has not yet.</summary>
    internal readonly Queue<(double X, double Z)> Trail = new(); internal (double X, double Z) Seen; internal double Still, Act, Next = 4, Startled, Since, Turn, Ran, Circle; internal bool Settled; internal double Metres, Side = 1;
}

/// <summary>Pets in the streets and in rooms. A pet follows the very steps of its owner, so it never needs to look for a way and never goes through a wall; between the steps it has a mind of its own.</summary>
public sealed class Walks(WorldMap map, Garage garage, NpgsqlDataSource source, ILogger<Walks> logger)
{
    public static readonly string[] Orders = ["follow", "sit", "stand", "wait", "come", "stroll"];
    private const double Crumb = 0.4, Gap = 1.25, Loud = 26, SaveEvery = 30; private int nextId; private double clock; private IReadOnlyCollection<Client> clients = [];
    private readonly List<(double X, double Z, double At)> noises = [];
    /// <summary>Something loud has happened: a crash, a horn, a siren close by.</summary>
    public void Noise(double x, double z) { if (noises.Count < 20) noises.Add((x, z, clock)); }

    /// <summary>Takes a pet out. On the simulation loop.</summary>
    public void Begin(Client c, Guid key, Breed breed, string name, PetNeeds needs)
    {
        End(c); var p = c.Pet = new(key, ++nextId, breed, name, needs) { Since = 0 }; var a = c.Actor; double back = a.Yaw + Math.PI * 0.8; (p.X, p.Z, p.Yaw, p.Space, p.Seen) = (a.X + Math.Sin(back) * 0.9, a.Z + Math.Cos(back) * 0.9, a.Yaw, a.Space, (a.X, a.Z)); if (!Free(c, p.X, p.Z)) (p.X, p.Z) = (a.X, a.Z); p.Motion = breed.Kind == "bird" ? "perch" : "stand"; Tell(c);
    }
    public void End(Client c) { if (c.Pet is not { } p) return; c.Pet = null; Save(p); Tell(c); }
    public static void Tell(Client c) => c.Send(new { t = "pet", id = c.Pet?.Id ?? 0, key = c.Pet?.Key, breed = c.Pet?.Breed.Code, name = c.Pet?.Name, order = c.Pet?.Order, state = c.Pet?.Needs.State });
    public void Command(Client c, string order)
    {
        if (c.Pet is not { } p || !Orders.Contains(order)) return; if (order == "come") { p.Order = "follow"; p.Startled = 0; p.Act = 0; p.Still = 0; p.Motion = "stand"; p.Ran = 3; } else { p.Order = order; p.Act = 0; p.Still = 0; }
        if (order is "follow" or "come" or "stroll" && p.Trail.Count == 0) Lead(c, p); Tell(c);
    }
    /// <summary>Shows what the care does to a pet that is out: it eats, shakes itself dry, or jumps for joy.</summary>
    public void Cheer(Client c, string care) { if (c.Pet is not { } p || p.Breed.Kind == "bird") { if (c.Pet is { } b) Voice(b, "chirp"); return; } p.Motion = care switch { "feed" or "water" => "eat", "wash" => "shake", "play" => "play", "rest" => "lie", _ => p.Breed.Kind == "dog" ? "wag" : "watch" }; p.Act = care == "play" ? 5 : care == "rest" ? 6 : 3; p.Still = 1; if (p.Motion == "play") p.Circle = 1; if (care is "play" or "stroke") Voice(p, p.Breed.Kind switch { "dog" => "bark", "cat" => "purr", _ => "squeak" }); Tell(c); }
    private bool Free(Client c, double x, double z) => c.Actor.Space > 0 ? c.Room is { } r && r.Resolve(x, z, 0.18) == (x, z) : map.Resolve(x, z, 0.2) == (x, z) && garage.Traffic.PushOut(x, z, 0.22) == (x, z);
    /// <summary>After waiting somewhere: a way back to the owner around what stands between them, looked for once.</summary>
    private void Lead(Client c, WalkingPet p) { var a = c.Actor; if (p.Space != a.Space) return; p.Seen = (a.X, a.Z); if (Fists.Clear(p.X, p.Z, a.X, a.Z, (x, z) => Free(c, x, z))) { p.Trail.Enqueue((a.X, a.Z)); return; } if (FootSearch.Find(p.X, p.Z, a.X, a.Z, (x, z) => Free(c, x, z), a.Space > 0 ? 0.4 : 0.9) is { } way) foreach (var q in way) p.Trail.Enqueue(q); }

    public void Tick(double dt, IReadOnlyCollection<Client> all)
    {
        clients = all; clock += dt; noises.RemoveAll(n => clock - n.At > 0.3); foreach (var c in all) if (c.Pet is { } p) Live(c, p, dt);
    }
    private void Live(Client c, WalkingPet p, double dt)
    {
        var a = c.Actor; p.Since += dt; var busy = c.Car is not null || c.Bike is not null || c.Pitch is not null || c.Race is not null; p.Needs = p.Needs.After(dt / 3600, true); if (p.Since > SaveEvery) { p.Since = 0; Save(p); if (p.Needs.State is "đói" or "khát" or "mệt" && clock - p.Turn > 240) { p.Turn = clock; c.Send(new { t = "notice", text = $"{p.Name} đang {p.Needs.State}. Mở Thú cưng để chăm sóc nhé." }); } }
        // On the seat beside the driver, or left at the gate of a pitch: not to be seen until the owner walks again.
        if (busy || c.Held is not null) { if (!p.Hidden) { p.Hidden = true; p.Trail.Clear(); } p.Settled = false; return; }
        var jumped = Math.Pow(a.X - p.Seen.X, 2) + Math.Pow(a.Z - p.Seen.Z, 2) > 9; if (p.Hidden || p.Space != a.Space || jumped && p.Trail.Count > 0 && p.Order is not "wait" and not "sit" and not "stand") Beside(c, p); p.Hidden = false;
        if (p.Breed.Kind == "bird") { Fly(c, p, dt); return; }
        double dx = a.X - p.X, dz = a.Z - p.Z, away = Math.Sqrt(dx * dx + dz * dz); var staying = p.Order is "wait" or "sit" or "stand";
        if (!staying && Math.Pow(a.X - p.Seen.X, 2) + Math.Pow(a.Z - p.Seen.Z, 2) > Crumb * Crumb) { p.Trail.Enqueue((a.X, a.Z)); p.Seen = (a.X, a.Z); while (p.Trail.Count > 400) p.Trail.Dequeue(); }
        if (staying) { p.Still += dt; if (away > 120) { p.Order = "follow"; Beside(c, p); Tell(c); return; } if (p.Order != "stand" || p.Still > 0.2) p.Motion = p.Order == "sit" || p.Order == "wait" && p.Still > 2.5 ? "sit" : "stand"; Watch(p, dt, dx, dz, away < 6); return; }
        foreach (var n in noises) if (n.X != p.X && Math.Abs(n.X - p.X) + Math.Abs(n.Z - p.Z) < Loud && p.Startled <= 0) { p.Startled = p.Breed.Kind == "dog" ? 1.4 : 2.2; p.Act = 0; p.Motion = "startle"; Voice(p, p.Breed.Kind == "dog" ? "alarm" : "hiss"); }
        if (p.Startled > 0) { p.Startled -= dt; p.Motion = "startle"; return; }
        // Around a corner the way that is left counts, not the straight line.
        if (p.Order == "follow" && p.Startled <= 0 && Heel(c, p, away, dt)) return;
        var behind = p.Trail.Count * Crumb; var gap = p.Order == "stroll" ? 3.2 : Gap; if (away <= gap || p.Trail.Count == 0) { while (p.Trail.Count > 0 && away <= gap) p.Trail.Dequeue(); p.Still += dt; Rest(c, p, dt, dx, dz, away); return; }
        p.Still = 0; p.Act = 0; p.Next = 3 + Random.Shared.NextDouble() * 4; p.Circle = 0; var tired = p.Needs.Rest < 20 ? 0.75 : 1; var far = Math.Max(away, behind); p.Ran -= dt; var speed = Math.Min(p.Breed.Pace * tired, far > 7 || p.Ran > 0 ? 99 : far > 3 ? 4.2 : Math.Max(1.2, Own(a.Motion) * 1.06)); var go = speed * dt; (double x, double z) = (p.X, p.Z);
        while (go > 0 && p.Trail.TryPeek(out var to)) { double tx = to.X - x, tz = to.Z - z, left = Math.Sqrt(tx * tx + tz * tz); if (left <= go) { (x, z) = to; go -= left; p.Trail.Dequeue(); if (Math.Pow(a.X - x, 2) + Math.Pow(a.Z - z, 2) < gap * gap * 0.8) break; } else { x += tx / left * go; z += tz / left * go; go = 0; } if (left > 0.02) Face(p, Math.Atan2(tx, tz), dt); }
        if (a.Space == 0) (x, z) = garage.Traffic.PushOut(x, z, 0.22); (p.X, p.Z) = (x, z); p.Motion = speed > 3.6 ? "run" : speed > 2.1 ? "trot" : "walk"; Walked(p, speed * dt);
    }
    /// <summary>Beside the owner's knee while they walk, where both can see each other; behind them where the way is too narrow for two.</summary>
    private bool Heel(Client c, WalkingPet p, double away, double dt)
    {
        var a = c.Actor; if (a.Motion is not ("walk" or "jog" or "sprint") || away > 2.8) return false; double own = Own(a.Motion), fx = Math.Sin(a.Yaw), fz = Math.Cos(a.Yaw);
        foreach (var side in new[] { p.Side, -p.Side })
        {
            double hx = a.X + fx * 0.4 + fz * side * 0.85, hz = a.Z + fz * 0.4 - fx * side * 0.85, tx = hx - p.X, tz = hz - p.Z, left = Math.Sqrt(tx * tx + tz * tz); if (!Free(c, hx, hz) || !Free(c, p.X + tx / 2, p.Z + tz / 2)) continue;
            var speed = Math.Min(p.Breed.Pace * (p.Needs.Rest < 20 ? 0.75 : 1), own * 0.9 + left * 1.8); var go = Math.Min(left, speed * dt); if (left > 1e-6) (p.X, p.Z) = (p.X + tx / left * go, p.Z + tz / left * go);
            p.Side = side; p.Trail.Clear(); p.Still = 0; p.Act = 0; p.Next = 3 + Random.Shared.NextDouble() * 4; p.Circle = 0; Face(p, left > 0.5 ? Math.Atan2(tx, tz) : a.Yaw, dt); speed = go / dt; p.Motion = speed > 3.6 ? "run" : speed > 2.1 ? "trot" : "walk"; Walked(p, go); return true;
        }
        return false;
    }
    private static double Own(string motion) => motion switch { "walk" => WorldServer.Speeds[1], "jog" => WorldServer.Speeds[2], "sprint" => WorldServer.Speeds[3], _ => 1.5 };
    private static void Face(WalkingPet p, double yaw, double dt) { var turn = Math.Atan2(Math.Sin(yaw - p.Yaw), Math.Cos(yaw - p.Yaw)); p.Yaw += turn * (1 - Math.Exp(-dt * 10)); }
    /// <summary>The door closed behind the owner, or the owner got out of a car: the pet is there, too.</summary>
    private void Beside(Client c, WalkingPet p) { var a = c.Actor; p.Trail.Clear(); (p.Space, p.Seen, p.Yaw) = (a.Space, (a.X, a.Z), a.Yaw); foreach (var turn in new[] { 2.4, -2.4, 3.14, 1.5, -1.5 }) { double x = a.X + Math.Sin(a.Yaw + turn) * 0.95, z = a.Z + Math.Cos(a.Yaw + turn) * 0.95; if (Free(c, x, z)) { (p.X, p.Z) = (x, z); return; } } (p.X, p.Z) = (a.X, a.Z); }
    private static void Walked(WalkingPet p, double by) => p.Metres += by;

    /// <summary>The owner stands still: every kind of animal spends the time in its own way.</summary>
    private void Rest(Client c, WalkingPet p, double dt, double dx, double dz, double away)
    {
        var kind = p.Breed.Kind; if (p.Act > 0) { p.Act -= dt; if (p.Motion == "play") Romp(c, p, dt); if (p.Act <= 0) { p.Motion = "stand"; p.Next = 3 + Random.Shared.NextDouble() * 6; } return; }
        if (p.Still < 0.35) return; if (p.Motion is "walk" or "trot" or "run") p.Motion = "stand"; Watch(p, dt, dx, dz, p.Motion != "sniff"); if ((p.Next -= dt) > 0) { if (p.Still > (kind == "cat" ? 3 : 5) && p.Motion == "stand") p.Motion = "sit"; return; }
        void Do(string motion, double seconds) { p.Motion = motion; p.Act = seconds; } var park = p.Space == 0 && map.Lots.Any(l => (l.Kind == "park" || l.Grounds?.Style == "garden") && p.X > l.Bounds.X0 && p.X < l.Bounds.X1 && p.Z > l.Bounds.Z0 && p.Z < l.Bounds.Z1);
        // Another pet close by is the most interesting thing there is.
        var friend = clients.Where(o => o != c && o.Pet is { Hidden: false } q && q.Space == p.Space).Select(o => o.Pet!).FirstOrDefault(q => Math.Pow(q.X - p.X, 2) + Math.Pow(q.Z - p.Z, 2) < 20); if (friend is not null) { p.Yaw = Math.Atan2(friend.X - p.X, friend.Z - p.Z); if (kind == "cat" && friend.Breed.Kind == "dog") { Do("startle", 1.6); Voice(p, "hiss"); } else { Do(kind == "dog" ? "greet" : "watch", 2.4); if (kind == "dog") Voice(p, "bark"); } return; }
        var luck = Random.Shared.NextDouble(); if (p.Needs.Rest < 20) { Do("lie", 8); return; } if (park && luck < 0.5 && p.Needs.Mood > 25) { Do("play", 5); p.Circle = Random.Shared.Next(2) == 0 ? 1 : -1; p.Turn = clock; return; }
        switch (kind) { case "dog": if (luck < 0.4) Do("sniff", 3); else if (luck < 0.7) Do("wag", 3); else if (luck < 0.8) { Do("greet", 1.6); Voice(p, "bark"); } else Do("lie", 7); break; case "cat": if (luck < 0.35) Do("groom", 4.5); else if (luck < 0.65) Do("watch", 4); else if (luck < 0.75) { Do("watch", 2); Voice(p, "meow"); } else Do("lie", 9); break; default: if (luck < 0.5) Do("sniff", 3); else if (luck < 0.75) Do("groom", 3); else Do("watch", 3); break; }
    }
    /// <summary>Runs rings round the owner on the grass.</summary>
    private void Romp(Client c, WalkingPet p, double dt)
    {
        var a = c.Actor; double r = Math.Max(1.6, Math.Min(2.6, Math.Sqrt(Math.Pow(p.X - a.X, 2) + Math.Pow(p.Z - a.Z, 2)) + dt)), at = Math.Atan2(p.X - a.X, p.Z - a.Z) + Math.Sign(p.Circle) * dt * 3.4 / r, x = a.X + Math.Sin(at) * r, z = a.Z + Math.Cos(at) * r; double dx = x - p.X, dz = z - p.Z, far = Math.Sqrt(dx * dx + dz * dz), go = Math.Min(far, 3.6 * dt); if (far < 1e-4) return; (x, z) = (p.X + dx / far * go, p.Z + dz / far * go);
        if (!Free(c, x, z)) { p.Act = 0.01; return; } (p.X, p.Z) = (x, z); Face(p, Math.Atan2(dx, dz), dt); p.Trail.Clear(); p.Seen = (a.X, a.Z);
    }
    private static void Watch(WalkingPet p, double dt, double dx, double dz, bool owner) { if (owner) { var turn = Math.Atan2(Math.Sin(Math.Atan2(dx, dz) - p.Yaw), Math.Cos(Math.Atan2(dx, dz) - p.Yaw)); if (Math.Abs(turn) > 0.9) p.Yaw += turn * (1 - Math.Exp(-dt * 3)); } }
    /// <summary>A bird sits on the shoulder. Told to wait it stays on the ground; now and then it takes a turn in the air.</summary>
    private void Fly(Client c, WalkingPet p, double dt)
    {
        var a = c.Actor; if (p.Order is "wait" or "sit" or "stand") { if (p.Motion is "perch" or "fly") { (p.X, p.Z) = (a.X + Math.Sin(a.Yaw) * 0.8, a.Z + Math.Cos(a.Yaw) * 0.8); if (!Free(c, p.X, p.Z)) (p.X, p.Z) = (a.X, a.Z); p.Seen = (a.X, a.Z); } p.Motion = p.Order == "sit" ? "sit" : "stand"; if (Math.Pow(a.X - p.X, 2) + Math.Pow(a.Z - p.Z, 2) > 3600) p.Order = "follow"; return; }
        p.Seen = (a.X, a.Z); foreach (var n in noises) if (Math.Abs(n.X - a.X) + Math.Abs(n.Z - a.Z) < Loud) { p.Act = 3; p.Motion = "fly"; Voice(p, "squawk"); }
        if (p.Act > 0) { p.Act -= dt; var at = clock * 1.9; double r = Math.Min(1.7, p.Act); (p.X, p.Z, p.Yaw, p.Motion) = (a.X + Math.Sin(at) * r, a.Z + Math.Cos(at) * r, at + Math.PI / 2, "fly"); return; }
        (p.X, p.Z, p.Yaw, p.Motion) = (a.X, a.Z, a.Yaw, "perch"); if ((p.Next -= dt) < 0) { p.Next = 9 + Random.Shared.NextDouble() * 14; if (a.Space == 0 && Random.Shared.Next(3) == 0 || p.Order == "stroll") p.Act = 4.5; else Voice(p, "chirp"); }
    }
    private void Voice(WalkingPet p, string what) { foreach (var c in clients) if (c.Actor.Space == p.Space && Math.Abs(c.Actor.X - p.X) + Math.Abs(c.Actor.Z - p.Z) < 40) c.Send(new { t = "voice", id = p.Id, what }); }
    /// <summary>What everybody near sees: number, breed, place, movement, and whose it is.</summary>
    public IEnumerable<object[]> Around(Client c, double reach) { foreach (var o in clients) if (o.Pet is { Hidden: false } p && p.Space == c.Actor.Space && Math.Abs(p.X - c.Actor.X) < reach && Math.Abs(p.Z - c.Actor.Z) < reach && (o == c || c.Known.Contains(o.Actor.Id))) yield return [p.Id, Array.IndexOf(Breed.All, p.Breed), Math.Round(p.X, 2), Math.Round(p.Z, 2), Math.Round(p.Yaw, 2), p.Motion, o.Actor.Id, p.Name]; }

    private void Save(WalkingPet p)
    {
        // Going for a walk makes a pet glad and brings the two closer, but only while they really walk.
        var by = (int)Math.Min(400, p.Metres); p.Metres = 0; if (by > 20) p.Needs = p.Needs with { Mood = Math.Min(100, p.Needs.Mood + 1.5), Bond = Math.Min(100, p.Needs.Bond + 0.25) }; var n = p.Needs;
        _ = Task.Run(async () => { try { await using var db = await source.OpenConnectionAsync(); await db.ExecuteAsync("UPDATE pets SET food = @Food, water = @Water, clean = @Clean, rest = @Rest, mood = @Mood, bond = @Bond, seen_at = now(), walked_m = walked_m + @by WHERE id = @Key", new { n.Food, n.Water, n.Clean, n.Rest, n.Mood, n.Bond, by, p.Key }); } catch (Exception e) { logger.LogError(e, "A pet could not be saved"); } });
    }
}
