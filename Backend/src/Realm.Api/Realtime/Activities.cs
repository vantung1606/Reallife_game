using System.Collections.Concurrent;
using Realm.Api.Common;
using Realm.Api.Homes;
using Realm.Api.Jobs;
using Realm.Api.Tutorials;
using Realm.Api.Vehicles;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.Realtime;

/// <summary>Something that takes time while standing still. Moving cancels it.</summary>
public sealed record Activity(double Seconds, Action Finish);

/// <summary>Doors, workplaces, food and rest. Commands and results run on the simulation loop; only database work happens elsewhere.</summary>
public sealed class Activities(WorldMap map, HomeService homes, JobService jobs, TutorialService tutorial, Garage garage, ILogger<Activities> logger)
{
    private const double EatSeconds = 3, RestSeconds = 15;
    private readonly Dictionary<Guid, (Lot Lot, int Space)> places = map.Lots.Select((l, i) => (l, i + 1)).Where(p => p.l.Building is not null).ToDictionary(p => p.l.ParcelId, p => p);
    private readonly Interior?[] rooms = new Interior?[map.Lots.Count + 1];
    private readonly ConcurrentDictionary<int, bool> darkened = new();
    /// <summary>Asks the simulation to send something to everyone in one room.</summary>
    public event Action<int, object>? RoomMessage;

    public Interior Room(int space) => rooms[space] ??= InteriorPlan.For(map.Lots[space - 1]);
    public int SpaceOf(Lot lot) => places[lot.ParcelId].Space;

    public void Tick(Client c, double dt)
    {
        while (c.Results.TryDequeue(out var result)) result();
        while (c.Commands.TryDequeue(out var command)) if (!c.Busy) Handle(c, command);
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
        switch (command)
        {
            case "use": Use(c); break;
            case "lock": garage.ToggleLock(c); break;
            case "horn": garage.SoundHorn(c); break;
            case "start" when c.Room?.Job is { } job && c.Shift is null:
                Run(c, async () => { var shift = await jobs.StartAsync(c.CharacterId, job); return () => { if (c.Gone) return; c.Shift = shift; NextTask(c, shift); tutorial.Note(c, "shift"); }; }); break;
            case "stop" when c.Shift is not null: Cancel(c); Settle(c); break;
        }
    }

    private void Use(Client c)
    {
        if (c.Activity is not null) return;
        var a = c.Actor;
        if (c.Car is not null) { garage.Leave(c); return; }
        if (c.Room is not { } room) { if (!garage.TryEnter(c)) Enter(c); return; }
        if (room.StationAt(a.X, a.Z) is { } s)
        {
            if (s.Action == "work" && c.Shift is { } shift && shift.Station == s.Id) { Begin(c, s, shift.Job.TaskSeconds, "fix", () => FinishTask(c, shift)); return; }
            if (s.Action == "eat") { Begin(c, s, EatSeconds, "eat", () => Run(c, async () => { var energy = await jobs.EatAsync(c.UserId, c.CharacterId, Guid.NewGuid()); return () => { SetEnergy(c, energy); c.Send(new { t = "money" }); tutorial.Note(c, "meal"); }; })); return; }
            if (s.Action == "sit") { var seat = room.Seat(s); (a.X, a.Z, a.Yaw) = seat; c.Rise = (s.X, s.Z); c.Emote = "sit"; c.Inputs.Clear(); c.Send(new { t = "seat", x = seat.X, z = seat.Z, yaw = seat.Yaw, rise = new[] { s.X, s.Z } }); tutorial.Note(c, "sit"); return; }
            if (s.Action == "wardrobe" && c.OwnsRoom) { c.Send(new { t = "open", panel = "wardrobe" }); return; }
            if (s.Action == "light") { SwitchLight(c); tutorial.Note(c, "light"); return; }
            if (s.Action == "rest")
            {
                if (!c.OwnsRoom) { c.Send(new { t = "notice", text = "Bạn chỉ ngủ được trong nhà của mình." }); return; }
                Begin(c, s, RestSeconds, "sit", () => Run(c, async () => { var energy = await jobs.RestAsync(c.CharacterId); return () => { SetEnergy(c, energy); tutorial.Note(c, "rest"); }; })); return;
            }
        }
        if (room.AtDoor(a.X, a.Z)) { Leave(c); return; }
    }

