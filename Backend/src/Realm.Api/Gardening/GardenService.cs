using Dapper;
using Npgsql;
using Realm.Api.Characters;
using Realm.Api.Common;
using Realm.Api.Goods;
using Realm.Api.Jobs;
using Realm.Domain;

namespace Realm.Api.Gardening;

/// <summary>A bed as it was last written down. Plant is null when nothing stands in it.</summary>
public sealed record BedRow(Guid Parcel, int Bed, Plant? Plant);
/// <summary>What was picked, as it was written down.</summary>
public sealed record Harvest(BedRow Row, Crop Crop, int Quantity, int Xp, int Total, int Level, bool Up, double Energy);
public sealed record ProduceRequest(string? Code, int Quantity);

/// <summary>Seeds, beds, harvests and the money for them. Who stands where is checked by <see cref="Realtime.Gardens"/>; here it is kept.</summary>
public sealed class GardenService(NpgsqlDataSource source, IConfiguration settings)
{
    /// <summary>Tests do not want to wait for plants: everything ripens this many times faster.</summary>
    private readonly double pace = Math.Max(0.01, settings.GetValue("Realm:GardenPace", 1.0));
    private IReadOnlyDictionary<string, Crop>? crops;

    private sealed record Row
    {
        public Guid ParcelId { get; init; } public int Bed { get; init; } public string? CropCode { get; init; } public double Grown { get; init; } public DateTime Since { get; init; } public DateTime WetUntil { get; init; }
        public BedRow Bedded => new(ParcelId, Bed, CropCode is null ? null : new(CropCode, Grown, new(Since, TimeSpan.Zero), new(WetUntil, TimeSpan.Zero)));
    }
    private const string Columns = "parcel_id, bed::int, crop_code, grown, since, wet_until", Reached = "b.grown + greatest(0, extract(epoch FROM least(now(), b.wet_until) - b.since))::float8";

    /// <summary>What can be grown changes only with a migration, so it is read once.</summary>
    public async Task<IReadOnlyDictionary<string, Crop>> CropsAsync()
    {
        if (crops is { } known) return known; await using var db = await source.OpenConnectionAsync();
        return crops = (await db.QueryAsync<Crop>("SELECT c.code, g.name, g.about, c.seed_price, (c.minutes * 60 / @pace)::float8 AS seconds, (c.moist * 60)::float8 AS moist, c.least::int, c.most::int, c.xp::int, c.min_level::int, g.price FROM crops c JOIN goods g ON g.code = c.code ORDER BY c.sort_order", new { pace })).ToDictionary(c => c.Code);
    }
    public async Task<IEnumerable<BedRow>> PlantedAsync() { await using var db = await source.OpenConnectionAsync(); return (await db.QueryAsync<Row>($"SELECT {Columns} FROM garden_beds WHERE crop_code IS NOT NULL")).Select(r => r.Bedded).ToArray(); }

    private static Task<decimal> XpAsync(NpgsqlConnection db, Guid id) => db.ExecuteScalarAsync<decimal>("SELECT coalesce((SELECT value FROM character_stats WHERE character_id = @id AND stat_key = 'gardening_xp'), 0)", new { id });
    private static async Task OwnAsync(NpgsqlConnection db, Guid userId, Guid parcel)
    {
        // Characters of one account share the same household home and backyard garden.
        if (!await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM parcel_ownership o JOIN characters c ON c.id = o.character_id WHERE o.parcel_id = @parcel AND c.user_id = @userId AND o.released_at IS NULL)", new { parcel, userId })) throw AppException.Conflict("not_yours", "Đây là vườn của người khác.");
    }
    private static Task LockAsync(NpgsqlConnection db, Guid id) => db.ExecuteAsync("SELECT 1 FROM characters WHERE id = @id FOR UPDATE", new { id });
    private async Task<Plant?> FindAsync(NpgsqlConnection db, Guid parcel, int bed) => (await db.QuerySingleOrDefaultAsync<Row>($"SELECT {Columns} FROM garden_beds WHERE parcel_id = @parcel AND bed = @bed FOR UPDATE", new { parcel, bed }))?.Bedded.Plant;

