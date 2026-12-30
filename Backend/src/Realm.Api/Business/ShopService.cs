using System.Text.RegularExpressions;
using Dapper;
using Npgsql;
using Realm.Api.Characters;
using Realm.Api.City;
using Realm.Api.Common;
using Realm.Api.Goods;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.Business;

public sealed record OpenShopRequest(Guid ParcelId, string? Name, string? Style, long Capital, long ExpectedCost);
public sealed record ShopPriceRequest(string? Code, long Price);
public sealed record ShopOrderRequest(BasketLine[]? Items, long ExpectedTotal);
public sealed record ShopStaffRequest(int Staff);
/// <summary>Positive amounts go into the business, negative ones to the owner's wallet.</summary>
public sealed record ShopMoneyRequest(long Amount);

/// <summary>Shops and cafés of players: opening, stock, prices, staff, money and closing. Every cent passes through the ledger.</summary>
public sealed partial class ShopService(NpgsqlDataSource source, WorldMap map, CityState city, GoodsService goods, Shops shops)
{
    public const int MaxShops = 2, Shelf = 100; private const long MaxMoney = 100_000_000;
    private static readonly Func<string, Dictionary<string, Good>, IEnumerable<Good>> Range = (style, all) => all.Values.Where(g => style == "cafe" ? g.InCafe : g.InShop);
    private sealed record Row
    {
        public Guid Id { get; init; } public string Name { get; init; } = ""; public Guid Founder { get; init; } public Guid ParcelId { get; init; } public string Style { get; init; } = ""; public bool Leased { get; init; } public int Staff { get; init; }
        public int PaidDay { get; init; } public Guid Account { get; init; } public long Balance { get; init; }
    }
    private sealed record Line { public Guid BusinessId { get; init; } public string GoodCode { get; init; } = ""; public long Price { get; init; } public int Stock { get; init; } }
    private const string Select = "SELECT b.id, b.name::text AS name, b.founder_character_id AS founder, b.parcel_id, b.style, b.leased, b.staff::int AS staff, b.paid_day, a.id AS account, a.balance FROM businesses b JOIN ledger_accounts a ON a.business_id = b.id WHERE b.status = 'active'";
    [GeneratedRegex(@"^[\p{L}\p{N}][\p{L}\p{N} &'.\-]{1,30}[\p{L}\p{N}.]$")] private static partial Regex NameRule();

    public async Task LoadAsync()
    {
        await using var db = await source.OpenConnectionAsync(); foreach (var b in await db.QueryAsync<Row>(Select)) if (map.Find(b.ParcelId) is not null) shops.Open(b.ParcelId, new(b.Id, b.Name, b.Style, b.Founder));
    }

    /// <summary>An unnamed building with a shop floor that stands ready.</summary>
    private bool Fits(int lot) { var l = map.Lots[lot]; return l is { Building.Style: "shophouse" or "mall", Name: null, Starter: false, Site: null }; }
    private int Rivals(int lot, string style) => shops.All.Count(p => p.Key != lot && p.Value.Style == style && map.Lots[p.Key].Ward == map.Lots[lot].Ward) + map.Lots.Count(l => l.Ward == map.Lots[lot].Ward && l.Building is not null && l.Name is not null && (style == "cafe" ? l.Kind == "cafe" : l.Kind is "shop" or "mall"));
    private double Expected(int lot, string style, int kinds, int hour, WardReport r) => Trade.Visitors(r.Population, r.Quality, Rivals(lot, style), kinds, hour);
    /// <summary>People who would look in during a whole day when the shelves are full.</summary>
    private int PerDay(int lot, string style, WardReport r) => (int)Math.Round(Enumerable.Range(0, 24).Sum(h => Expected(lot, style, 5, h, r)));

