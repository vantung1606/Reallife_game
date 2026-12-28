using Realm.Api.Realtime;
using Realm.Api.Residents;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.Safety;

/// <summary>What a player has done with their fists lately. The police read it when they come.</summary>
public sealed class Spree { public int Blows, OfficersHit; public HashSet<int> Victims { get; } = []; public double Quiet; public bool Reported; }

/// <summary>What a resident does about a blow, for as long as it lasts. Then they go back the way they came.</summary>
internal sealed class Upset(Client foe) { public Client Foe { get; } = foe; public string Mode = "hit"; public double Left, Rest, Spoke; public int Blows; public bool Fell; public List<(double X, double Z)> Trail { get; } = []; }

/// <summary>Blows with the fist and what residents make of them. Runs on the simulation loop; the browser only asks to swing.</summary>
public sealed class Brawls(WorldMap map, Police police)
{
    private const double FleeFor = 5.5, CallFor = 5, ScoldFor = 4, WitnessNear = 13, ForgetSpree = 150, FightRange = 9, BlowHealth = 1.2, LeastHealth = 45;
    private sealed class Grudge { public double Value, Last; public int Blows; public bool Called; }
    private readonly Dictionary<(int Resident, Guid Player), Grudge> grudges = []; private readonly Dictionary<Guid, Spree> sprees = []; private double clock, swept; private Neighbours town = null!; private Traffic traffic = null!; private IReadOnlyCollection<Client> clients = [];

    private static readonly string[] Ouch = ["Á! Đau!", "Ơ, làm gì thế?!", "Ui da!", "Này!"], Angry = ["Bạn bị làm sao đấy? Tự nhiên đánh người!", "Thử đụng tôi lần nữa xem!", "Tôi có làm gì đâu mà đánh?", "Vừa phải thôi nhé!"], Scared = ["Cứu với! Có người đánh tôi!", "Đừng đánh nữa!", "Trời ơi, chạy thôi!"], Fighting = ["Muốn đánh nhau à? Được!", "Đừng tưởng tôi sợ!"], Calling = ["A lô, 113 phải không? Có người đang đánh người ở đây!", "Công an ạ? Tới ngay giúp tôi với!"], Seen = ["Có đánh nhau kìa!", "Ê, dừng lại đi!"];
    private static string Any(string[] of) => of[Random.Shared.Next(of.Length)];
    private void Say(Actor who, string text) { foreach (var c in clients) if (c.Known.Contains(who.Id)) c.Send(new { t = "say", id = who.Id, text }); }
    private void Show(Actor who, object message) { foreach (var c in clients) if (c.Known.Contains(who.Id) || c.Actor == who) c.Send(message); }

    public void Join(Neighbours residents, Traffic cars) { (town, traffic) = (residents, cars); residents.Disturbed = Suffer; }
    public double Annoyance(int resident, Guid player) => grudges.GetValueOrDefault((resident, player))?.Value ?? 0;
    public Spree Of(Guid player) => sprees.TryGetValue(player, out var s) ? s : sprees[player] = new();
    public void Forgive(Guid player) => sprees.Remove(player);

    /// <summary>Every step: swings that were asked for, blows that land, and what cools down.</summary>
    public void Tick(double dt, IReadOnlyCollection<Client> all)
    {
        clients = all; clock += dt; foreach (var c in all) Swing(c, dt);
        if (clock - swept < 1) return; var by = clock - swept; swept = clock;
        foreach (var (key, g) in grudges.ToArray()) { if (clock - g.Last > 6) g.Value = Temper.Cooled(g.Value, by); if (g.Value <= 0) grudges.Remove(key); }
        foreach (var (key, s) in sprees.ToArray()) if (!s.Reported && (s.Quiet += by) > ForgetSpree) sprees.Remove(key);
    }

