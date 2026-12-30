using System.Collections.Concurrent;
using Realm.Api.Common;
using Realm.Api.Business;
using Realm.Api.Events;
using Realm.Api.Goods;
using Realm.Api.Homes;
using Realm.Api.Jobs;
using Realm.Api.Social;
using Realm.Api.Tutorials;
using Realm.Api.Vehicles;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.Realtime;

/// <summary>Something that takes time while standing still. Moving cancels it.</summary>
public sealed record Activity(double Seconds, Action Finish);

/// <summary>Doors, workplaces, food and rest. Commands and results run on the simulation loop; only database work happens elsewhere.</summary>
public sealed class Activities(WorldMap map, HomeService homes, JobService jobs, GoodsService goods, TutorialService tutorial, Garage garage, BicycleFleet bicycles, Trips trips, Guests guests, Shops shops, Festivals festivals, Angling angling, Gardens gardens, Farms farms, Matches matches, Races races, Clinic clinic, Safety.Police police, Crashes crashes, Pets.Walks walks, ParkLife park, Realm.Api.Vehicles.Fuel fuel, Realm.Api.Travel.Buses buses, SuiteBook suites, ILogger<Activities> logger)
{
    private const double EatSeconds = 3, RestSeconds = 15;
    /// <summary>The space of a building is its lot's number plus one; each floor above adds this much.</summary>
    private const int Storey = 10_000;
    private readonly ConcurrentDictionary<int, Interior> rooms = new(); private readonly ConcurrentDictionary<int, HomeDesign> designs = new();
    private readonly ConcurrentDictionary<int, bool> darkened = new();
    /// <summary>Asks the simulation to send something to everyone in one room.</summary>
    public event Action<int, object>? RoomMessage;

    /// <summary>Somebody's house has other rooms now.</summary>
    public event Action<int>? Rebuilt;
    public static int LotOf(int space) => (space - 1) % Storey;

    public Interior Room(int space) => rooms.TryGetValue(space, out var room) ? room : rooms[space] = SuiteOf(space) is var suite and > 0 ? InteriorPlan.Suite(map.Lots[LotOf(space)], suite, suites.Of(LotOf(space), suite)) : InteriorPlan.For(shops.Furnished(LotOf(space)), designs.GetValueOrDefault(LotOf(space)), (space - 1) / Storey);
    /// <summary>The number of the flat a space belongs to, or 0. Doors on a floor count in steps of a hundred floors, so every flat has a space of its own.</summary>
    public static int SuiteOf(int space) { var f = (space - 1) / Storey; return f < 100 ? 0 : Suites.Code(f % 100, f / 100); }
    private static int SpaceOf(int lot, int code) { var (floor, door) = Suites.Split(code); return lot + 1 + (floor + 100 * door) * Storey; }
    public int SpaceOf(Lot lot) => map.IndexOf(lot.ParcelId) + 1;

    public void Tick(Client c, double dt)
    {
        while (c.Results.TryDequeue(out var result)) result();
        while (c.Commands.TryDequeue(out var command)) if (!c.Busy) Handle(c, command);
        while (c.Seeds.TryDequeue(out var seed)) if (!c.Busy && c.Activity is null && c.Car is null && c.Rise is null && c.Actor.Line is null) gardens.Sow(c, seed, Working(c));
        if (c.Activity is not { } a) return;
        if (a.Seconds > dt) { c.Activity = a with { Seconds = a.Seconds - dt }; return; }
        c.Activity = null; c.Emote = null; a.Finish();
    }

    public void Cancel(Client c)
    {
        if (c.Activity is null) return;
        c.Activity = null; c.Emote = null; c.Send(new { t = "act", seconds = 0 });
    }

    private void Handle(Client c, string command)
    {
        if (command.StartsWith("answer:")) { Answer(c, command[7..]); return; } if (command.StartsWith("take:")) { Take(c, command[5..]); return; }
        if (command.StartsWith("post:")) { var at = command[5..].Split(':'); crashes.Post(c, double.Parse(at[0], System.Globalization.CultureInfo.InvariantCulture), double.Parse(at[1], System.Globalization.CultureInfo.InvariantCulture)); return; } if (command.StartsWith("pet:")) { walks.Command(c, command[4..]); return; }
        if (command.StartsWith("floor:")) { Ride(c, int.Parse(command[6..])); return; }
        if (command.StartsWith("bench:")) { Rest(c, command[6..]); return; }
        switch (command)
        {
            case "use": Use(c); break;
            case "door": ToggleDoor(c); break;
            case "yield": police.Yield(c); break;
            case "lock": garage.ToggleLock(c); break;
            case "jump": c.Hops = true; break;
            case "horn": garage.SoundHorn(c); break;
            case "bell": bicycles.RingBell(c); break; case "fares": trips.Toggle(c); break; case "drop": trips.Drop(c); break;
            case "start" when c.Room?.Job is { } job && c.Shift is null:
                Run(c, async () => { var shift = await jobs.StartAsync(c.CharacterId, job); return () => { if (c.Gone) return; c.Shift = shift; NextTask(c, shift); tutorial.Note(c, "shift"); }; }); break;
            case "courier" when c.Room is { Style: "cafe" or "mall" or "post" } && c.Shift is null:
                Run(c, async () => { var shift = await jobs.StartAsync(c.CharacterId, Courier); return () => { if (c.Gone) return; c.Shift = shift; NextDrop(c, shift); tutorial.Note(c, "shift"); }; }); break;
            case "stop" when c.Shift is not null: Cancel(c); Settle(c); break;
        }
    }

