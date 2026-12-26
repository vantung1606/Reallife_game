using Dapper;
using Npgsql;
using Realm.Api.Characters;
using Realm.Api.Common;
using Realm.Api.Jobs;
using Realm.Domain;

namespace Realm.Api.Fishing;

/// <summary>A rod or a pack of bait. Strength, Reel, Reach and Luck say something about rods only.</summary>
public sealed record Gear
{
    public string Code { get; init; } = ""; public string Name { get; init; } = ""; public string About { get; init; } = ""; public string Kind { get; init; } = ""; public long Price { get; init; } public int Pack { get; init; } public int MinLevel { get; init; }
    public double Strength { get; init; } public double Reel { get; init; } public double Reach { get; init; } public double Luck { get; init; }
}
/// <summary>What came out of the water, as it was written down.</summary>
public sealed record Catch(Guid Id, FishKind Kind, double Cm, int Grams, long Price, bool First, bool Record, int Xp, int Total, int Level, int Basket);
public sealed record GearRequest(string? Code);
public sealed record FishRequest(Guid[]? Ids);

/// <summary>Tackle, catches, the book and the fish stalls. What bites is decided in <see cref="Realtime.Angling"/>; here it is kept.</summary>
public sealed class FishingService(NpgsqlDataSource source)
{
    public const string FirstRod = "can_truc", FirstBait = "giun"; private const int MostBait = 200, Ranked = 20;
    private sealed record Stock(IReadOnlyList<FishKind> Kinds, IReadOnlyDictionary<string, Gear> Gear);
    private Stock? stock;

    /// <summary>Species and tackle change only with a migration, so they are read once.</summary>
    private async Task<Stock> StockAsync()
    {
        if (stock is { } known) return known; await using var db = await source.OpenConnectionAsync();
        var kinds = (await db.QueryAsync<FishKind>("SELECT code, name, about, waters, rarity::int, min_cm::int, max_cm::int, build::float8, force::float8, price, from_hour::int, to_hour::int, seasons, baits, xp::int FROM fish_species ORDER BY sort_order")).ToArray();
        var gear = (await db.QueryAsync<Gear>("SELECT code, name, about, kind, price, pack::int, min_level::int, strength::float8, reel::float8, reach::float8, luck::float8 FROM fishing_gear ORDER BY sort_order")).ToDictionary(g => g.Code);
        return stock = new(kinds, gear);
    }
    public async Task<IReadOnlyList<FishKind>> KindsAsync() => (await StockAsync()).Kinds;

    /// <summary>Everybody owns a bamboo rod and gets one handful of worms to begin with.</summary>
    private static Task StartAsync(NpgsqlConnection db, Guid id) => db.ExecuteAsync("INSERT INTO character_fishing_gear(character_id, gear_code, quantity) SELECT @id, code, pack FROM fishing_gear WHERE code IN (@FirstRod, @FirstBait) ON CONFLICT DO NOTHING", new { id, FirstRod, FirstBait });
    private static Task<decimal> XpAsync(NpgsqlConnection db, Guid id) => db.ExecuteScalarAsync<decimal>("SELECT coalesce((SELECT value FROM character_stats WHERE character_id = @id AND stat_key = 'fishing_xp'), 0)", new { id });
    private static Task<int> CarriedAsync(NpgsqlConnection db, Guid id) => db.ExecuteScalarAsync<int>("SELECT count(*)::int FROM fish_catches WHERE character_id = @id AND left_at IS NULL", new { id });

    /// <summary>Everything that has to be right before a line is thrown.</summary>
    public async Task<Rod> PrepareAsync(Guid id, string rod, string bait)
    {
        var all = (await StockAsync()).Gear; if (!all.TryGetValue(rod, out var r) || r.Kind != "rod" || !all.TryGetValue(bait, out var b) || b.Kind != "bait") throw AppException.NotFound("Fishing gear");
        await using var db = await source.OpenConnectionAsync(); await StartAsync(db, id);
        var have = (await db.QueryAsync<(string, int)>("SELECT gear_code, quantity::int FROM character_fishing_gear WHERE character_id = @id AND gear_code IN (@rod, @bait)", new { id, rod, bait })).ToDictionary(p => p.Item1, p => p.Item2);
        if (have.GetValueOrDefault(rod) == 0) throw AppException.Conflict("no_rod", $"Bạn chưa có {r.Name.ToLowerInvariant()}.");
        if (have.GetValueOrDefault(bait) == 0) throw AppException.Conflict("no_bait", $"Hết {b.Name.ToLowerInvariant()} rồi. Quầy ở bến câu có bán.");
        if (await CarriedAsync(db, id) >= Domain.Fishing.Basket) throw AppException.Conflict("basket_full", $"Giỏ đã đầy {Domain.Fishing.Basket} con. Hãy bán bớt hoặc thả về nước.");
        return new(r.Code, r.Strength, r.Reel, r.Reach, r.Luck);
    }