    private void SwitchLight(Client c)
    {
        var space = c.Actor.Space; var on = darkened.TryGetValue(space, out var dark) && dark; darkened[space] = !on; RoomMessage?.Invoke(space, new { t = "light", on });
        if (c.OwnsRoom) Run(c, async () => { await homes.SetLightsAsync(map.Lots[space - 1].ParcelId, on); return () => { }; });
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
            return () => { if (closed) c.Send(new { t = "notice", text = "Đây là nhà riêng của người khác." }); else if (InteriorPlan.AtFront(lot.Building!, a.X, a.Z)) Move(c, room, space, mine); };
        });
    }
    private void EnterHome(Client c, Lot lot, int space)
    {
        if (!lot.Starter) { c.Send(new { t = "notice", text = "Nhà này đã có cư dân ở. Cửa đang khóa." }); return; }
        Run(c, async () =>
        {
            var (mine, _) = await jobs.HomeAsync(c.CharacterId, lot.ParcelId); if (!mine) return () => c.Send(new { t = "notice", text = "Đây là nhà riêng của người khác." });
            var room = rooms[space] ?? InteriorPlan.For(lot, await homes.FurnitureAsync(lot.ParcelId)); var lights = await homes.LightsAsync(lot.ParcelId);
            return () => { rooms[space] = room; darkened[space] = !lights; if (InteriorPlan.AtFront(lot.Building!, c.Actor.X, c.Actor.Z)) Move(c, room, space, true); };
        });
    }
    private void Move(Client c, Interior room, int space, bool mine)
    {
        var a = c.Actor; (c.DoorX, c.DoorZ) = (a.X, a.Z); (a.X, a.Z) = room.Inside; a.Space = space; a.Yaw = room.Front > 0 ? Math.PI : 0;
        c.Room = room; c.Rise = null; c.OwnsRoom = mine; c.Inputs.Clear(); c.Send(new { t = "room", x = a.X, z = a.Z, yaw = a.Yaw, mine, lights = !(darkened.TryGetValue(space, out var dark) && dark), room = room.View() }); tutorial.Note(c, "enter");
    }
    private void Leave(Client c)
    {
        Settle(c); var a = c.Actor; (a.X, a.Z) = (c.DoorX, c.DoorZ); a.Space = 0; a.Yaw = c.Room!.Front > 0 ? 0 : Math.PI; c.Room = null; c.Rise = null; c.OwnsRoom = false; c.Inputs.Clear();
        c.Send(new { t = "room", x = a.X, z = a.Z, yaw = a.Yaw, room = (object?)null }); tutorial.Note(c, "leave");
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
        c.Shift = null; var energy = c.Energy;
        Run(c, async () => { var slip = await jobs.PayAsync(c.UserId, c.CharacterId, shift, energy); return () => { c.Send(new { t = "paid", gross = slip?.Gross ?? 0, tax = slip?.Tax ?? 0, level = slip?.Level ?? shift.Level, done = shift.Done, total = shift.Job.Tasks }); if (slip is not null) { SetEnergy(c, slip.Energy); tutorial.Note(c, "paid"); } }; });
    }
    /// <summary>A closed browser does not lose finished work.</summary>
    public async Task SettleLeavingAsync(Client c)
    {
        c.Gone = true; if (Interlocked.Exchange(ref c.Shift, null) is not { } shift) return;
        try { await jobs.PayAsync(c.UserId, c.CharacterId, shift, c.Energy); } catch (Exception e) { logger.LogError(e, "Shift {Shift} could not be paid", shift.Id); }
    }
    private static void SetEnergy(Client c, double energy) { c.Energy = energy; c.Send(new { t = "energy", value = Math.Round(energy, 1) }); }

    private void Run(Client c, Func<Task<Action>> work)
    {
        c.Busy = true;
        _ = Task.Run(async () =>
        {
            Action result;
            try { result = await work(); }
            catch (AppException e) { result = () => c.Send(new { t = "notice", text = e.Message }); }
            catch (Exception e) { logger.LogError(e, "Activity failed"); result = () => c.Send(new { t = "notice", text = "Có lỗi, hãy thử lại." }); }
            c.Results.Enqueue(() => { c.Busy = false; result(); });
        });
    }
}
