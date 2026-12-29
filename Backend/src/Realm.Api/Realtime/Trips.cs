using System.Globalization;
using Dapper;
using Npgsql;
using Realm.Api.Community;
using Realm.Api.Residents;
using Realm.Api.Vehicles;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.Realtime;

/// <summary>Something to bring from one door to another: a passenger, or a parcel for a neighbour. Changed by the simulation loop only.</summary>
public sealed class Trip(string kind, int lot, double x, double z, string label, int metres, long fare, double seconds)
{
    public Guid Id { get; } = Guid.NewGuid(); public string Kind { get; } = kind; public int Lot { get; } = lot; public double X { get; } = x; public double Z { get; } = z; public string Label { get; } = label; public int Metres { get; } = metres; public long Fare { get; } = fare;
    /// <summary>What is left of the time after which there is no tip.</summary>
    public double Left = seconds;
    /// <summary>Who rides along, and whether they got in; or the resident who gave the parcel.</summary>
    public Actor? Guest; public bool Aboard; public Guid? From; public double Apart;
}

/// <summary>Driving people about in one's own car or on one's own motorbike, and errands for residents. Where everybody is, how far it was and what it earns is decided here.</summary>
public sealed class Trips(WorldMap map, Garage garage, BicycleFleet bikes, NpgsqlDataSource source, ILogger<Trips> logger)
{
    public const int RidesADay = 25, ParcelsADay = 8; public const double Reach = 11, Still = 0.8; private const double Patience = 240;
    private sealed class Duty { public double Next = 1; }
    private readonly Dictionary<Client, Duty> duty = []; private readonly List<(Actor Who, double Left)> goodbyes = [];
    public IEnumerable<Actor> People => duty.Keys.Select(c => c.Trip?.Guest).OfType<Actor>().Concat(goodbyes.Select(g => g.Who));
    public static long Fare(int metres) => Math.Min(4_000, 500 + metres / 50 * 100L);
    private static string Rc(long cents) => (cents / 100m).ToString("0.##", CultureInfo.InvariantCulture).Replace('.', ',') + " RC";
    private static void Notice(Client c, string text) => c.Send(new { t = "notice", text });
    private (double X, double Z)? Wheels(Client c) => c.Car is { } car && car.Driver == c ? (car.Body.X, car.Body.Z) : c.Bike is { Model.Moto: true } b && bikes.Entry(b)?.Rider == c ? (b.X, b.Z) : null;
    private static double Speed(Client c) => Math.Abs(c.Car?.Body.Speed ?? c.Bike?.Speed ?? 0);

    /// <summary>Begins or ends taking passengers.</summary>
    public void Toggle(Client c)
    {
        if (duty.Remove(c)) { if (c.Trip is { Kind: "ride" }) Drop(c, "Đã thôi chở khách."); else Notice(c, "Đã thôi chở khách."); Tell(c); return; }
        if (Wheels(c) is null) { Notice(c, "Lên ô tô hoặc xe máy của bạn rồi mới nhận khách được."); return; } if (c.Trip is not null) { Notice(c, "Giao xong món đồ đang cầm đã nhé."); return; }
        duty[c] = new(); Notice(c, "Đang tìm khách gần bạn."); Tell(c);
    }
    /// <summary>Gives up what is under way.</summary>
    public void Drop(Client c, string? text = null)
    {
        if (c.Trip is not { } t) return; Unseat(c, t, false); c.Trip = null; Tell(c); Notice(c, text ?? (t.Kind == "ride" ? "Đã hủy chuyến." : "Bạn đã trả lại món đồ.")); if (duty.TryGetValue(c, out var d)) d.Next = 6;
    }
    /// <summary>Where a neighbour's parcel could go: another house within a walk.</summary>
    public int? Errand(double x, double z) { var near = Doors(x, z, 90, 330); return near.Length == 0 ? null : near[Random.Shared.Next(near.Length)]; }
    public string Name(int lot) { var l = map.Lots[lot]; return l.Name ?? $"số {l.Number} {l.Street}"; }
    /// <summary>Hands a parcel to the player. Runs on the loop.</summary>
    public void Carry(Client c, Guid from, int lot) { if (c.Trip is not null) return; var (x, z) = Front(lot); var far = Far(c.Actor.X, c.Actor.Z, x, z); c.Trip = new("parcel", lot, x, z, Name(lot), far, Math.Min(1_600, 600 + far / 35 * 100L), 45 + far / 2.6) { From = from }; Tell(c); }

