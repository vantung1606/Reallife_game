using Dapper;
using Npgsql;
using Realm.Api.Characters;
using Realm.Api.Common;
using Realm.Api.Realtime;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.Homes;

/// <summary>One thing to do with a flat or a hotel room. Which fields count depends on Do; Expected is what the player was shown.</summary>
public sealed record SuiteRequest(string Do, long Expected = 0, int Days = 0, long Price = 0, bool On = false, string? Name = null, int Style = 0, int Quality = 0);

/// <summary>Buying, selling, renting and letting flats, and nights in hotels. Money and contract are written together or not at all; afterwards the book of doors is read again.</summary>
public sealed class SuiteService(NpgsqlDataSource source, WorldMap map, SuiteBook book, WorldServer world, Vehicles.Garage garage, TimeProvider time, ILogger<SuiteService> logger) : BackgroundService
{
    /// <summary>The city takes this from what the owner of a building or a flat earns, in percent; and days of unpaid fees after which a flat cannot be sold or let.</summary>
    private const int Tax = 10, SaleTax = 2, Arrears = 7; private const long MostPrice = 100_000_000;
    private sealed record Own { public Guid Id { get; init; } public Guid CharacterId { get; init; } public Guid UserId { get; init; } public long? SalePrice { get; init; } public long? RentPrice { get; init; } public DateTime FeesPaidUntil { get; init; } }
    private sealed record Lease { public Guid Id { get; init; } public Guid CharacterId { get; init; } public Guid UserId { get; init; } public Guid? LandlordCharacterId { get; init; } public bool IsHotel { get; init; } public long DayPrice { get; init; } public long Deposit { get; init; } public DateTime EndsAt { get; init; } }
    private static int Due(DateTime paidUntil) => (int)Math.Max(0, Math.Floor((DateTime.UtcNow - paidUntil).TotalDays));

