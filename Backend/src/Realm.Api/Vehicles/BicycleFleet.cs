using Realm.Api.Realtime;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.Vehicles;

/// <summary>Public urban sport bicycles parked across key city hubs (separate from owned cars).</summary>
public sealed class BicycleFleet(WorldMap map, Garage garage)
{
    public const double MountReach = 1.65;
    public const double StopToLeave = 1.1;

    private sealed class BikeEntry(Bicycle state)
    {
        public Bicycle State { get; } = state;
        public Client? Rider;
        public long LastBell;
    }

    private readonly List<BikeEntry> bikes = [];
    private bool seeded;

    public event Action<double, double>? Bell;
    public IEnumerable<Bicycle> All => bikes.Select(b => b.State);
    public IEnumerable<(Bicycle Bike, int RiderId)> Snapshot() => bikes.Select(b => (b.State, b.Rider?.Actor.Id ?? 0));

    public void EnsureSeeded()
    {
        if (seeded) return;
        seeded = true;
        var candidates = new List<(double X, double Z, double Yaw, int Color)>
        {
            // Spawn plaza — two vibrant bikes ready to ride right away
            (WorldMap.SpawnX + 4.5, WorldMap.SpawnZ - 2.0, Math.PI / 2, 0),
            (WorldMap.SpawnX - 4.5, WorldMap.SpawnZ - 2.0, -Math.PI / 2, 1),
        };
        var color = 2;
        foreach (var stand in map.TaxiStands.Take(5))
            candidates.Add((stand.X + 2.8, stand.Z - 7.0, 0, color++ % 8));
        foreach (var pier in map.Piers.Take(4))
            candidates.Add((pier.X - 3.5, pier.Z - 2.5, pier.Yaw, color++ % 8));
        candidates.Add((Realm.Domain.Football.SportsGround.Bounds.X0 + 8.0, Realm.Domain.Football.SportsGround.HallFront - 3.5, Math.PI / 2, color++ % 8));

        var id = 1;
        foreach (var (cx, cz, yaw, paint) in candidates)
        {
            var (x, z) = FindFree(cx, cz);
            bikes.Add(new(new Bicycle(id++, paint, x, z, yaw)));
        }
    }

    private (double X, double Z) FindFree(double x, double z)
    {
        for (var ring = 0; ring <= 8; ring++)
        {
            var r = ring * 1.4;
            var steps = ring == 0 ? 1 : 8;
            for (var k = 0; k < steps; k++)
            {
                var a = (k / (double)steps) * Math.PI * 2;
                double tx = x + Math.Cos(a) * r, tz = z + Math.Sin(a) * r;
                if (!map.Inside(tx, tz)) continue;
                var (rx, rz) = map.Resolve(tx, tz, 0.65);
                var (px, pz) = garage.Traffic.PushOut(rx, rz, 0.65);
                if (Math.Abs(px - tx) < 0.15 && Math.Abs(pz - tz) < 0.15 && bikes.All(b => Math.Sqrt(Math.Pow(b.State.X - tx, 2) + Math.Pow(b.State.Z - tz, 2)) > 1.4))
                    return (tx, tz);
            }
        }
        return map.Resolve(x, z, 0.6);
    }

    public void Tick(double dt)
    {
        EnsureSeeded();
        foreach (var e in bikes)
        {
            if (e.Rider is { Gone: true }) e.Rider = null;
            if (e.Rider is null && Math.Abs(e.State.Speed) > 0.01)
                Advance(e, 0, 0, true);
            else if (e.Rider is null)
                e.State.Braking = false;

            if (e.Rider is { } r)
                (r.Actor.X, r.Actor.Z, r.Actor.Yaw, r.Actor.Motion) = (e.State.X, e.State.Z, e.State.Yaw, "bike");
        }
    }

    private void Advance(BikeEntry e, double steer, double pedal, bool handbrake)
    {
        e.State.Step(steer, pedal, handbrake, (px, pz, r) =>
        {
            var (ax, az) = garage.Traffic.PushOut(px, pz, r);
            return map.Resolve(ax, az, r);
        }, garage.Weather.Grip);
    }

    public bool TryMount(Client c)
    {
        EnsureSeeded();
        var a = c.Actor;
        if (a.Space != 0) return false;
        var entry = bikes.Where(e => e.Rider is null && e.State.Near(a.X, a.Z, MountReach))
            .OrderBy(e => Math.Pow(e.State.X - a.X, 2) + Math.Pow(e.State.Z - a.Z, 2))
            .FirstOrDefault();
        if (entry is null) return false;

        entry.Rider = c;
        c.Bike = entry.State;
        c.Emote = null; c.Rise = null; c.Inputs.Clear();
        c.Send(new
        {
            t = "bike",
            id = entry.State.Id,
            x = entry.State.X,
            z = entry.State.Z,
            yaw = entry.State.Yaw,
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
            c.Send(new { t = "notice", text = "Phanh chậm lại rồi mới xuống xe đạp được." });
            return;
        }
        StepOff(c, b);
    }

    public void StepOff(Client c, Bicycle b)
    {
        var entry = bikes.FirstOrDefault(e => e.State == b);
        if (entry is not null) { entry.Rider = null; entry.State.Speed = 0; entry.State.Braking = false; }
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
        var entry = bikes.FirstOrDefault(e => e.State == b);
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
        var entry = bikes.FirstOrDefault(e => e.State == b);
        if (entry is null || Environment.TickCount64 - entry.LastBell < 500) return;
        entry.LastBell = Environment.TickCount64;
        Bell?.Invoke(b.X, b.Z);
    }
}
