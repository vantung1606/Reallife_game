using Dapper;
using Npgsql;
using Realm.Api.Characters;
using Realm.Api.Common;
using Realm.Api.Jobs;
using Realm.Api.Realtime;
using Realm.Domain;

namespace Realm.Api.Vehicles;

/// <param name="To">Percent of the tank to fill up to.</param>
/// <param name="Can">Instead of the pump: somebody brings a can to where the car ran dry.</param>
public sealed record FuelRequest(double To, long ExpectedCost, bool Can = false);

/// <summary>Petrol: how much is left, and paying for more. How it is used up is in Garage; the prices are in PetrolGround.</summary>
public sealed class Fuel(Garage garage, NpgsqlDataSource source, ILogger<Fuel> logger)
{
    /// <summary>The action key at the counter of the shop.</summary>
    public bool Use(Client c, Action<ParkStation, double, string, Action> begin)
    {
        if (PetrolGround.StationAt(c.Actor.X, c.Actor.Z) is not { } s) return false; if (s.Action == "petrol") { c.Send(new { t = "open", panel = "petrol" }); return true; }
        begin(s, 3, "eat", () => c.Run(logger, async () =>
        {
            await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync(); await JobService.TransferAsync(db, c.UserId, c.CharacterId, -PetrolGround.Snack, "purchase", "snack:" + Guid.NewGuid(), "Bánh mì và nước ở trạm xăng"); await tx.CommitAsync();
            return () => { Activities.Feel(c, c.Needs.Plus(satiety: 32, hydration: 38, mood: 2)); c.Send(new { t = "money" }); };
        })); return true;
    }
    public async Task<object> ViewAsync(Guid userId, Guid id)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id);
        var car = await garage.Ask(() => garage.Of(id) is { } c ? new { left = Math.Round(c.Fuel, 1), litres = c.Body.Model.Tank, range = Math.Round(c.Body.Model.Range * c.Fuel / 100), full = c.Body.Model.Range, atPump = PetrolGround.AtPump(c.Body.X, c.Body.Z), filling = c.Filling, still = Math.Abs(c.Body.Speed) < 0.3, x = c.Body.X, z = c.Body.Z } : null);
        return new { car, perLitre = PetrolGround.PerLitre, low = PetrolGround.Low, flow = PetrolGround.Flow, can = PetrolGround.Can, canFills = PetrolGround.CanFills };
    }
    public async Task FillAsync(Guid userId, Guid id, FuelRequest r, string key, string? ip)
    {
        if (key.Length is < 8 or > 90) throw AppException.Invalid("Header 'Idempotency-Key' must have 8-90 characters."); if (!r.Can && r.To is not (> 0 and <= 100)) throw AppException.Invalid("'to' must be a percentage up to 100.");
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id); await using var tx = await db.BeginTransactionAsync();
        await db.ExecuteAsync("SELECT 1 FROM vehicles WHERE character_id = @id AND category = 'car' AND sold_at IS NULL FOR UPDATE", new { id });
        if (await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM ledger_transactions WHERE idempotency_scope = @scope AND idempotency_key = @key)", new { scope = $"user:{userId}", key })) return;
        var (car, to, cost) = await garage.Ask(() =>
        {
            var c = garage.Of(id) ?? throw AppException.NotFound("Vehicle"); if (c.Filling is not null) throw AppException.Conflict("filling", "Xe đang được đổ xăng rồi."); if (Math.Abs(c.Body.Speed) > 0.3) throw AppException.Conflict("moving", "Dừng hẳn xe rồi mới đổ xăng được.");
            if (r.Can) { if (c.Fuel >= PetrolGround.Low) throw AppException.Conflict("enough", "Xe còn đủ xăng để chạy tới trạm."); return (c, Math.Min(100, c.Fuel + PetrolGround.CanFills), PetrolGround.Can); }
            if (!PetrolGround.AtPump(c.Body.X, c.Body.Z)) throw AppException.Conflict("not_here", "Hãy đỗ xe sát cột bơm trước đã."); if (r.To - c.Fuel < 0.5) throw AppException.Conflict("full", "Bình đã có chừng đó xăng rồi."); return (c, r.To, PetrolGround.Cost(r.To - c.Fuel, c.Body.Model));
        });
        if (cost > r.ExpectedCost + 5) throw AppException.Conflict("price_changed", $"Giá giờ là {cost / 100m:0.##} RC. Hãy xem lại.");
        if (await JobService.TransferAsync(db, userId, id, -cost, "purchase", key, r.Can ? "Xăng mang tới tận nơi" : "Đổ xăng") is null) return;
        await db.ExecuteAsync("UPDATE vehicles SET fuel = @to WHERE id = @Key", new { to, car.Key }); await Audit.WriteAsync(db, userId, "vehicle.fuel", "vehicle", car.Key.ToString(), ip, new { cost, to = Math.Round(to, 1), r.Can }); await tx.CommitAsync();
        await garage.Ask(() => { garage.Fill(car, to); return true; });
    }
}

public static class FuelEndpoints
{
    public static void MapFuel(this RouteGroupBuilder api)
    {
        var me = api.MapGroup("/characters/{id:guid}/vehicle/fuel"); me.MapGet("", async (Guid id, Fuel s, HttpContext h) => Reply.Ok(await s.ViewAsync(h.User.UserId(), id)));
        me.MapPost("", async (Guid id, FuelRequest r, Fuel s, HttpContext h) => { await s.FillAsync(h.User.UserId(), id, r, h.Request.Headers["Idempotency-Key"].ToString(), h.Ip()); return Reply.Ok(await s.ViewAsync(h.User.UserId(), id)); });
    }
}