    // ---- What there is ------------------------------------------------------------------------------------------------
    /// <summary>All doors of one building, as the desk shows them.</summary>
    public async Task<object> HouseAsync(Guid userId, Guid characterId, Guid parcel)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, characterId); if (map.Find(parcel) is not { } lot || book.House(lot) is not { } h) throw AppException.NotFound("Building"); var l = map.Lots[lot]; var now = time.GetUtcNow();
        var units = new List<object>(); for (var f = 1; f < h.Floors; f++) { if (!InteriorPlan.HasDoors(l, f)) continue; var on = Suites.On(h.Hotel, f, h.Floors); for (var d = 1; d <= on.Length; d++) units.Add(Unit(userId, lot, Suites.Code(f, d), Suites.Kind(on[d - 1]), f, now)); }
        return new { parcel, name = l.Name ?? $"{(h.Hotel ? "Khách sạn" : "Chung cư")} {l.Number} {l.Street}", address = $"{l.Number} {l.Street}, {map.Wards[l.Ward].Name}", hotel = h.Hotel, floors = h.Floors, door = Door(l), units, terms = Suites.Terms, depositDays = Suites.DepositDays, nightMinutes = Suites.NightMinutes, mostNights = Suites.MostNights };
    }
    private static object Door(Lot l) { var b = l.Building!; var f = b.Footprint; return new { x = (f.X0 + f.X1) / 2, z = b.Facing > 0 ? f.Z1 + 1.6 : f.Z0 - 1.6 }; }
    private object Unit(Guid user, int lot, int code, SuiteKind k, int floor, DateTimeOffset now)
    {
        var s = book.Of(lot, code); var let = s.Let(now); var day = k.Hotel ? k.Price : s.OwnerUser is null ? Suites.RentADay(k, floor) : s.RentPrice; var buy = k.Hotel ? null : s.OwnerUser is null ? Suites.Price(k, floor) : s.SalePrice; var mine = s.Occupant(now) == user;
        // A flat that is let can still change its owner; one that is bought for oneself cannot be rented.
        return new { code, floor, kind = k.Code, k.Name, area = k.Area, k.Rooms, s.Quality, price = buy is { } p && s.OwnerUser != user && !(let && s.OwnerUser is null) ? p : (long?)null, rent = !let && s.OwnerUser != user && day is { } r ? r : (long?)null, state = mine ? "mine" : s.OwnerUser == user ? "owned" : let || s.OwnerUser is not null && s.RentPrice is null && s.SalePrice is null ? "taken" : "free" };
    }
    /// <summary>One flat with everything its owner or tenant may see, or what a visitor may know.</summary>
    public async Task<object> OneAsync(Guid userId, Guid characterId, Guid parcel, int code)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, characterId); var (lot, k, floor) = Find(parcel, code); var s = book.Of(lot, code); var now = time.GetUtcNow(); var l = map.Lots[lot];
        var lives = s.Occupant(now) == userId; var owns = s.OwnerUser == userId; var own = owns ? await OwnAsync(db, parcel, code) : null; var lease = lives || owns ? await LeaseAsync(db, parcel, code) : null; var days = own is null ? 0 : Due(own.FeesPaidUntil);
        var keys = lives ? (await db.QueryAsync("SELECT k.character_id AS id, c.name::text AS name FROM suite_keys k JOIN characters c ON c.id = k.character_id WHERE k.parcel_id = @parcel AND k.code = @code ORDER BY c.name", new { parcel, code })).ToArray() : [];
        var paper = own is null ? null : await db.QuerySingleOrDefaultAsync("SELECT certificate, price, bought_at AS \"boughtAt\" FROM suite_ownership WHERE id = @Id", new { own.Id });
        return new
        {
            parcel, unit = Unit(userId, lot, code, k, floor, now), building = l.Name ?? $"{(k.Hotel ? "Khách sạn" : "Chung cư")} {l.Number} {l.Street}", address = $"{(k.Hotel ? "Phòng" : "Căn")} {Label(code)}, {l.Number} {l.Street}", hotel = k.Hotel, door = Door(l), lives, owns, s.Locked, s.Style, s.Quality, keys, paper, owner = s.OwnerName, tenant = owns ? s.TenantName : null,
            lease = lease is null ? null : new { ends = lease.EndsAt, day = lease.DayPrice, lease.Deposit, hotel = lease.IsHotel, mine = lease.UserId == userId }, salePrice = owns ? s.SalePrice : null, rentPrice = owns ? s.RentPrice : null, fees = owns ? new { days, amount = days * Suites.Fees(k), perDay = Suites.Fees(k) } : null,
            feePerDay = Suites.Fees(k), suggested = new { sale = Suites.Price(k, floor), rent = Suites.RentADay(k, floor) }, styles = Suites.Styles.Select(q => q.Name), qualities = Suites.Qualities, restyle = Suites.Restyle(k), upgrade = s.Quality < 3 && s.Items is null ? Suites.Upgrade(k, s.Quality + 1) : (long?)null, terms = Suites.Terms.Select(d => new { days = d, price = Suites.Rent(1000, d) / (double)(1000 * d) }), depositDays = Suites.DepositDays, nightMinutes = Suites.NightMinutes, mostNights = Suites.MostNights, now
        };
    }
    /// <summary>Everything this account owns or rents, and the buildings with rooms to let.</summary>
    public async Task<object> MineAsync(Guid userId, Guid characterId)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, characterId); var now = time.GetUtcNow();
        var mine = book.All.Where(s => s.State.OwnerUser == userId || s.State.TenantUser == userId && s.State.Let(now)).Select(s => (s, k: book.KindOf(s.Lot, s.Code))).Where(p => p.k is not null).Select(p => { var l = map.Lots[p.s.Lot]; var st = p.s.State; return new { parcel = l.ParcelId, code = p.s.Code, p.k!.Name, address = $"{(p.k.Hotel ? "Phòng" : "Căn")} {Label(p.s.Code)}, {l.Name ?? $"{l.Number} {l.Street}"}", owns = st.OwnerUser == userId, let = st.Let(now), tenant = st.OwnerUser == userId && st.TenantUser != userId ? st.TenantName : "", hotel = p.k.Hotel, ends = st.Let(now) ? st.LeaseEnds : (DateTimeOffset?)null, st.Locked, door = Door(l) }; });
        var houses = new List<object>(); for (var i = 0; i < map.Lots.Count; i++) if (book.House(i) is { } h) { var l = map.Lots[i]; var used = book.All.Count(s => s.Lot == i && s.State.Occupant(now) is not null); houses.Add(new { parcel = l.ParcelId, name = l.Name ?? $"{(h.Hotel ? "Khách sạn" : "Chung cư")} {l.Number} {l.Street}", ward = map.Wards[l.Ward].Name, hotel = h.Hotel, floors = h.Floors, free = Enumerable.Range(1, h.Floors - 1).Where(f => InteriorPlan.HasDoors(l, f)).Sum(f => Suites.On(h.Hotel, f, h.Floors).Length) - used, from = h.Hotel ? Suites.Kind("standard").Price : Suites.RentADay(Suites.Kind("studio"), 1), door = Door(l) }); }
        var past = await db.QueryAsync("SELECT l.parcel_id AS parcel, l.code, l.is_hotel AS hotel, l.paid, l.starts_at AS \"from\", l.ended_at AS \"to\", l.reason FROM suite_leases l JOIN characters c ON c.id = l.character_id WHERE c.user_id = @userId AND l.ended_at IS NOT NULL ORDER BY l.ended_at DESC LIMIT 8", new { userId });
        return new { mine, houses, past = past.Select(p => { var at = map.Find((Guid)p.parcel); return new { code = Label((int)p.code), hotel = (bool)p.hotel, paid = (long)p.paid, from = (DateTime)p.from, to = (DateTime)p.to, reason = (string)p.reason, address = at is { } i ? $"{map.Lots[i].Number} {map.Lots[i].Street}" : "" }; }) };
    }
    public static string Label(int code) => code.ToString("0000");
    private (int Lot, SuiteKind Kind, int Floor) Find(Guid parcel, int code) => map.Find(parcel) is { } lot && book.KindOf(lot, code) is { } k ? (lot, k, Suites.Split(code).Floor) : throw AppException.NotFound("Flat");
    private static Task<Own?> OwnAsync(NpgsqlConnection db, Guid parcel, int code) => db.QuerySingleOrDefaultAsync<Own?>("SELECT o.id, o.character_id, c.user_id, o.sale_price, o.rent_price, o.fees_paid_until FROM suite_ownership o JOIN characters c ON c.id = o.character_id WHERE o.parcel_id = @parcel AND o.code = @code AND o.released_at IS NULL", new { parcel, code });
    private static Task<Lease?> LeaseAsync(NpgsqlConnection db, Guid parcel, int code) => db.QuerySingleOrDefaultAsync<Lease?>("SELECT l.id, l.character_id, c.user_id, l.landlord_character_id, l.is_hotel, l.day_price, l.deposit, l.ends_at FROM suite_leases l JOIN characters c ON c.id = l.character_id WHERE l.parcel_id = @parcel AND l.code = @code AND l.ended_at IS NULL", new { parcel, code });

    // ---- Furniture ---------------------------------------------------------------------------------------------------------
    /// <summary>One piece in a flat. Paid: what it cost its owner; what came with the flat cost nothing and brings nothing.</summary>
    public sealed record Piece(string Kind, double X, double Z, int Turn, long Paid = 0);
    private static readonly System.Text.Json.JsonSerializerOptions web = new(System.Text.Json.JsonSerializerDefaults.Web);
    public static Piece[] Pieces(string json) => System.Text.Json.JsonSerializer.Deserialize<Piece[]>(json, web) ?? [];
    private static async Task<(Piece[] Items, int Layout, bool Own)> StandingAsync(NpgsqlConnection db, Guid parcel, int code, SuiteKind k) { var (json, layout, quality) = await db.QuerySingleOrDefaultAsync<(string? Items, int Layout, int Quality)>("SELECT items::text, layout, quality::int FROM suites WHERE parcel_id = @parcel AND code = @code", new { parcel, code }); return (json is null ? [.. Suites.Layout(k, Math.Max(1, quality)).Items.Select(i => new Piece(i.Kind, i.X, i.Z, i.Turn))] : Pieces(json), layout, json is not null); }
    /// <summary>The drawing of a flat with everything in it, for its owner.</summary>
    public async Task<object> LayoutAsync(Guid userId, Guid me, Guid parcel, int code)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, me); var (lot, k, _) = Find(parcel, code); await EnsureFurnishesAsync(db, userId, parcel, code, k); var (items, layout, own) = await StandingAsync(db, parcel, code, k); var flat = Suites.Layout(k, 1); var (walls, doors) = HomePlan.Cut(flat.Plan); double[] A(Area a) => [a.X0, a.Z0, a.X1, a.Z1];
        var shop = (await db.QueryAsync<(string Code, string Name, long Price, string Category)>("SELECT code, name, reference_price, category FROM household_items ORDER BY sort_order, code")).Select(s => { var a = HomePlan.Space(new(s.Code, 0, 0, 0)); return new { code = s.Code, name = s.Name, price = s.Price, category = s.Category, w = a.X1 - a.X0, d = a.Z1 - a.Z0, flat = HomePlan.Sizes[s.Code].W == 0 }; }); return new { x = flat.X, z = flat.Z, walls = walls.Select(A), doors = doors.Select(A), items, layout, own, shop, most = Suites.MostItems, resalePercent = Suites.ResalePercent };
    }
    private static async Task EnsureFurnishesAsync(NpgsqlConnection db, Guid userId, Guid parcel, int code, SuiteKind k) { if (k.Hotel || (await OwnAsync(db, parcel, code))?.UserId != userId) throw new AppException(403, "not_owner", "Chỉ chủ căn hộ kê lại đồ được."); if (await LeaseAsync(db, parcel, code) is { } l && l.EndsAt > DateTime.UtcNow) throw AppException.Conflict("let", "Đang có người thuê, đợi hết hợp đồng rồi kê lại đồ."); }
    /// <summary>Puts the furniture of a flat where its owner drew it: new pieces are paid for, missing ones are sold for half of what they cost. All of it or nothing.</summary>
    public async Task FurnishAsync(Guid userId, Guid me, Guid parcel, int code, FurnishRequest r, string key, string? ip)
    {
        if (key.Length is < 8 or > 90) throw AppException.Invalid("Header 'Idempotency-Key' must have 8-90 characters."); var (lot, k, _) = Find(parcel, code); var asked = r.Items ?? []; await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, me);
        await using (var tx = await db.BeginTransactionAsync())
        {
            await db.ExecuteAsync("SELECT pg_advisory_xact_lock(hashtextextended(@door, 7))", new { door = $"{parcel}:{code}" }); await EnsureFurnishesAsync(db, userId, parcel, code, k); var (now, layout, _) = await StandingAsync(db, parcel, code, k); if (await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM ledger_transactions WHERE idempotency_scope = @scope AND idempotency_key = @key)", new { scope = $"user:{userId}", key })) return; if (layout != r.Layout) throw AppException.Conflict("changed", "Đồ trong nhà vừa đổi ở nơi khác. Hãy mở lại bản vẽ.");
            var kept = asked.Where(i => i?.From is not null).Select(i => i.From!.Value).ToArray(); if (asked.Any(i => i is null || i.From is null == i.Kind is null) || kept.Distinct().Count() != kept.Length || kept.Any(i => i < 0 || i >= now.Length)) throw AppException.Invalid("The drawing is not valid.");
            var prices = (await db.QueryAsync<(string Code, long Price)>("SELECT code, reference_price FROM household_items")).ToDictionary(p => p.Code, p => p.Price); if (asked.Any(i => i.Kind is { } c && !prices.ContainsKey(c))) throw AppException.NotFound("Item");
            var next = asked.Select(i => new Piece(i.Kind ?? now[i.From!.Value].Kind, Math.Round(i.X, 2), Math.Round(i.Z, 2), i.Turn, i.Kind is { } c ? prices[c] : now[i.From!.Value].Paid)).ToArray(); if (Suites.Problem(Suites.Layout(k, 1), [.. next.Select(p => new PlacedItem(p.Kind, p.X, p.Z, p.Turn))]) is { } problem) throw AppException.Conflict("bad_design", problem);
            var back = now.Where((_, i) => !kept.Contains(i)).Sum(p => p.Paid * Suites.ResalePercent / 100); var cost = asked.Where(i => i.Kind is not null).Sum(i => prices[i.Kind!]) - back; if (cost != r.Expected) throw AppException.Conflict("price_changed", "Giá vừa thay đổi. Hãy xem lại."); var where = $"căn {Label(code)}, {map.Lots[lot].Number} {map.Lots[lot].Street}";
            if (cost > 0) await PayAsync(db, userId, me, cost, null, 0, 0, "purchase", key, $"Sắm đồ cho {where}"); else if (cost < 0) await Jobs.JobService.TransferAsync(db, userId, me, -cost, "resale", key, $"Bán bớt đồ trong {where}");
            await db.ExecuteAsync("UPDATE suites SET items = @items::jsonb, layout = layout + 1 WHERE parcel_id = @parcel AND code = @code", new { items = System.Text.Json.JsonSerializer.Serialize(next, web), parcel, code }); await Audit.WriteAsync(db, userId, "suite.furnish", "parcel", parcel.ToString(), ip, new { code, cost, next.Length }); await tx.CommitAsync();
        }
        await book.RefreshAsync(parcel, code);
    }

    // ---- Doing something ------------------------------------------------------------------------------------------------
    public async Task ActAsync(Guid userId, Guid me, Guid parcel, int code, SuiteRequest r, string key, string? ip)
    {
        if (key.Length is < 8 or > 90) throw AppException.Invalid("Header 'Idempotency-Key' must have 8-90 characters."); var (lot, k, floor) = Find(parcel, code); await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, me);
        await using (var tx = await db.BeginTransactionAsync())
        {
            // One at a time for one door: whoever comes second sees what the first has done.
            await db.ExecuteAsync("SELECT pg_advisory_xact_lock(hashtextextended(@door, 7))", new { door = $"{parcel}:{code}" }); if (await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM ledger_transactions WHERE idempotency_scope = @scope AND idempotency_key = @key)", new { scope = $"user:{userId}", key })) return;
            await db.ExecuteAsync("INSERT INTO suites(parcel_id, code) VALUES (@parcel, @code) ON CONFLICT DO NOTHING", new { parcel, code }); var lease = await LeaseAsync(db, parcel, code); if (lease is not null && lease.EndsAt <= DateTime.UtcNow) { await EndAsync(db, parcel, code, lease, "Hết hạn"); lease = null; }
            var own = await OwnAsync(db, parcel, code); var where = $"{(k.Hotel ? "phòng" : "căn")} {Label(code)}, {map.Lots[lot].Number} {map.Lots[lot].Street}"; var lives = lease is not null ? lease.UserId == userId : own?.UserId == userId; void Mine() { if (own?.UserId != userId) throw new AppException(403, "not_owner", "Chỉ chủ căn hộ làm được việc này."); } void Living() { if (!lives) throw new AppException(403, "not_resident", "Chỉ người đang ở làm được việc này."); }
            switch (r.Do)
            {
                case "buy": await BuyAsync(db, userId, me, parcel, code, k, floor, own, r.Expected, key, where); break;
                case "rent" or "book":
                    {
                        if ((r.Do == "book") != k.Hotel) throw AppException.Invalid("Loại hợp đồng không hợp với nơi này."); if (lease is not null) throw AppException.Conflict("taken", "Nơi này vừa có người thuê rồi."); if (own?.UserId == userId) throw AppException.Conflict("own", "Đây là căn của bạn."); if (own is { RentPrice: null }) throw AppException.Conflict("not_for_rent", "Chủ căn hộ không cho thuê.");
                        if (k.Hotel ? r.Days is < 1 or > Suites.MostNights : !Suites.Terms.Contains(r.Days)) throw AppException.Invalid("Thời hạn không hợp lệ."); var day = k.Hotel ? k.Price : own?.RentPrice ?? Suites.RentADay(k, floor); var rent = k.Hotel ? day * r.Days : Suites.Rent(day, r.Days); var deposit = k.Hotel ? 0 : day * Suites.DepositDays; Shown(rent + deposit, r.Expected);
                        // The deposit waits in the city's treasury until the contract ends.
                        var paid = await PayAsync(db, userId, me, rent + deposit, own?.CharacterId ?? await LandlordAsync(db, parcel), rent, Tax, "rent", key, $"{(k.Hotel ? "Đặt" : "Thuê")} {where}, {r.Days} {(k.Hotel ? "đêm" : "ngày")}");
                        await db.ExecuteAsync("INSERT INTO suite_leases(parcel_id, code, character_id, landlord_character_id, is_hotel, day_price, paid, deposit, ends_at, ledger_transaction_id) VALUES (@parcel, @code, @me, @landlord, @Hotel, @day, @rent, @deposit, now() + @lasts, @paid)", new { parcel, code, me, landlord = own?.CharacterId, k.Hotel, day, rent, deposit, lasts = Lasts(k, r.Days), paid });
                        await db.ExecuteAsync("UPDATE suites SET locked = true WHERE parcel_id = @parcel AND code = @code; DELETE FROM suite_keys WHERE parcel_id = @parcel AND code = @code", new { parcel, code }); break;
                    }
                case "extend":
                    {
                        if (lease is null || lease.UserId != userId) throw new AppException(403, "not_resident", "Bạn không thuê nơi này."); if (k.Hotel ? r.Days is < 1 or > Suites.MostNights : !Suites.Terms.Contains(r.Days)) throw AppException.Invalid("Thời hạn không hợp lệ."); if (lease.EndsAt > DateTime.UtcNow.AddDays(60)) throw AppException.Conflict("too_long", "Hợp đồng đã kéo dài hơn 60 ngày tới rồi.");
                        var rent = k.Hotel ? lease.DayPrice * r.Days : Suites.Rent(lease.DayPrice, r.Days); Shown(rent, r.Expected); await PayAsync(db, userId, me, rent, lease.LandlordCharacterId ?? await LandlordAsync(db, parcel), rent, Tax, "rent", key, $"Gia hạn {where}, {r.Days} {(k.Hotel ? "đêm" : "ngày")}"); await db.ExecuteAsync("UPDATE suite_leases SET ends_at = ends_at + @lasts, paid = paid + @rent WHERE id = @Id", new { lasts = Lasts(k, r.Days), rent, lease.Id }); break;
                    }
                case "end": if (lease is null || lease.UserId != userId) throw new AppException(403, "not_resident", "Bạn không thuê nơi này."); await EndAsync(db, parcel, code, lease, k.Hotel ? "Trả phòng" : "Trả căn hộ"); break;
                case "sell": Mine(); if (r.Price is < 0 or > MostPrice) throw AppException.Invalid("Giá không hợp lệ."); if (r.Price > 0) Settled(own!); await db.ExecuteAsync("UPDATE suite_ownership SET sale_price = nullif(@Price, 0) WHERE id = @Id", new { r.Price, own!.Id }); break;
                case "let": Mine(); if (r.Price is < 0 or > MostPrice / 100) throw AppException.Invalid("Giá không hợp lệ."); if (r.Price > 0) Settled(own!); await db.ExecuteAsync("UPDATE suite_ownership SET rent_price = nullif(@Price, 0) WHERE id = @Id", new { r.Price, own!.Id }); break;
                case "fees":
                    {
                        Mine(); var days = Due(own!.FeesPaidUntil); if (days == 0) throw AppException.Conflict("nothing_due", "Chưa có khoản nào phải nộp."); var sum = days * Suites.Fees(k); Shown(sum, r.Expected);
                        await PayAsync(db, userId, me, sum, null, 0, 0, "purchase", key, $"Điện, nước và phí quản lý {where}, {days} ngày"); await db.ExecuteAsync("UPDATE suite_ownership SET fees_paid_until = fees_paid_until + @lasts WHERE id = @Id", new { lasts = TimeSpan.FromDays(days), own.Id }); break;
                    }
                case "lock": Living(); await db.ExecuteAsync("UPDATE suites SET locked = @On WHERE parcel_id = @parcel AND code = @code", new { r.On, parcel, code }); break;
                case "key":
                    {
                        Living(); if (k.Hotel && r.On && await db.ExecuteScalarAsync<int>("SELECT count(*)::int FROM suite_keys WHERE parcel_id = @parcel AND code = @code", new { parcel, code }) >= 4) throw AppException.Conflict("too_many", "Phòng khách sạn chỉ có thêm bốn chìa.");
                        var who = await db.ExecuteScalarAsync<Guid?>("SELECT id FROM characters WHERE name = @Name AND deleted_at IS NULL", new { r.Name }) ?? throw AppException.NotFound("Character"); if (who == me) throw AppException.Invalid("Bạn đang ở đây rồi.");
                        if (r.On) await db.ExecuteAsync("INSERT INTO suite_keys(parcel_id, code, character_id) VALUES (@parcel, @code, @who) ON CONFLICT DO NOTHING", new { parcel, code, who }); else await db.ExecuteAsync("DELETE FROM suite_keys WHERE parcel_id = @parcel AND code = @code AND character_id = @who", new { parcel, code, who }); break;
                    }
                case "style": Living(); if (k.Hotel || lease is not null) throw AppException.Conflict("not_yours", "Chỉ chủ căn hộ đang ở mới đổi được nội thất."); if (r.Style < 0 || r.Style >= Suites.Styles.Length) throw AppException.Invalid("Phong cách không hợp lệ."); Shown(Suites.Restyle(k), r.Expected); await PayAsync(db, userId, me, Suites.Restyle(k), null, 0, 0, "construction", key, $"Đổi phong cách {where}"); await db.ExecuteAsync("UPDATE suites SET style = @Style WHERE parcel_id = @parcel AND code = @code", new { r.Style, parcel, code }); break;
                case "upgrade":
                    {
                        Mine(); if (lease is not null) throw AppException.Conflict("let", "Đang có người thuê, đợi hết hợp đồng rồi nâng cấp."); if (await db.ExecuteScalarAsync<bool>("SELECT items IS NOT NULL FROM suites WHERE parcel_id = @parcel AND code = @code", new { parcel, code })) throw AppException.Conflict("furnished", "Bạn đã tự kê đồ, nên hãy mua thêm từng món trong mục Kê đồ."); var quality = await db.ExecuteScalarAsync<int>("SELECT quality::int FROM suites WHERE parcel_id = @parcel AND code = @code", new { parcel, code }); if (quality >= 3) throw AppException.Conflict("best", "Nội thất đã ở mức cao nhất."); var price = Suites.Upgrade(k, quality + 1); Shown(price, r.Expected);
                        await PayAsync(db, userId, me, price, null, 0, 0, "construction", key, $"Nâng cấp nội thất {where}"); await db.ExecuteAsync("UPDATE suites SET quality = quality + 1 WHERE parcel_id = @parcel AND code = @code", new { parcel, code }); break;
                    }
                default: throw AppException.Invalid("Unknown action.");
            }
            await Audit.WriteAsync(db, userId, "suite." + r.Do, "parcel", parcel.ToString(), ip, new { code, r.Days, r.Price, r.Expected }); await tx.CommitAsync();
        }
        await book.RefreshAsync(parcel, code);
    }
    private static TimeSpan Lasts(SuiteKind k, int days) => k.Hotel ? TimeSpan.FromMinutes(Suites.NightMinutes * days) : TimeSpan.FromDays(days);
    private static void Shown(long price, long expected) { if (price > expected) throw AppException.Conflict("price_changed", $"Giá giờ là {price / 100m:0.##} RC. Hãy xem lại."); }
    private static void Settled(Own own) { if (Due(own.FeesPaidUntil) > Arrears) throw AppException.Conflict("fees_due", "Bạn còn nợ phí quản lý. Nộp phí rồi mới bán hoặc cho thuê được."); }
    /// <summary>Whoever owns the whole building earns from the flats and rooms the city would otherwise earn from.</summary>
    private static Task<Guid?> LandlordAsync(NpgsqlConnection db, Guid parcel) => db.ExecuteScalarAsync<Guid?>("SELECT character_id FROM parcel_ownership WHERE parcel_id = @parcel AND released_at IS NULL AND owner_type = 'character'", new { parcel });

    private async Task BuyAsync(NpgsqlConnection db, Guid userId, Guid me, Guid parcel, int code, SuiteKind k, int floor, Own? own, long expected, string key, string where)
    {
        if (k.Hotel) throw AppException.Conflict("not_for_sale", "Phòng khách sạn chỉ cho thuê."); if (own?.UserId == userId) throw AppException.Conflict("own", "Căn này đã là của bạn."); if (own is { SalePrice: null }) throw AppException.Conflict("not_for_sale", "Căn này đã có chủ và không bán."); if (own is null && await LeaseAsync(db, parcel, code) is { } l && l.UserId != userId) throw AppException.Conflict("let", "Căn này đang có người thuê.");
        if (own is not null) Settled(own); var price = own?.SalePrice ?? Suites.Price(k, floor); Shown(price, expected); var paid = await PayAsync(db, userId, me, price, own?.CharacterId ?? await LandlordAsync(db, parcel), price, own is null ? Tax : SaleTax, "property_sale", key, $"Mua {where}");
        if (own is not null) { await db.ExecuteAsync("UPDATE suite_ownership SET released_at = now(), sale_price = NULL, rent_price = NULL WHERE id = @Id", new { own.Id }); await db.ExecuteAsync("DELETE FROM suite_keys WHERE parcel_id = @parcel AND code = @code AND NOT EXISTS (SELECT 1 FROM suite_leases WHERE parcel_id = @parcel AND code = @code AND ended_at IS NULL)", new { parcel, code }); }
        await db.ExecuteAsync("INSERT INTO suite_ownership(parcel_id, code, character_id, price, ledger_transaction_id) VALUES (@parcel, @code, @me, @price, @paid)", new { parcel, code, me, price, paid });
        // Who bought the flat they were renting lives in it as its owner from now on; the deposit comes back. Other tenants stay, and pay the new owner.
        if (await LeaseAsync(db, parcel, code) is { } lease) { if (lease.UserId == userId) await EndAsync(db, parcel, code, lease, "Đã mua căn hộ"); }
    }
    /// <summary>Ends a contract and gives the deposit back.</summary>
    private static async Task EndAsync(NpgsqlConnection db, Guid parcel, int code, Lease lease, string reason)
    {
        if (await db.ExecuteAsync("UPDATE suite_leases SET ended_at = least(now(), ends_at), reason = @reason WHERE id = @Id AND ended_at IS NULL", new { reason, lease.Id }) == 0) return; if (lease.Deposit > 0) await Jobs.JobService.TransferAsync(db, lease.UserId, lease.CharacterId, lease.Deposit, "transfer", $"deposit:{lease.Id}", $"Hoàn tiền cọc căn {Label(code)}");
        await db.ExecuteAsync("UPDATE suites SET locked = true WHERE parcel_id = @parcel AND code = @code; DELETE FROM suite_keys WHERE parcel_id = @parcel AND code = @code", new { parcel, code });
    }
    /// <summary>From the purse, or from the bank account when the purse is too small. earner gets earned less the tax; the rest, or everything, goes to the city.</summary>
    private static async Task<Guid> PayAsync(NpgsqlConnection db, Guid userId, Guid me, long amount, Guid? earner, long earned, int tax, string kind, string key, string text)
    {
        var purse = await db.QuerySingleAsync<(Guid Id, long Balance)>("SELECT a.id, a.balance FROM wallets w JOIN ledger_accounts a ON a.id = w.ledger_account_id WHERE w.character_id = @me", new { me }); var from = purse.Id;
        if (purse.Balance < amount) from = await db.ExecuteScalarAsync<Guid?>("SELECT a.id FROM bank_accounts b JOIN ledger_accounts a ON a.id = b.ledger_account_id WHERE b.character_id = @me AND b.type = 'checking' AND a.balance >= @amount LIMIT 1", new { me, amount }) ?? throw AppException.Conflict("insufficient_funds", $"Cần {amount / 100m:0.##} RC. Cả ví lẫn tài khoản ngân hàng của bạn đều chưa đủ.");
        Guid? to = earner is { } e && e != me ? await db.ExecuteScalarAsync<Guid?>("SELECT ledger_account_id FROM wallets WHERE character_id = @e", new { e }) : null; var income = to is null ? 0 : earned - earned * tax / 100; var city = await db.ExecuteScalarAsync<Guid>("SELECT id FROM ledger_accounts WHERE code = 'CITY_TREASURY'");
        var id = await db.ExecuteScalarAsync<Guid?>("INSERT INTO ledger_transactions(kind, idempotency_scope, idempotency_key, actor_user_id, description) VALUES (@kind, @scope, @key, @userId, @text) ON CONFLICT (idempotency_scope, idempotency_key) DO NOTHING RETURNING id", new { kind, scope = $"user:{userId}", key, userId, text }) ?? throw AppException.Conflict("repeated", "Yêu cầu này đã được xử lý.");
        try { foreach (var (account, sum) in new[] { (from, -amount), (city, amount - income), (to ?? Guid.Empty, income) }.Where(x => x.Item2 != 0).OrderBy(x => x.Item1)) await db.ExecuteAsync("INSERT INTO ledger_entries(transaction_id, account_id, amount, balance_after) VALUES (@id, @account, @sum, 0)", new { id, account, sum }); }
        catch (PostgresException x) when (x.ConstraintName == "ck_sufficient_funds") { throw AppException.Conflict("insufficient_funds", "Bạn không đủ tiền."); }
        return id;
    }

    // ---- Doors -----------------------------------------------------------------------------------------------------------
    /// <summary>Rings at a door: whoever lives there hears it and may open.</summary>
    public async Task RingAsync(Guid userId, Guid me, Guid parcel, int code)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, me); var (lot, k, _) = Find(parcel, code); var lives = book.Of(lot, code).Occupant(time.GetUtcNow()) ?? throw AppException.Conflict("empty", "Chưa có ai ở đây."); var name = await db.ExecuteScalarAsync<string>("SELECT name::text FROM characters WHERE id = @me", new { me });
        if (!world.TellUser(lives, new { t = "ring", parcel, code, who = me, name, label = $"{(k.Hotel ? "phòng" : "căn")} {Label(code)}" })) throw AppException.Conflict("nobody_home", "Chủ nhà đang không chơi.");
    }
    /// <summary>Lets somebody in who rang.</summary>
    public async Task AdmitAsync(Guid userId, Guid me, Guid parcel, int code, Guid guest)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, me); var (lot, _, _) = Find(parcel, code); if (!book.Lives(userId, lot, code)) throw new AppException(403, "not_resident", "Chỉ người đang ở mới mở cửa được."); book.Visit(guest, lot, code, TimeSpan.FromMinutes(30)); world.Tell(guest, new { t = "notice", text = $"Cửa {Label(code)} đã mở, mời bạn vào." });
    }
    /// <summary>Has the car brought into a bay in front of the house where its owner lives or stays.</summary>
    public async Task ParkAsync(Guid userId, Guid me, Guid parcel, int code)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, me); var (lot, _, _) = Find(parcel, code); if (!book.Lives(userId, lot, code)) throw new AppException(403, "not_resident", "Chỗ đỗ chỉ dành cho người đang ở đây.");
        await garage.Ask(() => { var car = garage.Of(me) ?? throw AppException.Conflict("no_car", "Bạn chưa có ô tô."); if (car.Driver is not null || car.Passenger is not null || car.Guest is not null) throw AppException.Conflict("in_use", "Trong xe đang có người hoặc khách."); if (car.RepairUntil is not null) throw AppException.Conflict("repairing", "Xe đang được sửa ở gara."); garage.PutDown(car, garage.BlockBay(map.Lots[lot], car.Body.Model, car.Id) ?? throw AppException.Conflict("no_place", "Chỗ đỗ trước tòa nhà đã đầy.")); return true; });
    }
    /// <summary>Opens the door and tells every friend who is playing. Neighbours come by themselves (Realtime/Indoors).</summary>
    public async Task<object> PartyAsync(Guid userId, Guid me, Guid parcel, int code)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, me); var (lot, k, _) = Find(parcel, code); if (!book.Lives(userId, lot, code)) throw new AppException(403, "not_resident", "Chỉ người đang ở mới mở tiệc được.");
        if (parties.TryGetValue(userId, out var last) && time.GetUtcNow() - last < TimeSpan.FromMinutes(5)) throw AppException.Conflict("just_now", "Bạn vừa mời xong. Đợi năm phút rồi mời tiếp nhé."); parties[userId] = time.GetUtcNow(); await db.ExecuteAsync("UPDATE suites SET locked = false WHERE parcel_id = @parcel AND code = @code", new { parcel, code });
        var name = await db.ExecuteScalarAsync<string>("SELECT name::text FROM characters WHERE id = @me", new { me }); var friends = await db.QueryAsync<Guid>("SELECT CASE WHEN character_a = @me THEN character_b ELSE character_a END FROM friendships WHERE status = 'accepted' AND @me IN (character_a, character_b)", new { me }); var l = map.Lots[lot]; var f = l.Building!.Footprint; var told = 0;
        foreach (var friend in friends) if (world.IsPlaying(friend)) { told++; book.Visit(friend, lot, code, TimeSpan.FromMinutes(30)); world.Tell(friend, new { t = "social", kind = "invite", from = me, name, more = new { x = (f.X0 + f.X1) / 2, z = l.Building.Facing > 0 ? f.Z1 + 1.6 : f.Z0 - 1.6, label = $"{(k.Hotel ? "Phòng" : "Căn")} {Label(code)}, {l.Number} {l.Street}", minutes = 30 } }); }
        await book.RefreshAsync(parcel, code); return new { told };
    }
    private readonly System.Collections.Concurrent.ConcurrentDictionary<Guid, DateTimeOffset> parties = new();
    /// <summary>Somebody wants to see a free flat before renting it: the desk opens it for some minutes.</summary>
    public async Task LookAsync(Guid userId, Guid me, Guid parcel, int code)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, me); var (lot, _, _) = Find(parcel, code); if (book.Of(lot, code).Occupant(time.GetUtcNow()) is not null) throw AppException.Conflict("taken", "Nơi này đang có người ở, không xem được."); book.Visit(me, lot, code, TimeSpan.FromMinutes(5));
    }

    /// <summary>Contracts run out by themselves; the tenant is told, and goes out into the corridor.</summary>
    protected override async Task ExecuteAsync(CancellationToken stop)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(5));
        while (await timer.WaitForNextTickAsync(stop)) try { await SweepAsync(); } catch (Exception e) when (e is not OperationCanceledException) { logger.LogError(e, "Contracts could not be ended"); }
    }
    public async Task SweepAsync()
    {
        await using var db = await source.OpenConnectionAsync(); foreach (var (parcel, code) in (await db.QueryAsync<(Guid, int)>("SELECT parcel_id, code FROM suite_leases WHERE ended_at IS NULL AND ends_at <= now() LIMIT 50")).ToArray())
        {
            Lease? lease; await using (var tx = await db.BeginTransactionAsync()) { await db.ExecuteAsync("SELECT pg_advisory_xact_lock(hashtextextended(@door, 7))", new { door = $"{parcel}:{code}" }); lease = await LeaseAsync(db, parcel, code); if (lease is null || lease.EndsAt > DateTime.UtcNow) continue; await EndAsync(db, parcel, code, lease, "Hết hạn"); await tx.CommitAsync(); }
            await book.RefreshAsync(parcel, code); world.TellUser(lease.UserId, new { t = "notice", text = $"Hợp đồng {(lease.IsHotel ? "phòng" : "căn")} {Label(code)} đã hết hạn.{(lease.Deposit > 0 ? $" Tiền cọc {lease.Deposit / 100m:0.##} RC đã trả lại bạn." : "")}" }); world.TellUser(lease.UserId, new { t = "money" });
        }
    }
}

public sealed record GuestRequest(Guid Guest);
/// <summary>From: number of a piece that is there already; Kind: a new one from the shop.</summary>
public sealed record FurnishItem(int? From, string? Kind, double X, double Z, int Turn);
public sealed record FurnishRequest(int Layout, FurnishItem[]? Items, long Expected);
public static class SuiteEndpoints
{
    public static void MapSuites(this RouteGroupBuilder api)
    {
        var me = api.MapGroup("/characters/{id:guid}/suites"); static Guid U(HttpContext h) => h.User.UserId();
        me.MapGet("", async (Guid id, SuiteService s, HttpContext h) => Reply.Ok(await s.MineAsync(U(h), id))); me.MapGet("/{parcel:guid}", async (Guid id, Guid parcel, SuiteService s, HttpContext h) => Reply.Ok(await s.HouseAsync(U(h), id, parcel)));
        me.MapGet("/{parcel:guid}/{code:int}", async (Guid id, Guid parcel, int code, SuiteService s, HttpContext h) => Reply.Ok(await s.OneAsync(U(h), id, parcel, code)));
        me.MapPost("/{parcel:guid}/{code:int}", async (Guid id, Guid parcel, int code, SuiteRequest r, SuiteService s, HttpContext h) => { await s.ActAsync(U(h), id, parcel, code, r, h.Request.Headers["Idempotency-Key"].ToString(), h.Ip()); return Reply.Ok(await s.OneAsync(U(h), id, parcel, code)); });
        me.MapGet("/{parcel:guid}/{code:int}/layout", async (Guid id, Guid parcel, int code, SuiteService s, HttpContext h) => Reply.Ok(await s.LayoutAsync(U(h), id, parcel, code))); me.MapPost("/{parcel:guid}/{code:int}/layout", async (Guid id, Guid parcel, int code, FurnishRequest r, SuiteService s, HttpContext h) => { await s.FurnishAsync(U(h), id, parcel, code, r, h.Request.Headers["Idempotency-Key"].ToString(), h.Ip()); return Reply.Ok(await s.LayoutAsync(U(h), id, parcel, code)); });
        me.MapPost("/{parcel:guid}/{code:int}/park", async (Guid id, Guid parcel, int code, SuiteService s, HttpContext h) => { await s.ParkAsync(U(h), id, parcel, code); return Reply.Ok(null); });
        me.MapPost("/{parcel:guid}/{code:int}/party", async (Guid id, Guid parcel, int code, SuiteService s, HttpContext h) => Reply.Ok(await s.PartyAsync(U(h), id, parcel, code)));
        me.MapPost("/{parcel:guid}/{code:int}/ring", async (Guid id, Guid parcel, int code, SuiteService s, HttpContext h) => { await s.RingAsync(U(h), id, parcel, code); return Reply.Ok(null); });
        me.MapPost("/{parcel:guid}/{code:int}/look", async (Guid id, Guid parcel, int code, SuiteService s, HttpContext h) => { await s.LookAsync(U(h), id, parcel, code); return Reply.Ok(null); });
        me.MapPost("/{parcel:guid}/{code:int}/admit", async (Guid id, Guid parcel, int code, GuestRequest g, SuiteService s, HttpContext h) => { await s.AdmitAsync(U(h), id, parcel, code, g.Guest); return Reply.Ok(null); });
    }
}
