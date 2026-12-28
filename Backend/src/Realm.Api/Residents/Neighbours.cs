using Realm.Api.Realtime;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.Residents;

/// <summary>All residents together, moved by the simulation loop: who is where, who has which chair, and who relieves whom.</summary>
public sealed class Neighbours(WorldMap map, Func<int, Interior> roomOf, Traffic traffic)
{
    /// <summary>Not in the street and not in a room that players can see: at home, or in a back office.</summary>
    public const int Away = -1;
    private const double Pause = 20, Overtime = 120;
    private readonly List<Resident> all = [];
    private Population population = new(map); private readonly System.Collections.Concurrent.ConcurrentDictionary<int, int?> records = new();   // buildings are finished while the residents are still moving in
    private readonly Dictionary<int, List<Perch>> perches = [];
    private readonly Dictionary<int, Park> parks = [];
    private readonly HashSet<(int Lot, int Spot)> taken = [];
    private readonly Dictionary<int, int> working = [];   // people at work or waiting for the counter, by place
    private readonly Crowd crowd = new();
    private readonly Func<double, double, (double X, double Z)> solid = (x, z) => map.Resolve(x, z, 0.22);
    private double asleep = double.MaxValue;   // seconds since the last tick with somebody watching

    /// <summary>Somebody has changed clothes: those who see them have to be told.</summary>
    public event Action<Actor>? Dressed;
    /// <summary>One step of somebody who is upset. False when it is over.</summary>
    internal Func<Resident, double, bool>? Disturbed { get; set; }
    /// <summary>Takes up again what they were doing before.</summary>
    internal void Resume(Resident r) { r.Upset = null; if (r.Stroll is null) Pose(r); }
    public IReadOnlyList<Resident> All => all;
    public Population Population => population;
    public Resident? Find(int actor) => all.Find(r => r.Actor.Id == actor);
    public IEnumerable<Actor> Outdoors => all.Where(r => r.Actor.Space == 0).Select(r => r.Actor);
    public void Add(int number, Guid id, Actor actor, int? home) { records[number] = home; var r = new Resident(number, id, actor, population.Plan(number, home)); actor.Space = Away; all.Add(r); }

    /// <summary>The lives people would lead in a city with these buildings. Takes a while, so it runs outside the loop.</summary>
    public (Population City, IReadOnlyDictionary<int, Life> Lives) Imagine(Lot[] lots) { var city = population.With(lots); return (city, records.ToArray().ToDictionary(p => p.Key, p => city.Plan(p.Key, p.Value))); }
    /// <summary>One plot has changed. Whoever lives, works or shops elsewhere from now on starts that life; whoever was there leaves at once.</summary>
    public void Adopt(Population city, IReadOnlyDictionary<int, Life> lives, int lot, double minute)
    {
        population = city; List<Resident> gone = [];
        foreach (var r in all)
        {
            var was = r.Lot == lot || r.Errand.Lot == lot; var life = lives.GetValueOrDefault(r.Number) ?? r.Life; var same = life.Home == r.Life.Home && life.Work == r.Life.Work && life.Day.SequenceEqual(r.Life.Day);
            if (was) { Vacate(r); gone.Add(r); } if (!same) r.Life = life;
        }
        perches.Remove(lot); parks.Remove(lot); foreach (var r in gone) Settle(r, minute);
    }
    /// <summary>Takes back the place somebody holds, while the old rooms are still known.</summary>
    private void Vacate(Resident r) { if (r.Lot >= 0) { Release(r); if (r.Spot >= 0) taken.Remove((r.Lot, r.Spot)); } else if (r.Spot >= 0) taken.Remove((r.Errand.Lot, r.Spot)); r.Lot = -1; r.Spot = -1; }

