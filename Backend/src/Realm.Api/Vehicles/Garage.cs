using System.Collections.Concurrent;
using Dapper;
using Npgsql;
using Realm.Api.Realtime;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.Vehicles;

/// <summary>A player's car in the city. Changed only by the simulation loop.</summary>
public sealed class OwnedCar(int id, Guid key, Guid owner, Lot? home, CarModel model, int color)
{
    public int Id { get; } = id;
    public Guid Key { get; } = key;
    public Guid Owner { get; } = owner;
    /// <summary>The owner's plot, where the car is towed to.</summary>
    public Lot? Home { get; } = home;
    public int Color { get; internal set; } = color;
    public DrivenCar Body { get; } = new(model);
    public bool Locked = true;
    /// <summary>What is broken, what the car cost new, and until when it stands in the garage being repaired.</summary>
    public CarDamage Damage { get; init; } = new(); public long Price { get; init; } = 45_000; public DateTimeOffset? RepairUntil;
    /// <summary>The car drives as well as its parts allow.</summary>
    public void Tune() => (Body.TopLeft, Body.PullLeft, Body.Drift) = Fuel > 0 ? (Damage.Top, Damage.Pull, Damage.Drift) : (Math.Min(Damage.Top, PetrolGround.Limp / Body.Model.Top), Math.Min(Damage.Pull, 0.5), Damage.Drift);
    /// <summary>Percent of the tank, and up to where it is being filled at the moment.</summary>
    public double Fuel = 100; public double? Filling;
    /// <summary>What the driver was told last.</summary>
    internal int Told = -1;
    /// <summary>For the database: petrol that is paid for is in the tank.</summary>
    public double Owned => Math.Max(Fuel, Filling ?? 0);
    public Client? Driver, Passenger;
    /// <summary>Somebody of the city whom the driver takes along.</summary>
    public Actor? Guest;
    /// <summary>Seconds without moving or being steered.</summary>
    public double Idle;
    public bool Braking, Unsaved;
    internal long LastHorn;
    public Body AsBody(bool inRoad) => new(Id, Body.Model.Body, Body.X, Body.Z, Body.Yaw, Body.Speed, inRoad);
}
public readonly record struct Spot(double X, double Z, double Yaw);

/// <summary>All players' cars: getting in and out, driving, parking and towing. City traffic lives here too, because both have to avoid each other.</summary>
public sealed class Garage(WorldMap map, NpgsqlDataSource source, ILogger<Garage> logger)
{
    /// <summary>One city vehicle for so many metres of road, so that a smaller city has fewer.</summary>
    private const double RoadPerVehicle = 190;
    /// <summary>A car left on the carriageway is towed after this many seconds; with someone at the wheel later.</summary>
    private const double TowEmpty = 45, TowDriven = 150, Reach = 1.4, KeyRange = 40, StopToLeave = 0.6;
    /// <summary>How many times faster petrol runs out; for play tests on the development machine.</summary>
    public static double Thirst { get; set; } = 1;
    private readonly TrafficRoad[] roads = map.Roads.Select(r => new TrafficRoad(r.X0, r.Z0, r.X1, r.Z1, r.Width)).ToArray();
    private readonly Dictionary<Guid, OwnedCar> cars = [];
    private readonly ConcurrentQueue<Action> requests = new();
    private double sinceSave;

    /// <summary>How busy every road is, measured while somebody plays.</summary>
    public TrafficFlow Flow => flow ??= new(Traffic.Lanes);
    private TrafficFlow? flow;
    public Traffic Traffic { get; } = Driving([.. map.Roads.Where(r => r.Width >= 10).Select(r => new TrafficRoad(r.X0, r.Z0, r.X1, r.Z1, r.Width))]);
    private static Traffic Driving(TrafficRoad[] roads) => new(roads, (int)(roads.Sum(r => r.X1 - r.X0 + r.Z1 - r.Z0) / RoadPerVehicle), 2026);
    public IReadOnlyCollection<OwnedCar> Cars => cars.Values;
    /// <summary>Everyone on foot in the open city, as of the last step.</summary>
    public IReadOnlyList<Walker> People { get; set; } = [];
    public event Action<OwnedCar>? Horn;
    /// <summary>A car has run against something: the blow, and its speed before.</summary>
    public event Action<OwnedCar, (double Speed, double X, double Z), double>? Struck;

