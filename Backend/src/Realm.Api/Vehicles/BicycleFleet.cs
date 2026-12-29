using Dapper;
using Npgsql;
using Realm.Api.Realtime;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.Vehicles;

/// <summary>Player-owned bicycles and motorbikes, one of each per character, backed by PostgreSQL (separate from owned cars).</summary>
public sealed class BicycleFleet(WorldMap map, Garage garage, NpgsqlDataSource source, ILogger<BicycleFleet> logger)
{
    public const double MountReach = 1.65;
    public const double StopToLeave = 1.1;

    public sealed class OwnedBike(Guid key, Guid owner, Lot? home, Bicycle state)
    {
        public Guid Key { get; } = key;
        public Guid Owner { get; } = owner;
        public Lot? Home { get; } = home;
        public Bicycle State { get; } = state;
        public Client? Rider;
        /// <summary>Who sits behind the rider of a motorbike: a player, or somebody of the city.</summary>
        public Client? Pillion;
        public Actor? Guest;
        public long LastBell;
        public bool Unsaved;
    }

    private readonly Dictionary<(Guid Owner, bool Moto), OwnedBike> bikes = [];
    private double sinceSave;

    public event Action<double, double, bool>? Bell;
    public IEnumerable<Bicycle> All => bikes.Values.Select(b => b.State);
    public IEnumerable<OwnedBike> Snapshot() => bikes.Values;
    public OwnedBike? Of(Guid owner, bool moto) => bikes.GetValueOrDefault((owner, moto));

    public OwnedBike? Entry(Bicycle state) => bikes.Values.FirstOrDefault(b => b.State == state);

    private sealed record Row
    {
        public Guid Id { get; init; }
        public int Number { get; init; }
        public Guid CharacterId { get; init; }
        public string ModelCode { get; init; } = "";
        public int Color { get; init; }
        public double X { get; init; }
        public double Z { get; init; }
        public double Yaw { get; init; }
        public Guid? HomeParcel { get; init; }
    }

    public async Task LoadAsync()
    {
        await using var db = await source.OpenConnectionAsync();
        var rows = await db.QueryAsync<Row>(
            "SELECT v.id, v.number, v.character_id, v.model_code, v.color::int, v.x, v.z, v.yaw, g.parcel_id AS home_parcel " +
            "FROM vehicles v JOIN characters c ON c.id = v.character_id " +
            "LEFT JOIN starter_grants g ON g.user_id = c.user_id " +
            "WHERE v.category IN ('bicycle', 'motorbike') AND v.sold_at IS NULL AND c.deleted_at IS NULL");
        foreach (var r in rows)
        {
            var home = r.HomeParcel is { } p && map.Find(p) is { } i ? map.Lots[i] : null;
            var b = new Bicycle(r.Number, r.Color, r.X, r.Z, r.Yaw, BikeModel.Of(r.ModelCode));
            bikes[(r.CharacterId, b.Model.Moto)] = new(r.Id, r.CharacterId, home, b);
        }
    }

    public void Add(int number, Guid id, Guid owner, Lot? home, string model, int color, Spot at)
    {
        var b = new Bicycle(number, color, at.X, at.Z, at.Yaw, BikeModel.Of(model));
        bikes[(owner, b.Model.Moto)] = new(id, owner, home, b);
    }

    public void Remove(Guid owner, bool moto)
    {
        if (Of(owner, moto) is not { } e) return;
        if (e.Pillion is { } p) StepOff(p, e.State);
        if (e.Rider is { } r) StepOff(r, e.State);
        bikes.Remove((owner, moto));
    }

    public void PutDown(OwnedBike e, Spot at)
    {
        if (e.Pillion is { } p) StepOff(p, e.State);
        if (e.Rider is { } r) StepOff(r, e.State);
        e.State.X = at.X;
        e.State.Z = at.Z;
        e.State.Yaw = at.Yaw;
        e.State.Speed = 0;
        e.State.Steer = 0;
        e.State.Lean = 0;
        e.State.Pitch = 0;
        e.State.Braking = false;
        e.Unsaved = true;
    }