    private static Task SpendAsync(NpgsqlConnection db, Guid id, string bait) => db.ExecuteAsync("UPDATE character_fishing_gear SET quantity = quantity - 1 WHERE character_id = @id AND gear_code = @bait AND quantity > 0", new { id, bait });
    /// <summary>The fish got away with the bait.</summary>
    public async Task LoseAsync(Guid id, string bait) { await using var db = await source.OpenConnectionAsync(); await SpendAsync(db, id, bait); }

    public async Task<Catch> LandAsync(Guid id, string bait, string water, Bite bite)
    {
        var (kind, cm) = bite; int mm = (int)Math.Round(cm * 10), grams = Domain.Fishing.Grams(kind, cm); var price = Domain.Fishing.Price(kind, cm);
        await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync(); await db.ExecuteAsync("SELECT 1 FROM characters WHERE id = @id FOR NO KEY UPDATE", new { id });
        await SpendAsync(db, id, bait); var before = await db.ExecuteScalarAsync<int?>("SELECT best_g FROM fish_book WHERE character_id = @id AND species_code = @Code", new { id, kind.Code });
        var made = await db.ExecuteScalarAsync<Guid>("INSERT INTO fish_catches(character_id, species_code, water, length_mm, weight_g, price) VALUES (@id, @Code, @water, @mm, @grams, @price) RETURNING id", new { id, kind.Code, water, mm, grams, price });
        await db.ExecuteAsync("""
            INSERT INTO fish_book(character_id, species_code, caught, best_mm, best_g) VALUES (@id, @Code, 1, @mm, @grams)
            ON CONFLICT (character_id, species_code) DO UPDATE SET caught = fish_book.caught + 1, best_mm = greatest(fish_book.best_mm, excluded.best_mm), best_g = greatest(fish_book.best_g, excluded.best_g), last_at = now()
            """, new { id, kind.Code, mm, grams });
        var xp = kind.Xp * (before is null ? Domain.Fishing.FirstBonus : 1); var total = await JobService.ChangeStatAsync(db, id, "fishing_xp", xp); var basket = await CarriedAsync(db, id); await tx.CommitAsync();
        return new(made, kind, cm, grams, price, before is null, before is { } b && grams > b, xp, (int)total, Domain.Fishing.Level((double)total), basket);
    }

    private sealed record Page { public string Code { get; init; } = ""; public int Caught { get; init; } public int BestMm { get; init; } public int BestG { get; init; } public DateTime FirstAt { get; init; } public DateTime LastAt { get; init; } }
    private sealed record Kept { public Guid Id { get; init; } public string Code { get; init; } = ""; public string Water { get; init; } = ""; public int Mm { get; init; } public int G { get; init; } public long Price { get; init; } public DateTime CaughtAt { get; init; } }
    private static Task<long> SoldTodayAsync(NpgsqlConnection db, Guid id) => db.ExecuteScalarAsync<long>("SELECT coalesce(sum(price), 0)::bigint FROM fish_catches WHERE character_id = @id AND left_as = 'sold' AND left_at >= date_trunc('day', now())", new { id });