    private sealed record Row { public Guid Id { get; init; } public int Number { get; init; } public Guid CharacterId { get; init; } public string ModelCode { get; init; } = ""; public int Color { get; init; } public double X { get; init; } public double Z { get; init; } public double Yaw { get; init; } public bool IsLocked { get; init; } public short[] Damage { get; init; } = []; public DateTime? RepairUntil { get; init; } public double Fuel { get; init; } public long Price { get; init; } public Guid? HomeParcel { get; init; } }
    public async Task LoadAsync()
    {
        await using var db = await source.OpenConnectionAsync();
        foreach (var r in await db.QueryAsync<Row>("SELECT v.id, v.number, v.character_id, v.model_code, v.color::int, v.x, v.z, v.yaw, v.is_locked, v.damage, v.repair_until, v.fuel, m.price, g.parcel_id AS home_parcel FROM vehicles v JOIN vehicle_models m ON m.code = v.model_code JOIN characters c ON c.id = v.character_id LEFT JOIN starter_grants g ON g.user_id = c.user_id WHERE v.category = 'car' AND v.sold_at IS NULL AND c.deleted_at IS NULL")) Put(Make(r.Number, r.Id, r.CharacterId, r.HomeParcel is { } p && map.Find(p) is { } i ? map.Lots[i] : null, r.ModelCode, r.Color, new(r.X, r.Z, r.Yaw), r.IsLocked, r.Price, [.. r.Damage.Select(d => (int)d)], r.RepairUntil is { } until ? new DateTimeOffset(DateTime.SpecifyKind(until, DateTimeKind.Utc)) : null, r.Fuel));
        Refresh();
    }
    private static OwnedCar Make(int number, Guid id, Guid owner, Lot? home, string model, int color, Spot at, bool locked, long price, int[]? damage = null, DateTimeOffset? repair = null, double fuel = 100) { var c = new OwnedCar(number, id, owner, home, CarModel.Of(model), color) { Locked = locked, Price = price, Damage = new(damage), RepairUntil = repair, Fuel = fuel }; c.Tune(); (c.Body.X, c.Body.Z, c.Body.Yaw) = (at.X, at.Z, at.Yaw); return c; }
    private void Put(OwnedCar car) => cars[car.Owner] = car;

    /// <summary>Runs something on the simulation loop, where cars may be read and changed.</summary>
    /// <summary>The weather the cars drive in.</summary>
    public Weather Weather { get; set; } = Weather.Clear;
    public Task<T> Ask<T>(Func<T> question)
    {
        var answer = new TaskCompletionSource<T>(TaskCreationOptions.RunContinuationsAsynchronously);
        requests.Enqueue(() => { try { answer.SetResult(question()); } catch (Exception e) { answer.SetException(e); } });
        return answer.Task.WaitAsync(TimeSpan.FromSeconds(5));
    }
    public Task AddAsync(int number, Guid id, Guid owner, Lot? home, string model, int color, Spot at, long price) => Ask(() => { Put(Make(number, id, owner, home, model, color, at, true, price)); Refresh(); return true; });
    /// <summary>Building work starts here: parked cars go home.</summary>
    public void Clear(Rect? ground)
    {
        if (ground is not { } g) return;
        foreach (var car in cars.Values) if (car.Body.X > g.X0 - 2.6 && car.Body.X < g.X1 + 2.6 && car.Body.Z > g.Z0 - 2.6 && car.Body.Z < g.Z1 + 2.6) PutDown(car, HomeSpot(car.Home, car.Body.Model, car.Id));
    }
    public OwnedCar? Of(Guid owner) => cars.GetValueOrDefault(owner);
    public void Remove(Guid owner) { if (Of(owner) is { } car) { Empty(car); cars.Remove(owner); Refresh(); } }
    public void PutDown(OwnedCar car, Spot at) { Empty(car); (car.Body.X, car.Body.Z, car.Body.Yaw, car.Body.Speed, car.Body.Steer, car.Idle, car.Unsaved) = (at.X, at.Z, at.Yaw, 0, 0, 0, true); Refresh(); }