    /// <summary>Rain sends people home from parks and yards, and makes the others walk faster.</summary>
    public bool Rains { get; set; }
    /// <summary>The park with a concert, or -1. Those who live nearest and have the evening off go there.</summary>
    /// <param name="since">When they set off, in city minutes since the beginning of time.</param>
    public void Gather(int park, double since)
    {
        if (gathering == park) return; (gathering, gathered) = (park, since); listeners.Clear(); if (park < 0) return; var minute = CityClock.Minute(DateTimeOffset.UtcNow); var at = population.Door(park);
        double Away(Resident r) { var d = population.Door(r.Life.Home); return Math.Pow(d.X - at.X, 2) + Math.Pow(d.Z - at.Z, 2); }
        foreach (var r in all.Where(r => r.Life.At(minute).What is "home" or "park" or "yard").OrderBy(Away).Take(ParkOf(park).Spots.Count(s => s.Show))) listeners.Add(r.Number);
    }
    private double gathered; private int gathering = -1; private readonly HashSet<int> listeners = [];
    private Errand Wish(Resident r, double minute) { var e = r.Life.At(minute); if (gathering >= 0 && listeners.Contains(r.Number)) return e with { Lot = gathering, What = "show" }; return Rains && e.What is "park" or "yard" ? e with { Lot = r.Life.Home, What = "home" } : e; }
    private double Pace(Resident r) => r.Speed * (Rains ? 1.12 : 1);
    /// <summary>Nobody is in the city: time goes on, but nobody needs to be moved.</summary>
    public void Sleep(double dt) => asleep += dt;
    public void Tick(double dt, double minute, IEnumerable<Actor> players)
    {
        if (asleep > Pause) foreach (var r in all) Settle(r, minute); asleep = 0;
        crowd.Clear(); foreach (var a in players) if (a.Space == 0) crowd.Add(Seen(a)); foreach (var r in all) if (r.Actor.Space == 0) crowd.Add(Seen(r.Actor));
        foreach (var r in all) Live(r, dt, minute);
    }
    private static Passer Seen(Actor a) { var speed = a.Motion switch { "walk" => 1.4, "jog" => WorldServer.Speeds[2], "sprint" => WorldServer.Speeds[3], _ => 0 }; return new(a.Id, a.X, a.Z, Math.Sin(a.Yaw) * speed, Math.Cos(a.Yaw) * speed); }

    private void Live(Resident r, double dt, double minute)
    {
        if (r.Upset is not null) { if (r.Actor.Space != Away && Disturbed?.Invoke(r, dt) == true) return; r.Upset = null; }
        if (r.Attention > 0) { r.Attention -= dt; r.Speaking -= dt; r.Actor.Motion = r.Speaking > 0 ? "talk" : r.Spot >= 0 && r.Stroll is null && Sits(r) ? "sit" : "idle"; if (r.Attention > 0) return; if (r.Stroll is null) Pose(r); }
        if (r.Stroll is { } walk)
        {
            walk.Advance(dt, minute, r.Actor.Space == 0 ? traffic : null, crowd, r.Actor.Space == 0 ? solid : null); (r.Actor.X, r.Actor.Z, r.Actor.Yaw, r.Actor.Motion) = (walk.X, walk.Z, walk.Yaw, walk.Walking ? "walk" : "idle");
            if (walk.Done) { r.Stroll = null; if (r.Leaving) StepOut(r); else if (r.Lot < 0) Arrive(r); else Pose(r); }
            return;
        }
        var wish = Wish(r, minute); r.Stay -= dt;
        if (wish != r.Errand && !(wish.Lot == r.Errand.Lot && wish.What == r.Errand.What) && !Waits(r, minute)) { Depart(r, wish); return; }
        r.Errand = wish.Lot == r.Errand.Lot && wish.What == r.Errand.What ? wish : r.Errand;
        if (r.Stay > 0) return;
        // A colleague has left the counter, or the player who watched has gone; and people in a park do not stay on one bench for hours.
        r.Stay = 2; if (r.Errand.What == "park") Move(r); else if (r.Errand.What == "patrol") WalkOn(r); else if (r.Errand.What == "show") { r.Stay = 6 + Random.Shared.NextDouble() * 14; Pose(r); } else if (r.Errand.What == "work" && r.Post is null && Free(r.Lot, "staff") is >= 0 and var counter) Take(r, counter); else if (r.Errand.What == "shop" && r.Actor.Space > 0) Fidget(r);
    }
    /// <summary>Nobody leaves a counter that is open day and night before somebody else is there.</summary>
    private bool Waits(Resident r, double minute)
    {
        if (r.Post is null || r.Errand.What != "work" || !population.Posts.Contains(r.Lot) || working.GetValueOrDefault(r.Lot) > 1) return false;
        var over = ((minute - r.Life.Hours.End) % 1440 + 1440) % 1440; return over < Overtime;
    }