    /// <summary>All a player sees about fishing. Of kinds never caught only hints are told.</summary>
    public async Task<object> GetAsync(Guid userId, Guid id)
    {
        var (kinds, gear) = await StockAsync(); await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id); await StartAsync(db, id);
        var have = (await db.QueryAsync<(string, int)>("SELECT gear_code, quantity::int FROM character_fishing_gear WHERE character_id = @id", new { id })).ToDictionary(p => p.Item1, p => p.Item2);
        var pages = (await db.QueryAsync<Page>("SELECT species_code AS code, caught, best_mm, best_g, first_at, last_at FROM fish_book WHERE character_id = @id", new { id })).ToDictionary(p => p.Code);
        var basket = await db.QueryAsync<Kept>("SELECT id, species_code AS code, water, length_mm AS mm, weight_g AS g, price, caught_at FROM fish_catches WHERE character_id = @id AND left_at IS NULL ORDER BY caught_at DESC", new { id });
        var xp = (double)await XpAsync(db, id); var level = Domain.Fishing.Level(xp);
        return new
        {
            xp = (int)xp, level, from = (level - 1) * Domain.Fishing.XpPerLevel, next = level < Domain.Fishing.MaxLevel ? level * Domain.Fishing.XpPerLevel : (int?)null, season = Domain.Fishing.Season(DateTimeOffset.UtcNow), room = Domain.Fishing.Basket, sold = await SoldTodayAsync(db, id), market = Domain.Fishing.DailyMarket,
            gear = gear.Values.Select(g => new { g.Code, g.Name, g.About, g.Kind, g.Price, g.Pack, g.MinLevel, g.Strength, g.Reel, g.Reach, g.Luck, quantity = have.GetValueOrDefault(g.Code) }), basket,
            book = kinds.Select(k => { var p = pages.GetValueOrDefault(k.Code); return new { k.Code, name = p is null ? null : k.Name, about = p is null ? null : k.About, k.Waters, k.Rarity, k.FromHour, k.ToHour, k.Seasons, baits = p is null ? null : k.Baits, k.MinCm, k.MaxCm, caught = p?.Caught ?? 0, p?.BestMm, p?.BestG, p?.FirstAt, p?.LastAt }; })
        };
    }

    private static void Check(string key) { if (key.Length is < 8 or > 100) throw AppException.Invalid("Header 'Idempotency-Key' must have 8-100 characters."); }

    public async Task BuyAsync(Guid userId, Guid id, string? code, string key, string? ip)
    {
        Check(key); var g = (await StockAsync()).Gear.GetValueOrDefault(code ?? "") ?? throw AppException.NotFound("Fishing gear"); await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id); await StartAsync(db, id);
        await using var tx = await db.BeginTransactionAsync(); await db.ExecuteAsync("SELECT 1 FROM characters WHERE id = @id FOR UPDATE", new { id }); var level = Domain.Fishing.Level((double)await XpAsync(db, id));
        if (await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM ledger_transactions WHERE idempotency_scope = @scope AND idempotency_key = @key)", new { scope = $"user:{userId}", key })) return;
        if (level < g.MinLevel) throw AppException.Conflict("level", $"{g.Name} cần cấp câu cá {g.MinLevel}. Bạn đang ở cấp {level}.");
        var have = await db.ExecuteScalarAsync<int>("SELECT coalesce((SELECT quantity::int FROM character_fishing_gear WHERE character_id = @id AND gear_code = @Code), 0)", new { id, g.Code });
        if (g.Kind == "rod" && have > 0) throw AppException.Conflict("owned", $"Bạn đã có {g.Name.ToLowerInvariant()}."); if (g.Kind == "bait" && have + g.Pack > MostBait) throw AppException.Conflict("bag_full", $"Bạn chỉ mang được {MostBait} mồi mỗi loại.");
        if (await JobService.TransferAsync(db, userId, id, -g.Price, "purchase", key, g.Pack > 1 ? $"{g.Name} × {g.Pack}" : g.Name) is null) return;
        await db.ExecuteAsync("INSERT INTO character_fishing_gear(character_id, gear_code, quantity) VALUES (@id, @Code, @Pack) ON CONFLICT (character_id, gear_code) DO UPDATE SET quantity = character_fishing_gear.quantity + excluded.quantity", new { id, g.Code, g.Pack });
        await Audit.WriteAsync(db, userId, "fishing.buy", "character", id.ToString(), ip, new { g.Code, g.Price }); await tx.CommitAsync();
    }

    private static Guid[] Listed(Guid[]? ids) => ids is { Length: > 0 and <= Domain.Fishing.Basket } && ids.Distinct().Count() == ids.Length ? ids : throw AppException.Invalid("The list of fish is not valid.");
    private static AppException Gone() => AppException.Conflict("not_in_basket", "Có con cá không còn trong giỏ nữa.");

    /// <summary>Sells to the city's fish stalls, which buy only so much from one person a day.</summary>
    public async Task<long> SellAsync(Guid userId, Guid id, Guid[]? ids, string key, string? ip)
    {
        Check(key); var fish = Listed(ids); await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id); await using var tx = await db.BeginTransactionAsync(); await db.ExecuteAsync("SELECT 1 FROM characters WHERE id = @id FOR UPDATE", new { id });
        if (await db.ExecuteScalarAsync<long?>("SELECT sum(c.price)::bigint FROM ledger_transactions t JOIN fish_catches c ON c.ledger_transaction_id = t.id WHERE t.idempotency_scope = @scope AND t.idempotency_key = @key", new { scope = $"user:{userId}", key }) is { } paid) return paid;
        var (count, total) = await db.QuerySingleAsync<(int, long)>("SELECT count(*)::int, coalesce(sum(price), 0)::bigint FROM fish_catches WHERE character_id = @id AND left_at IS NULL AND id = ANY(@fish)", new { id, fish }); if (count != fish.Length) throw Gone();
        var left = Domain.Fishing.DailyMarket - await SoldTodayAsync(db, id); if (total > left) throw AppException.Conflict("market_full", $"Hôm nay quầy cá chỉ mua thêm được {left / 100} RC. Mai lại bán tiếp nhé.");
        if (await JobService.TransferAsync(db, userId, id, total, "resale", key, $"Bán {count} con cá") is not { } ledger) throw AppException.Invalid("This key was used for something else.");
        await db.ExecuteAsync("UPDATE fish_catches SET left_at = now(), left_as = 'sold', ledger_transaction_id = @ledger WHERE id = ANY(@fish)", new { fish, ledger });
        await Audit.WriteAsync(db, userId, "fishing.sell", "character", id.ToString(), ip, new { count, total }); await tx.CommitAsync(); return total;
    }
    public async Task ReleaseAsync(Guid userId, Guid id, Guid[]? ids)
    {
        var fish = Listed(ids); await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id); await using var tx = await db.BeginTransactionAsync();
        if (await db.ExecuteAsync("UPDATE fish_catches SET left_at = now(), left_as = 'released' WHERE character_id = @id AND left_at IS NULL AND id = ANY(@fish)", new { id, fish }) != fish.Length) throw Gone(); await tx.CommitAsync();
    }

    private sealed record Row { public Guid Id { get; init; } public string Name { get; init; } = ""; public long Value { get; init; } public string? Species { get; init; } }
    private const string Living = "JOIN characters c ON c.id = b.character_id AND c.deleted_at IS NULL";
    private static readonly Dictionary<string, string> Lists = new()
    {
        ["count"] = $"SELECT c.id, c.name::text, sum(b.caught)::bigint AS value, NULL::text AS species FROM fish_book b {Living} GROUP BY c.id",
        ["size"] = $"SELECT DISTINCT ON (c.id) c.id, c.name::text, b.best_g::bigint AS value, s.name AS species FROM fish_book b {Living} JOIN fish_species s ON s.code = b.species_code ORDER BY c.id, b.best_g DESC",
        ["rare"] = $"SELECT c.id, c.name::text, sum(b.caught)::bigint AS value, NULL::text AS species FROM fish_book b {Living} JOIN fish_species s ON s.code = b.species_code WHERE s.rarity >= 4 GROUP BY c.id",
        ["book"] = $"SELECT c.id, c.name::text, count(*) AS value, NULL::text AS species FROM fish_book b {Living} GROUP BY c.id"
    };
    /// <summary>The best of the city, and where this character stands.</summary>
    public async Task<object> RanksAsync(Guid userId, Guid id, string? by)
    {
        if (!Lists.TryGetValue(by ?? "count", out var list)) throw AppException.Invalid("Unknown list."); await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id);
        var rows = (await db.QueryAsync<(long Place, Guid Id, string Name, long Value, string? Species)>($"SELECT * FROM (SELECT rank() OVER (ORDER BY value DESC) AS place, l.* FROM ({list}) l) r WHERE place <= @Ranked OR id = @id ORDER BY place, name LIMIT @most", new { id, Ranked, most = Ranked * 2 })).ToArray();
        return rows.Select(r => new { r.Place, r.Name, r.Value, r.Species, mine = r.Id == id });
    }

    /// <summary>A sentence about the best one of a kind, true because it is written from the book.</summary>
    public async Task<string> BoastAsync(Guid userId, Guid id, string? species)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id); var kind = (await KindsAsync()).FirstOrDefault(k => k.Code == species) ?? throw AppException.NotFound("Fish");
        var (mm, g) = await db.QuerySingleOrDefaultAsync<(int, int)>("SELECT best_mm, best_g FROM fish_book WHERE character_id = @id AND species_code = @Code", new { id, kind.Code }); if (mm == 0) throw AppException.Conflict("not_caught", "Bạn chưa câu được loài này.");
        return $"Khoe nè: mình câu được {kind.Name.ToLowerInvariant()} dài {Short(mm / 10m)} cm, nặng {(g >= 1000 ? $"{Short(g / 1000m)} kg" : $"{g} g")}!";
    }
    /// <summary>One digit after the comma. The server knows no cultures, so the comma is put in by hand.</summary>
    private static string Short(decimal n) => n.ToString("0.#", System.Globalization.CultureInfo.InvariantCulture).Replace('.', ',');
}
