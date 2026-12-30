using Dapper;
using Npgsql;
using Realm.Api.Business;
using Realm.Api.Characters;
using Realm.Api.Common;
using Realm.Domain;
using Realm.Api.Events;
using Realm.Api.Jobs;
using Realm.Api.Realtime;

namespace Realm.Api.Goods;

public sealed record Good
{
    public string Code { get; init; } = ""; public string Name { get; init; } = ""; public string About { get; init; } = ""; public string Kind { get; init; } = ""; public long Price { get; init; }
    public int Satiety { get; init; } public int Hydration { get; init; } public int Hygiene { get; init; } public int Mood { get; init; } public int Energy { get; init; } public bool Raw { get; init; } public bool InCafe { get; init; } public bool InShop { get; init; } public bool InBar { get; init; }
}
public sealed record BasketLine(string? Code, int Quantity);
/// <param name="Deliver">Brought to wherever the player stands, for a small fee, instead of taken from a counter.</param>
public sealed record BasketRequest(BasketLine[]? Items, long ExpectedTotal, bool Deliver = false);

/// <summary>Food, drink and small things: bought at a counter, carried along, used up.</summary>
public sealed class GoodsService(NpgsqlDataSource source)
{
    public const int Carry = 20; /// <summary>Cents for bringing one order.</summary>
    public const long Delivery = 500; public const string Groceries = "thuc_pham";
    private const string Columns = "g.code, g.name, g.about, g.kind, g.price, g.satiety::int, g.hydration::int, g.hygiene::int, g.mood::int, g.energy::int, g.raw, g.in_cafe, g.in_shop, g.in_bar";
    private Dictionary<string, Good>? catalogue;

    /// <summary>The catalogue changes only with a migration, so it is read once.</summary>
    public async Task<IReadOnlyDictionary<string, Good>> CatalogueAsync()
    {
        if (catalogue is { } known) return known; await using var db = await source.OpenConnectionAsync();
        return catalogue = (await db.QueryAsync<Good>($"SELECT {Columns} FROM goods g ORDER BY sort_order")).ToDictionary(g => g.Code);
    }
    public async Task<IReadOnlyDictionary<string, int>> BagAsync(Guid characterId)
    {
        await using var db = await source.OpenConnectionAsync(); return (await db.QueryAsync<(string, int)>("SELECT good_code, quantity::int FROM character_goods WHERE character_id = @characterId AND quantity > 0", new { characterId })).ToDictionary(p => p.Item1, p => p.Item2);
    }