    private void Depart(Resident r, Errand to)
    {
        var from = r.Lot; r.Errand = to; Release(r);
        if (to.What == "patrol") Dress(r, "patrol");
        // Inside a building the way leads to the door first.
        if (r.Actor.Space > 0) { var way = perches[from][r.Spot].Way.Reverse().ToList(); taken.Remove((from, r.Spot)); r.Spot = -1; r.Stroll = new(r.Actor.Id, way, r.Speed); r.Leaving = true; return; }
        if (r.Spot >= 0) taken.Remove((from, r.Spot)); var start = map.Lots[from].Kind == "park" && r.Spot >= 0 ? Back(r, from) : null; r.Spot = -1; Outside(r, from, start);
    }
    private List<Footstep> Back(Resident r, int lot) { var way = ParkOf(lot).Way(null, r.Spot); way.Reverse(); return way; }
    private void Release(Resident r) { if (r.Lot >= 0 && r.Working) working[r.Lot] = working.GetValueOrDefault(r.Lot) - 1; r.Working = false; r.Post = null; }
    private void StepOut(Resident r) { r.Leaving = false; if (r.Errand.What != "patrol") Dress(r, null); Outside(r, r.Lot, null); }
    private void Outside(Resident r, int from, List<Footstep>? first)
    {
        var start = population.Door(from, r.Yard ? 2.4 : 0.5); var paved = r.Beat >= 0 && OnPavement(r, from); r.Yard = false; r.Beat = -1; r.Lot = -1; r.Actor.Space = 0; if (from == r.Errand.Lot) { if (paved && r.Errand.What == "yard") { var d = Goal(r); r.Stroll = new(r.Actor.Id, [new(r.Actor.X, r.Actor.Z), new(d.X, d.Z)], Pace(r)); return; } Arrive(r); return; }
        var route = population.Ways.Route(start, Goal(r)); if (paved) route.RemoveAt(0); var way = Footways.KeepRight(route, r.Side); if (first is not null) way = [.. first, .. way]; r.Stroll = new(r.Actor.Id, way, Pace(r)); (r.Actor.X, r.Actor.Z) = (way[0].X, way[0].Z);
    }
    private Doorstep Goal(Resident r) => population.Door(r.Errand.Lot, r.Errand.What == "yard" ? 2.4 : 0.5);

    /// <summary>At the door of the place where the resident wanted to be.</summary>
    private void Arrive(Resident r, bool already = false)
    {
        var (lot, what) = (r.Errand.Lot, r.Errand.What); r.Lot = lot; r.Spot = -1; r.Stay = 2; var a = r.Actor;
        if (what != "patrol" && r.Lot == r.Life.Home) Dress(r, null);
        if (what == "work") { r.Working = true; working[lot] = working.GetValueOrDefault(lot) + 1; }
        if (what is "park" or "show") { a.Space = 0; Move(r, already); return; }
        if (what == "patrol") { OnBeat(r, already); return; }
        if (what == "yard") { r.Yard = true; var d = population.Door(lot, 2.4); (a.X, a.Z, a.Space) = (d.X, d.Z, 0); Pose(r); return; }
        var spot = what is "work" or "eat" or "shop" ? Free(lot, what == "work" ? "staff" : what) : -1; if (spot < 0 && what == "work") spot = Free(lot, "work");
        if (spot < 0) { a.Space = Away; a.Motion = "idle"; return; }
        Take(r, spot, already);
    }
    private void Take(Resident r, int spot, bool already = false)
    {
        var p = Perches(r.Lot)[spot]; if (r.Spot >= 0) taken.Remove((r.Lot, r.Spot)); taken.Add((r.Lot, spot)); var from = r.Actor.Space > 0 && r.Spot >= 0 ? Perches(r.Lot)[r.Spot].Way : null; r.Spot = spot; r.Actor.Space = r.Lot + 1; r.Post = p.Use == "staff" ? map.Lots[r.Lot] : null; if (r.Working) Dress(r, TalkRoles.AtCounter(map.Lots[r.Lot].Kind, map.Lots[r.Lot].Building?.Style));
        if (already) { Pose(r); return; }
        var way = from is null ? p.Way.ToList() : [.. from.Reverse(), .. p.Way]; r.Stroll = new(r.Actor.Id, way, r.Speed); (r.Actor.X, r.Actor.Z) = (way[0].X, way[0].Z);
    }
    /// <summary>Uniform on for a role, or own clothes again.</summary>
    private void Dress(Resident r, string? role)
    {
        var a = r.Actor; var uniform = role is null ? null : Uniforms.For(role, a.Look.Gender == "female", r.Number);
        if (uniform is not null) { if (r.Own is not null && a.Look.Items.SequenceEqual(uniform)) return; r.Own ??= a.Look.Items; a.Look = a.Look with { Items = uniform }; Dressed?.Invoke(a); }
        else if (r.Own is { } own) { r.Own = null; a.Look = a.Look with { Items = own }; Dressed?.Invoke(a); }
    }