    private void Use(Client c)
    {
        var a = c.Actor; if (c.Activity is not null || a.Line is not null || c.Pitch is not null || c.Race is not null || c.Rally is not null || c.Cuffed) return;
        if (c.Car is not null) { garage.Leave(c); return; }
        if (c.Bike is not null) { bicycles.Leave(c); return; }
        if (c.Room is not { } room) { if (Deliver(c) || garage.TryEnter(c) || bicycles.TryMount(c) || Tidy(c) || gardens.Use(c, Working(c)) || farms.Use(c) || races.Use(c) || park.Use(c, (s, seconds, motion, done) => Begin(c, new(-1, s.Action, c.Actor.X, c.Actor.Z, s.Yaw, s.Label), seconds, motion, done)) || fuel.Use(c, (s, seconds, motion, done) => Begin(c, new(-1, s.Action, c.Actor.X, c.Actor.Z, s.Yaw, s.Label), seconds, motion, done)) || buses.Use(c) || matches.Use(c, (s, seconds, motion, done) => Begin(c, new(-1, s.Action, c.Actor.X, c.Actor.Z, s.Yaw, s.Label), seconds, motion, done))) return; if (c.Threshold is { } frontDoor && Math.Abs(a.X - frontDoor.Way.X) < 2.2 && Math.Abs(frontDoor.Way.Out(a.Z)) < 2.8) { ToggleDoor(c); return; } if (map.Lots.Any(l => l.Building is { } b && InteriorPlan.AtFront(b, a.X, a.Z))) Enter(c); else if (map.TaxiStands.Any(s => Taxi.Distance(s.X, s.Z, a.X, a.Z) <= Taxi.AtStand)) c.Send(new { t = "open", panel = "taxi" }); else if (angling.ByWater(a)) c.Send(new { t = "open", panel = "fishing" }); return; }
        if (room.StationAt(a.X, a.Z) is { } s)
        {
            if (s.Action == "work" && c.Shift is { } shift && shift.Station == s.Id) { shift.Open ??= WorkTasks.For(shift.Job.Code, Random.Shared, streets); c.Send(new { t = "task", shift.Open.Text, shift.Open.Hint, shift.Open.Options, shift.Open.Ordered, picks = shift.Open.Answer.Length, place = s.Label }); return; }
            if (s.Action == "eat") { Begin(c, s, EatSeconds, "eat", () => Run(c, async () => { var energy = await jobs.EatAsync(c.UserId, c.CharacterId, Guid.NewGuid()); return () => { SetEnergy(c, energy); Feel(c, c.Needs.Plus(satiety: 50, hydration: 25, mood: 6)); c.Send(new { t = "money" }); tutorial.Note(c, "meal"); }; })); return; }
            if (s.Action == "menu") { c.Send(new { t = "open", panel = "shop" }); return; }
            if (s.Action == "dance") { Begin(c, s, Nightlife.DanceSeconds, "dance", () => Feel(c, c.Needs.Plus(mood: Nightlife.On(CityClock.Minute(DateTimeOffset.UtcNow)) ? Nightlife.Joy : Nightlife.Alone))); return; }
            if (s.Action == "wash") { Begin(c, s, 8, "idle", () => Feel(c, c.Needs.Plus(hygiene: 100, mood: 5))); return; }
            if (s.Action == "drink") { Begin(c, s, 2, "eat", () => Feel(c, c.Needs.Plus(hydration: 45))); return; }
            if (s.Action == "watch") { Begin(c, s, 12, "idle", () => Feel(c, c.Needs.Plus(mood: 20))); return; }
            if (s.Action == "read") { Begin(c, s, 10, "idle", () => Feel(c, c.Needs.Plus(mood: 13))); return; }
            if (s.Action == "cook") { Begin(c, s, 7, "fix", () => Run(c, async () => { var (skill, energy) = await goods.CookAsync(c.CharacterId); return () => { SetEnergy(c, energy); Feel(c, c.Needs.Plus(satiety: 55 + skill * 0.3, hydration: 10, mood: 8 + skill * 0.1)); c.Send(new { t = "bag" }); }; })); return; }
            if (clinic.Use(c, s, Begin, Run)) return;
            if (s.Action == "sit") { var seat = room.Seat(s); (a.X, a.Z, a.Yaw) = seat; c.Rise = (s.X, s.Z); c.Emote = "sit"; c.Inputs.Clear(); c.Send(new { t = "seat", x = seat.X, z = seat.Z, yaw = seat.Yaw, rise = new[] { s.X, s.Z } }); tutorial.Note(c, "sit"); return; }
            if (c.Held is not null && s.Action is "lift" or "up" or "down") { c.Send(new { t = "notice", text = "Bạn đang bị tạm giữ, chưa đi đâu được." }); return; }
            if (s.Action is "up" or "down") { Climb(c, s.Action == "up" ? 1 : -1); return; }
            if (s.Action is "police" or "pets" or "garage") { c.Send(new { t = "open", panel = s.Action }); return; }
            if (s.Action == "lift") { c.Send(new { t = "open", panel = "lift" }); return; }
            if (s.Action == "suites") { c.Send(new { t = "open", panel = "suites", tab = map.Lots[LotOf(a.Space)].ParcelId.ToString() }); return; }
            if (s.Action is "unit" or "door") { var code = s.Action == "unit" ? InteriorPlan.CodeOf(s) : room.Suite; var lot = LotOf(a.Space); if (s.Action == "unit" && suites.Admits(c.UserId, c.CharacterId, lot, code)) { InSuite(c, lot, code); return; } c.Send(new { t = "open", panel = "suite", tab = map.Lots[lot].ParcelId.ToString(), pitch = code }); return; }
            if (s.Action == "out") { OutOfSuite(c); return; }
            if (s.Action is "chips" or "roulette" or "blackjack" or "poker" or "dice" or "slot") { c.Send(new { t = "open", panel = "casino", tab = s.Action }); return; }
            if (s.Action == "billiard" && s.Label.StartsWith("Bàn bi-a #") && int.TryParse(s.Label.AsSpan(10).ToString().Split(' ')[0], out var tableId)) { c.Send(new { t = "open", panel = "billiards", pitch = tableId }); return; }
            if (s.Action == "wardrobe" && c.OwnsRoom) { c.Send(new { t = "open", panel = "wardrobe" }); return; }
            if (s.Action == "light") { SwitchLight(c); tutorial.Note(c, "light"); return; }
            if (s.Action == "rest")
            {
                if (!c.OwnsRoom) { c.Send(new { t = "notice", text = "Bạn chỉ ngủ được ở nhà mình hoặc phòng mình thuê." }); return; }
                Begin(c, s, RestSeconds, "lie", () => Run(c, async () => { var energy = await jobs.RestAsync(c.CharacterId); return () => { SetEnergy(c, energy); Feel(c, c.Needs.Plus(mood: 6)); tutorial.Note(c, "rest"); }; })); return;
            }
        }
        if (room.AtDoor(a.X, a.Z)) { if (c.Threshold is not null && room.Style == "cottage" && room.Floor == 0) ToggleDoor(c); else Leave(c); return; }
    }

