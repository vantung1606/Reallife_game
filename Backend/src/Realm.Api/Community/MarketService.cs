using Dapper;
using Npgsql;
using Realm.Api.Characters;
using Realm.Api.Common;
using Realm.Api.Realtime;

namespace Realm.Api.Community;

/// <summary>Kind: goods, fish or farm. Code: the good or crop; Fish: one's own catch. For: only this person may buy; Price 0 with For is a present that arrives at once.</summary>
public sealed record OfferRequest(string? Kind, string? Code, int Quality, Guid? Fish, int Quantity, long Price, Guid? For);

/// <summary>Players sell to each other here, or give things to a friend. What is offered leaves the bag at once and comes back when the offer is taken back.</summary>
public sealed class MarketService(NpgsqlDataSource source, WorldServer world)
{
    private const int MostOffers = 20, TaxPercent = 5, GiftsADay = 30;
    private sealed record Row { public Guid Id { get; init; } public Guid Seller { get; init; } public string SellerName { get; init; } = ""; public string Kind { get; init; } = ""; public string Code { get; init; } = ""; public string Name { get; init; } = ""; public int Quality { get; init; } public Guid? FishId { get; init; } public int? Grams { get; init; } public int Quantity { get; init; } public long Price { get; init; } public Guid? ForId { get; init; } public string Status { get; init; } = ""; public DateTime CreatedAt { get; init; } }
    private const string Select = "SELECT o.id, o.seller_id AS seller, c.name::text AS seller_name, o.kind, o.code, coalesce(g.name, s.name, f.name) AS name, o.quality::int, o.fish_id, x.weight_g AS grams, o.quantity::int, o.price, o.for_id, o.status, o.created_at FROM market_offers o JOIN characters c ON c.id = o.seller_id LEFT JOIN goods g ON o.kind = 'goods' AND g.code = o.code LEFT JOIN fish_species s ON o.kind = 'fish' AND s.code = o.code LEFT JOIN farm_crops f ON o.kind = 'farm' AND f.code = o.code LEFT JOIN fish_catches x ON x.id = o.fish_id";
    private static object View(Row r, Guid me) => new { r.Id, seller = r.SellerName, mine = r.Seller == me, forMe = r.ForId == me, reserved = r.ForId is not null, r.Kind, r.Code, r.Name, r.Quality, r.Grams, r.Quantity, r.Price, r.Status, at = r.CreatedAt };