    private const double BeatNear = 45, BeatFar = 190;
    /// <summary>An officer stands on the pavement in front of a door on the beat and looks around for a while.</summary>
    private void OnBeat(Resident r, bool already)
    {
        Dress(r, "patrol"); var a = r.Actor; var first = r.Beat < 0; r.Lot = already ? NextDoor(r, r.Errand.Lot) : first ? r.Errand.Lot : r.Beat; r.Beat = r.Lot; var door = population.Door(r.Lot); var at = population.Ways.Before(door);
        if (already) (a.X, a.Z) = at; else if (first) (a.X, a.Z) = (door.X, door.Z); (a.Space, a.Yaw, a.Motion) = (0, door.Side > 0 ? Math.PI : 0, "idle2"); r.Stay = first && !already ? 1 : 6 + Random.Shared.NextDouble() * 10;
    }
    private void WalkOn(Resident r)
    {
        var from = r.Lot; r.Beat = NextDoor(r, from); if (r.Beat == from) { r.Stay = 10; return; }
        var way = population.Ways.Route(population.Door(from), population.Door(r.Beat)); way.RemoveAt(way.Count - 1); if (OnPavement(r, from)) way.RemoveAt(0); r.Lot = -1; r.Stroll = new(r.Actor.Id, Footways.KeepRight(way, r.Side), Pace(r));
    }
    private bool OnPavement(Resident r, int lot) { var (x, z) = population.Ways.Before(population.Door(lot)); return Math.Abs(r.Actor.X - x) + Math.Abs(r.Actor.Z - z) < 1.2; }
    /// <summary>Some door in the ward where the officer lives, a short walk from here.</summary>
    private int NextDoor(Resident r, int from)
    {
        var ward = map.Lots[r.Life.Home].Ward; var here = population.Door(from); double Away(int i) { var d = population.Door(i); return Math.Sqrt(Math.Pow(d.X - here.X, 2) + Math.Pow(d.Z - here.Z, 2)); }
        var watched = all.Where(q => q != r && q.Beat >= 0).Select(q => q.Beat).ToHashSet();
        var near = Enumerable.Range(0, map.Lots.Count).Where(i => i != from && !watched.Contains(i) && map.Lots[i].Ward == ward && map.Lots[i].Building is not null && Away(i) is > BeatNear and < BeatFar).ToArray(); return near.Length == 0 ? from : near[Random.Shared.Next(near.Length)];
    }
    /// <summary>Goes to another free place in the park.</summary>
    private void Move(Resident r, bool already = false)
    {
        var park = ParkOf(r.Lot); r.Stay = 50 + Random.Shared.NextDouble() * 140; var was = r.Spot; var next = -1; var start = Random.Shared.Next(park.Spots.Count); var show = r.Errand.What == "show";
        // A free bench is popular; otherwise somebody standing alone at a meeting place is worth joining.
        if (!show && Random.Shared.NextDouble() < 0.5) for (var i = 0; i < park.Spots.Count && next < 0; i++) { var k = (start + i) % park.Spots.Count; if (park.Spots[k].Seat && !taken.Contains((r.Lot, k))) next = k; }
        if (!show) for (var i = 0; i < park.Spots.Count && next < 0; i++) { var k = (start + i) % park.Spots.Count; if (!taken.Contains((r.Lot, k)) && park.Spots[k].Mate is >= 0 and var mate && mate != was && taken.Contains((r.Lot, mate))) next = k; }
        for (var i = 0; i < park.Spots.Count && next < 0; i++) { var k = (start + i) % park.Spots.Count; if (park.Spots[k].Show == show && !taken.Contains((r.Lot, k))) next = k; }
        if (next < 0) { if (was < 0) { r.Actor.Space = Away; r.Stay = 20; } return; }
        if (was >= 0) taken.Remove((r.Lot, was)); taken.Add((r.Lot, next)); r.Spot = next; r.Actor.Space = 0; if (already) { Pose(r); return; }
        var way = park.Way(was >= 0 ? was : null, next); r.Stroll = new(r.Actor.Id, way, r.Speed); (r.Actor.X, r.Actor.Z) = (way[0].X, way[0].Z);
    }
    private bool Sits(Resident r) => r.Errand.What is "park" or "show" ? ParkOf(r.Lot).Spots[r.Spot].Seat : r.Actor.Space > 0 && Perches(r.Lot)[r.Spot].Motion == "sit";
    /// <summary>How somebody stands or sits at the place they have reached.</summary>
    private void Pose(Resident r)
    {
        var a = r.Actor; if (r.Lot < 0) return;
        if (r.Yard) { a.Yaw = map.Lots[r.Lot].Building!.Facing > 0 ? 0 : Math.PI; a.Motion = r.Number % 3 == 0 ? "phone" : "idle2"; return; }
        if (r.Spot < 0) return;
        if (r.Errand.What == "show") { var s = ParkOf(r.Lot).Spots[r.Spot]; (a.X, a.Z, a.Yaw) = (s.X, s.Z, s.Yaw); a.Motion = Random.Shared.Next(10) switch { < 3 => "clap", < 6 => "dance", < 8 => "idle", _ => "idle2" }; return; }
        if (r.Errand.What == "park")
        {
            var s = ParkOf(r.Lot).Spots[r.Spot]; (a.X, a.Z, a.Yaw) = (s.X, s.Z, s.Yaw); var company = s.Mate >= 0 && taken.Contains((r.Lot, s.Mate));
            a.Motion = s.Does is { } does ? does : s.Seat ? "sit" : company ? r.Spot < s.Mate ? "talk" : "idle" : r.Number % 2 == 0 ? "phone" : "idle2"; return;
        }
        var p = Perches(r.Lot)[r.Spot]; (a.X, a.Z, a.Yaw) = (p.X, p.Z, p.Yaw); a.Motion = p.Use == "staff" && r.Number % 2 == 0 ? "idle2" : p.Motion;
    }
    /// <summary>Shoppers go from shelf to shelf.</summary>
    private void Fidget(Resident r)
    {
        if (Free(r.Lot, "shop") is >= 0 and var other && Random.Shared.NextDouble() < 0.12) Take(r, other);
    }
    private int Free(int lot, string use) { var list = Perches(lot); var start = list.Count == 0 ? 0 : Random.Shared.Next(list.Count); for (var i = 0; i < list.Count; i++) { var k = (start + i) % list.Count; if (list[k].Use == use && !taken.Contains((lot, k))) return k; } return -1; }
    private List<Perch> Perches(int lot) => perches.TryGetValue(lot, out var list) ? list : perches[lot] = RoomWays.For(roomOf(lot));
    private Park ParkOf(int lot) => parks.TryGetValue(lot, out var p) ? p : parks[lot] = new(map.Lots[lot], population.Door(lot), map.Lakes, map.Park);