    public async Task<object> OfficeAsync(Guid userId, Guid characterId)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, characterId); var reports = city.Reports(); var all = new Dictionary<string, Good>(await goods.CatalogueAsync());
        var mine = (await db.QueryAsync<Row>($"{Select} AND b.founder_character_id = @characterId ORDER BY b.created_at", new { characterId })).ToArray(); var ids = mine.Select(b => b.Id).ToArray();
        var lines = (await db.QueryAsync<Line>("SELECT business_id, good_code, price, stock FROM business_goods WHERE business_id = ANY(@ids)", new { ids })).ToLookup(l => l.BusinessId);
        var days = (await db.QueryAsync<(Guid Id, int Day, long Revenue, long Goods, long Wages, long Lease, int Customers, int Missed)>("SELECT business_id, day, revenue, goods_cost, wages, lease, customers, missed FROM business_days WHERE business_id = ANY(@ids) AND day > @from ORDER BY day", new { ids, from = city.Day - 7 })).ToLookup(d => d.Id);
        var closed = await db.QueryAsync<(string Name, string Reason)>("SELECT name::text, close_reason FROM businesses WHERE founder_character_id = @characterId AND status = 'closed' AND close_reason <> '' AND closed_at > now() - interval '7 days' ORDER BY closed_at DESC LIMIT 2", new { characterId });
        var owned = (await db.QueryAsync<(Guid Parcel, string Type, Guid? Owner)>("SELECT o.parcel_id, o.owner_type, o.character_id FROM parcel_ownership o WHERE o.released_at IS NULL AND (o.owner_type = 'government' OR o.character_id = @characterId) AND NOT EXISTS (SELECT 1 FROM property_listings pl WHERE pl.parcel_id = o.parcel_id AND pl.status = 'active' AND o.character_id IS NOT NULL)", new { characterId })).ToDictionary(o => o.Parcel, o => o.Owner == characterId);
        var places = Enumerable.Range(0, map.Lots.Count).Where(i => Fits(i) && shops.At(i) is null && owned.ContainsKey(map.Lots[i].ParcelId)).Select(i =>
        {
            var l = map.Lots[i]; var r = reports[l.Ward]; var own = owned[l.ParcelId]; return new { l.ParcelId, address = Address(l), ward = map.Wards[l.Ward].Name, own, lease = own ? 0 : Trade.Lease(r.Quality), cafe = PerDay(i, "cafe", r), shop = PerDay(i, "shop", r), position = Front(l) };
        }).OrderByDescending(p => p.own).ThenByDescending(p => Math.Max(p.cafe, p.shop)).ToArray();
        return new
        {
            licence = Trade.Licence, wage = Trade.StaffWage, opens = Trade.Opens, closes = Trade.Closes, maxStaff = Trade.MaxStaff, maxShops = MaxShops, shelf = Shelf, perStaff = Trade.PerStaff, day = city.Day, places, closed = closed.Select(c => new { c.Name, c.Reason }),
            shops = mine.Where(b => map.Find(b.ParcelId) is not null).Select(b =>
            {
                var i = map.IndexOf(b.ParcelId); var l = map.Lots[i]; var r = reports[l.Ward]; var have = lines[b.Id].ToDictionary(x => x.GoodCode);
                return new
                {
                    b.Id, b.Name, b.Style, b.Leased, b.Staff, b.Balance, b.ParcelId, address = Address(l), position = Front(l), lease = b.Leased ? Trade.Lease(r.Quality) : 0, visitors = PerDay(i, b.Style, r),
                    goods = Range(b.Style, all).Select(g => new { g.Code, g.Name, usual = g.Price, wholesale = Trade.Wholesale(g.Price), price = have.GetValueOrDefault(g.Code)?.Price ?? g.Price, stock = have.GetValueOrDefault(g.Code)?.Stock ?? 0 }),
                    days = days[b.Id].Select(d => new { d.Day, d.Revenue, d.Goods, d.Wages, d.Lease, d.Customers, d.Missed, profit = d.Revenue - d.Goods - d.Wages - d.Lease })
                };
            })
        };
    }
    private static string Address(Lot l) => $"{l.Number} {l.Street}";
    private static object Front(Lot l) { var f = l.Building!.Footprint; return new { x = (f.X0 + f.X1) / 2, z = l.Building.Facing > 0 ? f.Z1 + 1.5 : f.Z0 - 1.5 }; }

    /// <returns>The plot, for telling everybody; null when this request was already carried out.</returns>
    public async Task<int?> OpenAsync(Guid userId, Guid characterId, OpenShopRequest r, string key, string? ip)
    {
        Key(key); var name = Regex.Replace((r.Name ?? "").Normalize().Trim(), " {2,}", " "); if (!NameRule().IsMatch(name)) throw AppException.Invalid("Tên từ 3 đến 32 ký tự, chỉ gồm chữ, số và dấu & ' . -");
        if (r.Style is not ("cafe" or "shop")) throw AppException.Invalid("Hãy chọn quán hoặc cửa hàng."); if (r.Capital is < 0 or > MaxMoney) throw AppException.Invalid("Vốn không hợp lệ.");
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, characterId); await using var tx = await db.BeginTransactionAsync();
        await db.ExecuteAsync("SELECT 1 FROM characters WHERE id = @characterId FOR UPDATE", new { characterId }); if (await UsedAsync(db, userId, key)) return null;
        var owner = await db.QuerySingleOrDefaultAsync<(string Type, Guid? Character)>("SELECT owner_type, character_id FROM parcel_ownership WHERE parcel_id = @ParcelId AND released_at IS NULL FOR UPDATE", new { r.ParcelId }); if (owner.Type is null) throw AppException.NotFound("Parcel");
        var lot = map.IndexOf(r.ParcelId); var own = owner.Character == characterId; if (!own && owner.Type != "government") throw new AppException(403, "not_owner", "Mặt bằng này không cho thuê.");
        if (!Fits(lot)) throw AppException.Conflict("no_shop_floor", "Tòa nhà này không có mặt bằng kinh doanh.");
        if (await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM developments WHERE parcel_id = @ParcelId AND finished_at IS NULL)", new { r.ParcelId })) throw AppException.Conflict("already_building", "Lô đất này đang được xây.");
        if (own && await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM property_listings WHERE parcel_id = @ParcelId AND status = 'active')", new { r.ParcelId })) throw AppException.Conflict("listed", "Lô đất đang rao bán. Hãy hủy rao bán trước.");
        if (await db.ExecuteScalarAsync<int>("SELECT count(*)::int FROM businesses WHERE founder_character_id = @characterId AND status = 'active'", new { characterId }) >= MaxShops) throw AppException.Conflict("too_many", $"Mỗi người điều hành tối đa {MaxShops} cửa hàng.");
        var lease = own ? 0 : Trade.Lease(city.Reports()[map.Lots[lot].Ward].Quality); if (Trade.Licence + lease + r.Capital != r.ExpectedCost) throw AppException.Conflict("price_changed", "Giá vừa thay đổi. Hãy xem lại.");
        Guid id;
        try { id = await db.ExecuteScalarAsync<Guid>("INSERT INTO businesses(name, founder_character_id, industry, parcel_id, style, leased, paid_day) VALUES (@name, @characterId, @Style, @ParcelId, @Style, @leased, @Day) RETURNING id", new { name, characterId, r.Style, r.ParcelId, leased = !own, city.Day }); }
        catch (PostgresException e) when (e.SqlState == PostgresErrorCodes.UniqueViolation) { throw e.ConstraintName == "ux_businesses_place" ? AppException.Conflict("taken", "Mặt bằng này vừa có người thuê.") : AppException.Conflict("name_taken", "Đã có cửa hàng mang tên này."); }
        var account = await db.ExecuteScalarAsync<Guid>("INSERT INTO ledger_accounts(kind, business_id) VALUES ('business', @id) RETURNING id", new { id });
        await PayAsync(db, $"user:{userId}", key, userId, "business", $"Mở {name}", (await WalletAsync(db, characterId), -r.ExpectedCost), (await TreasuryAsync(db), Trade.Licence + lease), (account, r.Capital));
        if (lease > 0) await NoteAsync(db, id, lease: lease); await Audit.WriteAsync(db, userId, "business.open", "business", id.ToString(), ip, new { r.ParcelId, r.Style, r.Capital, lease }); await tx.CommitAsync();
        shops.Open(r.ParcelId, new(id, name, r.Style, characterId)); return lot;
    }

    public async Task SetPriceAsync(Guid userId, Guid id, ShopPriceRequest r)
    {
        await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync(); var b = await OwnAsync(db, userId, id); var good = await SoldAsync(b, r.Code);
        if (r.Price < 10 || r.Price > good.Price * Trade.MaxPricePercent / 100) throw AppException.Invalid($"Giá {good.Name.ToLowerInvariant()} từ 0,1 đến {good.Price * Trade.MaxPricePercent / 100 / 100m:0.##} RC.");
        await db.ExecuteAsync("INSERT INTO business_goods(business_id, good_code, price) VALUES (@id, @Code, @Price) ON CONFLICT (business_id, good_code) DO UPDATE SET price = excluded.price", new { id, good.Code, r.Price }); await tx.CommitAsync();
    }

    /// <summary>Buys stock from the wholesaler with the money of the business.</summary>
    public async Task OrderAsync(Guid userId, Guid id, ShopOrderRequest r, string key)
    {
        Key(key); var lines = r.Items ?? []; if (lines.Length is 0 or > 20 || lines.Any(l => l.Quantity is < 1 or > Shelf) || lines.Select(l => l.Code).Distinct().Count() != lines.Length) throw AppException.Invalid("Đơn hàng không hợp lệ.");
        await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync(); var b = await OwnAsync(db, userId, id); if (await UsedAsync(db, userId, key)) return; long total = 0;
        foreach (var l in lines)
        {
            var good = await SoldAsync(b, l.Code); total += Trade.Wholesale(good.Price) * l.Quantity;
            if (await db.ExecuteScalarAsync<int>("INSERT INTO business_goods(business_id, good_code, price, stock) VALUES (@id, @Code, @Price, @Quantity) ON CONFLICT (business_id, good_code) DO UPDATE SET stock = business_goods.stock + excluded.stock RETURNING stock", new { id, good.Code, good.Price, l.Quantity }) > Shelf) throw AppException.Conflict("shelf_full", $"Kho chỉ chứa {Shelf} món {good.Name.ToLowerInvariant()}.");
        }
        if (total != r.ExpectedTotal) throw AppException.Conflict("price_changed", "Giá vừa thay đổi. Hãy xem lại.");
        await PayAsync(db, $"user:{userId}", key, userId, "business", "Nhập hàng", (b.Account, -total), (await OutsideAsync(db), total)); await tx.CommitAsync();
    }

    public async Task SetStaffAsync(Guid userId, Guid id, ShopStaffRequest r)
    {
        if (r.Staff is < 0 or > Trade.MaxStaff) throw AppException.Invalid($"Tối đa {Trade.MaxStaff} nhân viên.");
        await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync(); await OwnAsync(db, userId, id); await db.ExecuteAsync("UPDATE businesses SET staff = @Staff WHERE id = @id", new { id, r.Staff }); await tx.CommitAsync();
    }

    public async Task MoveMoneyAsync(Guid userId, Guid id, ShopMoneyRequest r, string key)
    {
        Key(key); if (r.Amount == 0 || Math.Abs((decimal)r.Amount) > MaxMoney) throw AppException.Invalid("Số tiền không hợp lệ.");
        await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync(); var b = await OwnAsync(db, userId, id); if (await UsedAsync(db, userId, key)) return;
        await PayAsync(db, $"user:{userId}", key, userId, "business", r.Amount > 0 ? $"Góp vốn vào {b.Name}" : $"Rút tiền từ {b.Name}", (await WalletAsync(db, b.Founder), -r.Amount), (b.Account, r.Amount)); await tx.CommitAsync();
    }

    public async Task<int> CloseAsync(Guid userId, Guid id, string? ip)
    {
        await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync(); var b = await OwnAsync(db, userId, id); await ShutAsync(db, b, ""); await Audit.WriteAsync(db, userId, "business.close", "business", id.ToString(), ip, new { b.Balance }); await tx.CommitAsync();
        shops.Close(b.ParcelId); return map.IndexOf(b.ParcelId);
    }
    /// <summary>The wholesaler takes the rest back at half of what it cost, and the owner gets the money.</summary>
    private async Task ShutAsync(NpgsqlConnection db, Row b, string reason)
    {
        var all = await goods.CatalogueAsync(); var back = (await db.QueryAsync<Line>("SELECT business_id, good_code, price, stock FROM business_goods WHERE business_id = @Id", b)).Sum(l => Trade.Wholesale(all[l.GoodCode].Price) * l.Stock) / 2; var balance = await db.ExecuteScalarAsync<long>("SELECT balance FROM ledger_accounts WHERE id = @Account", b);
        await PayAsync(db, $"shop:{b.Id}", "shop-closed", null, "business", $"Đóng cửa {b.Name}", (b.Account, -balance), (await OutsideAsync(db), -back), (await WalletAsync(db, b.Founder), balance + back));
        await db.ExecuteAsync("DELETE FROM business_goods WHERE business_id = @Id; UPDATE businesses SET status = 'closed', closed_at = now(), staff = 0, close_reason = @reason WHERE id = @Id", new { b.Id, reason });
    }

    /// <summary>What a customer finds on the shelves of a player's shop.</summary>
    public async Task<IReadOnlyDictionary<string, (long Price, int Stock)>> ShelvesAsync(Guid id)
    {
        await using var db = await source.OpenConnectionAsync(); return (await db.QueryAsync<Line>("SELECT good_code, price, stock FROM business_goods WHERE business_id = @id AND stock > 0", new { id })).ToDictionary(l => l.GoodCode, l => (l.Price, l.Stock));
    }
    /// <summary>A player pays at the counter: the money goes to the business, the goods into the bag.</summary>
    public async Task SellAsync(Guid userId, Guid characterId, Guid id, BasketRequest r, string key, string? ip)
    {
        Key(key); var lines = GoodsService.Check(r); var all = await goods.CatalogueAsync(); await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, characterId); await using var tx = await db.BeginTransactionAsync();
        var b = await db.QuerySingleOrDefaultAsync<Row>($"{Select} AND b.id = @id FOR UPDATE OF b", new { id }) ?? throw AppException.Conflict("not_here", "Cửa hàng này đã đóng cửa."); if (await UsedAsync(db, userId, key)) return;
        if (b.Founder == characterId || await db.ExecuteScalarAsync<bool>("SELECT user_id = @userId FROM characters WHERE id = @Founder", new { userId, b.Founder })) throw AppException.Conflict("own_shop", "Bạn không thể tự mua hàng tại cửa hàng của mình.");
        await db.ExecuteAsync("SELECT 1 FROM characters WHERE id = @characterId FOR UPDATE", new { characterId }); long total = 0, cost = 0;
        var hasMeal = false;
        foreach (var l in lines)
        {
            var good = all.GetValueOrDefault(l.Code ?? "") ?? throw AppException.NotFound("Good");
            if (good.Kind is "food" or "drink") hasMeal = true;
            var price = await db.ExecuteScalarAsync<long?>("UPDATE business_goods SET stock = stock - @Quantity WHERE business_id = @id AND good_code = @Code AND stock >= @Quantity RETURNING price", new { id, good.Code, l.Quantity }) ?? throw AppException.Conflict("sold_out", $"Cửa hàng không còn đủ {good.Name.ToLowerInvariant()}.");
            total += price * l.Quantity; cost += Trade.Wholesale(good.Price) * l.Quantity; await GoodsService.PutAsync(db, characterId, good, l.Quantity);
        }
        if (total != r.ExpectedTotal) throw AppException.Conflict("price_changed", "Giá vừa thay đổi. Hãy xem lại.");
        var tax = SalesTax(total, await SalesTaxBpsAsync(db));
        await PayAsync(db, $"user:{userId}", key, userId, "purchase", $"Mua tại {b.Name}", (await WalletAsync(db, characterId), -total), (b.Account, total - tax), (await TreasuryAsync(db), tax)); await NoteAsync(db, id, revenue: total, goodsCost: cost, customers: 1);
        await Audit.WriteAsync(db, userId, "goods.buy", "business", id.ToString(), ip, new { total, meal = hasMeal, buyer = characterId.ToString() }); await tx.CommitAsync();
    }

    /// <summary>What an owner should hear after an hour; Closed is true when the city took the premises back.</summary>
    public sealed record HourNews(Guid Owner, int Lot, string? Text, bool Closed);
    /// <summary>One hour of trade in every shop. A shop that fails does not stop the others.</summary>
    public async Task<List<HourNews>> PassHourAsync(int hour, Func<Guid, int?> whereIs, Random random, Action<Exception> failed)
    {
        await using var db = await source.OpenConnectionAsync(); var ids = (await db.QueryAsync<Guid>("SELECT id FROM businesses WHERE status = 'active'")).ToArray(); if (ids.Length == 0) return []; var reports = city.Reports(); var news = new List<HourNews>();
        foreach (var id in ids) try { if (await HourAsync(db, id, hour, whereIs, random, reports) is { } n) news.Add(n); } catch (Exception e) when (e is not OperationCanceledException) { failed(e); }
        return news;
    }
    private async Task<HourNews?> HourAsync(NpgsqlConnection db, Guid id, int hour, Func<Guid, int?> whereIs, Random random, WardReport[] reports)
    {
        await using var tx = await db.BeginTransactionAsync(); var b = await db.QuerySingleOrDefaultAsync<Row>($"{Select} AND b.id = @id FOR UPDATE OF b", new { id }); if (b is null) return null;
        if (map.Find(b.ParcelId) is not { } lot) return null; var r = reports[map.Lots[lot].Ward]; string? text = null; var left = b.Balance; var scope = $"shop:{b.Id}";
        if (b.PaidDay < city.Day)
        {
            // The city waits for nobody: one payment for each day that began, in advance.
            var lease = b.Leased ? Trade.Lease(r.Quality) : 0;
            if (left < lease) { var why = $"{b.Name} đã đóng cửa vì không đủ tiền trả thuê mặt bằng."; await ShutAsync(db, b, why); await tx.CommitAsync(); shops.Close(b.ParcelId); return new(b.Founder, lot, why, true); }
            if (lease > 0) { await PayAsync(db, scope, $"lease-day:{city.Day}", null, "rent", "Thuê mặt bằng", (b.Account, -lease), (await TreasuryAsync(db), lease)); await NoteAsync(db, id, lease: lease); left -= lease; }
            await db.ExecuteAsync("UPDATE businesses SET paid_day = @Day WHERE id = @id", new { id, city.Day });
        }
        if (!Trade.IsOpen(hour)) { await tx.CommitAsync(); return null; }
        var staff = b.Staff; var wages = staff * Trade.StaffWage; if (left < wages) { staff = 0; wages = 0; text = $"Nhân viên của {b.Name} đã nghỉ vì quỹ không đủ trả lương."; await db.ExecuteAsync("UPDATE businesses SET staff = 0 WHERE id = @id", new { id }); }
        var all = await goods.CatalogueAsync(); var lines = (await db.QueryAsync<Line>("SELECT business_id, good_code, price, stock FROM business_goods WHERE business_id = @id ORDER BY good_code FOR UPDATE", new { id })).ToArray(); var offers = lines.Where(l => l.Stock > 0).Select(l => new Offer(l.GoodCode, l.Price, all[l.GoodCode].Price, l.Stock)).ToArray();
        var done = Trade.Hour(random, Expected(lot, b.Style, offers.Length, hour, r), Trade.Capacity(staff, whereIs(b.Founder) == lot), offers); var outside = await OutsideAsync(db); var stamp = Guid.NewGuid();
        if (done.Revenue > 0)
        {
            var tax = SalesTax(done.Revenue, await SalesTaxBpsAsync(db));
            await PayAsync(db, scope, $"sales:{stamp}", null, "purchase", $"{done.Customers} khách mua hàng", (b.Account, done.Revenue - tax), (await TreasuryAsync(db), tax), (outside, -done.Revenue));
        }
        if (wages > 0) await PayAsync(db, scope, $"wages:{stamp}", null, "salary", $"Lương {staff} nhân viên", (b.Account, -wages), (outside, wages));
        foreach (var (code, sold) in done.Sold) await db.ExecuteAsync("UPDATE business_goods SET stock = stock - @sold WHERE business_id = @id AND good_code = @code", new { id, code, sold });
        await NoteAsync(db, id, done.Revenue, done.Sold.Sum(s => Trade.Wholesale(all[s.Key].Price) * s.Value), wages, 0, done.Customers, done.Missed); await tx.CommitAsync();
        if (text is null && offers.Length > 0 && offers.All(o => done.Sold.GetValueOrDefault(o.Code) == o.Stock)) text = $"{b.Name} vừa bán hết hàng.";
        return new(b.Founder, lot, text, false);
    }

    private Task NoteAsync(NpgsqlConnection db, Guid id, long revenue = 0, long goodsCost = 0, long wages = 0, long lease = 0, int customers = 0, int missed = 0) => db.ExecuteAsync("""
        INSERT INTO business_days AS d (business_id, day, revenue, goods_cost, wages, lease, customers, missed) VALUES (@id, @Day, @revenue, @goodsCost, @wages, @lease, @customers, @missed)
        ON CONFLICT (business_id, day) DO UPDATE SET revenue = d.revenue + excluded.revenue, goods_cost = d.goods_cost + excluded.goods_cost, wages = d.wages + excluded.wages, lease = d.lease + excluded.lease, customers = d.customers + excluded.customers, missed = d.missed + excluded.missed
        """, new { id, city.Day, revenue, goodsCost, wages, lease, customers, missed });
    private static async Task<Row> OwnAsync(NpgsqlConnection db, Guid userId, Guid id) => await db.QuerySingleOrDefaultAsync<Row>($"{Select} AND b.id = @id AND b.founder_character_id IN (SELECT c.id FROM characters c WHERE c.user_id = @userId) FOR UPDATE OF b", new { id, userId }) ?? throw AppException.NotFound("Business");
    private async Task<Good> SoldAsync(Row b, string? code) => (await goods.CatalogueAsync()).GetValueOrDefault(code ?? "") is { } g && (b.Style == "cafe" ? g.InCafe : g.InShop) ? g : throw AppException.NotFound("Good");
    private static void Key(string key) { if (key.Length is < 8 or > 100) throw AppException.Invalid("Header 'Idempotency-Key' must have 8-100 characters."); }
    private static Task<bool> UsedAsync(NpgsqlConnection db, Guid userId, string key) => db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM ledger_transactions WHERE idempotency_scope = @scope AND idempotency_key = @key)", new { scope = $"user:{userId}", key });
    private static Task<Guid> WalletAsync(NpgsqlConnection db, Guid characterId) => db.ExecuteScalarAsync<Guid>("SELECT ledger_account_id FROM wallets WHERE character_id = @characterId", new { characterId });
    public static long SalesTax(long total, int rateBps) => total > 0 ? total * Math.Clamp(rateBps, 0, 5_000) / 10_000 : 0;
    private static Task<int> SalesTaxBpsAsync(NpgsqlConnection db) => db.ExecuteScalarAsync<int>("SELECT coalesce((SELECT rate_bps::int FROM taxes WHERE code = 'sales'), 0)");
    private static Task<Guid> TreasuryAsync(NpgsqlConnection db) => db.ExecuteScalarAsync<Guid>("SELECT id FROM ledger_accounts WHERE code = 'CITY_TREASURY'");
    /// <summary>Customers, wholesalers and staff who are not players live outside the ledger.</summary>
    private static Task<Guid> OutsideAsync(NpgsqlConnection db) => db.ExecuteScalarAsync<Guid>("SELECT id FROM ledger_accounts WHERE code = 'ISSUANCE'");
    private static async Task PayAsync(NpgsqlConnection db, string scope, string key, Guid? userId, string kind, string description, params (Guid Account, long Amount)[] parts)
    {
        // A fixed account order prevents deadlocks between simultaneous payments.
        var entries = parts.Where(p => p.Amount != 0).OrderBy(p => p.Account).ToArray(); if (entries.Length == 0) return;
        var id = await db.ExecuteScalarAsync<Guid>("INSERT INTO ledger_transactions(kind, idempotency_scope, idempotency_key, actor_user_id, description) VALUES (@kind, @scope, @key, @userId, @description) RETURNING id", new { kind, scope, key, userId, description });
        try { foreach (var (account, amount) in entries) await db.ExecuteAsync("INSERT INTO ledger_entries(transaction_id, account_id, amount, balance_after) VALUES (@id, @account, @amount, 0)", new { id, account, amount }); }
        catch (PostgresException e) when (e.ConstraintName == "ck_sufficient_funds") { throw AppException.Conflict("insufficient_funds", "Không đủ tiền."); }
    }
}