    /// <summary>Sits down on a bench in the street. Benches are drawn by the browser, so only what matters is asked: that it is close, free, and nothing solid.</summary>
    private void Rest(Client c, string where)
    {
        var a = c.Actor; if (c.Activity is not null || c.Car is not null || c.Bike is not null || c.Room is not null || c.Rise is not null || a.Line is not null || c.Pitch is not null || c.Race is not null) return; var n = where.Split(':').Select(v => double.Parse(v, System.Globalization.CultureInfo.InvariantCulture)).ToArray(); var (x, z, yaw) = (n[0], n[1], n[2]);
        if (Taxi.Distance(x, z, a.X, a.Z) > 1.8 || map.Resolve(x, z, 0.05) != (x, z)) return;
        c.Rise = (a.X, a.Z); (a.X, a.Z, a.Yaw) = (x, z, yaw); c.Emote = "sit"; c.Inputs.Clear(); c.Send(new { t = "seat", x, z, yaw, rise = new[] { c.Rise.Value.X, c.Rise.Value.Z } });
    }
    /// <summary>Collects litter while the park is being cleaned.</summary>
    private bool Tidy(Client c) => festivals.Pick(c, (seconds, done) => Begin(c, new(-1, "tidy", c.Actor.X, c.Actor.Z, c.Actor.Yaw, "Nhặt rác"), seconds, "fix", done), m => Everybody?.Invoke(m));
    /// <summary>Asks the simulation to tell the whole city.</summary>
    public event Action<object>? Everybody;