    /// <summary>So many blows are reported by the street itself.</summary>
    private const int ManyBlows = 10;
    /// <summary>Hands that hold something, a wheel or a rod cannot strike.</summary>
    private static bool Free(Client c) => c.Car is null && c.Bike is null && c.Pitch is null && c.Race is null && c.Rally is null && c.Rise is null && c.Actor.Line is null && !c.Cuffed && c.Held is null;
    private void Swing(Client c, double dt)
    {
        c.SwingRest -= dt; if (c.Swings is { } yaw) { c.Swings = null; if (c.SwingRest <= 0 && Free(c)) { (c.SwingRest, c.Landing, c.SwingYaw) = (Fists.Rest, Fists.Windup, yaw); c.Emote = null; foreach (var o in clients) if (o != c && o.Known.Contains(c.Actor.Id)) o.Send(new { t = "punch", id = c.Actor.Id }); } }
        if (c.Landing <= 0 || (c.Landing -= dt) > 0) return; if (!Free(c)) return; var a = c.Actor; var free = Around(c.Actor.Space, c.Room);
        if (police.Hit(c, a, c.SwingYaw, free, Of(c.CharacterId))) { Of(c.CharacterId).Quiet = 0; return; }
        var hit = town.All.Where(r => r.Actor.Space == a.Space && Fists.Hits(a.X, a.Z, c.SwingYaw, r.Actor.X, r.Actor.Z) && Fists.Clear(a.X, a.Z, r.Actor.X, r.Actor.Z, free)).MinBy(r => Math.Pow(r.Actor.X - a.X, 2) + Math.Pow(r.Actor.Z - a.Z, 2)); if (hit is not null) Strike(c, hit, free);
    }
    /// <summary>Whether a thin line passes at a place: walls and cars stop a fist.</summary>
    private Func<double, double, bool> Around(int space, Interior? room) => space > 0 && room is not null ? (x, z) => room.Resolve(x, z, 0.04) == (x, z) : (x, z) => map.Resolve(x, z, 0.04) == (x, z) && traffic.PushOut(x, z, 0.04) == (x, z);
    private Func<double, double, bool> Room(Client foe, int space) => space > 0 ? foe.Room is { } r && foe.Actor.Space == space ? (x, z) => r.Resolve(x, z) == (x, z) : (_, _) => false : (x, z) => map.Resolve(x, z, 0.3) == (x, z) && traffic.PushOut(x, z, 0.35) == (x, z);

    private void Strike(Client c, Resident r, Func<double, double, bool> free)
    {
        var key = (r.Number, c.CharacterId); var g = grudges.TryGetValue(key, out var known) ? known : grudges[key] = new(); var nature = Temper.Of(r.Number); var a = r.Actor; var spree = Of(c.CharacterId);
        g.Value = Temper.Struck(g.Value, g.Blows, r.Upset is not null); g.Blows++; g.Last = clock; spree.Blows++; spree.Quiet = 0; spree.Victims.Add(r.Number); r.Attention = r.Speaking = 0;
        var u = r.Upset is { } on && on.Foe == c ? on : r.Upset = new(c); if (u.Trail.Count == 0) u.Trail.Add((a.X, a.Z)); u.Blows++;
        double dx = a.X - c.Actor.X, dz = a.Z - c.Actor.Z, far = Math.Max(0.05, Math.Sqrt(dx * dx + dz * dz)), nx = a.X + dx / far * Fists.Push, nz = a.Z + dz / far * Fists.Push; if (Room(c, a.Space)(nx, nz)) { (a.X, a.Z) = (nx, nz); u.Trail.Add((nx, nz)); }
        // Somebody who never gets a hand free cannot call; the street has seen enough by then and does it for them.
        if (spree.Blows >= ManyBlows && !spree.Reported) { spree.Reported = true; police.Report(c, spree, a.X, a.Z); }
        // Who has had several blows, or a hard one, loses their feet.
        u.Fell = u.Blows >= 3 && u.Blows % 2 == 1 || nature == Nature.Timid && g.Blows == 2; a.Yaw = Math.Atan2(-dx, -dz); (u.Mode, u.Left) = (u.Fell ? "fall" : "hit", u.Fell ? 2.4 : 0.55); a.Motion = u.Mode;
        Show(a, new { t = "hit", id = a.Id, by = c.Actor.Id, x = Math.Round(a.X, 2), z = Math.Round(a.Z, 2), fell = u.Fell, feels = Temper.Feels(g.Value, nature).ToString().ToLowerInvariant() }); if (u.Spoke <= 0) { u.Spoke = 1.6; Say(a, Any(Ouch)); }
        foreach (var w in town.All)
        {
            if (w == r || w.Upset is not null || w.Actor.Space != a.Space || w.Attention > 0 || Math.Pow(w.Actor.X - a.X, 2) + Math.Pow(w.Actor.Z - a.Z, 2) > WitnessNear * WitnessNear || !Fists.Clear(w.Actor.X, w.Actor.Z, a.X, a.Z, free)) continue;
            // Those who see it stop; one who takes duty seriously calls when it goes on.
            var of = Temper.Of(w.Number); var calls = of == Nature.Dutiful && spree.Blows >= 2 && !spree.Reported && !town.All.Any(o => o.Upset?.Mode == "call"); w.Upset = new(c) { Mode = calls ? "call" : of == Nature.Timid ? "flee" : "watch", Left = calls ? CallFor : of == Nature.Timid ? 3 : 3.5 }; w.Upset.Trail.Add((w.Actor.X, w.Actor.Z)); if (calls) { Say(w.Actor, Any(Calling)); Dial(w.Actor); } else if (Random.Shared.Next(3) == 0) Say(w.Actor, Any(Seen));
        }
    }
    private void Dial(Actor a) => Show(a, new { t = "dial", id = a.Id });