    /// <summary>Buys the seed for one bed and sows it. It starts to grow with the first water.</summary>
    public async Task<(BedRow Row, Crop Crop, double Energy)> SowAsync(Guid userId, Guid id, Guid parcel, int bed, string code, Guid key)
    {
        var crop = (await CropsAsync()).GetValueOrDefault(code) ?? throw AppException.NotFound("Crop"); await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync(); await LockAsync(db, id); await OwnAsync(db, userId, parcel);
        var level = Domain.Gardening.Level((double)await XpAsync(db, id)); if (level < crop.MinLevel) throw AppException.Conflict("level", $"{crop.Name} cần cấp làm vườn {crop.MinLevel}. Bạn đang ở cấp {level}.");
        if (await FindAsync(db, parcel, bed) is not null) throw AppException.Conflict("bed_taken", "Luống này đang có cây.");
        await JobService.TransferAsync(db, userId, id, -crop.SeedPrice, "purchase", key.ToString(), $"Hạt giống {crop.Name.ToLowerInvariant()}");
        var row = await db.QuerySingleAsync<Row>($"""
            INSERT INTO garden_beds(parcel_id, bed, crop_code, sown_by) VALUES (@parcel, @bed, @code, @id)
            ON CONFLICT (parcel_id, bed) DO UPDATE SET crop_code = excluded.crop_code, sown_by = excluded.sown_by, sown_at = now(), grown = 0, since = now(), wet_until = now() RETURNING {Columns}
            """, new { parcel, bed, code, id });
        var energy = await JobService.ChangeStatAsync(db, id, "energy", -Domain.Gardening.Work); await tx.CommitAsync(); return (row.Bedded, crop, (double)energy);
    }

    /// <summary>Anybody may water: neighbours help each other.</summary>
    public async Task<(BedRow Row, double Energy)> WaterAsync(Guid id, Guid parcel, int bed)
    {
        var all = await CropsAsync(); await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync(); var plant = await FindAsync(db, parcel, bed) ?? throw AppException.Conflict("nothing_grows", "Luống này chưa gieo gì.");
        if (!Domain.Gardening.Thirsty(all[plant.Crop], plant, DateTimeOffset.UtcNow)) throw AppException.Conflict("still_wet", "Đất còn ẩm, chưa cần tưới.");
        var row = await db.QuerySingleAsync<Row>($"UPDATE garden_beds b SET grown = {Reached}, since = now(), wet_until = greatest(b.wet_until, now() + make_interval(secs => @moist)) WHERE parcel_id = @parcel AND bed = @bed RETURNING {Columns}", new { parcel, bed, moist = all[plant.Crop].Moist });
        var energy = await JobService.ChangeStatAsync(db, id, "energy", -Domain.Gardening.Sprinkle); await tx.CommitAsync(); return (row.Bedded, (double)energy);
    }

    /// <summary>It rains on every garden of the city.</summary>
    public async Task<IEnumerable<BedRow>> RainAsync()
    {
        await using var db = await source.OpenConnectionAsync();
        return (await db.QueryAsync<Row>($"UPDATE garden_beds b SET grown = {Reached}, since = now(), wet_until = greatest(b.wet_until, now() + make_interval(secs => @Rain)) WHERE crop_code IS NOT NULL RETURNING {Columns}", new { Rain = (double)Domain.Gardening.Rain })).Select(r => r.Bedded).ToArray();
    }

    public async Task<Harvest> PickAsync(Guid userId, Guid id, Guid parcel, int bed)
    {
        var all = await CropsAsync(); await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync(); await LockAsync(db, id); await OwnAsync(db, userId, parcel);
        var plant = await FindAsync(db, parcel, bed) ?? throw AppException.Conflict("nothing_grows", "Luống này chưa gieo gì."); var crop = all[plant.Crop]; if (!Domain.Gardening.Ripe(crop, plant, DateTimeOffset.UtcNow)) throw AppException.Conflict("not_ripe", $"{crop.Name} chưa chín.");
        var quantity = Domain.Gardening.Yield(crop, Random.Shared); var have = await db.ExecuteScalarAsync<int>("SELECT coalesce((SELECT quantity::int FROM character_goods WHERE character_id = @id AND good_code = @Code), 0)", new { id, crop.Code });
        if (have + quantity > Domain.Gardening.Carry) throw AppException.Conflict("bag_full", $"Túi chỉ đựng được {Domain.Gardening.Carry} {crop.Name.ToLowerInvariant()}. Bán bớt rồi thu hoạch nhé.");
        await db.ExecuteAsync("INSERT INTO character_goods(character_id, good_code, quantity) VALUES (@id, @Code, @quantity) ON CONFLICT (character_id, good_code) DO UPDATE SET quantity = character_goods.quantity + excluded.quantity", new { id, crop.Code, quantity });
        await db.ExecuteAsync("INSERT INTO garden_harvests(character_id, parcel_id, bed, crop_code, quantity, sown_at) SELECT @id, parcel_id, bed, crop_code, @quantity, sown_at FROM garden_beds WHERE parcel_id = @parcel AND bed = @bed", new { id, parcel, bed, quantity });
        var row = await db.QuerySingleAsync<Row>($"UPDATE garden_beds SET crop_code = NULL, grown = 0, since = now(), wet_until = now() WHERE parcel_id = @parcel AND bed = @bed RETURNING {Columns}", new { parcel, bed });
        var total = (double)await JobService.ChangeStatAsync(db, id, "gardening_xp", crop.Xp); var energy = await JobService.ChangeStatAsync(db, id, "energy", -Domain.Gardening.Work); await tx.CommitAsync(); var level = Domain.Gardening.Level(total);
        return new(row.Bedded, crop, quantity, crop.Xp, (int)total, level, level > Domain.Gardening.Level(total - crop.Xp), (double)energy);
    }

