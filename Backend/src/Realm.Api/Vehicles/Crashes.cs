using Dapper;
using Npgsql;
using Realm.Api.Common;
using Realm.Api.Jobs;
using Realm.Api.Realtime;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.Vehicles;

/// <summary>Accidents: who touched what and how hard, what breaks, whose fault it was and who pays. The simulation sees and decides everything; the browser only shows it.</summary>
public sealed class Crashes(Garage garage, NpgsqlDataSource source, ILogger<Crashes> logger)
{
    /// <summary>What a car of the city traffic is worth when its damage is paid for.</summary>
    private const long TrafficPrice = 55_000, BusPrice = 120_000;
    private const double SamePlace = 3.5, Heard = 95, MendTraffic = 420;
    /// <summary>Accidents within a day that the other side pays for. More than that is no bad luck any more.</summary>
    public const int PaidPerDay = 6;
    private readonly Dictionary<(int, int), double> touching = []; private readonly Dictionary<int, (CarDamage Damage, double Until)> dents = []; private double clock, looked; private IReadOnlyCollection<Client> clients = [];
    public void Open() { garage.Struck += OnBlow; }
    /// <summary>What city vehicles look like now, for somebody who has just arrived.</summary>
    public IReadOnlyList<object> Dents => shown; private volatile object[] shown = [];
    private static double Luck => Random.Shared.NextDouble();

    public void Tick(double dt, IReadOnlyCollection<Client> all)
    {
        clients = all; clock += dt; if (Math.Floor(clock) != Math.Floor(clock - dt)) shown = [.. dents.Select(d => new { id = d.Key, d = d.Value.Damage.Parts.ToArray() })]; foreach (var (v, into, speed) in garage.Traffic.Bumps) if (garage.Cars.FirstOrDefault(c => c.Id == into.Id) is { } car) RunInto(v, car, speed);
        if (clock - looked < 1) return; looked = clock; foreach (var (key, at) in touching.ToArray()) if (clock - at > 10) touching.Remove(key); foreach (var (id, d) in dents.ToArray()) if (clock > d.Until) { dents.Remove(id); Tell(null, new { t = "dent", id, d = new int[CarDamage.Count] }); }
        foreach (var car in garage.Cars) if (car.RepairUntil is { } until && until <= DateTimeOffset.UtcNow) Mended(car);
    }
    private void Tell((double X, double Z)? at, object message) { foreach (var c in clients) if (at is not { } p || Math.Abs(c.Actor.X - p.X) + Math.Abs(c.Actor.Z - p.Z) < Heard * 1.4) c.Send(message); }
    /// <summary>True for the first touch of two that then keep touching: pushing against a wall is one accident, not twenty a second.</summary>
    private bool First(int a, int b) { var key = (a, b); var known = touching.TryGetValue(key, out var at) && clock - at < SamePlace; touching[key] = clock; return !known; }