    /// <summary>Places a newly bought or returned bicycle beside the owner's front gate (or spawn plaza).</summary>
    public Spot HomeSpot(Lot? home)
    {
        if (home?.Building is { } b)
        {
            double x = WorldMap.DriveX(home) + (WorldMap.DriveX(home) > (b.Footprint.X0 + b.Footprint.X1) / 2 ? -1.4 : 1.4);
            double z = b.Facing > 0 ? home.Bounds.Z1 - 1.3 : home.Bounds.Z0 + 1.3;
            var (px, pz) = FindFree(x, z);
            return new(px, pz, b.Facing > 0 ? 0 : Math.PI);
        }
        var (sx, sz) = FindFree(WorldMap.SpawnX + 3.2, WorldMap.SpawnZ - 1.2);
        return new(sx, sz, Math.PI / 2);
    }

    /// <summary>Finds the nearest free spot beside the player for on-demand delivery.</summary>
    public Spot? Kerb(double x, double z)
    {
        var (px, pz) = FindFree(x + 2.0, z + 0.5, 1.5);
        return new(px, pz, 0);
    }

    /// <param name="room">Metres that have to be free around it: enough to ride away.</param>
    private (double X, double Z) FindFree(double x, double z, double room = 0.65)
    {
        for (var ring = 0; ring <= 14; ring++)
        {
            var r = ring * 1.1;
            var steps = ring == 0 ? 1 : 8;
            for (var k = 0; k < steps; k++)
            {
                var a = (k / (double)steps) * Math.PI * 2;
                double tx = x + Math.Cos(a) * r, tz = z + Math.Sin(a) * r;
                if (!map.Inside(tx, tz)) continue;
                var (rx, rz) = map.Resolve(tx, tz, room);
                var (px, pz) = garage.Traffic.PushOut(rx, rz, room);
                if (Math.Abs(px - tx) < 0.15 && Math.Abs(pz - tz) < 0.15 && bikes.Values.All(b => Math.Sqrt(Math.Pow(b.State.X - tx, 2) + Math.Pow(b.State.Z - tz, 2)) > 1.2))
                    return (tx, tz);
            }
        }
        return room > 0.65 ? FindFree(x, z) : map.Resolve(x, z, 0.6);
    }

    public void Tick(double dt)
    {
        foreach (var e in bikes.Values)
        {
            if (e.Rider is { Gone: true }) e.Rider = null;
            if (e.Pillion is { Gone: true }) e.Pillion = null;
            if (e.Rider is null && Math.Abs(e.State.Speed) > 0.01)
                Advance(e, 0, 0, true);
            else if (e.Rider is null)
                e.State.Braking = false;

            if (e.Rider is { } r)
                (r.Actor.X, r.Actor.Z, r.Actor.Yaw, r.Actor.Motion) = (e.State.X, e.State.Z, e.State.Yaw, "bike");
            if (e.Pillion is { } friend)
                (friend.Actor.X, friend.Actor.Z, friend.Actor.Yaw, friend.Actor.Motion) = (e.State.X, e.State.Z, e.State.Yaw, "bike");
        }
        if ((sinceSave += dt) > 10)
        {
            sinceSave = 0;
            var list = bikes.Values.Where(b => b.Unsaved && Math.Abs(b.State.Speed) < 0.05).ToArray();
            foreach (var b in list) b.Unsaved = false;
            if (list.Length > 0) _ = SaveAsync(list.Select(b => (b.Key, b.State.X, b.State.Z, b.State.Yaw)).ToArray());
        }
    }

    private void Advance(OwnedBike e, double steer, double pedal, bool handbrake)
    {
        double ox = e.State.X, oz = e.State.Z;
        e.State.Step(steer, pedal, handbrake, (px, pz, r) =>
        {
            var (ax, az) = garage.Traffic.PushOut(px, pz, r);
            return map.Resolve(ax, az, r);
        }, garage.Weather.Grip);
        if (ox != e.State.X || oz != e.State.Z) e.Unsaved = true;
    }