    /// <summary>Work in a garden takes time like everything else, turned towards the bed.</summary>
    private static Gardens.Begin Working(Client c) => (seconds, motion, label, yaw, done) => Begin(c, new(-1, "garden", c.Actor.X, c.Actor.Z, yaw, label), seconds, motion, done);
    private void SwitchLight(Client c)
    {
        var space = c.Actor.Space; var on = darkened.TryGetValue(space, out var dark) && dark; darkened[space] = !on; RoomMessage?.Invoke(space, new { t = "light", on });
        if (c.OwnsRoom && SuiteOf(space) == 0) Run(c, async () => { await homes.SetLightsAsync(map.Lots[LotOf(space)].ParcelId, on); return () => { }; });
    }

    private static void Begin(Client c, Station s, double seconds, string motion, Action finish)
    {
        c.Actor.Yaw = s.Yaw; c.Emote = motion; c.Activity = new(seconds, finish);
        c.Send(new { t = "act", seconds, label = s.Label, motion, yaw = s.Yaw });
    }

    private void Enter(Client c)
    {
        var a = c.Actor; var lot = map.Lots.FirstOrDefault(l => l.Building is { } b && InteriorPlan.AtFront(b, a.X, a.Z) && map.Stands(map.IndexOf(l.ParcelId))); if (lot is null) return;
        var space = SpaceOf(lot); if (lot.Building!.Style == "cottage") { EnterHome(c, lot, space); return; }
        var room = Room(space);
        if (!room.IsPrivate) { Move(c, room, space, false); return; }
        Run(c, async () =>
        {
            var (mine, closed) = await jobs.HomeAsync(c.CharacterId, lot.ParcelId);
            return () => { if (!mine && !guests.Welcome(c.CharacterId, lot.ParcelId)) c.Send(new { t = "notice", text = closed ? "Đây là nhà riêng của người khác. Chủ nhà phải mời bạn trước." : "Nhà này đã có cư dân ở. Cửa đang khóa." }); else if (InteriorPlan.AtFront(lot.Building!, a.X, a.Z)) Move(c, room, space, mine); };
        });
    }
    /// <summary>Through a numbered door. The street door stays where it was.</summary>
    private void InSuite(Client c, int lot, int code)
    {
        var a = c.Actor; a.Space = SpaceOf(lot, code); var room = c.Room = Room(a.Space); (a.X, a.Z) = room.Inside; a.Yaw = room.Front > 0 ? 0 : Math.PI; c.Rise = null; c.OwnsRoom = suites.Lives(c.UserId, lot, code); darkened.TryAdd(a.Space, !suites.Of(lot, code).Lights); c.Inputs.Clear(); Show(c, room, false);
    }
    /// <summary>Back into the corridor, in front of the door.</summary>
    public void OutOfSuite(Client c)
    {
        if (c.Room is not { Suite: > 0 } from) return; Cancel(c); var a = c.Actor; var lot = LotOf(a.Space); a.Space = lot + 1 + from.Floor * Storey; var room = c.Room = Room(a.Space); (a.X, a.Z) = InteriorPlan.DoorOf(room, from.Suite) is { } s ? (s.X, s.Z) : room.Inside; a.Yaw = InteriorPlan.DoorOf(room, from.Suite) is { } t ? t.Yaw + Math.PI : a.Yaw; c.Rise = null; c.OwnsRoom = false; c.Emote = null; c.Inputs.Clear(); Show(c, room, false);
    }
    /// <summary>Other furniture, or somebody else may be there now. Call on the simulation loop for everybody inside.</summary>
    public void Refit(int lot, int code) => rooms.TryRemove(SpaceOf(lot, code), out _);
    public void Recheck(Client c) { if (c.Room is not { Suite: > 0 and var code }) return; var lot = LotOf(c.Actor.Space); c.OwnsRoom = suites.Lives(c.UserId, lot, code); if (!suites.Admits(c.UserId, c.CharacterId, lot, code)) { OutOfSuite(c); c.Send(new { t = "notice", text = "Bạn không còn quyền ở trong phòng này." }); } else Reenter(c); }
    private void EnterHome(Client c, Lot lot, int space)
    {
        if (!lot.Starter) { c.Send(new { t = "notice", text = "Nhà này đã có cư dân ở. Cửa đang khóa." }); return; }
        Run(c, async () =>
        {
            var (mine, _) = await jobs.HomeAsync(c.CharacterId, lot.ParcelId); if (!mine && !guests.Welcome(c.CharacterId, lot.ParcelId)) return () => c.Send(new { t = "notice", text = "Đây là nhà riêng của người khác. Chủ nhà phải mời bạn trước." });
            var known = designs.ContainsKey(space - 1); var design = known ? null : await homes.DesignAsync(lot.ParcelId); var lights = await homes.LightsAsync(lot.ParcelId);
            return () => { if (design is not null) designs.TryAdd(space - 1, design); darkened[space] = !lights; if (InteriorPlan.AtFront(lot.Building!, c.Actor.X, c.Actor.Z)) Move(c, Room(space), space, mine); };
        });
    }
    /// <summary>Up or down the stairs of a home.</summary>
    private void Climb(Client c, int by)
    {
        var a = c.Actor; var space = a.Space + by * Storey; var room = Room(space); (a.X, a.Z) = by > 0 ? room.World(HomePlan.Head.X, HomePlan.Head.Z) : room.World(HomePlan.Foot.X, HomePlan.Foot.Z); a.Space = space; a.Yaw = (by > 0 ? -Math.PI / 2 : Math.PI / 2) + (room.Front > 0 ? 0 : Math.PI);
        c.Room = room; c.Rise = null; c.StairFrom = 0; c.Inputs.Clear(); Show(c, room, false);
    }
    /// <summary>Somebody walked far enough on the stairs to belong to the next floor. The same place on the same steps, so nothing jumps.</summary>
    public void Pass(Client c, int by)
    {
        var a = c.Actor; var room = Room(a.Space + by * Storey); c.StairFrom = 0;
        if (!room.Flights.Any(f => (f.By == -by || f.By == 0) && f.At(a.X, a.Z) is not null)) { Climb(c, by); return; }
        if (room.Flights.Any(f => f.By == 0)) { Climb(c, by); return; }
        a.Space += by * Storey; c.Room = room; Show(c, room, true);
    }
    /// <summary>Takes the lift to another floor.</summary>
    private void Ride(Client c, int floor)
    {
        if (c.Activity is not null || c.Room is not { } room || room.StationAt(c.Actor.X, c.Actor.Z) is not { Action: "lift" } s || floor == room.Floor || floor < 0 || floor >= room.Storeys.Count) return;
        Begin(c, s, 1.6, "idle", () => { var a = c.Actor; a.Space += (floor - room.Floor) * Storey; var next = c.Room = Room(a.Space); (a.X, a.Z) = next.Inside; a.Yaw = -Math.PI / 2 * next.Front; c.Rise = null; c.Inputs.Clear(); Show(c, next, false); });
    }
    private void Show(Client c, Interior room, bool again, bool walk = false)
    {
        var keptOpen = again && c.Threshold is { } prev && prev.Room.DoorX == room.DoorX && prev.Open;
        c.Threshold = room is { Style: "cottage", Floor: 0 } ? Threshold.Of(LotOf(c.Actor.Space), room, c.OwnsRoom, keptOpen) : null;
        c.Send(new { t = "room", walk, x = c.Actor.X, z = c.Actor.Z, yaw = c.Actor.Yaw, mine = c.OwnsRoom && room.Suite == 0, again, open = keptOpen, lights = !(darkened.TryGetValue(c.Actor.Space, out var dark) && dark), room = room.View() });
    }
    /// <summary>The owner changed the house. Call on the simulation loop.</summary>
    public void Rebuild(int lot, HomeDesign design) { designs[lot] = design; for (var f = 0; f < HomePlan.Levels; f++) rooms.TryRemove(lot + 1 + f * Storey, out _); Rebuilt?.Invoke(lot); }
    /// <summary>The building is gone or another one stands there: its rooms are planned anew when somebody enters.</summary>
    public void Forget(int lot) { designs.TryRemove(lot, out _); foreach (var space in rooms.Keys.Where(s => LotOf(s) == lot)) { rooms.TryRemove(space, out _); darkened.TryRemove(space, out _); } }
    /// <summary>Someone inside sees the new rooms, and steps out of whatever stands where they stood.</summary>
    public void Reenter(Client c)
    {
        Cancel(c); var a = c.Actor; var room = c.Room = Room(a.Space); if (c.Rise is { } rise) { (a.X, a.Z) = rise; c.Rise = null; c.Emote = null; }
        for (var k = 0; k < 6; k++) (a.X, a.Z) = room.Resolve(a.X, a.Z); var (x, z) = room.Resolve(a.X, a.Z); if (Math.Abs(x - a.X) + Math.Abs(z - a.Z) > 0.01) (a.X, a.Z) = room.Inside; c.Inputs.Clear(); Show(c, room, true);
    }
    private void Move(Client c, Interior room, int space, bool mine)
    {
        var a = c.Actor; (c.DoorX, c.DoorZ) = (a.X, a.Z); (a.X, a.Z) = room.Inside; a.Space = space; a.Yaw = room.Front > 0 ? Math.PI : 0;
        c.Room = room; c.Rise = null; c.StairFrom = 0; c.OwnsRoom = mine; c.Inputs.Clear(); Show(c, room, false); Clinic.Tell(c); tutorial.Note(c, "enter");
    }
    /// <summary>Loads the front door and interior behind a nearby house, keeping the leaf shut until the player explicitly opens it.</summary>
    public void Approach(Client c, double dt)
    {
        if (c.Refused.Left > 0) c.Refused.Left -= dt; if (c.Room is not null || c.Knocking || c.Busy || (c.DoorRest -= dt) > 0) return; c.DoorRest = 0.25; var a = c.Actor;
        var walks = a.Space == 0 && c.Car is null && c.Bike is null && c.Pitch is null && c.Race is null;
        if (c.Threshold is { } open)
        {
            if (walks && Math.Abs(a.X - open.Way.X) < NearDoor + 2 && open.Way.Out(a.Z) < NearDoor + 2 && map.Stands(open.Lot) && Room(open.Lot + 1) == open.Room) return;
            c.Threshold = null; c.Send(new { t = "door", lot = -1, open = false });
        }
        if (!walks) return;
        for (var i = 0; i < map.Lots.Count; i++)
        {
            var lot = map.Lots[i]; if (!lot.Starter || lot.Building is not { Style: "cottage" } b || Math.Abs((b.Footprint.X0 + b.Footprint.X1) / 2 - a.X) > NearDoor) continue; var way = b.Facing > 0 ? a.Z - b.Footprint.Z1 : b.Footprint.Z0 - a.Z;
            if (way is < 0 or > NearDoor || !map.Stands(i) || (c.Refused.Lot == i && c.Refused.Left > 0)) continue; Knock(c, i, lot); return;
        }
    }
    private const double NearDoor = 6;
    private void Knock(Client c, int i, Lot lot)
    {
        c.Knocking = true;
        Run(c, async () =>
        {
            try
            {
                var (mine, _) = await jobs.HomeAsync(c.CharacterId, lot.ParcelId); if (!mine && !guests.Welcome(c.CharacterId, lot.ParcelId)) return () => { c.Knocking = false; c.Refused = (i, 3); };
                var design = designs.ContainsKey(i) ? null : await homes.DesignAsync(lot.ParcelId); var lights = await homes.LightsAsync(lot.ParcelId);
                return () => { c.Knocking = false; if (c.Gone || c.Room is not null || !map.Stands(i)) return; if (design is not null) designs.TryAdd(i, design); darkened[i + 1] = !lights; var room = Room(i + 1); c.Threshold = Threshold.Of(i, room, mine, false); c.Send(new { t = "door", lot = i, lights, mine, open = false, room = room.View() }); };
            }
            catch { c.Knocking = false; throw; }
        });
    }
    /// <summary>Explicitly opens or shuts a cottage front door when the player stands close to it.</summary>
    private void ToggleDoor(Client c)
    {
        if (c.Threshold is not { } door) return;
        var a = c.Actor; var dist = door.Way.Out(a.Z);
        if (Math.Abs(a.X - door.Way.X) > 2.2 || dist is < -2.2 or > 2.8) return;
        if (!door.Open && !door.Mine && !guests.Welcome(c.CharacterId, map.Lots[door.Lot].ParcelId))
        {
            c.Send(new { t = "notice", text = "Đây là nhà riêng của người khác. Chủ nhà phải mời bạn trước." });
            return;
        }
        var next = !door.Open;
        c.Threshold = door with { Open = next };
        c.Send(new { t = "doorstate", open = next });
    }
    /// <summary>Somebody walked through an open front door: the same steps go on, only the place they count for changes.</summary>
    public void Cross(Client c)
    {
        var door = c.Threshold!; if (!door.Open) return; var a = c.Actor; var way = door.Way.Out(a.Z);
        if (c.Room is null && way < -Doorway.Wall && Math.Abs(a.X - door.Way.X) < 1)
        {
            if (!door.Mine && !guests.Welcome(c.CharacterId, map.Lots[door.Lot].ParcelId)) { (a.X, a.Z) = map.Resolve(door.Way.X, door.Way.Line + door.Way.Front); c.Threshold = null; c.Send(new { t = "door", lot = -1, open = false }); return; }
            (c.DoorX, c.DoorZ) = (door.Way.X, door.Way.Line + door.Way.Front * 0.9); a.Space = door.Lot + 1; c.Room = door.Room; c.Rise = null; c.OwnsRoom = door.Mine; Show(c, door.Room, true, true); Clinic.Tell(c); tutorial.Note(c, "enter");
        }
        else if (c.Room == door.Room && way > 0)
        {
            if (c.Shift?.Job.Code != Courier) Settle(c); a.Space = 0; c.Room = null; c.Rise = null; c.OwnsRoom = false;
            c.Send(new { t = "room", x = a.X, z = a.Z, yaw = a.Yaw, walk = true, room = (object?)null }); tutorial.Note(c, "leave");
        }
    }
    /// <summary>Into the waiting room of the station, whatever the door was before.</summary>
    public void Lodge(Client c, int lot)
    {
        var b = map.Lots[lot].Building!; var room = Room(lot + 1); (c.Actor.X, c.Actor.Z) = ((b.Footprint.X0 + b.Footprint.X1) / 2, b.Facing > 0 ? b.Footprint.Z1 + 1.2 : b.Footprint.Z0 - 1.2); Move(c, room, lot + 1, false); if (room.Stations.FirstOrDefault(s => s.Action == "police") is { } desk) { var (x, z) = room.Resolve(desk.X, desk.Z + room.Front * 2.2); (c.Actor.X, c.Actor.Z) = (x, z); Show(c, room, false); }
    }
    /// <summary>Back to the pavement in front of the door. led: by the police, so nobody asks.</summary>
    public void Leave(Client c, bool led = false)
    {
        if (c.Held is not null && !led) { c.Send(new { t = "notice", text = "Bạn đang bị tạm giữ. Nộp phạt ở quầy rồi mới được về." }); return; }
        if (c.Shift?.Job.Code != Courier) Settle(c); var a = c.Actor; (a.X, a.Z) = (c.DoorX, c.DoorZ); a.Space = 0; a.Yaw = c.Room!.Front > 0 ? 0 : Math.PI; c.Room = null; c.Threshold = null; c.Rise = null; c.StairFrom = 0; c.OwnsRoom = false; c.Inputs.Clear();
        c.Send(new { t = "room", x = a.X, z = a.Z, yaw = a.Yaw, room = (object?)null }); tutorial.Note(c, "leave");
    }