    // --- once per tick, after everybody's inputs
    public void Tick(double dt)
    {
        while (requests.TryDequeue(out var request)) request();
        foreach (var car in cars.Values)
        {
            if (car.Driver is { Gone: true }) car.Driver = null; if (car.Passenger is { Gone: true }) car.Passenger = null;
            if (car.Driver is null && car.Body.Speed != 0) Advance(car, 0, 0, true);   // nobody at the wheel: it stops
            if (car.Filling is { } to) { car.Fuel = Math.Min(to, car.Fuel + PetrolGround.Flow * dt); if (car.Fuel >= to) { car.Filling = null; car.Unsaved = true; Refit(car); } } Gauge(car);
            car.Idle = Math.Abs(car.Body.Speed) > 0.3 ? 0 : car.Idle + dt;
            if (car.Idle > (car.Driver is null && car.Guest is null ? TowEmpty : TowDriven) && InRoad(car)) Tow(car);
            foreach (var c in new[] { car.Driver, car.Passenger }) if (c is not null) (c.Actor.X, c.Actor.Z, c.Actor.Yaw, c.Actor.Motion) = (car.Body.X, car.Body.Z, car.Body.Yaw, c == car.Driver ? "drive" : "ride");
        }
        Refresh();
        if ((sinceSave += dt) > 10) { sinceSave = 0; var list = cars.Values.Where(c => c.Unsaved && c.Body.Speed == 0).ToArray(); foreach (var c in list) c.Unsaved = false; if (list.Length > 0) _ = SaveAsync(list.Select(c => (c.Key, c.Body.X, c.Body.Z, c.Body.Yaw, c.Locked, c.Owned)).ToArray()); }
    }
    private void Refresh() => Traffic.Others = cars.Values.Select(c => c.AsBody(InRoad(c))).ToArray();
    private bool InRoad(OwnedCar car)
    {
        foreach (var p in car.AsBody(true).Outline()) foreach (var r in roads)
            if (TrafficNetwork.KeepClear(r) is > 0 and var clear && (r.X0 == r.X1 ? Math.Abs(p.X - r.X0) < clear && p.Z > r.Z0 && p.Z < r.Z1 : Math.Abs(p.Z - r.Z0) < clear && p.X > r.X0 && p.X < r.X1)) return true;
        return false;
    }
    private void Advance(OwnedCar car, double steer, double pedal, bool handbrake)
    {
        var b = car.Body; double x = b.X, z = b.Z, yaw = b.Yaw, was = b.Speed; var backwards = was < 0 || (was == 0 && pedal < 0);
        b.Step(steer, pedal, handbrake, b.RoomFor(People, backwards), (px, pz, r) => { var (ax, az) = Traffic.PushOut(px, pz, r, car.Id); return map.Resolve(ax, az, r); }, Weather.Grip);
        if (b.Blow.Speed > Crash.Notable) Struck?.Invoke(car, b.Blow, was);
        // The last word: no movement that would touch somebody who stood free before.
        if (was != 0 || b.Speed != 0) foreach (var p in People) if (Math.Abs(p.X - b.X) < 5 && Math.Abs(p.Z - b.Z) < 5 && b.Covers(p.X, p.Z, 0.25)) { (b.X, b.Z, b.Yaw, b.Speed) = (x, z, yaw, 0); break; }
        if (car.Fuel > 0 && b.Speed != 0) { car.Fuel = Math.Max(0, car.Fuel - Math.Abs(b.Speed) * DrivenCar.Dt / b.Model.Range * 100 * Thirst); if (car.Fuel == 0) { Refit(car); car.Driver?.Send(new { t = "notice", text = "Hết xăng rồi! Xe chỉ còn lết chậm. Mở mục Xăng để gọi người mang xăng tới." }); } }
        car.Braking = handbrake || (pedal < 0 && was > 0) || (pedal > 0 && was < 0); if (x != b.X || z != b.Z) car.Unsaved = true;
    }