    /// <param name="style">The kind of room the character stands in, or null outside.</param>
    public async Task BuyAsync(Guid userId, Guid characterId, BasketRequest r, string? style, string key, string? ip)
    {
        if (key.Length is < 8 or > 100) throw AppException.Invalid("Header 'Idempotency-Key' must have 8-100 characters.");
        var lines = Check(r); var all = await CatalogueAsync(); var goods = lines.Select(l => (Good: all.GetValueOrDefault(l.Code ?? "") ?? throw AppException.NotFound("Good"), l.Quantity)).ToArray();
        if (r.Deliver ? goods.Any(g => !(g.Good.InCafe || g.Good.InShop || g.Good.InBar)) : goods.Any(g => !(style == "cafe" && g.Good.InCafe || style == "mall" && g.Good.InShop || style == "bar" && g.Good.InBar || style is "hotel" or "hotelroom" && (g.Good.InCafe || g.Good.InShop || g.Good.InBar)))) throw AppException.Conflict("not_here", "Hãy đứng trong quán, khách sạn hoặc cửa hàng có bán món này.");
        var festival = Festival.At(DateTimeOffset.UtcNow); var total = goods.Sum(g => Festival.Sale(g.Good.Price, festival) * g.Quantity) + (r.Deliver ? Delivery : 0); if (total != r.ExpectedTotal) throw AppException.Conflict("price_changed", "Giá vừa thay đổi. Hãy xem lại.");
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, characterId); await using var tx = await db.BeginTransactionAsync();
        await db.ExecuteAsync("SELECT 1 FROM characters WHERE id = @characterId FOR UPDATE", new { characterId });
        if (await JobService.TransferAsync(db, userId, characterId, -total, "purchase", key, goods.Length == 1 ? $"{goods[0].Good.Name} × {goods[0].Quantity}" : $"Mua {goods.Length} món") is null) return;
        foreach (var (good, quantity) in goods) await PutAsync(db, characterId, good, quantity);
        if (festival is { Kind: Festival.Market }) await Festivals.VisitAsync(db, characterId, festival);
        var hasMeal = goods.Any(g => g.Good.Kind is "food" or "drink");
        await Audit.WriteAsync(db, userId, "goods.buy", "character", characterId.ToString(), ip, new { total, meal = hasMeal }); await tx.CommitAsync();
    }

    internal static BasketLine[] Check(BasketRequest r)
    {
        var lines = r.Items ?? []; return lines.Length is 0 or > 20 || lines.Any(l => l.Quantity is < 1 or > Carry) || lines.Select(l => l.Code).Distinct().Count() != lines.Length ? throw AppException.Invalid("The basket is not valid.") : lines;
    }
    /// <summary>Puts something into the bag, as part of the caller's transaction.</summary>
    internal static async Task PutAsync(NpgsqlConnection db, Guid characterId, Good good, int quantity)
    {
        if (await db.ExecuteScalarAsync<int>("INSERT INTO character_goods(character_id, good_code, quantity) VALUES (@characterId, @Code, @quantity) ON CONFLICT (character_id, good_code) DO UPDATE SET quantity = least(50, character_goods.quantity + excluded.quantity) RETURNING quantity::int", new { characterId, good.Code, quantity }) > Carry)
            throw AppException.Conflict("bag_full", $"Bạn chỉ mang được {Carry} món {good.Name.ToLowerInvariant()}.");
    }

    /// <summary>Takes one out of the bag. Energy is a stored value; everything else is felt at once by the running game.</summary>
    public async Task<(Good Good, double? Energy)> UseAsync(Guid characterId, string code)
    {
        var good = (await CatalogueAsync()).GetValueOrDefault(code) ?? throw AppException.NotFound("Good"); await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync();
        if (await db.ExecuteAsync("UPDATE character_goods SET quantity = quantity - 1 WHERE character_id = @characterId AND good_code = @code AND quantity > 0", new { characterId, code }) == 0) throw AppException.Conflict("none_left", $"Bạn hết {good.Name.ToLowerInvariant()} rồi.");
        double? energy = good.Energy == 0 ? null : (double)await JobService.ChangeStatAsync(db, characterId, "energy", good.Energy); await tx.CommitAsync(); return (good, energy);
    }
    /// <summary>Pieces of vegetables from the garden that make a meal like one bag of groceries.</summary>
    private const int Greens = 3;
    /// <summary>Takes the vegetables for one meal out of the bag, most of what there is most of. False when there are too few.</summary>
    private static async Task<bool> FromGardenAsync(NpgsqlConnection db, Guid characterId)
    {
        var have = (await db.QueryAsync<(string Code, int Quantity)>("SELECT c.good_code, c.quantity::int FROM character_goods c JOIN goods g ON g.code = c.good_code WHERE c.character_id = @characterId AND g.raw AND c.quantity > 0 ORDER BY c.quantity DESC, g.sort_order FOR UPDATE OF c", new { characterId })).ToArray(); if (have.Sum(h => h.Quantity) < Greens) return false;
        var left = Greens; foreach (var (code, quantity) in have) { var taken = Math.Min(left, quantity); if (taken == 0) break; left -= taken; await db.ExecuteAsync("UPDATE character_goods SET quantity = quantity - @taken WHERE character_id = @characterId AND good_code = @code", new { characterId, code, taken }); } return true;
    }
    /// <summary>A meal from one bag of groceries, or from the own garden; good cooks make a better one.</summary>
    public async Task<(double Skill, double Energy)> CookAsync(Guid characterId)
    {
        await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync();
        if (await db.ExecuteAsync("UPDATE character_goods SET quantity = quantity - 1 WHERE character_id = @characterId AND good_code = @Groceries AND quantity > 0", new { characterId, Groceries }) == 0 && !await FromGardenAsync(db, characterId)) throw AppException.Conflict("none_left", $"Cần một túi thực phẩm, hoặc {Greens} phần rau củ trong vườn.");
        var skill = (double)await JobService.ChangeStatAsync(db, characterId, "cooking", 0.4m); var energy = (double)await JobService.ChangeStatAsync(db, characterId, "energy", 15); await tx.CommitAsync(); return (skill, energy);
    }
}

public static class GoodsEndpoints
{
    public static void MapGoods(this RouteGroupBuilder api)
    {
        api.MapGet("/characters/{id:guid}/bag", async (Guid id, GoodsService goods, ShopService service, Shops shops, WorldServer world, NpgsqlDataSource source, HttpContext h) =>
        {
            await using (var db = await source.OpenConnectionAsync()) await CharacterService.EnsureOwnedAsync(db, h.User.UserId(), id); var bag = await goods.BagAsync(id);
            // In a shop of a player its own prices count, and only what is on the shelf; elsewhere there is no stock to speak of.
            var shelves = world.LotOf(id) is { } lot && shops.At(lot) is { } shop ? await service.ShelvesAsync(shop.Id) : null;
            var festival = Festival.At(DateTimeOffset.UtcNow);
            return Reply.Ok((await goods.CatalogueAsync()).Values.Select(g => new { g.Code, g.Name, g.About, g.Kind, usual = shelves is null ? g.Price : (long?)null, price = shelves is not null && shelves.TryGetValue(g.Code, out var s) ? s.Price : Festival.Sale(g.Price, festival), stock = shelves is null ? (int?)null : shelves.GetValueOrDefault(g.Code).Stock, g.Satiety, g.Hydration, g.Hygiene, g.Mood, g.Energy, g.Raw, g.InCafe, g.InShop, g.InBar, quantity = bag.GetValueOrDefault(g.Code) }));
        });
        api.MapPost("/characters/{id:guid}/bag", async (Guid id, BasketRequest r, GoodsService goods, ShopService service, Shops shops, WorldServer world, HttpContext h) =>
        {
            var key = h.Request.Headers["Idempotency-Key"].ToString();
            if (!r.Deliver && world.LotOf(id) is { } lot && shops.At(lot) is { } shop) { await service.SellAsync(h.User.UserId(), id, shop.Id, r, key, h.Ip()); world.Tell(shop.Owner, new { t = "business" }); } else await goods.BuyAsync(h.User.UserId(), id, r, world.RoomOf(id), key, h.Ip());
            return Reply.Ok(null);
        });
    }
}