    public const string Courier = "courier";
    private readonly (string Street, string Ward)[] streets = [.. map.Lots.Select(l => (l.Street, map.Wards[l.Ward].Name)).Distinct()];
    /// <summary>The answer to the task that lies open. Right: the hands do it. Wrong: what was right stays, and the worker tries again.</summary>
    private void Answer(Client c, string picks)
    {
        if (c.Shift is not { Open: { } task } shift || c.Activity is not null || c.Room?.StationAt(c.Actor.X, c.Actor.Z) is not { } s || s.Id != shift.Station) return;
        var (done, right) = task.Judge(picks.Length == 0 ? [] : [.. picks.Split(',').Select(int.Parse)]); c.Send(new { t = "answer", done, right }); if (!done) { shift.Slipped = true; return; }
        Begin(c, s, shift.Job.TaskSeconds, "fix", () => { if (!shift.Slipped) shift.Good++; (shift.Open, shift.Slipped) = (null, false); FinishTask(c, shift); });
    }
    /// <summary>Eats, drinks or uses something from the bag, wherever one stands.</summary>
    private void Take(Client c, string code)
    {
        if (c.Activity is not null || c.Car is not null || c.Actor.Line is not null) { c.Send(new { t = "notice", text = c.Actor.Line is not null ? "Hãy thu cần câu rồi hãy ăn uống." : c.Car is null ? "Hãy làm xong việc đang làm đã." : "Hãy xuống xe rồi hãy ăn uống." }); return; }
        Run(c, async () =>
        {
            var known = (await goods.CatalogueAsync()).GetValueOrDefault(code) ?? throw AppException.NotFound("Good"); if (known.Raw) throw AppException.Conflict("raw", "Món này phải nấu ở bếp nhà bạn.");
            return () => Begin(c, new(-1, "take", c.Actor.X, c.Actor.Z, c.Actor.Yaw, known.Name), known.Kind == "food" ? 3 : 2, known.Kind == "care" ? "idle" : "eat", () => Run(c, async () =>
            {
                var (good, energy) = await goods.UseAsync(c.CharacterId, code); return () => { if (energy is { } e) SetEnergy(c, e); Feel(c, c.Needs.Plus(good.Satiety, good.Hydration, good.Hygiene, good.Mood)); c.Send(new { t = "bag" }); };
            }));
        });
    }
    private const double DropNear = 60, DropFar = 380, CourierPace = 2.3, DropSlack = 25;
    /// <summary>The next address: near enough to walk, and not one that was served before.</summary>
    private void NextDrop(Client c, Shift shift)
    {
        var (x, z) = c.Room is null ? (c.Actor.X, c.Actor.Z) : (c.DoorX, c.DoorZ); double Way(int i) { var f = map.Lots[i].Building!.Footprint; return Math.Abs((f.X0 + f.X1) / 2 - x) + Math.Abs((f.Z0 + f.Z1) / 2 - z); }
        var all = Enumerable.Range(0, map.Lots.Count).Where(i => map.Lots[i].Building is not null && map.Stands(i) && !shift.Visited.Contains(i)).ToArray(); var near = all.Where(i => Way(i) is > DropNear and < DropFar).ToArray(); if (near.Length == 0) near = [all.MinBy(Way)];
        shift.Target = near[Random.Shared.Next(near.Length)]; shift.Visited.Add(shift.Target); var seconds = Way(shift.Target) / CourierPace + DropSlack; shift.Due = DateTimeOffset.UtcNow.AddSeconds(seconds); var lot = map.Lots[shift.Target]; var b = lot.Building!;
        c.Send(new { t = "shift", title = shift.Job.Title, done = shift.Done, total = shift.Job.Tasks, station = -1, label = $"Giao tới {lot.Number} {lot.Street}", wage = shift.Wage, level = shift.Level, seconds = Math.Round(seconds), target = new { x = Math.Round((b.Footprint.X0 + b.Footprint.X1) / 2, 1), z = Math.Round(b.Facing > 0 ? b.Footprint.Z1 + 1.2 : b.Footprint.Z0 - 1.2, 1) } });
    }
    /// <summary>Hands the parcel over when the courier stands in front of the right door.</summary>
    private bool Deliver(Client c)
    {
        if (c.Shift is not { Target: >= 0 } shift || map.Lots[shift.Target].Building is not { } b || !InteriorPlan.AtFront(b, c.Actor.X, c.Actor.Z)) return false;
        Begin(c, new(-1, "deliver", c.Actor.X, c.Actor.Z, b.Facing > 0 ? Math.PI : 0, "Trao hàng"), shift.Job.TaskSeconds, "talk", () => { if (c.Shift != shift) return; if (DateTimeOffset.UtcNow <= shift.Due) shift.Good++; shift.Target = -1; shift.Done++; tutorial.Note(c, "task"); if (shift.Done < shift.Job.Tasks) NextDrop(c, shift); else Settle(c); });
        return true;
    }

