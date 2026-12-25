using Dapper;
using Npgsql;
using Realm.Api.Characters;
using Realm.Api.Common;
using Realm.Api.Homes;
using Realm.Api.Jobs;
using Realm.Api.Realtime;
using Realm.Domain;

namespace Realm.Api.Vehicles;

public sealed record BuyVehicleRequest(string? Model, int Color);
public sealed record FetchVehicleRequest(string? To);

/// <summary>Buying, selling and fetching cars. Money moves in the ledger; where a car stands is decided on the simulation loop.</summary>
public sealed class VehicleService(NpgsqlDataSource source, Garage garage, HomeService homes, WorldServer world)
{
    private const int ResalePercent = 60;
    private const long DeliveryFee = 500;
    private sealed record ModelRow { public string Code { get; init; } = ""; public string Name { get; init; } = ""; public string Description { get; init; } = ""; public long Price { get; init; } }
    private sealed record CarRow { public Guid Id { get; init; } public int Number { get; init; } public string ModelCode { get; init; } = ""; public string Name { get; init; } = ""; public int Color { get; init; } public long Price { get; init; } public DateTime AcquiredAt { get; init; } }

    public async Task<object> ViewAsync(Guid userId, Guid characterId)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, characterId);
        var models = (await db.QueryAsync<ModelRow>("SELECT code, name, description, price FROM vehicle_models ORDER BY sort_order")).Select(m => { var d = CarModel.Of(m.Code); return new { m.Code, m.Name, m.Description, m.Price, topKmh = Math.Round(d.Top * 3.6), d.Body.Length }; });
        var row = await MineAsync(db, characterId); object? car = null;
        if (row is not null)
        {
            var now = await garage.Ask(() => garage.Of(characterId) is { } c ? new { c.Body.X, c.Body.Z, c.Locked, inUse = c.Driver is not null || c.Passenger is not null } : null);
            car = new { row.Number, model = row.ModelCode, row.Name, row.Color, row.AcquiredAt, resale = Resale(row.Price), position = now is null ? null : new { now.X, now.Z }, locked = now?.Locked ?? true, inUse = now?.inUse ?? false };
        }
        return new { models, deliveryFee = DeliveryFee, car };
    }
    private static long Resale(long price) => price * ResalePercent / 100;
    private static Task<CarRow?> MineAsync(NpgsqlConnection db, Guid characterId, bool hold = false) => db.QuerySingleOrDefaultAsync<CarRow?>("SELECT v.id, v.number, v.model_code, m.name, v.color::int, m.price, v.acquired_at FROM vehicles v JOIN vehicle_models m ON m.code = v.model_code WHERE v.character_id = @characterId AND v.sold_at IS NULL" + (hold ? " FOR UPDATE OF v" : ""), new { characterId });

    public async Task BuyAsync(Guid userId, Guid characterId, BuyVehicleRequest request, string key, string? ip)
    {
        CheckKey(key); if (request.Color is < 0 or >= Traffic.Colors) throw AppException.Invalid("Choose one of the eight colours.");
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, characterId);
        var model = await db.QuerySingleOrDefaultAsync<ModelRow>("SELECT code, name, description, price FROM vehicle_models WHERE code = @code", new { code = request.Model ?? "" }) ?? throw AppException.NotFound("Vehicle model");
        var home = await homes.LotAsync(userId); var kind = CarModel.Of(model.Code); var at = await garage.Ask(() => garage.HomeSpot(home, kind, -1));
        await using var tx = await db.BeginTransactionAsync();
        if (!await PayAsync(db, userId, characterId, "purchase", key, "Mua xe " + model.Name, -model.Price)) return;
        CarRow row;
        try { row = await db.QuerySingleAsync<CarRow>("INSERT INTO vehicles(character_id, model_code, color, x, z, yaw) VALUES (@characterId, @Code, @Color, @X, @Z, @Yaw) RETURNING id, number", new { characterId, model.Code, request.Color, at.X, at.Z, at.Yaw }); }
        catch (PostgresException e) when (e.ConstraintName == "ux_vehicles_owner") { throw AppException.Conflict("already_owned", "Bạn đã có xe. Bán xe cũ trước khi mua xe mới."); }
        await Audit.WriteAsync(db, userId, "vehicle.buy", "vehicle", row.Id.ToString(), ip, new { model.Code, model.Price });
        await tx.CommitAsync(); await garage.AddAsync(row.Number, row.Id, characterId, home, model.Code, request.Color, at);
    }

    public async Task SellAsync(Guid userId, Guid characterId, string key, string? ip)
    {
        CheckKey(key); await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, characterId);
        await using var tx = await db.BeginTransactionAsync(); var row = await MineAsync(db, characterId, true);
        if (row is null) { if (await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM ledger_transactions WHERE idempotency_scope = @scope AND idempotency_key = @key AND kind = 'vehicle_sale')", new { scope = $"user:{userId}", key })) return; throw AppException.NotFound("Vehicle"); }
        if (await garage.Ask(() => garage.Of(characterId) is { } c && (c.Driver is not null || c.Passenger is not null))) throw AppException.Conflict("in_use", "Trong xe đang có người, chưa bán được.");
        if (!await PayAsync(db, userId, characterId, "vehicle_sale", key, "Bán xe " + row.Name, Resale(row.Price))) return;
        await db.ExecuteAsync("UPDATE vehicles SET sold_at = now() WHERE id = @Id", new { row.Id }); await Audit.WriteAsync(db, userId, "vehicle.sell", "vehicle", row.Id.ToString(), ip, new { amount = Resale(row.Price) });
        await tx.CommitAsync(); await garage.Ask(() => { garage.Remove(characterId); return true; });
    }

    /// <summary>Home is free; delivery to the street where the owner stands costs a small fee.</summary>
    public async Task FetchAsync(Guid userId, Guid characterId, string? to, string key)
    {
        CheckKey(key); if (to is not ("home" or "here")) throw AppException.Invalid("'to' must be 'home' or 'here'.");
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, characterId); if (await MineAsync(db, characterId) is null) throw AppException.NotFound("Vehicle");
        var home = await homes.LotAsync(userId); var here = to == "here" ? world.WhereIs(characterId) ?? throw AppException.Conflict("not_in_city", "Bạn phải đang ở trong thành phố.") : default;
        await using var tx = await db.BeginTransactionAsync(); if (to == "here" && !await PayAsync(db, userId, characterId, "purchase", key, "Giao xe tận nơi", -DeliveryFee)) return;
        // The place is found and taken in one go, before the fee is final: no place, no fee.
        await garage.Ask(() =>
        {
            var car = garage.Of(characterId) ?? throw AppException.NotFound("Vehicle"); if (car.Driver is not null || car.Passenger is not null) throw AppException.Conflict("in_use", "Trong xe đang có người.");
            var spot = to == "home" ? garage.HomeSpot(home, car.Body.Model, car.Id) : garage.Kerb(here.X, here.Z, car.Body.Model, car.Id) ?? throw AppException.Conflict("no_place", "Quanh đây không còn chỗ đỗ. Hãy ra gần đường lớn hơn."); garage.PutDown(car, spot); return true;
        });
        await tx.CommitAsync();
    }

    private static void CheckKey(string key) { if (key.Length is < 8 or > 90) throw AppException.Invalid("Header 'Idempotency-Key' must have 8-90 characters."); }
    /// <summary>Moves money between the wallet and the city, which owns the car dealer. False when exactly this was already paid.</summary>
    private static async Task<bool> PayAsync(NpgsqlConnection db, Guid userId, Guid characterId, string kind, string key, string description, long amount)
    {
        if (await JobService.TransferAsync(db, userId, characterId, amount, kind, key, description) is not null) return true;
        if (await db.ExecuteScalarAsync<string>("SELECT kind || ':' || description FROM ledger_transactions WHERE idempotency_scope = @scope AND idempotency_key = @key", new { scope = $"user:{userId}", key }) == $"{kind}:{description}") return false;
        throw AppException.Conflict("idempotency_mismatch", "This Idempotency-Key was used for a different request.");
    }
}

public static class VehicleEndpoints
{
    public static void MapVehicles(this RouteGroupBuilder api)
    {
        static string Key(HttpContext h) => h.Request.Headers["Idempotency-Key"].ToString(); var car = api.MapGroup("/characters/{id:guid}/vehicle");
        car.MapGet("/", async (Guid id, VehicleService s, HttpContext h) => Reply.Ok(await s.ViewAsync(h.User.UserId(), id)));
        car.MapPost("/buy", async (Guid id, BuyVehicleRequest r, VehicleService s, HttpContext h) => { await s.BuyAsync(h.User.UserId(), id, r, Key(h), h.Ip()); return Reply.Ok(await s.ViewAsync(h.User.UserId(), id)); });
        car.MapPost("/sell", async (Guid id, VehicleService s, HttpContext h) => { await s.SellAsync(h.User.UserId(), id, Key(h), h.Ip()); return Reply.Ok(await s.ViewAsync(h.User.UserId(), id)); });
        car.MapPost("/fetch", async (Guid id, FetchVehicleRequest r, VehicleService s, HttpContext h) => { await s.FetchAsync(h.User.UserId(), id, r.To, Key(h)); return Reply.Ok(await s.ViewAsync(h.User.UserId(), id)); });
    }
}