    /// <summary>One step of somebody who was hit. False when it is over and their own life goes on.</summary>
    private bool Suffer(Resident r, double dt)
    {
        var u = r.Upset!; var a = r.Actor; var foe = u.Foe; var g = grudges.GetValueOrDefault((r.Number, foe.CharacterId)); var nature = Temper.Of(r.Number); u.Left -= dt; u.Spoke -= dt; u.Rest -= dt; var there = !foe.Gone && foe.Actor.Space == a.Space && Math.Pow(foe.Actor.X - a.X, 2) + Math.Pow(foe.Actor.Z - a.Z, 2) < 900;
        double dx = foe.Actor.X - a.X, dz = foe.Actor.Z - a.Z, far = Math.Sqrt(dx * dx + dz * dz);
        switch (u.Mode)
        {
            case "hit" or "fall": if (u.Left <= 0) Decide(r, u, g, nature, there); return true;
            case "watch": if (there) a.Yaw = Math.Atan2(dx, dz); a.Motion = "refuse"; if (u.Left <= 0) Back(u); return true;
            case "scold": if (there) a.Yaw = Math.Atan2(dx, dz); a.Motion = "angry"; if (u.Left <= 0 || !there) Back(u); return true;
            case "call":
                a.Motion = "phone"; if (u.Left > 0) return true; if (g is not null) g.Called = true; var spree = Of(foe.CharacterId); if (!foe.Gone && spree.Blows > 0) { spree.Reported = true; police.Report(foe, spree, a.X, a.Z); } Back(u); return true;
            case "flee":
                if (u.Left <= 0) { if (g is { Called: false } && g.Value >= Temper.CallsAt(nature) && !Of(foe.CharacterId).Reported) Call(r, u); else Back(u); return true; }
                if (!Run(r, u, -dx, -dz, 4.1, dt)) { a.Motion = "scared"; if (there) a.Yaw = Math.Atan2(dx, dz); } else a.Motion = "sprint"; return true;
            case "fight":
                if (!there || u.Left <= 0 || Math.Pow(a.X - u.Trail[0].X, 2) + Math.Pow(a.Z - u.Trail[0].Z, 2) > FightRange * FightRange) { Back(u); return true; }
                a.Yaw = Math.Atan2(dx, dz); if (far > 0.95) { a.Motion = Run(r, u, dx, dz, 3.2, dt) ? "jog" : "angry"; return true; }
                a.Motion = "guard"; if (u.Rest <= 0) { u.Rest = 1.5; Show(a, new { t = "punch", id = a.Id }); Return(foe, a, dx / Math.Max(0.05, far), dz / Math.Max(0.05, far)); } return true;
            default:
                // Back the way they came, unless the one they fear still stands there.
                if (nature != Nature.Proud && there && far < 4 && u.Left > -12 && g is { Value: > 40 }) { a.Motion = "scared"; a.Yaw = Math.Atan2(dx, dz); return true; }
                if (u.Trail.Count == 0) { town.Resume(r); return false; } var (tx, tz) = u.Trail[^1]; double bx = tx - a.X, bz = tz - a.Z, way = Math.Sqrt(bx * bx + bz * bz), go = 1.5 * dt; if (way <= go) { (a.X, a.Z) = (tx, tz); u.Trail.RemoveAt(u.Trail.Count - 1); } else { (a.X, a.Z) = (a.X + bx / way * go, a.Z + bz / way * go); a.Yaw = Math.Atan2(bx, bz); } a.Motion = "walk"; return true;
        }
    }
    private static void Back(Upset u) => (u.Mode, u.Left) = ("back", 0);
    private void Call(Resident r, Upset u) { (u.Mode, u.Left) = ("call", CallFor); Say(r.Actor, Any(Calling)); Dial(r.Actor); }
    private void Decide(Resident r, Upset u, Grudge? g, Nature nature, bool there)
    {
        if (g is null || !there) { Back(u); return; }
        switch (Temper.Next(g.Value, nature, g.Called || Of(u.Foe.CharacterId).Reported))
        {
            case Answer.Call: Call(r, u); break;
            // Nobody runs through a shop: indoors they keep out of the way and call from there.
            case Answer.Flee when r.Actor.Space == 0: (u.Mode, u.Left) = ("flee", FleeFor); Say(r.Actor, Any(Scared)); break;
            case Answer.Flee: if (g.Called || Of(u.Foe.CharacterId).Reported) { (u.Mode, u.Left) = ("watch", 5); r.Actor.Motion = "scared"; } else Call(r, u); break;
            case Answer.Fight: (u.Mode, u.Left, u.Rest) = ("fight", 7, 0.5); Say(r.Actor, Any(Fighting)); break;
            case Answer.Scold: (u.Mode, u.Left) = ("scold", ScoldFor); Say(r.Actor, Any(Angry)); break;
            default: Back(u); break;
        }
    }
    /// <summary>A few steps in a direction, turning aside where something stands. False when every way is closed.</summary>
    private bool Run(Resident r, Upset u, double dx, double dz, double speed, double dt)
    {
        var a = r.Actor; var free = Room(u.Foe, a.Space); var yaw = Math.Atan2(dx, dz); foreach (var turn in new[] { 0, 0.5, -0.5, 1, -1, 1.5, -1.5 })
        {
            double x = a.X + Math.Sin(yaw + turn) * speed * dt, z = a.Z + Math.Cos(yaw + turn) * speed * dt; if (!free(x, z) || !free(a.X + Math.Sin(yaw + turn) * 0.5, a.Z + Math.Cos(yaw + turn) * 0.5)) continue;
            (a.X, a.Z, a.Yaw) = (x, z, yaw + turn); var (lx, lz) = u.Trail[^1]; if (Math.Pow(lx - x, 2) + Math.Pow(lz - z, 2) > 0.5) u.Trail.Add((x, z)); return true;
        }
        return false;
    }
    /// <summary>A resident strikes back: the player is pushed and feels it, but is never beaten down.</summary>
    private void Return(Client c, Actor by, double dx, double dz)
    {
        if (c.Car is not null || c.Cuffed) return; var a = c.Actor; double x = a.X + dx * Fists.Push * 0.7, z = a.Z + dz * Fists.Push * 0.7; if (Room(c, a.Space)(x, z)) (a.X, a.Z) = (x, z);
        if (c.Health > LeastHealth) { c.Health = Math.Max(LeastHealth, c.Health - BlowHealth); Activities.TellNeeds(c); } Show(a, new { t = "hit", id = a.Id, by = by.Id, x = Math.Round(a.X, 2), z = Math.Round(a.Z, 2), fell = false, feels = "angry" });
    }
}