    // --- people and cars
    public OwnedCar? Near(Client c)
    {
        var a = c.Actor; if (a.Space != 0) return null;
        return cars.Values.Where(v => Math.Abs(v.Body.X - a.X) < 6 && Math.Abs(v.Body.Z - a.Z) < 6 && v.Body.Covers(a.X, a.Z, Reach)).OrderBy(v => v.Owner == c.CharacterId ? 0 : 1).ThenBy(v => Math.Pow(v.Body.X - a.X, 2) + Math.Pow(v.Body.Z - a.Z, 2)).FirstOrDefault();
    }
    /// <summary>True when the action key was about a car.</summary>
    public bool TryEnter(Client c)
    {
        if (Near(c) is not { } car) return false; var mine = car.Owner == c.CharacterId;
        if (!mine && car.Locked) return false;   // somebody else's locked car is only an object in the street
        if (Math.Abs(car.Body.Speed) > StopToLeave) return true;
        if (car.RepairUntil is not null) { c.Send(new { t = "notice", text = "Thợ đang sửa xe, đợi xong rồi hãy lên." }); return true; }
        if (mine && car.Driver is null) car.Driver = c; else if (!mine && car.Passenger is null && car.Guest is null) car.Passenger = c; else { c.Send(new { t = "notice", text = "Xe đã đủ người." }); return true; }
        c.Car = car; c.Emote = null; c.Rise = null; c.Inputs.Clear(); car.Idle = 0; var m = car.Body.Model;
        c.Send(new { t = "car", id = car.Id, seat = mine ? "driver" : "passenger", model = Array.IndexOf(CarModel.All, m), top = m.Top * car.Body.TopLeft, pull = m.Pull * car.Body.PullLeft, drift = car.Body.Drift, d = car.Damage.Parts, x = car.Body.X, z = car.Body.Z, yaw = car.Body.Yaw, speed = car.Body.Speed, steer = car.Body.Steer }); car.Told = -1; Gauge(car); return true;
    }
    public void Leave(Client c)
    {
        if (c.Car is not { } car) return;
        if (Math.Abs(car.Body.Speed) > StopToLeave) { c.Send(new { t = "notice", text = "Dừng hẳn xe rồi mới xuống được." }); return; }
        StepOut(c, car);
    }
    /// <summary>Puts somebody beside the car, whatever it was doing.</summary>
    public void StepOut(Client c, OwnedCar car)
    {
        var at = Beside(c, car); if (car.Driver == c) { car.Driver = null; car.Body.Speed = 0; } if (car.Passenger == c) car.Passenger = null;
        c.Car = null; c.Inputs.Clear(); (c.Actor.X, c.Actor.Z, c.Actor.Yaw, c.Actor.Motion) = (at.X, at.Z, at.Yaw, "idle"); car.Idle = 0; car.Unsaved = true; c.Send(new { t = "car", id = 0, x = at.X, z = at.Z, yaw = at.Yaw });
    }
    /// <summary>A free place next to the car, the own door first.</summary>
    public Spot Beside(Client c, OwnedCar car)
    {
        var b = car.Body; double sin = Math.Sin(b.Yaw), cos = Math.Cos(b.Yaw), side = b.Model.Body.Width / 2 + 0.55, end = b.Model.Body.Length / 2 + 0.6; var door = car.Passenger == c ? 1 : -1;
        foreach (var (along, across) in new[] { (0.2, door * side), (0.2, -door * side), (-end, 0), (end, 0) })
        {
            double x = b.X + sin * along - cos * across, z = b.Z + cos * along + sin * across; if (Free(x, z, 0.35)) return new(x, z, b.Yaw);
        }
        var (px, pz) = Traffic.PushOut(b.X, b.Z); var (rx, rz) = map.Resolve(px, pz); return new(rx, rz, b.Yaw);
    }
    private bool Free(double x, double z, double radius, int self = -1) => map.Resolve(x, z, radius) == (x, z) && Traffic.PushOut(x, z, radius, self) == (x, z);
    private void Empty(OwnedCar car) { car.Body.Speed = 0; foreach (var c in new[] { car.Driver, car.Passenger }) if (c is not null) StepOut(c, car); }

    /// <summary>Inputs of whoever is in a car. The same time budget as for walking.</summary>
    public void Drive(Client c, OwnedCar car, double elapsed)
    {
        if (car.Driver != c) { c.Inputs.Clear(); return; }
        if (c.Inputs.IsEmpty) { if ((c.Quiet += elapsed) > 0.3 && car.Body.Speed != 0) Advance(car, 0, 0, true); return; }   // a lost connection brakes
        c.Quiet = 0;
        while (c.Budget >= 1 && c.Inputs.TryDequeue(out var i)) { c.Budget--; c.LastSeq = i.Seq; if (i.Pace > 0) { if (car.Filling is not null) { i = i with { Dx = 0, Dz = 0, Pace = 2 }; } car.Idle = i.Dz != 0 ? 0 : car.Idle; Advance(car, i.Dx, i.Dz, i.Pace == 2); } }
    }
    public void ToggleLock(Client c)
    {
        if (Of(c.CharacterId) is not { } car) return;
        if (c.Car != car && (c.Actor.Space != 0 || Math.Abs(car.Body.X - c.Actor.X) + Math.Abs(car.Body.Z - c.Actor.Z) > KeyRange)) { c.Send(new { t = "notice", text = "Xe ở quá xa, chìa khóa không bắt được sóng." }); return; }
        car.Locked = !car.Locked; car.Unsaved = true; c.Send(new { t = "lock", locked = car.Locked });
    }
    public void SoundHorn(Client c) { if (c.Car is { } car && car.Driver == c && Environment.TickCount64 - car.LastHorn > 700) { car.LastHorn = Environment.TickCount64; Horn?.Invoke(car); } }

