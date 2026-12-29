using Dapper;
using Npgsql;
using Realm.Api.Characters;
using Realm.Api.Common;
using Realm.Api.Jobs;
using Realm.Api.Realtime;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.Vehicles;

public sealed record RepairRequest(bool Fast, long ExpectedCost);

/// <summary>The repair garage: what is broken, what it costs, and the work, which takes real time unless one pays for speed.</summary>
public sealed class Repairs(WorldMap map, Garage garage, NpgsqlDataSource source, IConfiguration settings)
{
    public const int FastPercent = 160, FastSeconds = 6; private const long TowFee = 1500;
    private static bool Inside(Lot l, double x, double z, double spare) { var b = l.Bounds; return x > b.X0 - spare && x < b.X1 + spare && z > b.Z0 - spare && z < b.Z1 + spare; }
    public Lot? Place(double x, double z, double spare = 4) => map.Lots.FirstOrDefault(l => l.Kind == "garage" && Inside(l, x, z, spare));
    private int Seconds(CarDamage d) => (int)Math.Ceiling(d.Seconds * settings.GetValue("Realm:RepairPace", 1.0));

    public async Task<object> ViewAsync(Guid userId, Guid id)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id); var at = map.Lots.FirstOrDefault(l => l.Kind == "garage");
        var crashes = await db.QueryAsync("SELECT against, speed::float8 AS speed, blame::float8 AS blame, own_cost AS own, other_cost AS other, settled, fine_id IS NOT NULL AS owed, happened_at AS at FROM vehicle_crashes WHERE character_id = @id ORDER BY happened_at DESC LIMIT 8", new { id });
        var car = await garage.Ask(() => garage.Of(id) is { } c ? new { parts = CarDamage.Names.Select((name, i) => new { name, value = c.Damage.Parts[i] }), level = c.Damage.Level, state = CarDamage.Levels[c.Damage.Level], cost = 0L, fast = 0L, seconds = Seconds(c.Damage), fastSeconds = FastSeconds, here = Place(c.Body.X, c.Body.Z) is not null, until = c.RepairUntil, driving = c.Driver is not null } : null);
        return new { car, tow = TowFee, garage = at is null ? null : new { name = at.Name, x = (at.Bounds.X0 + at.Bounds.X1) / 2, z = at.Building is { Facing: < 0 } ? at.Bounds.Z0 + 6 : at.Bounds.Z1 - 6 }, crashes };
    }
    public async Task StartAsync(Guid userId, Guid id, RepairRequest r, string key, string? ip)
    {
        if (key.Length is < 8 or > 90) throw AppException.Invalid("Header 'Idempotency-Key' must have 8-90 characters."); await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id); await using var tx = await db.BeginTransactionAsync();
        await db.ExecuteAsync("SELECT 1 FROM vehicles WHERE character_id = @id AND category = 'car' AND sold_at IS NULL FOR UPDATE", new { id });
        if (await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM ledger_transactions WHERE idempotency_scope = @scope AND idempotency_key = @key) OR EXISTS (SELECT 1 FROM audit_logs WHERE actor_user_id = @userId AND action = 'vehicle.repair' AND data->>'idempotencyKey' = @key)", new { scope = $"user:{userId}", userId, key })) return;
        var (car, cost, seconds) = await garage.Ask(() =>
        {
            var c = garage.Of(id) ?? throw AppException.NotFound("Vehicle"); if (c.RepairUntil is not null) throw AppException.Conflict("repairing", "Xe đang được sửa rồi."); if (!c.Damage.Any) throw AppException.Conflict("whole", "Xe không hỏng gì cả."); if (Place(c.Body.X, c.Body.Z) is null) throw AppException.Conflict("not_here", "Hãy đưa xe vào sân gara trước đã."); if (Math.Abs(c.Body.Speed) > 0.3) throw AppException.Conflict("moving", "Dừng hẳn xe rồi mới sửa được.");
            return (c, 0L, r.Fast ? FastSeconds : Seconds(c.Damage));
        });
        if (cost > r.ExpectedCost) throw AppException.Conflict("price_changed", $"Giá sửa giờ là {cost / 100m:0.##} RC. Hãy xem lại.");
        if (cost > 0 && await JobService.TransferAsync(db, userId, id, -cost, "purchase", key, r.Fast ? "Sửa xe nhanh ở gara" : "Sửa xe ở gara") is null) return; var until = DateTimeOffset.UtcNow.AddSeconds(seconds);
        await db.ExecuteAsync("UPDATE vehicles SET repair_until = @until WHERE id = @Key", new { until, car.Key }); await Audit.WriteAsync(db, userId, "vehicle.repair", "vehicle", car.Key.ToString(), ip, new { cost, r.Fast, idempotencyKey = key, car.Damage.Parts }); await tx.CommitAsync();
        await garage.Ask(() => { garage.Rest(car, until); return true; });
    }
    /// <summary>A lorry brings the car to the garage, wherever it broke down.</summary>
    public async Task TowAsync(Guid userId, Guid id, string key)
    {
        if (key.Length is < 8 or > 90) throw AppException.Invalid("Header 'Idempotency-Key' must have 8-90 characters."); await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id); var lot = map.Lots.FirstOrDefault(l => l.Kind == "garage") ?? throw AppException.NotFound("Garage"); await using var tx = await db.BeginTransactionAsync(); if (await JobService.TransferAsync(db, userId, id, -TowFee, "purchase", key, "Kéo xe tới gara") is null) return;
        await garage.Ask(() => { var c = garage.Of(id) ?? throw AppException.NotFound("Vehicle"); if (c.Driver is not null || c.Passenger is not null || c.Guest is not null) throw AppException.Conflict("in_use", "Trong xe đang có người hoặc khách."); if (c.RepairUntil is not null) throw AppException.Conflict("repairing", "Xe đang được sửa rồi."); garage.PutDown(c, garage.Bay(lot, c.Body.Model, c.Id) ?? throw AppException.Conflict("no_place", "Sân gara đang kín chỗ.")); return true; }); await tx.CommitAsync();
    }
}

public static class RepairEndpoints
{
    public static void MapRepairs(this RouteGroupBuilder api)
    {
        static string Key(HttpContext h) => h.Request.Headers["Idempotency-Key"].ToString(); var me = api.MapGroup("/characters/{id:guid}/vehicle/repair");
        me.MapGet("", async (Guid id, Repairs s, HttpContext h) => Reply.Ok(await s.ViewAsync(h.User.UserId(), id)));
        me.MapPost("", async (Guid id, RepairRequest r, Repairs s, HttpContext h) => { await s.StartAsync(h.User.UserId(), id, r, Key(h), h.Ip()); return Reply.Ok(await s.ViewAsync(h.User.UserId(), id)); });
        me.MapPost("/tow", async (Guid id, Repairs s, HttpContext h) => { await s.TowAsync(h.User.UserId(), id, Key(h)); return Reply.Ok(await s.ViewAsync(h.User.UserId(), id)); });
    }
}