    private static Task<long> SoldTodayAsync(NpgsqlConnection db, Guid id) => db.ExecuteScalarAsync<long>("SELECT coalesce(sum(total), 0)::bigint FROM produce_sales WHERE character_id = @id AND sold_at >= date_trunc('day', now())", new { id });
    /// <summary>All a player sees about the own garden. What stands in the beds is told by the running game.</summary>
    public async Task<object> GetAsync(Guid userId, Guid id)
    {
        var all = await CropsAsync(); await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id); var xp = (double)await XpAsync(db, id); var level = Domain.Gardening.Level(xp);
        var bag = (await db.QueryAsync<(string, int)>("SELECT good_code, quantity::int FROM character_goods WHERE character_id = @id AND quantity > 0", new { id })).ToDictionary(p => p.Item1, p => p.Item2);
        var picked = (await db.QueryAsync<(string, int)>("SELECT crop_code, sum(quantity)::int FROM garden_harvests WHERE character_id = @id GROUP BY crop_code", new { id })).ToDictionary(p => p.Item1, p => p.Item2);
        return new
        {
            xp = (int)xp, level, from = (level - 1) * Domain.Gardening.XpPerLevel, next = level < Domain.Gardening.MaxLevel ? level * Domain.Gardening.XpPerLevel : (int?)null, sold = await SoldTodayAsync(db, id), market = Domain.Gardening.DailyMarket,
            crops = all.Values.Select(c => new { c.Code, c.Name, c.About, c.SeedPrice, c.Seconds, c.Moist, c.Least, c.Most, c.Xp, c.MinLevel, c.Price, quantity = bag.GetValueOrDefault(c.Code), picked = picked.GetValueOrDefault(c.Code) })
        };
    }

    /// <summary>Sells to the van that comes to the gardens. It buys only so much from one person a day.</summary>
    public async Task<long> SellAsync(Guid userId, Guid id, string? code, int quantity, string key, string? ip)
    {
        if (key.Length is < 8 or > 100) throw AppException.Invalid("Header 'Idempotency-Key' must have 8-100 characters."); if (quantity is < 1 or > Domain.Gardening.Carry) throw AppException.Invalid("The quantity is not valid.");
        var crop = (await CropsAsync()).GetValueOrDefault(code ?? "") ?? throw AppException.NotFound("Crop"); await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id); await using var tx = await db.BeginTransactionAsync(); await LockAsync(db, id);
        if (await db.ExecuteScalarAsync<long?>("SELECT s.total FROM ledger_transactions t JOIN produce_sales s ON s.ledger_transaction_id = t.id WHERE t.idempotency_scope = @scope AND t.idempotency_key = @key", new { scope = $"user:{userId}", key }) is { } paid) return paid;
        var total = crop.Price * quantity; var left = Domain.Gardening.DailyMarket - await SoldTodayAsync(db, id); if (total > left) throw AppException.Conflict("market_full", $"Hôm nay xe thu mua chỉ trả thêm được {left / 100} RC. Mai lại bán tiếp nhé.");
        if (await db.ExecuteAsync("UPDATE character_goods SET quantity = quantity - @quantity WHERE character_id = @id AND good_code = @Code AND quantity >= @quantity", new { id, crop.Code, quantity }) == 0) throw AppException.Conflict("none_left", $"Trong túi không đủ {crop.Name.ToLowerInvariant()}.");
        if (await JobService.TransferAsync(db, userId, id, total, "resale", key, $"Bán {crop.Name.ToLowerInvariant()} × {quantity}") is not { } ledger) throw AppException.Invalid("This key was used for something else.");
        await db.ExecuteAsync("INSERT INTO produce_sales(character_id, good_code, quantity, total, ledger_transaction_id) VALUES (@id, @Code, @quantity, @total, @ledger)", new { id, crop.Code, quantity, total, ledger });
        await Audit.WriteAsync(db, userId, "garden.sell", "character", id.ToString(), ip, new { crop.Code, quantity, total }); await tx.CommitAsync(); return total;
    }
}
