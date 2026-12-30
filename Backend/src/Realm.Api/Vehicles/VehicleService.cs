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
public sealed record FetchVehicleRequest(string? To, string? Category = "car");
public sealed record SellVehicleRequest(string? Category = "car");

/// <summary>Buying, selling and fetching cars, bicycles and motorbikes. Money moves in the ledger; positions live on the simulation loop.</summary>
public sealed class VehicleService(NpgsqlDataSource source, Garage garage, BicycleFleet bicycles, HomeService homes, WorldServer world)
{
    private const int ResalePercent = 60;
    private const long CarDeliveryFee = 500;
    private const long BikeDeliveryFee = 100;
    private const long MotoDeliveryFee = 250;
    private sealed record ModelRow { public string Code { get; init; } = ""; public string Name { get; init; } = ""; public string Description { get; init; } = ""; public string Category { get; init; } = "car"; public bool Available { get; init; } = true; public long Price { get; init; } }
    private sealed record VehicleRow { public Guid Id { get; init; } public int Number { get; init; } public string ModelCode { get; init; } = ""; public string Name { get; init; } = ""; public string Category { get; init; } = "car"; public int Color { get; init; } public long Price { get; init; } public DateTime AcquiredAt { get; init; } public short[] Damage { get; init; } = []; }