    /// <summary>The driver learns how much petrol is left, whenever the needle moves.</summary>
    private static void Gauge(OwnedCar car)
    {
        if (car.Driver is not { } c) return; var left = (int)Math.Ceiling(car.Fuel); var told = car.Told; if (told == left) return; car.Told = left; c.Send(new { t = "fuel", left, range = Math.Round(car.Body.Model.Range * car.Fuel / 100), filling = car.Filling is not null });
        if (told > PetrolGround.Low && left <= PetrolGround.Low && car.Filling is null) c.Send(new { t = "notice", text = $"Sắp hết xăng, còn chạy được khoảng {car.Body.Model.Range * car.Fuel / 100000:0.0} km. Trạm xăng ở Đại lộ Nova." });
    }
    /// <summary>The car drives as its parts and its tank allow; the driver's browser reckons with the same numbers.</summary>
    private static void Refit(OwnedCar car) { car.Tune(); car.Told = -1; var b = car.Body; car.Driver?.Send(new { t = "tune", top = b.Model.Top * b.TopLeft, pull = b.Model.Pull * b.PullLeft, drift = b.Drift, level = car.Damage.Level, d = car.Damage.Parts }); }
    /// <summary>Petrol that was paid for runs into the tank.</summary>
    public void Fill(OwnedCar car, double to) { car.Filling = Math.Max(car.Fuel, to); car.Told = -1; car.Unsaved = true; }