    /// <summary>The car of a player has run against something solid during its own step.</summary>
    private void OnBlow(OwnedCar car, (double Speed, double X, double Z) blow, double speed)
    {
        var b = car.Body; double nx = -blow.X, nz = -blow.Z, sin = Math.Sin(b.Yaw), cos = Math.Cos(b.Yaw), along = nx * sin + nz * cos; var own = (X: sin * speed, Z: cos * speed);
        bool Near(double x, double z, double yaw, VehicleKind kind)
        {
            if (Math.Abs(x - b.X) > 11 || Math.Abs(z - b.Z) > 11) return false; double r = b.Model.Body.Width / 2, arm = b.Model.Body.Length / 2 - r, s = Math.Sin(yaw), c = Math.Cos(yaw);
            foreach (var at in new[] { arm, 0, -arm }) { double px = b.X + sin * at + nx * (r + 0.35) - x, pz = b.Z + cos * at + nz * (r + 0.35) - z; if (Math.Abs(px * s + pz * c) < kind.Length / 2 + 0.2 && Math.Abs(pz * s - px * c) < kind.Width / 2 + 0.2) return true; } return false;
        }
        if (garage.Traffic.Vehicles.FirstOrDefault(v => !v.Off && Near(v.X, v.Z, v.Yaw, v.Kind)) is { } city)
        {
            var theirs = (X: Math.Sin(city.Yaw) * city.Speed, Z: Math.Cos(city.Yaw) * city.Speed); var hard = blow.Speed + Math.Max(0, -(theirs.X * nx + theirs.Z * nz)); if (!First(car.Id, city.Id) || hard < Crash.Notable) return;
            Meet(car, city, hard, along, -(nx * Math.Sin(city.Yaw) + nz * Math.Cos(city.Yaw)), Crash.Blame(nx, nz, own, theirs, car.Idle)); return;
        }
        if (garage.Cars.FirstOrDefault(o => o != car && Near(o.Body.X, o.Body.Z, o.Body.Yaw, o.Body.Model.Body)) is { } other)
        {
            var theirs = (X: Math.Sin(other.Body.Yaw) * other.Body.Speed, Z: Math.Cos(other.Body.Yaw) * other.Body.Speed); var hard = blow.Speed + Math.Max(0, -(theirs.X * nx + theirs.Z * nz)); var fresh = First(car.Id, other.Id); touching[(other.Id, car.Id)] = clock; if (!fresh || hard < Crash.Notable) return;
            Players(car, other, hard, along, -(nx * Math.Sin(other.Body.Yaw) + nz * Math.Cos(other.Body.Yaw)), Crash.Blame(nx, nz, own, theirs)); return;
        }
        if (First(car.Id, -1) && blow.Speed >= Crash.Notable) Alone(car, "wall", blow.Speed, along);
    }
    /// <summary>A tree or a lamp. Those are placed by the browser, so it says where; how fast the car was is known here, and only the player's own car can suffer.</summary>
    public void Post(Client c, double x, double z)
    {
        if (c.Car is not { } car || car.Driver != c || !car.Body.Covers(x, z, 1.3)) return; var b = car.Body; var speed = Math.Abs(b.Speed); if (speed < 0.5) return; var along = Math.Sign(b.Speed) * ((x - b.X) * Math.Sin(b.Yaw) + (z - b.Z) * Math.Cos(b.Yaw)) > 0 ? Math.Sign(b.Speed) : 0; b.Speed = 0; if (First(car.Id, -2)) Alone(car, "post", speed, along);
    }
    private void Alone(OwnedCar car, string against, double speed, double along)
    {
        var hurt = car.Damage.Add(Crash.Hurt(speed, along, Luck)); Show(car, null, speed, hurt); if (hurt.All(p => p == 0)) return; Changed(car); Settle(new(car, against, speed, hurt, 1, car.Damage, 0, null));
    }
    /// <summary>Two cars meet, one of them from the city.</summary>
    private void Meet(OwnedCar car, Vehicle city, double hard, double along, double theirAlong, double blame)
    {
        var mass = city.Kind.Name is "bus" or "van" ? 1.25 : 1; var hurt = car.Damage.Add(Crash.Hurt(hard, along, Luck, mass)); var state = dents.TryGetValue(city.Id, out var d) ? d.Damage : new(); var theirs = state.Add(Crash.Hurt(hard, theirAlong, Luck, 1 / mass)); dents[city.Id] = (state, clock + MendTraffic); city.Hold = Math.Max(city.Hold, hard > Crash.Harmless ? 6 : 2.5);
        Show(car, city, hard, hurt); if (theirs.Any(p => p > 0)) Tell(null, new { t = "dent", id = city.Id, d = state.Parts }); if (hurt.All(p => p == 0) && theirs.All(p => p == 0)) return; Changed(car);
        Settle(new(car, "traffic", hard, hurt, blame, car.Damage, new CarDamage(theirs).Cost(city.Kind.Name == "bus" ? BusPrice : TrafficPrice), null));
    }
    private void RunInto(Vehicle v, OwnedCar car, double speed)
    {
        if (!First(car.Id, v.Id) || speed < Crash.Notable) return; var b = car.Body; double nx = v.X - b.X, nz = v.Z - b.Z, far = Math.Max(0.1, Math.Sqrt(nx * nx + nz * nz)); (nx, nz) = (nx / far, nz / far); var own = (X: Math.Sin(b.Yaw) * b.Speed, Z: Math.Cos(b.Yaw) * b.Speed); var theirs = (X: Math.Sin(v.Yaw) * speed, Z: Math.Cos(v.Yaw) * speed);
        Meet(car, v, speed, nx * Math.Sin(b.Yaw) + nz * Math.Cos(b.Yaw), 1, Crash.Blame(nx, nz, own, theirs, car.Idle));
    }
    private void Players(OwnedCar a, OwnedCar b, double hard, double along, double theirAlong, double blame)
    {
        var hurt = a.Damage.Add(Crash.Hurt(hard, along, Luck)); var theirs = b.Damage.Add(Crash.Hurt(hard, theirAlong, Luck)); Show(a, null, hard, hurt); if (hurt.All(p => p == 0) && theirs.All(p => p == 0)) return; Changed(a); Changed(b); Settle(new(a, "player", hard, hurt, blame, a.Damage, new CarDamage(theirs).Cost(b.Price), b) { Theirs = theirs });
    }
    private void Show(OwnedCar car, Vehicle? city, double hard, int[] hurt)
    {
        var b = car.Body; Tell((b.X, b.Z), new { t = "crash", x = Math.Round(b.X, 1), z = Math.Round(b.Z, 1), hard = Math.Round(hard, 1), glass = hurt[CarDamage.Glass] > 0, id = car.Id, other = city?.Id });
    }
    /// <summary>Tells the driver how the car drives now.</summary>
    private static void Changed(OwnedCar car) { car.Tune(); car.Unsaved = true; var b = car.Body; car.Driver?.Send(new { t = "tune", top = b.Model.Top * b.TopLeft, pull = b.Model.Pull * b.PullLeft, drift = b.Drift, level = car.Damage.Level, d = car.Damage.Parts }); }
    private void Mended(OwnedCar car)
    {
        car.RepairUntil = null; Array.Clear(car.Damage.Parts); Changed(car); foreach (var c in clients) if (c.CharacterId == car.Owner) c.Send(new { t = "mended" });
        _ = Task.Run(async () => { try { await using var db = await source.OpenConnectionAsync(); await db.ExecuteAsync("UPDATE vehicles SET damage = '{0,0,0,0,0,0}', repair_until = NULL WHERE id = @Key", new { car.Key }); } catch (Exception e) { logger.LogError(e, "A repair could not be saved"); } });
    }