    public async Task<object> ViewAsync(Guid userId, Guid characterId)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, characterId);
        var models = (await db.QueryAsync<ModelRow>("SELECT code, name, description, category, available, price FROM vehicle_models ORDER BY sort_order")).Select(m =>
        {
            if (m.Category != "car")
            {
                var d = BikeModel.Of(m.Code);
                return new { m.Code, m.Name, m.Description, m.Category, m.Available, m.Price, topKmh = Math.Round(d.Top * 3.6), length = d.Moto ? 1.5 : Bicycle.Length };
            }
            var c = CarModel.Of(m.Code);
            return new { m.Code, m.Name, m.Description, m.Category, m.Available, m.Price, topKmh = Math.Round(c.Top * 3.6), length = c.Body.Length };
        });

        var carRow = await MineAsync(db, characterId, "car");
        object? car = null;
        if (carRow is not null)
        {
            var now = await garage.Ask(() => garage.Of(characterId) is { } c ? new { c.Body.X, c.Body.Z, c.Locked, inUse = c.Driver is not null || c.Passenger is not null } : null);
            car = new { carRow.Number, model = carRow.ModelCode, carRow.Name, carRow.Color, carRow.AcquiredAt, resale = Resale(carRow), position = now is null ? null : new { now.X, now.Z }, locked = now?.Locked ?? true, inUse = now?.inUse ?? false };
        }

        object? bike = await WheelsAsync("bicycle"), moto = await WheelsAsync("motorbike");
        async Task<object?> WheelsAsync(string category)
        {
            if (await MineAsync(db, characterId, category) is not { } row) return null;
            var now = await garage.Ask(() => bicycles.Of(characterId, category == "motorbike") is { } b ? new { b.State.X, b.State.Z, inUse = b.Rider is not null } : null);
            return new { row.Number, model = row.ModelCode, row.Name, row.Color, row.AcquiredAt, resale = Resale(row.Price), position = now is null ? null : new { now.X, now.Z }, inUse = now?.inUse ?? false };
        }

        return new { models, deliveryFee = CarDeliveryFee, bikeDeliveryFee = BikeDeliveryFee, motoDeliveryFee = MotoDeliveryFee, paintFee = PaintFee, car, bike, moto };
    }

    private static long Resale(long price) => price * ResalePercent / 100;
    /// <summary>The dealer takes off what the repair would cost, so nobody earns on an accident by selling the wreck.</summary>
    private static long Resale(VehicleRow car) => Math.Max(car.Price / 20, Resale(car.Price) - new CarDamage([.. car.Damage.Select(d => (int)d)]).Cost(car.Price));
    private static Task<VehicleRow?> MineAsync(NpgsqlConnection db, Guid characterId, string category, bool hold = false) =>
        db.QuerySingleOrDefaultAsync<VehicleRow?>(
            "SELECT v.id, v.number, v.model_code, m.name, v.category, v.color::int, m.price, v.acquired_at, v.damage " +
            "FROM vehicles v JOIN vehicle_models m ON m.code = v.model_code " +
            "WHERE v.character_id = @characterId AND v.category = @category AND v.sold_at IS NULL" + (hold ? " FOR UPDATE OF v" : ""),
            new { characterId, category });

    public async Task BuyAsync(Guid userId, Guid characterId, BuyVehicleRequest request, string key, string? ip)
    {
        CheckKey(key); await AcquireAsync(userId, characterId, request, (db, text, price) => PayAsync(db, userId, characterId, "purchase", key, text, -price), ip);
    }
    /// <summary>A vehicle that was won or paid for with a bundle: the voucher takes the place of the money, and is used up only when the vehicle really stands there.</summary>
    public async Task UnwrapAsync(Guid userId, Guid characterId, Guid voucher, int color, string? ip)
    {
        string? model; await using (var db = await source.OpenConnectionAsync()) { await CharacterService.EnsureOwnedAsync(db, userId, characterId); model = await db.ExecuteScalarAsync<string?>("SELECT model_code FROM vehicle_vouchers WHERE id = @voucher AND character_id = @characterId AND used_at IS NULL", new { voucher, characterId }); }
        if (model is null) throw AppException.NotFound("Voucher");
        await AcquireAsync(userId, characterId, new BuyVehicleRequest(model, color), async (db, _, _) => await db.ExecuteAsync("UPDATE vehicle_vouchers SET used_at = now() WHERE id = @voucher AND character_id = @characterId AND used_at IS NULL", new { voucher, characterId }) == 1, ip);
    }
    /// <param name="pay">Takes the price inside the transaction; false when this was done before, and then nothing happens.</param>
    private async Task AcquireAsync(Guid userId, Guid characterId, BuyVehicleRequest request, Func<NpgsqlConnection, string, long, Task<bool>> pay, string? ip)
    {
        if (request.Color is < 0 or >= Traffic.Colors) throw AppException.Invalid("Choose one of the eight colours.");
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, characterId);
        var model = await db.QuerySingleOrDefaultAsync<ModelRow>("SELECT code, name, description, category, available, price FROM vehicle_models WHERE code = @code", new { code = request.Model ?? "" }) ?? throw AppException.NotFound("Vehicle model");
        if (!model.Available) throw AppException.Conflict("coming_soon", "Mẫu xe này sắp ra mắt.");
        await Safety.PoliceDesk.EnsureCleanAsync(db, characterId); var home = await homes.LotAsync(userId);

        if (model.Category != "car")
        {
            var at = await garage.Ask(() => bicycles.HomeSpot(home));
            await using var tx = await db.BeginTransactionAsync();
            if (!await pay(db, $"Mua {Named(model.Category)} {model.Name}", model.Price)) return;
            VehicleRow row;
            try { row = await db.QuerySingleAsync<VehicleRow>("INSERT INTO vehicles(character_id, model_code, category, color, x, z, yaw) VALUES (@characterId, @Code, @Category, @Color, @X, @Z, @Yaw) RETURNING id, number", new { characterId, model.Code, model.Category, request.Color, at.X, at.Z, at.Yaw }); }
            catch (PostgresException e) when (e.ConstraintName is "ux_vehicles_owner_category" or "ux_vehicles_owner") { throw AppException.Conflict("already_owned", $"Bạn đã có {Named(model.Category)}. Bán xe cũ trước khi mua xe mới."); }
            await Audit.WriteAsync(db, userId, "vehicle.buy", model.Category, row.Id.ToString(), ip, new { model.Code, model.Price });
            await tx.CommitAsync();
            await garage.Ask(() => { bicycles.Add(row.Number, row.Id, characterId, home, model.Code, request.Color, at); return true; });
            return;
        }

        var kind = CarModel.Of(model.Code);
        var carAt = await garage.Ask(() => garage.HomeSpot(home, kind, -1));
        await using var ctx = await db.BeginTransactionAsync();
        if (!await pay(db, "Mua xe " + model.Name, model.Price)) return;
        VehicleRow carRow;
        try { carRow = await db.QuerySingleAsync<VehicleRow>("INSERT INTO vehicles(character_id, model_code, category, color, x, z, yaw) VALUES (@characterId, @Code, 'car', @Color, @X, @Z, @Yaw) RETURNING id, number", new { characterId, model.Code, request.Color, carAt.X, carAt.Z, carAt.Yaw }); }
        catch (PostgresException e) when (e.ConstraintName is "ux_vehicles_owner_category" or "ux_vehicles_owner") { throw AppException.Conflict("already_owned", "Bạn đã có ô tô. Bán xe cũ trước khi mua xe mới."); }
        await Audit.WriteAsync(db, userId, "vehicle.buy", "vehicle", carRow.Id.ToString(), ip, new { model.Code, model.Price });
        await ctx.CommitAsync();
        await garage.AddAsync(carRow.Number, carRow.Id, characterId, home, model.Code, request.Color, carAt, model.Price);
    }

    public async Task SellAsync(Guid userId, Guid characterId, string? category, string key, string? ip)
    {
        CheckKey(key);
        var cat = NormalizeCategory(category);
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, characterId);
        await using var tx = await db.BeginTransactionAsync();
        var row = await MineAsync(db, characterId, cat, true);
        if (row is null) { if (await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM ledger_transactions WHERE idempotency_scope = @scope AND idempotency_key = @key AND kind = 'vehicle_sale')", new { scope = $"user:{userId}", key })) return; throw AppException.NotFound("Vehicle"); }
        if (cat != "car")
        {
            if (await garage.Ask(() => bicycles.Of(characterId, cat == "motorbike") is { } e && (e.Rider is not null || e.Pillion is not null || e.Guest is not null))) throw AppException.Conflict("in_use", "Bạn đang đi hoặc chở người trên xe, hãy xuống xe trước khi bán.");
            if (!await PayAsync(db, userId, characterId, "vehicle_sale", key, $"Bán {Named(cat)} {row.Name}", Resale(row.Price))) return;
            await db.ExecuteAsync("UPDATE vehicles SET sold_at = now() WHERE id = @Id", new { row.Id });
            await Audit.WriteAsync(db, userId, "vehicle.sell", cat, row.Id.ToString(), ip, new { amount = Resale(row.Price) });
            await tx.CommitAsync();
            await garage.Ask(() => { bicycles.Remove(characterId, cat == "motorbike"); return true; });
            return;
        }
        if (await garage.Ask(() => garage.Of(characterId) is { } c && (c.Driver is not null || c.Passenger is not null || c.Guest is not null))) throw AppException.Conflict("in_use", "Trong xe đang có người hoặc khách, chưa bán được.");
        if (!await PayAsync(db, userId, characterId, "vehicle_sale", key, "Bán xe " + row.Name, Resale(row))) return;
        await db.ExecuteAsync("UPDATE vehicles SET sold_at = now() WHERE id = @Id", new { row.Id });
        await Audit.WriteAsync(db, userId, "vehicle.sell", "vehicle", row.Id.ToString(), ip, new { amount = Resale(row) });
        await tx.CommitAsync();
        await garage.Ask(() => { garage.Remove(characterId); return true; });
    }

    /// <summary>Home is free; delivery to the street where the owner stands costs a small fee.</summary>
    public async Task FetchAsync(Guid userId, Guid characterId, string? to, string? category, string key)
    {
        CheckKey(key);
        if (to is not ("home" or "here")) throw AppException.Invalid("'to' must be 'home' or 'here'.");
        var cat = NormalizeCategory(category);
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, characterId);
        if (await MineAsync(db, characterId, cat) is null) throw AppException.NotFound("Vehicle");
        var home = await homes.LotAsync(userId);
        var here = to == "here" ? world.WhereIs(characterId) ?? throw AppException.Conflict("not_in_city", "Bạn phải đang ở trong thành phố.") : default;
        var fee = cat == "bicycle" ? BikeDeliveryFee : cat == "motorbike" ? MotoDeliveryFee : CarDeliveryFee;
        await using var tx = await db.BeginTransactionAsync();
        if (to == "here" && !await PayAsync(db, userId, characterId, "purchase", key, cat != "car" ? $"Giao {Named(cat)} tận nơi" : "Giao xe tận nơi", -fee)) return;

        if (cat != "car")
        {
            await garage.Ask(() =>
            {
                var bike = bicycles.Of(characterId, cat == "motorbike") ?? throw AppException.NotFound("Vehicle");
                if (bike.Rider is not null || bike.Pillion is not null || bike.Guest is not null) throw AppException.Conflict("in_use", "Xe đang có người hoặc khách.");
                var spot = to == "home" ? bicycles.HomeSpot(home) : cat == "motorbike" && garage.Kerb(here.X, here.Z, CarModel.All[0], -1) is { } street ? street : bicycles.Kerb(here.X, here.Z) ?? throw AppException.Conflict("no_place", "Quanh đây không còn chỗ đỗ.");
                bicycles.PutDown(bike, spot);
                return true;
            });
            await tx.CommitAsync();
            return;
        }

        await garage.Ask(() =>
        {
            var car = garage.Of(characterId) ?? throw AppException.NotFound("Vehicle");
            if (car.Driver is not null || car.Passenger is not null || car.Guest is not null) throw AppException.Conflict("in_use", "Trong xe đang có người hoặc khách.");
            if (car.RepairUntil is not null) throw AppException.Conflict("repairing", "Xe đang được sửa ở gara.");
            var spot = to == "home" ? garage.HomeSpot(home, car.Body.Model, car.Id) : garage.Kerb(here.X, here.Z, car.Body.Model, car.Id) ?? throw AppException.Conflict("no_place", "Quanh đây không còn chỗ đỗ. Hãy ra gần đường lớn hơn.");
            garage.PutDown(car, spot);
            return true;
        });
        await tx.CommitAsync();
    }

    public const long PaintFee = 3_000;
    /// <summary>A new colour for one of the vehicles. Nobody may be sitting on it.</summary>
    public async Task PaintAsync(Guid userId, Guid characterId, string? category, int color, string key, string? ip)
    {
        CheckKey(key); if (color is < 0 or >= Traffic.Colors) throw AppException.Invalid("Choose one of the eight colours."); var cat = NormalizeCategory(category); await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, characterId); await using var tx = await db.BeginTransactionAsync();
        var row = await MineAsync(db, characterId, cat, true) ?? throw AppException.NotFound("Vehicle"); if (!await PayAsync(db, userId, characterId, "purchase", key, "Sơn lại " + row.Name, -PaintFee)) return; if (row.Color == color) throw AppException.Conflict("same_color", "Xe đang có đúng màu này rồi.");
        await garage.Ask(() => { var used = cat == "car" ? garage.Of(characterId) is { } c && (c.Driver is not null || c.Passenger is not null) : bicycles.Of(characterId, cat == "motorbike")?.Rider is not null; if (used) throw AppException.Conflict("in_use", "Xuống xe rồi mới sơn được."); return true; });
        await db.ExecuteAsync("UPDATE vehicles SET color = @color WHERE id = @Id", new { color, row.Id }); await Audit.WriteAsync(db, userId, "vehicle.paint", cat, row.Id.ToString(), ip, new { color }); await tx.CommitAsync();
        await garage.Ask(() => { if (cat == "car") { if (garage.Of(characterId) is { } c) c.Color = color; } else if (bicycles.Of(characterId, cat == "motorbike") is { } b) b.State.Color = color; return true; });
    }

    private static string NormalizeCategory(string? c) => c is "bicycle" or "motorbike" ? c : "car";
    private static string Named(string category) => category == "motorbike" ? "xe máy" : "xe đạp";
    private static void CheckKey(string key) { if (key.Length is < 8 or > 90) throw AppException.Invalid("Header 'Idempotency-Key' must have 8-90 characters."); }
    private static async Task<bool> PayAsync(NpgsqlConnection db, Guid userId, Guid characterId, string kind, string key, string description, long amount)
    {
        if (await JobService.TransferAsync(db, userId, characterId, amount, kind, key, description) is not null) return true;
        if (await db.ExecuteScalarAsync<string>("SELECT kind || ':' || description FROM ledger_transactions WHERE idempotency_scope = @scope AND idempotency_key = @key", new { scope = $"user:{userId}", key }) == $"{kind}:{description}") return false;
        throw AppException.Conflict("idempotency_mismatch", "This Idempotency-Key was used for a different request.");
    }
}