    public async Task<object> LookAsync(Guid user, Guid me)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, user, me);
        var open = await db.QueryAsync<Row>(Select + " WHERE o.status = 'open' AND (o.for_id IS NULL OR o.for_id = @me OR o.seller_id = @me) AND NOT EXISTS (SELECT 1 FROM friendships b WHERE b.status = 'blocked' AND b.character_a = least(o.seller_id, @me) AND b.character_b = greatest(o.seller_id, @me)) ORDER BY (o.for_id = @me) DESC NULLS LAST, o.created_at DESC LIMIT 200", new { me });
        var past = await db.QueryAsync<Row>(Select + " WHERE o.seller_id = @me AND o.status IN ('sold','gift') ORDER BY o.closed_at DESC LIMIT 20", new { me });
        // What there is to offer: things in the bag, fish in the basket, crops in the barn.
        var bag = (await db.QueryAsync<(string Kind, string Code, string Name, int Quality, int Quantity, long Worth, Guid? Fish, int? Grams)>("""
            SELECT 'goods', g.code, g.name, 1, c.quantity::int, g.price, NULL::uuid, NULL::int FROM character_goods c JOIN goods g ON g.code = c.good_code WHERE c.character_id = @me AND c.quantity > 0
            UNION ALL SELECT 'fish', s.code, s.name, 1, 1, f.price, f.id, f.weight_g FROM fish_catches f JOIN fish_species s ON s.code = f.species_code WHERE f.character_id = @me AND f.left_at IS NULL
            UNION ALL SELECT 'farm', c.code, c.name, s.quality::int, s.quantity, c.price, NULL, NULL FROM farm_store s JOIN farms f ON f.id = s.farm_id JOIN farm_crops c ON c.code = s.crop_code WHERE f.character_id = @me AND s.quantity > 0
            """, new { me })).Select(b => new { kind = b.Kind, code = b.Code, name = b.Name, quality = b.Quality, quantity = b.Quantity, worth = b.Worth, fish = b.Fish, grams = b.Grams });
        return new { offers = open.Select(r => View(r, me)), past = past.Select(r => View(r, me)), bag, tax = TaxPercent, most = MostOffers };
    }

    private static async Task<long> TakeAsync(NpgsqlConnection db, Guid me, OfferRequest r)
    {
        var worth = r.Kind switch
        {
            "goods" => await db.ExecuteAsync("UPDATE character_goods SET quantity = quantity - @Quantity WHERE character_id = @me AND good_code = @Code AND quantity >= @Quantity", new { r.Quantity, me, r.Code }) == 0 ? null : await db.ExecuteScalarAsync<long?>("SELECT price * @Quantity FROM goods WHERE code = @Code", new { r.Quantity, r.Code }),
            "fish" => r.Quantity != 1 ? null : await db.ExecuteScalarAsync<long?>("UPDATE fish_catches SET left_at = now(), left_as = 'offered' WHERE id = @Fish AND character_id = @me AND left_at IS NULL RETURNING price", new { r.Fish, me }),
            "farm" => await db.ExecuteAsync("UPDATE farm_store s SET quantity = s.quantity - @Quantity FROM farms f WHERE f.id = s.farm_id AND f.character_id = @me AND s.crop_code = @Code AND s.quality = @Quality AND s.quantity >= @Quantity", new { r.Quantity, me, r.Code, r.Quality }) == 0 ? null : await db.ExecuteScalarAsync<long?>("SELECT price * @Quantity FROM farm_crops WHERE code = @Code", new { r.Quantity, r.Code }),
            _ => throw AppException.Invalid("Unknown kind.")
        }; return worth ?? throw AppException.Conflict("not_enough", "Bạn không còn đủ món này.");
    }
    private static async Task PutAsync(NpgsqlConnection db, Guid to, Row r)
    {
        switch (r.Kind)
        {
            case "goods": try { await db.ExecuteAsync("INSERT INTO character_goods(character_id, good_code, quantity) VALUES (@to, @Code, @Quantity) ON CONFLICT (character_id, good_code) DO UPDATE SET quantity = character_goods.quantity + excluded.quantity", new { to, r.Code, r.Quantity }); } catch (PostgresException e) when (e.SqlState == PostgresErrorCodes.CheckViolation) { throw AppException.Conflict("bag_full", "Túi đồ không chứa thêm được món này."); } break;
            case "fish": await db.ExecuteAsync("UPDATE fish_catches SET character_id = @to, left_at = NULL, left_as = NULL WHERE id = @FishId", new { to, r.FishId }); break;
            default: if (await db.ExecuteAsync("INSERT INTO farm_store(farm_id, crop_code, quality, quantity) SELECT id, @Code, @Quality, @Quantity FROM farms WHERE character_id = @to ON CONFLICT (farm_id, crop_code, quality) DO UPDATE SET quantity = farm_store.quantity + excluded.quantity", new { to, r.Code, r.Quality, r.Quantity }) == 0) throw AppException.Conflict("no_farm", "Cần có nông trại mới cất được nông sản này."); break;
        }
    }
    public async Task OfferAsync(Guid user, Guid me, OfferRequest r, string key)
    {
        Purse.Key(key); if (r.Quantity is < 1 or > 50 || r.Price < 0 || r.Quality is < 1 or > 3 || r.Kind == "fish" == (r.Fish is null) || r.Price == 0 && r.For is null || r.For == me) throw AppException.Invalid("Lời rao không hợp lệ."); await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, user, me); await using var tx = await db.BeginTransactionAsync(); await db.ExecuteAsync("SELECT pg_advisory_xact_lock(hashtextextended(@me, 12))", new { me = me.ToString() });
        if (await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM market_offers WHERE seller_id = @me AND key = @key)", new { me, key })) return;
        if (r.For is { } friend)
        {
            if (await db.ExecuteScalarAsync<bool>("SELECT user_id = @user FROM characters WHERE id = @friend", new { user, friend })) throw AppException.Conflict("own_account", "Không thể gửi riêng cho nhân vật cùng tài khoản.");
            if (!await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM friendships WHERE status = 'accepted' AND character_a = least(@me, @friend) AND character_b = greatest(@me, @friend))", new { me, friend })) throw AppException.Conflict("not_friends", "Chỉ gửi riêng cho bạn bè được.");
        }
        var worth = await TakeAsync(db, me, r); if (r.Price > 0 && (r.Price < Math.Max(100, worth / 5) || r.Price > worth * 2)) throw AppException.Conflict("bad_price", $"Giá hợp lý cho chỗ này là từ {Math.Max(100, worth / 5) / 100m:0.##} đến {worth * 2 / 100m:0.##} RC.");
        if (r.Price == 0) { if (await db.ExecuteScalarAsync<int>("SELECT count(*)::int FROM market_offers WHERE seller_id = @me AND status = 'gift' AND closed_at > now() - interval '1 day'", new { me }) >= GiftsADay) throw AppException.Conflict("too_many", $"Mỗi ngày tặng nhiều nhất {GiftsADay} lần."); } else if (await db.ExecuteScalarAsync<int>("SELECT count(*)::int FROM market_offers WHERE seller_id = @me AND status = 'open'", new { me }) >= MostOffers) throw AppException.Conflict("too_many", $"Bạn rao nhiều nhất {MostOffers} món một lúc.");
        var code = r.Kind == "fish" ? await db.ExecuteScalarAsync<string>("SELECT species_code FROM fish_catches WHERE id = @Fish", new { r.Fish }) : r.Code; var id = await db.ExecuteScalarAsync<Guid>("INSERT INTO market_offers(seller_id, kind, code, quality, fish_id, quantity, price, for_id, key, status, buyer_id, closed_at) VALUES (@me, @Kind, @code, @Quality, @Fish, @Quantity, @Price, @For, @key, @status, @buyer, CASE WHEN @status = 'gift' THEN now() END) RETURNING id", new { me, r.Kind, code, r.Quality, r.Fish, r.Quantity, r.Price, r.For, key, status = r.Price == 0 ? "gift" : "open", buyer = r.Price == 0 ? r.For : null });
        var row = await db.QuerySingleAsync<Row>(Select + " WHERE o.id = @id", new { id }); if (r.Price == 0) await PutAsync(db, r.For!.Value, row); await tx.CommitAsync(); if (r.For is { } to) world.Tell(to, new { t = "notice", text = r.Price == 0 ? $"{row.SellerName} tặng bạn {row.Quantity} {row.Name}." : $"{row.SellerName} bán riêng cho bạn {row.Quantity} {row.Name}. Xem ở Chợ." });
    }
    public async Task BuyAsync(Guid user, Guid me, Guid offer, long expected, string key)
    {
        Purse.Key(key); await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, user, me); await using var tx = await db.BeginTransactionAsync(); await db.ExecuteAsync("SELECT 1 FROM market_offers WHERE id = @offer FOR UPDATE", new { offer }); var r = await db.QuerySingleOrDefaultAsync<Row>(Select + " WHERE o.id = @offer", new { offer }) ?? throw AppException.NotFound("Offer");
        if (r.Status == "sold" && await db.ExecuteScalarAsync<bool>("SELECT buyer_id = @me FROM market_offers WHERE id = @offer", new { me, offer })) return; if (r.Status != "open" || r.ForId is { } f && f != me) throw AppException.Conflict("gone", "Món này đã có người mua hoặc đã gỡ."); if (r.Seller == me || await db.ExecuteScalarAsync<bool>("SELECT user_id = @user FROM characters WHERE id = @Seller", new { user, r.Seller })) throw AppException.Conflict("own_offer", "Đây là món bạn đang rao."); if (r.Price != expected) throw AppException.Conflict("price_changed", "Giá vừa thay đổi.");
        var tax = r.Price * TaxPercent / 100; if (await Purse.MoveAsync(db, user, $"user:{user}", key, "purchase", $"Mua {r.Quantity} {r.Name} của {r.SellerName}", (await Purse.WalletAsync(db, me), -r.Price), (await Purse.WalletAsync(db, r.Seller), r.Price - tax), (await Purse.CityAsync(db), tax)) is null) throw AppException.Conflict("repeated", "Yêu cầu này đã được xử lý.");
        await db.ExecuteAsync("UPDATE market_offers SET status = 'sold', buyer_id = @me, closed_at = now() WHERE id = @offer", new { me, offer }); await PutAsync(db, me, r); await tx.CommitAsync(); world.Tell(r.Seller, new { t = "notice", text = $"Đã bán {r.Quantity} {r.Name}, bạn nhận {(r.Price - tax) / 100m:0.##} RC." });
    }
    public async Task CancelAsync(Guid user, Guid me, Guid offer)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, user, me); await using var tx = await db.BeginTransactionAsync(); if (await db.ExecuteAsync("UPDATE market_offers SET status = 'cancelled', closed_at = now() WHERE id = @offer AND seller_id = @me AND status = 'open'", new { offer, me }) == 0) throw AppException.Conflict("gone", "Món này đã bán hoặc đã gỡ."); await PutAsync(db, me, await db.QuerySingleAsync<Row>(Select + " WHERE o.id = @offer", new { offer })); await tx.CommitAsync();
    }
}