    /// <summary>Puts somebody where they would be by now: at the place, or on the way there.</summary>
    private void Settle(Resident r, double minute)
    {
        if (r.Lot >= 0) { Release(r); if (r.Spot >= 0) taken.Remove((r.Lot, r.Spot)); } else if (r.Spot >= 0) taken.Remove((r.Errand.Lot, r.Spot));
        r.Upset = null; (r.Stroll, r.Lot, r.Spot, r.Leaving, r.Yard, r.Attention, r.Post, r.Beat) = (null, -1, -1, false, false, 0, null, -1); Dress(r, null); var day = r.Life.Day; var now = r.Life.At(minute); r.Errand = now;
        var k = 0; while (day[k] != now) k++; var before = day[(k + day.Count - 1) % day.Count];
        // The concert went on while nobody watched; whoever had the time to walk there has arrived.
        if (gathering >= 0 && listeners.Contains(r.Number) && Festival.Total(DateTimeOffset.UtcNow) - gathered >= population.Minutes(now.Lot, gathering)) { r.Errand = Wish(r, minute); Arrive(r, true); return; }
        var gone = ((minute - now.From) % 1440 + 1440) % 1440 / CityClock.Rate * r.Speed;
        if (before.Lot != now.Lot)
        {
            var way = Footways.KeepRight(population.Ways.Route(population.Door(before.Lot), Goal(r)), r.Side);
            if (gone < Stroll.Length(way)) { r.Stroll = new(r.Actor.Id, way, r.Speed); r.Stroll.Skip(gone); r.Actor.Space = 0; (r.Actor.X, r.Actor.Z) = (r.Stroll.X, r.Stroll.Z); return; }
        }
        Arrive(r, true);
    }
}