    private sealed record Claim(OwnedCar Car, string Against, double Speed, int[] Hurt, double Blame, CarDamage State, long OtherCost, OwnedCar? Other) { public Guid Id { get; } = Guid.NewGuid(); public int[] Parts { get; } = [.. State.Parts]; public int[] Theirs { get; init; } = []; }
    /// <summary>Writes the accident down and moves the money, once: the id of the accident is the key in the ledger.</summary>
    private void Settle(Claim c)
    {
        var pays = c.Car.Driver; var gets = c.Other?.Driver; long own = new CarDamage(c.Hurt).Cost(c.Car.Price);
        _ = Task.Run(async () => { try { await WriteAsync(c, own, pays?.UserId, gets); } catch (Exception e) { logger.LogError(e, "Accident {Id} could not be settled", c.Id); } });
    }
    private async Task WriteAsync(Claim c, long own, Guid? user, Client? gets)
    {
        await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync(); var owner = c.Car.Owner; user ??= await db.ExecuteScalarAsync<Guid>("SELECT user_id FROM characters WHERE id = @owner", new { owner });
        await db.ExecuteAsync("UPDATE vehicles SET damage = @Parts::smallint[] WHERE id = @Key AND sold_at IS NULL", new { c.Parts, c.Car.Key }); if (c.Other is { } o) await db.ExecuteAsync("UPDATE vehicles SET damage = @Parts::smallint[] WHERE id = @Key AND sold_at IS NULL", new { o.Damage.Parts, o.Key });
        // Accidents of one player are settled one after the other, so the count of a day holds.
        await db.ExecuteAsync("SELECT 1 FROM characters WHERE id = @owner FOR NO KEY UPDATE", new { owner });
        long due = c.Against is "wall" or "post" ? 0 : (long)Math.Round(c.OtherCost * c.Blame), back = c.Against is "traffic" or "player" ? (long)Math.Round(own * (1 - c.Blame)) : 0; var refused = false;
        if (c.Against == "traffic" && back > due && await db.ExecuteScalarAsync<int>("SELECT count(*)::int FROM vehicle_crashes WHERE character_id = @owner AND settled > 0 AND happened_at > now() - interval '1 day'", new { owner }) >= PaidPerDay) (back, refused) = (0, true);
        var net = back - due; Guid? ledger = null, fine = null; long passed = 0;
        if (c.Other is { } hit && net != 0)
        {
            // Between two players the one who owes more pays through the city, and the other gets only what has been paid.
            var victim = await db.ExecuteScalarAsync<Guid>("SELECT user_id FROM characters WHERE id = @Owner", new { hit.Owner }); var (from, fromUser, to, toUser) = net < 0 ? (owner, user.Value, hit.Owner, victim) : (hit.Owner, victim, owner, user.Value);
            var (paid, open) = await ChargeAsync(db, from, fromUser, Math.Abs(net), $"crash:{c.Id}"); var got = paid is null ? null : await JobService.TransferAsync(db, toUser, to, Math.Abs(net), "compensation", $"crash:{c.Id}:back", "Tài xế kia bồi thường va chạm"); if (net < 0) (ledger, fine, passed) = (paid, open, got is null ? 0 : -net); else (ledger, passed) = (got, got is null ? 0 : -net); if (net > 0 && got is null) net = 0;
        }
        else if (net < 0) (ledger, fine) = await ChargeAsync(db, owner, user.Value, -net, $"crash:{c.Id}");
        else if (net > 0)
        {
            await db.ExecuteAsync("SAVEPOINT money"); try { ledger = await JobService.TransferAsync(db, user.Value, owner, net, "compensation", $"crash:{c.Id}", "Tài xế kia bồi thường va chạm"); } catch (AppException) { await db.ExecuteAsync("ROLLBACK TO SAVEPOINT money"); net = 0; }
        }
        await db.ExecuteAsync("INSERT INTO vehicle_crashes(id, vehicle_id, character_id, against, other_character_id, speed, hurt, blame, own_cost, other_cost, settled, ledger_transaction_id, fine_id) VALUES (@Id, @Key, @owner, @Against, @other, @speed, @Hurt::smallint[], @blame, @own, @OtherCost, @settled, @ledger, @fine)",
            new { c.Id, c.Car.Key, owner, c.Against, other = c.Other?.Owner, speed = Math.Round((decimal)c.Speed, 1), c.Hurt, blame = Math.Round((decimal)c.Blame, 2), own, c.OtherCost, settled = ledger is null ? 0 : net, ledger, fine });
        await tx.CommitAsync();
        c.Car.Driver?.Send(new { t = "claim", against = c.Against, blame = c.Blame, own, other = c.OtherCost, net = ledger is null ? 0L : net, owed = fine is null ? 0L : -net, refused, level = c.State.Level, d = c.Parts }); if (ledger is not null) c.Car.Driver?.Send(new { t = "money" });
        if (gets is not null) { gets.Send(new { t = "claim", against = "player", blame = 1 - c.Blame, own = c.OtherCost, other = own, net = passed, owed = 0L, refused = false, level = c.Other!.Damage.Level, d = c.Other.Damage.Parts }); if (passed != 0) gets.Send(new { t = "money" }); }
    }
    /// <summary>Takes what somebody owes. What cannot be paid now stays open as a fine; the balance never goes below zero.</summary>
    private static async Task<(Guid? Ledger, Guid? Fine)> ChargeAsync(NpgsqlConnection db, Guid owner, Guid user, long amount, string key)
    {
        await db.ExecuteAsync("SAVEPOINT charge");
        try { return (await JobService.TransferAsync(db, user, owner, -amount, "compensation", key, "Bồi thường va chạm xe"), null); }
        catch (AppException e) when (e.Code == "insufficient_funds")
        {
            await db.ExecuteAsync("ROLLBACK TO SAVEPOINT charge"); var violation = await db.ExecuteScalarAsync<Guid>("INSERT INTO violations(law_code, suspect_character_id, status) VALUES (@Damage, @owner, 'convicted') RETURNING id", new { Penalty.Damage, owner });
            return (null, await db.ExecuteScalarAsync<Guid>("INSERT INTO fines(violation_id, character_id, amount, due_at, reason) VALUES (@violation, @owner, @amount, now() + interval '3 days', 'Nợ tiền bồi thường va chạm xe') RETURNING id", new { violation, owner, amount }));
        }
    }
}