    public void Tick(double dt, IReadOnlyCollection<Client> clients, Func<string, string, string[]?, string?, Resident> cast)
    {
        for (var i = goodbyes.Count - 1; i >= 0; i--) if (goodbyes[i].Left - dt is var left && left <= 0) goodbyes.RemoveAt(i); else goodbyes[i] = goodbyes[i] with { Left = left };
        foreach (var gone in duty.Keys.Where(c => c.Gone).ToArray()) { if (gone.Trip is { } t) Unseat(gone, t, false); gone.Trip = null; duty.Remove(gone); }
        foreach (var c in clients) if (c.Trip is { Kind: "parcel" } p) { p.Left -= dt; if (c.Actor.Space == 0 && Speed(c) < Still && Away(c.Actor.X, c.Actor.Z, p.X, p.Z) < 3.5) Finish(c, p); }
        foreach (var (c, d) in duty.ToArray())
        {
            var at = Wheels(c); if (c.Trip is not { } t) { if (at is null) { if ((d.Next -= dt) < -90) { duty.Remove(c); Tell(c); } continue; } if ((d.Next -= dt) <= 0) { d.Next = 5; Call(c, at.Value, cast); } continue; }
            // Leaving the wheel for a moment is fine, walking away is not.
            if (at is null) { if ((t.Apart += dt) > 60) { duty.Remove(c); Drop(c, "Bạn bỏ xe đi lâu quá nên khách đã gọi xe khác."); } continue; } t.Apart = 0; t.Left -= dt;
            if (!t.Aboard)
            {
                if (t.Left < -Patience) { Drop(c, "Khách đợi lâu quá nên đã đi bộ."); continue; } if (Speed(c) > Still || Away(at.Value.X, at.Value.Z, t.Guest!.X, t.Guest.Z) > Reach) continue;
                if (c.Car is { Passenger: not null } || c.Bike is { } full && bikes.Entry(full)?.Pillion is not null) { Notice(c, "Ghế sau đang có người, chưa đón khách được."); t.Left -= 5; continue; }
                t.Aboard = true; t.Left = 40 + t.Metres / 6.5; if (c.Car is { } car) car.Guest = t.Guest; else bikes.Entry(c.Bike!)!.Guest = t.Guest; Tell(c); continue;
            }
            (t.Guest!.X, t.Guest.Z, t.Guest.Motion) = (at.Value.X, at.Value.Z, c.Car is null ? "bike" : "ride"); if (Speed(c) < Still && Away(at.Value.X, at.Value.Z, t.X, t.Z) < Reach + 3) { Unseat(c, t, true); d.Next = 3; Finish(c, t); }
        }
    }
    /// <summary>Somebody at a door not far away wants to go somewhere else.</summary>
    private void Call(Client c, (double X, double Z) at, Func<string, string, string[]?, string?, Resident> cast)
    {
        var from = Doors(at.X, at.Z, 45, 260); if (from.Length == 0) from = Nearest(at.X, at.Z); if (from.Length == 0) return; var lot = from[Random.Shared.Next(from.Length)]; var (x, z) = Kerb(lot); var to = Doors(x, z, 260, 950).Where(i => map.Lots[i].Street != map.Lots[lot].Street).ToArray(); if (to.Length == 0) return;
        var goal = to[Random.Shared.Next(to.Length)]; var (gx, gz) = Kerb(goal); var far = Far(x, z, gx, gz); var who = cast("", Random.Shared.Next(2) == 0 ? "female" : "male", null, "walker").Actor; (who.X, who.Z, who.Yaw, who.Space, who.Motion) = (x, z, map.Lots[lot].Building!.Facing > 0 ? 0 : Math.PI, 0, "wave");
        c.Trip = new("ride", goal, gx, gz, Name(goal), far, Fare(far), 30 + Far(at.X, at.Z, x, z) / 6.5) { Guest = who }; Tell(c);
    }
    private void Finish(Client c, Trip t)
    {
        c.Trip = null; Tell(c); var tip = t.Left > 0 ? t.Fare / 5 : 0; _ = Task.Run(async () =>
        {
            try { c.Send(await PayAsync(c, t, t.Fare + tip) ? new { t = "reward", amount = t.Fare + tip, from = t.Kind == "ride" ? $"Đã tới {t.Label}" : $"Đã giao tới {t.Label}", title = tip > 0 ? "đúng giờ, có thêm tiền thưởng" : "hơi trễ nên không có thưởng thêm" } : new { t = "notice", text = "Hôm nay bạn đã làm đủ số chuyến được trả tiền. Mai lại tiếp tục nhé." }); }
            catch (Exception e) { logger.LogError(e, "A trip could not be paid"); Notice(c, "Có lỗi khi trả tiền, chuyến này chưa được tính."); }
        });
    }
    private async Task<bool> PayAsync(Client c, Trip t, long amount)
    {
        await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync();
        if (await db.ExecuteAsync("INSERT INTO trips(id, character_id, kind, metres, fare) SELECT @Id, @CharacterId, @Kind, @Metres, @amount WHERE (SELECT count(*) FROM trips WHERE character_id = @CharacterId AND kind = @Kind AND done_at > now() - interval '1 day') < @most ON CONFLICT DO NOTHING", new { t.Id, c.CharacterId, t.Kind, t.Metres, amount, most = t.Kind == "ride" ? RidesADay : ParcelsADay }) == 0) return false;
        await Purse.MoveAsync(db, c.UserId, "trip", t.Id.ToString(), "reward", (t.Kind == "ride" ? "Chở khách tới " : "Giao giúp tới ") + t.Label, (await Purse.BankAsync(db), -amount), (await Purse.WalletAsync(db, c.CharacterId), amount));
        if (t.From is { } friend) await db.ExecuteAsync("UPDATE npc_acquaintances SET meetings = meetings + 1 WHERE character_id = @CharacterId AND npc_id = @friend", new { c.CharacterId, friend }); await tx.CommitAsync(); return true;
    }
    public async Task<int> TodayAsync(Guid me, string kind) { await using var db = await source.OpenConnectionAsync(); return await db.ExecuteScalarAsync<int>("SELECT count(*)::int FROM trips WHERE character_id = @me AND kind = @kind AND done_at > now() - interval '1 day'", new { me, kind }); }
    /// <summary>The passenger gets out: at the door they wanted, or wherever the ride ended.</summary>
    private void Unseat(Client c, Trip t, bool there)
    {
        if (t.Guest is not { } who) return; foreach (var car in garage.Cars) if (car.Guest == who) car.Guest = null; foreach (var b in bikes.Snapshot()) if (b.Guest == who) b.Guest = null;
        if (t.Aboard && !there) { var near = map.Resolve(c.Actor.X + 1.6, c.Actor.Z, 0.35); (who.X, who.Z) = near; } else if (there) (who.X, who.Z) = (t.X, t.Z); who.Motion = there ? "wave" : "idle"; goodbyes.Add((who, there ? 7 : 5));
    }
    public void Tell(Client c) => c.Send(new { t = "trip", duty = duty.ContainsKey(c), trip = c.Trip is not { } t ? null : new { kind = t.Kind, aboard = t.Aboard, who = t.Guest?.Name, label = t.Label, fare = t.Fare, seconds = Math.Max(0, Math.Round(t.Left)), x = Math.Round(t.Guest is { } g && !t.Aboard ? g.X : t.X, 1), z = Math.Round(t.Guest is { } h && !t.Aboard ? h.Z : t.Z, 1) } });
    private int[] Doors(double x, double z, double least, double most) => [.. Enumerable.Range(0, map.Lots.Count).Where(i => map.Lots[i] is { Building.Style: not "cottage", Site: null } && map.Stands(i) && Front(i) is var f && Far(x, z, f.X, f.Z) is var far && far > least && far < most)];
    /// <summary>In the fields and between the cottages people call from the edge of the next streets.</summary>
    private int[] Nearest(double x, double z) => [.. Doors(x, z, 45, 1_200).OrderBy(i => Front(i) is var f ? Far(x, z, f.X, f.Z) : 0).Take(6)];
    private (double X, double Z) Front(int lot) { var b = map.Lots[lot].Building!; return map.Resolve((b.Footprint.X0 + b.Footprint.X1) / 2, b.Facing > 0 ? b.Footprint.Z1 + 2 : b.Footprint.Z0 - 2, 0.3); }
    /// <summary>The edge of the plot at the pavement, where somebody in a car can be seen and reached.</summary>
    private (double X, double Z) Kerb(int lot) { var l = map.Lots[lot]; var b = l.Building!; return map.Resolve((b.Footprint.X0 + b.Footprint.X1) / 2, b.Facing > 0 ? Math.Max(b.Footprint.Z1 + 2, l.Bounds.Z1 + 0.8) : Math.Min(b.Footprint.Z0 - 2, l.Bounds.Z0 - 0.8), 0.3); }
    private static double Away(double x, double z, double u, double v) => Math.Sqrt((x - u) * (x - u) + (z - v) * (z - v));
    private static int Far(double x, double z, double u, double v) => (int)Math.Max(1, Math.Abs(x - u) + Math.Abs(z - v));
}