public sealed record PaintRequest(string? Category, int Color);

public static class VehicleEndpoints
{
    public static void MapVehicles(this RouteGroupBuilder api)
    {
        static string Key(HttpContext h) => h.Request.Headers["Idempotency-Key"].ToString();
        var car = api.MapGroup("/characters/{id:guid}/vehicle");
        car.MapGet("/", async (Guid id, VehicleService s, HttpContext h) => Reply.Ok(await s.ViewAsync(h.User.UserId(), id)));
        car.MapPost("/buy", async (Guid id, BuyVehicleRequest r, VehicleService s, HttpContext h) => { await s.BuyAsync(h.User.UserId(), id, r, Key(h), h.Ip()); return Reply.Ok(await s.ViewAsync(h.User.UserId(), id)); });
        car.MapPost("/sell", async (Guid id, string? category, VehicleService s, HttpContext h) => { await s.SellAsync(h.User.UserId(), id, category, Key(h), h.Ip()); return Reply.Ok(await s.ViewAsync(h.User.UserId(), id)); });
        car.MapPost("/paint", async (Guid id, PaintRequest r, VehicleService s, HttpContext h) => { await s.PaintAsync(h.User.UserId(), id, r.Category, r.Color, Key(h), h.Ip()); return Reply.Ok(await s.ViewAsync(h.User.UserId(), id)); });
        car.MapPost("/fetch", async (Guid id, FetchVehicleRequest r, VehicleService s, HttpContext h) => { await s.FetchAsync(h.User.UserId(), id, r.To, r.Category, Key(h)); return Reply.Ok(await s.ViewAsync(h.User.UserId(), id)); });
    }
}