    /// <summary>The mechanics have the car: nobody sits in it until they are done.</summary>
    public void Rest(OwnedCar car, DateTimeOffset until) { Empty(car); car.RepairUntil = until; }
    /// <summary>A free place in the yard of the repair garage.</summary>
    public Spot? Bay(Lot lot, CarModel model, int self)
    {
        if (lot.Building is not { } b) return null; double z = b.Facing > 0 ? b.Footprint.Z1 + 5.2 : b.Footprint.Z0 - 5.2, yaw = b.Facing > 0 ? 0 : Math.PI; for (var x = (lot.Bounds.X0 + lot.Bounds.X1) / 2; x < lot.Bounds.X1 - 2; x += 3.4) foreach (var at in new[] { x, lot.Bounds.X0 + lot.Bounds.X1 - x }) if (Fits(new(at, z, yaw), model, self)) return new(at, z, yaw); return null;
    }
    // --- places to stand
    /// <summary>The place beside a starter house, nose to the street. The client leaves an opening in the fence there.</summary>
    public static Spot Yard(Lot lot, CarModel model)
    {
        double x = WorldMap.DriveX(lot), back = model.Body.Length / 2 + 1.1;
        return lot.Building!.Facing > 0 ? new(x, lot.Bounds.Z1 - back, 0) : new(x, lot.Bounds.Z0 + back, Math.PI);
    }
    private bool Fits(Spot s, CarModel model, int self)
    {
        double r = model.Body.Width / 2 + 0.2, arm = model.Body.Length / 2 - r + 0.5; var test = new DrivenCar(model) { X = s.X, Z = s.Z, Yaw = s.Yaw }; if (People.Any(p => test.Covers(p.X, p.Z, 0.6))) return false;
        foreach (var at in new[] { arm, 0, -arm }) if (!Free(s.X + Math.Sin(s.Yaw) * at, s.Z + Math.Cos(s.Yaw) * at, r, self)) return false;
        return true;
    }
    /// <summary>Bays in front of a tall house or a hotel, on both sides of the way to its door; painted the same way by WebClient/src/world/buildings.ts.</summary>
    public static IEnumerable<Spot> Bays(Lot lot)
    {
        if (lot.Building is not { Style: "apartment" or "hotel" } b) yield break; var f = b.Footprint; double mid = (f.X0 + f.X1) / 2, line = b.Facing > 0 ? f.Z1 : f.Z0, street = b.Facing > 0 ? lot.Bounds.Z1 - line : line - lot.Bounds.Z0; if (street < BayDepth + 1.2) yield break;
        for (var k = 0; ; k++) { var off = BayFrom + k * BayWidth; if (mid + off + BayWidth / 2 > lot.Bounds.X1 - 0.6 && mid - off - BayWidth / 2 < lot.Bounds.X0 + 0.6) yield break; foreach (var s in new[] { 1, -1 }) if (mid + s * off + BayWidth / 2 <= lot.Bounds.X1 - 0.6 && mid + s * off - BayWidth / 2 >= lot.Bounds.X0 + 0.6) yield return new(mid + s * off, line + b.Facing * (1 + BayDepth / 2), b.Facing > 0 ? 0 : Math.PI); }
    }
    public const double BayWidth = 2.9, BayDepth = 5.2, BayFrom = 5.2;
    /// <summary>A free bay of a house, or null when all are taken.</summary>
    public Spot? BlockBay(Lot lot, CarModel model, int self) { foreach (var s in Bays(lot)) if (Fits(s, model, self)) return s; return null; }
    public Spot HomeSpot(Lot? home, CarModel model, int self) { if (home is null) return Kerb(WorldMap.SpawnX, WorldMap.SpawnZ, model, self) ?? new(WorldMap.SpawnX, WorldMap.SpawnZ + 5, Math.PI / 2); var yard = Yard(home, model); return Fits(yard, model, self) ? yard : Kerb(yard.X, yard.Z, model, self) ?? yard; }
    /// <summary>The nearest free place at the kerb, away from junctions and out of the way of traffic.</summary>
    public Spot? Kerb(double x, double z, CarModel model, int self)
    {
        Spot? best = null; var near = 70d;
        foreach (var r in roads)
        {
            var upright = r.X0 == r.X1; double at = upright ? r.X0 : r.Z0, cross = upright ? x : z, along = upright ? z : x, off = TrafficNetwork.KeepClear(r) is > 0 and var clear ? clear + model.Body.Width / 2 + 0.05 : r.Width / 2 - model.Body.Width / 2 - 0.15; if (Math.Abs(at - cross) > 60) continue;
            foreach (var side in new[] { -1, 1 }) for (var k = -40; k <= 40; k += 2)
            {
                double a = along + k, c = at + side * off, away = Math.Sqrt(k * k + (c - cross) * (c - cross)); if (away >= near || a < (upright ? r.Z0 : r.X0) + 12 || a > (upright ? r.Z1 : r.X1) - 12) continue;
                if (roads.Any(o => (o.X0 == o.X1) != upright && Math.Abs((upright ? o.Z0 : o.X0) - a) < o.Width / 2 + 14 && (upright ? c > o.X0 && c < o.X1 : c > o.Z0 && c < o.Z1))) continue;
                // Traffic keeps right: +z side drives east, -x side drives south.
                var s = upright ? new Spot(c, a, side < 0 ? 0 : Math.PI) : new Spot(a, c, side > 0 ? Math.PI / 2 : -Math.PI / 2); if (Fits(s, model, self)) (best, near) = (s, away);
            }
        }
        return best;
    }
    private void Tow(OwnedCar car)
    {
        foreach (var c in new[] { car.Driver, car.Passenger }) c?.Send(new { t = "notice", text = "Xe đứng giữa đường quá lâu nên đã được kéo về chỗ đỗ của chủ xe." });
        PutDown(car, HomeSpot(car.Home, car.Body.Model, car.Id));
    }

    private async Task SaveAsync((Guid Key, double X, double Z, double Yaw, bool Locked, double Fuel)[] list)
    {
        try { await using var db = await source.OpenConnectionAsync(); await db.ExecuteAsync("UPDATE vehicles SET x = @X, z = @Z, yaw = @Yaw, is_locked = @Locked, fuel = @Fuel WHERE id = @Key", list.Select(c => new { c.X, c.Z, c.Yaw, c.Locked, c.Fuel, c.Key })); }
        catch (Exception e) { logger.LogError(e, "Cars could not be saved"); }
    }
    /// <summary>When the server stops, cars stay where they are.</summary>
    public Task SaveAllAsync() => SaveAsync(cars.Values.Where(c => c.Unsaved).Select(c => (c.Key, c.Body.X, c.Body.Z, c.Body.Yaw, c.Locked, c.Owned)).ToArray());
}
