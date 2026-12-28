using Dapper;
using Npgsql;
using Realm.Api.Characters;
using Realm.Api.Common;
using Realm.Domain;

namespace Realm.Api.Diamonds;

/// <param name="Expected">The price in diamonds that was shown.</param>
public sealed record SetPurchase(int Expected);

/// <summary>The VIP shop: collections of clothes for diamonds. They change how somebody looks and nothing else. Single pieces are sold by GemService.</summary>
public sealed class FashionService(NpgsqlDataSource source, TimeProvider time)
{
    private const int HistoryLength = 20;
    private sealed record Collection { public string Code { get; init; } = ""; public string Name { get; init; } = ""; public string About { get; init; } = ""; public string Rarity { get; init; } = ""; public string Style { get; init; } = ""; public string WornBy { get; init; } = ""; public string? SoldUntil { get; init; } }
    private sealed record Piece { public string Collection { get; init; } = ""; public string Code { get; init; } = ""; public string Slot { get; init; } = ""; public string Name { get; init; } = ""; public long Price { get; init; } public bool Owned { get; init; } public bool Sold { get; init; } }
    private sealed record Purchase { public string? Collection { get; init; } public string[] Names { get; init; } = []; public int Gems { get; init; } public DateTime BoughtAt { get; init; } }

    public async Task<object> GetAsync(Guid userId, Guid id)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id);
        var today = Gems.Today(time.GetUtcNow()); var pieces = (await PiecesAsync(db, id, null, today)).ToLookup(p => p.Collection);
        var all = await db.QueryAsync<Collection>("SELECT code, name, about, rarity, style, worn_by, sold_until::text FROM fashion_collections ORDER BY sort_order");
        return new
        {
            balance = await GemService.BalanceAsync(db, userId), discount = Gems.SetDiscount,
            // A collection that is over is only shown to those who have something of it.
            collections = all.Where(c => Open(c, today) || pieces[c.Code].Any(p => p.Owned)).Select(c => new
            {
                c.Code, c.Name, c.About, c.Rarity, c.Style, c.WornBy, c.SoldUntil, open = Open(c, today), full = Missing(pieces[c.Code]).Sum(), gems = Gems.ForSet(Missing(pieces[c.Code])),
                items = pieces[c.Code].Select(p => new { p.Code, p.Slot, p.Name, gems = Gems.For(p.Price), p.Owned })
            }),
            history = await db.QueryAsync<Purchase>("""
                SELECT c.name AS collection, ARRAY(SELECT i.name FROM unnest(p.items) WITH ORDINALITY x(code, n) JOIN clothing_items i ON i.code = x.code ORDER BY x.n) AS names, p.gems, p.bought_at
                FROM fashion_purchases p LEFT JOIN fashion_collections c ON c.code = p.collection_code WHERE p.user_id = @userId ORDER BY p.id DESC LIMIT @HistoryLength
                """, new { userId, HistoryLength })
        };
    }

    /// <summary>Everything of a collection that is still missing, for one price: all of it or nothing.</summary>
    public async Task BuyAsync(Guid userId, Guid id, string code, int expected, string key)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id); await using var tx = await db.BeginTransactionAsync();
        // Two presses at once wait for each other here; the second finds that nothing is missing any more.
        await db.ExecuteAsync("SELECT 1 FROM characters WHERE id = @id FOR NO KEY UPDATE", new { id });
        var today = Gems.Today(time.GetUtcNow()); var set = await db.QuerySingleOrDefaultAsync<Collection>("SELECT code, name, about, rarity, style, worn_by, sold_until::text FROM fashion_collections WHERE code = @code", new { code }) ?? throw AppException.NotFound("Collection");
        var missing = (await PiecesAsync(db, id, code, today)).Where(p => !p.Owned).ToArray(); if (missing.Length == 0) return;
        if (!Open(set, today) || missing.Any(p => !p.Sold)) throw AppException.Conflict("not_for_sale", "Bộ sưu tập này đã hết thời gian bán.");
        var gems = Gems.ForSet(Missing(missing)); if (gems != expected) throw AppException.Conflict("price_changed", "Giá vừa thay đổi. Hãy xem lại.");
        if (!await GemService.BookAsync(db, userId, id, -gems, "outfit", key)) throw AppException.Conflict("used_key", "Yêu cầu này đã được dùng. Hãy thử lại.");
        var items = missing.Select(p => p.Code).ToArray(); await db.ExecuteAsync("INSERT INTO character_clothing(character_id, item_code) SELECT @id, unnest(@items)", new { id, items });
        await RecordAsync(db, userId, id, code, items, gems); await tx.CommitAsync();
    }

    internal static Task RecordAsync(NpgsqlConnection db, Guid userId, Guid characterId, string? collection, string[] items, int gems) =>
        db.ExecuteAsync("INSERT INTO fashion_purchases(user_id, character_id, collection_code, items, gems) VALUES (@userId, @characterId, @collection, @items, @gems)", new { userId, characterId, collection, items, gems });

    private static bool Open(Collection c, string today) => c.SoldUntil is null || string.CompareOrdinal(c.SoldUntil, today) >= 0;
    private static int[] Missing(IEnumerable<Piece> pieces) => [.. pieces.Where(p => !p.Owned).Select(p => Gems.For(p.Price))];
    private static Task<IEnumerable<Piece>> PiecesAsync(NpgsqlConnection db, Guid id, string? code, string today) => db.QueryAsync<Piece>("""
        SELECT s.collection_code AS collection, i.code, i.slot, i.name, i.reference_price AS price, i.vip AND i.asset_status = 'final' AND (i.sold_until IS NULL OR i.sold_until >= @today::date) AS sold,
          EXISTS (SELECT 1 FROM character_clothing o WHERE o.character_id = @id AND o.item_code = i.code) AS owned
        FROM fashion_collection_items s JOIN clothing_items i ON i.code = s.item_code WHERE @code::text IS NULL OR s.collection_code = @code ORDER BY s.collection_code, s.sort_order
        """, new { id, code, today });
}

public static class FashionEndpoints
{
    public static void MapFashion(this RouteGroupBuilder api)
    {
        var me = api.MapGroup("/characters/{id:guid}/fashion");
        me.MapGet("/", async (Guid id, FashionService s, HttpContext h) => Reply.Ok(await s.GetAsync(h.User.UserId(), id)));
        me.MapPost("/{code}", async (Guid id, string code, SetPurchase r, FashionService s, HttpContext h) => { await s.BuyAsync(h.User.UserId(), id, code, r.Expected, GemEndpoints.Key(h)); return Reply.Ok(null); });
    }
}