    public bool TryMount(Client c)
    {
        var a = c.Actor;
        if (a.Space != 0) return false;
        var entry = bikes.Values
            .Where(e => e.Owner == c.CharacterId && e.Rider is null && e.State.Near(a.X, a.Z, MountReach))
            .OrderBy(e => Math.Pow(e.State.X - a.X, 2) + Math.Pow(e.State.Z - a.Z, 2))
            .FirstOrDefault();
        // Behind somebody who stands still on a motorbike there is room for one more.
        var back = entry is null;
        entry ??= bikes.Values.FirstOrDefault(e => e.State.Model.Moto && e.Rider is { } r && !r.Muted.Contains(c.CharacterId) && e.Pillion is null && e.Guest is null && Math.Abs(e.State.Speed) < StopToLeave && e.State.Near(a.X, a.Z, MountReach));
        if (entry is null) return false;

        if (back) entry.Pillion = c; else entry.Rider = c;
        c.Bike = entry.State;
        c.Emote = null; c.Rise = null; c.Inputs.Clear();
        c.Send(new
        {
            t = "bike",
            id = entry.State.Id,
            back,
            x = entry.State.X,
            z = entry.State.Z,
            yaw = entry.State.Yaw,
            model = Array.IndexOf(BikeModel.All, entry.State.Model),
            speed = entry.State.Speed,
            steer = entry.State.Steer,
        });
        return true;
    }

    public void Leave(Client c)
    {
        if (c.Bike is not { } b) return;
        if (Math.Abs(b.Speed) > StopToLeave)
        {
            c.Send(new { t = "notice", text = "Phanh chậm lại rồi mới xuống xe được." });
            return;
        }
        StepOff(c, b);
    }

    public void StepOff(Client c, Bicycle b)
    {
        var entry = bikes.Values.FirstOrDefault(e => e.State == b);
        if (entry?.Pillion == c) entry.Pillion = null;
        else if (entry is not null) { entry.Rider = null; entry.State.Speed = 0; entry.State.Braking = false; entry.Unsaved = true; }
        var at = Beside(b);
        c.Bike = null; c.Inputs.Clear();
        (c.Actor.X, c.Actor.Z, c.Actor.Yaw, c.Actor.Motion) = (at.X, at.Z, b.Yaw, "idle");
        c.Send(new { t = "bike", id = 0, x = at.X, z = at.Z, yaw = b.Yaw });
    }

    public (double X, double Z) Beside(Bicycle b)
    {
        double sin = Math.Sin(b.Yaw), cos = Math.Cos(b.Yaw);
        foreach (var side in new[] { 0.8, -0.8 })
        {
            double x = b.X + cos * side, z = b.Z - sin * side;
            if (map.Resolve(x, z, 0.35) == (x, z) && garage.Traffic.PushOut(x, z, 0.35) == (x, z))
                return (x, z);
        }
        return map.Resolve(b.X, b.Z, 0.35);
    }

    public void Ride(Client c, Bicycle b, double elapsed)
    {
        var entry = bikes.Values.FirstOrDefault(e => e.State == b);
        if (entry?.Pillion == c) { c.Inputs.Clear(); return; }
        if (entry is null || entry.Rider != c) { c.Bike = null; return; }
        if (c.Inputs.IsEmpty)
        {
            if ((c.Quiet += elapsed) > 0.3 && b.Speed != 0) Advance(entry, 0, 0, true);
            return;
        }
        c.Quiet = 0;
        while (c.Budget >= 1 && c.Inputs.TryDequeue(out var i))
        {
            c.Budget--; c.LastSeq = i.Seq;
            if (i.Pace > 0) Advance(entry, i.Dx, i.Dz, i.Pace == 2);
        }
    }

    public void RingBell(Client c)
    {
        if (c.Bike is not { } b) return;
        var entry = bikes.Values.FirstOrDefault(e => e.State == b);
        if (entry is null || entry.Rider != c || Environment.TickCount64 - entry.LastBell < 500) return;
        entry.LastBell = Environment.TickCount64;
        Bell?.Invoke(b.X, b.Z, b.Model.Moto);
    }

    private async Task SaveAsync((Guid Key, double X, double Z, double Yaw)[] list)
    {
        try
        {
            await using var db = await source.OpenConnectionAsync();
            await db.ExecuteAsync("UPDATE vehicles SET x = @X, z = @Z, yaw = @Yaw WHERE id = @Key", list.Select(b => new { b.X, b.Z, b.Yaw, b.Key }));
        }
        catch (Exception e) { logger.LogError(e, "Bicycles could not be saved"); }
    }

    public Task SaveAllAsync() => SaveAsync(bikes.Values.Where(b => b.Unsaved).Select(b => (b.Key, b.State.X, b.State.Z, b.State.Yaw)).ToArray());
}