    private static void NextTask(Client c, Shift shift)
    {
        // Never the same place twice in a row, so a shift means walking around.
        var choices = c.Room!.Stations.Where(s => s.Action == "work" && s.Id != shift.Station).ToArray(); var next = choices[Random.Shared.Next(choices.Length)]; shift.Station = next.Id;
        c.Send(new { t = "shift", title = shift.Job.Title, done = shift.Done, total = shift.Job.Tasks, station = next.Id, label = next.Label, wage = shift.Wage, level = shift.Level });
    }
    private void FinishTask(Client c, Shift shift)
    {
        if (c.Shift != shift) return;
        shift.Done++; tutorial.Note(c, "task"); if (shift.Done < shift.Job.Tasks) NextTask(c, shift); else Settle(c);
    }
    private void Settle(Client c)
    {
        if (c.Shift is not { } shift) return;
        c.Shift = null; var energy = c.Energy; var feeling = c.Needs.PayPercent + Health.PayPercent(c.Health);
        Run(c, async () => { var slip = await jobs.PayAsync(c.UserId, c.CharacterId, shift, energy, feeling); return () => { c.Send(new { t = "paid", gross = slip?.Gross ?? 0, tax = slip?.Tax ?? 0, level = slip?.Level ?? shift.Level, done = shift.Done, total = shift.Job.Tasks, good = shift.Good, extra = slip?.Extra ?? 0 }); if (slip is not null) { SetEnergy(c, slip.Energy); tutorial.Note(c, "paid"); } }; });
    }
    /// <summary>A closed browser does not lose finished work.</summary>
    public async Task SettleLeavingAsync(Client c)
    {
        c.Gone = true; if (Interlocked.Exchange(ref c.Shift, null) is not { } shift) return;
        try { await jobs.PayAsync(c.UserId, c.CharacterId, shift, c.Energy, c.Needs.PayPercent + Health.PayPercent(c.Health)); } catch (Exception e) { logger.LogError(e, "Shift {Shift} could not be paid", shift.Id); }
    }
    internal static void Feel(Client c, Needs next) { c.Needs = next; TellNeeds(c); }
    internal static void TellNeeds(Client c) => c.Send(new { t = "needs", v = c.Needs.Values.Select(v => Math.Round(v, 1)), h = Math.Round(c.Health) });
    internal static void SetEnergy(Client c, double energy) { c.Energy = energy; c.Send(new { t = "energy", value = Math.Round(energy, 1) }); }

    private void Run(Client c, Func<Task<Action>> work) => c.Run(logger, work);
}

/// <summary>A front door: which house, what lies behind it, whether the player lives there, and whether the leaf is open.</summary>
internal sealed record Threshold(int Lot, Interior Room, Doorway Way, bool Mine, bool Open = false)
{
    public static Threshold Of(int lot, Interior room, bool mine, bool open = false) => new(lot, room, new(room.DoorX, room.DoorZ + room.Front * Doorway.Wall, room.Front), mine, open);
    /// <summary>Only an open door lets someone cross between the street and the room.</summary>
    public (double X, double Z) Resolve(WorldMap map, double x, double z, double fromX, double fromZ) =>
        (Open ? Way.Through(x, z, fromX, fromZ) : null) ?? (x > Room.Bounds.X0 && x < Room.Bounds.X1 && z > Room.Bounds.Z0 && z < Room.Bounds.Z1 ? Room.Resolve(x, z) : map.Resolve(x, z, swims: true));
}
