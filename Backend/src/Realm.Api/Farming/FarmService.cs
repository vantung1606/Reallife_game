using Dapper;
using Npgsql;
using Realm.Api.Characters;
using Realm.Api.Common;
using Realm.Api.Jobs;
using Realm.Domain.Farming;

namespace Realm.Api.Farming;

/// <summary>One square as it was last written down.</summary>
public sealed record CellRow(int Plot, int Cell, FarmSoil Soil, FarmPlant? Plant);
public sealed record WorkRow(Guid Id, Guid Farm, string Kind, int Level, int? Plot, int? Cell, DateTimeOffset ReadyAt, long Spent);
public sealed record LandPrice { public string Kind { get; init; } = ""; public string Name { get; init; } = ""; public long Price { get; init; } public int MinLevel { get; init; } }
public sealed record WorkPrice { public string Kind { get; init; } = ""; public int Level { get; init; } public long Price { get; init; } public int Minutes { get; init; } public int MinLevel { get; init; } }
/// <summary>A farm with its owner, as everybody may know it.</summary>
public sealed record FarmRow { public Guid Id { get; init; } public Guid CharacterId { get; init; } public Guid UserId { get; init; } public string Owner { get; init; } = ""; public string Name { get; init; } = ""; public int Estate { get; init; } public int Xp { get; init; } }
/// <summary>What changed with the experience: the total, the level, how many levels were won, and the money that came with them.</summary>
public sealed record Grown(int Xp, int Total, int Level, int Up, long Money);
/// <summary>What a piece of work in the field brought.</summary>
public sealed record Worked(IReadOnlyList<CellRow> Cells, Grown Grown, double Energy, int Picked, int Quality);
public sealed record FarmBuy(string? Code, int Quantity);
public sealed record FarmSale(string? Crop, int Quality, int Quantity);
public sealed record FarmBuild(string? Kind, int? Plot, int? Cell);
public sealed record FarmName(string? Name);
public sealed record FarmConfirm(bool Confirm);

/// <summary>Everything about farms that must not be lost: land, plants, stores, money. Each change is one transaction that first locks the farm, so nothing is counted twice. Who stands where is checked by <see cref="Realtime.Farms"/>.</summary>
public sealed class FarmService(NpgsqlDataSource source, IConfiguration settings)
{
    /// <summary>Tests do not want to wait: everything grows and is built this many times faster.</summary>
    private readonly double pace = Math.Max(0.01, settings.GetValue("Realm:FarmPace", 1.0));
    private IReadOnlyDictionary<string, FarmCrop>? crops; private IReadOnlyDictionary<string, LandPrice>? land; private IReadOnlyDictionary<(string, int), WorkPrice>? works;

    private sealed record Row
    {
        public int Plot { get; init; } public int Cell { get; init; } public int Soil { get; init; } public string? CropCode { get; init; } public double Grown { get; init; } public double Health { get; init; } public DateTime Since { get; init; } public DateTime WetUntil { get; init; } public DateTime FedUntil { get; init; } public int Care { get; init; } public int Harvest { get; init; } public int Seed { get; init; } public double Pace { get; init; }
        public CellRow Read => new(Plot, Cell, (FarmSoil)Soil, CropCode is null ? null : new(CropCode, Grown, Health, Utc(Since), Utc(WetUntil), Utc(FedUntil), (FarmCare)Care, Harvest, Seed, Pace));
    }
    private sealed record BuiltRow { public Guid Id { get; init; } public Guid FarmId { get; init; } public string Kind { get; init; } = ""; public int Level { get; init; } public int? Plot { get; init; } public int? Cell { get; init; } public DateTime ReadyAt { get; init; } public long Spent { get; init; } public WorkRow Read => new(Id, FarmId, Kind, Level, Plot, Cell, Utc(ReadyAt), Spent); }
    private static DateTimeOffset Utc(DateTime t) => new(t, TimeSpan.Zero);
    private const string CellColumns = "plot, cell::int, soil::int, crop_code, grown, health, since, wet_until, fed_until, care::int, harvest::int, seed, pace", WorkColumns = "id, farm_id, kind, level::int, plot, cell::int, ready_at, spent",
        FarmColumns = "f.id, f.character_id, c.user_id, c.name::text AS owner, f.name, f.estate, f.xp";

    // --- prices; managers change them, and then they are read anew
    public async Task<IReadOnlyDictionary<string, FarmCrop>> CropsAsync()
    {
        if (crops is { } known) return known; await using var db = await source.OpenConnectionAsync();
        return crops = (await db.QueryAsync<FarmCrop>("SELECT code, name, about, family, rarity::int, min_level::int, seed_price, price, (minutes * 60 / @pace)::float8 AS seconds, (moist * 60 / @pace)::float8 AS moist, least::int, most::int, xp::int, harvests::int, (again * 60 / @pace)::float8 AS again, bugs::int FROM farm_crops ORDER BY sort_order", new { pace })).ToDictionary(c => c.Code);
    }
    public async Task<IReadOnlyDictionary<string, LandPrice>> LandAsync() { if (land is { } known) return known; await using var db = await source.OpenConnectionAsync(); return land = (await db.QueryAsync<LandPrice>("SELECT kind, name, price, min_level::int FROM farm_land_prices ORDER BY sort_order")).ToDictionary(l => l.Kind); }
    public async Task<IReadOnlyDictionary<(string, int), WorkPrice>> WorksAsync() { if (works is { } known) return known; await using var db = await source.OpenConnectionAsync(); return works = (await db.QueryAsync<WorkPrice>("SELECT kind, level::int, price, minutes::int, min_level::int FROM farm_work_prices")).ToDictionary(w => (w.Kind, w.Level)); }
    public void Forget() { crops = null; land = null; works = null; }
    public async Task<LandPrice> PriceAsync(FarmPlot plot) => (await LandAsync())[plot.Estate >= 0 ? plot.Kind : $"canh_dong_{plot.Zone}"];

    // --- what the running game needs to know
    public async Task<(FarmRow[] Farms, (int Plot, Guid Farm)[] Plots, CellRow[] Cells, WorkRow[] Works)> LoadAsync()
    {
        await using var db = await source.OpenConnectionAsync();
        return ([.. await db.QueryAsync<FarmRow>($"SELECT {FarmColumns} FROM farms f JOIN characters c ON c.id = f.character_id")], [.. await db.QueryAsync<(int, Guid)>("SELECT plot, farm_id FROM farm_plots")], [.. (await db.QueryAsync<Row>($"SELECT {CellColumns} FROM farm_cells")).Select(r => r.Read)], [.. (await db.QueryAsync<BuiltRow>($"SELECT {WorkColumns} FROM farm_works")).Select(r => r.Read)]);
    }

    // --- small helpers inside a transaction
    private static async Task<FarmRow> LockAsync(NpgsqlConnection db, Guid farm) => await db.QuerySingleOrDefaultAsync<FarmRow>($"SELECT {FarmColumns} FROM farms f JOIN characters c ON c.id = f.character_id WHERE f.id = @farm FOR UPDATE OF f", new { farm }) ?? throw AppException.NotFound("Farm");
    private static void Check(string key) { if (key.Length is < 8 or > 100) throw AppException.Invalid("Header 'Idempotency-Key' must have 8-100 characters."); }
    private static Task<bool> DoneAsync(NpgsqlConnection db, Guid user, string key) => db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM ledger_transactions WHERE idempotency_scope = @scope AND idempotency_key = @key)", new { scope = $"user:{user}", key });
    private static async Task<Guid> PayAsync(NpgsqlConnection db, FarmRow f, long amount, string kind, string key, string text) => await JobService.TransferAsync(db, f.UserId, f.CharacterId, amount, kind, key, text) ?? throw AppException.Conflict("repeated", "Giao dịch này đã được thực hiện rồi.");
    private static Task LogAsync(NpgsqlConnection db, Guid farm, string kind, string what, int? plot = null, int quantity = 0, long amount = 0, Guid? ledger = null) => db.ExecuteAsync("INSERT INTO farm_log(farm_id, kind, what, plot, quantity, amount, ledger_transaction_id) VALUES (@farm, @kind, @what, @plot, @quantity, @amount, @ledger)", new { farm, kind, what, plot, quantity, amount, ledger });
    private static Task CountAsync(NpgsqlConnection db, Guid farm, string key, long by) => by <= 0 ? Task.CompletedTask : db.ExecuteAsync("INSERT INTO farm_counters AS c VALUES (@farm, @key, @by) ON CONFLICT (farm_id, key) DO UPDATE SET value = c.value + excluded.value", new { farm, key, by });
    private static Task AddAsync(NpgsqlConnection db, Guid farm, string code, int quantity) => db.ExecuteAsync("INSERT INTO farm_items AS i VALUES (@farm, @code, @quantity) ON CONFLICT (farm_id, code) DO UPDATE SET quantity = i.quantity + excluded.quantity", new { farm, code, quantity });
    private static async Task<bool> TakeAsync(NpgsqlConnection db, Guid farm, string code, int quantity) => await db.ExecuteAsync("UPDATE farm_items SET quantity = quantity - @quantity WHERE farm_id = @farm AND code = @code AND quantity >= @quantity", new { farm, code, quantity }) == 1;
    private static async Task<FarmPowers> PowersAsync(NpgsqlConnection db, Guid farm) => FarmPowers.Of((await db.QueryAsync<(string Kind, int Level)>("SELECT kind, max(level - CASE WHEN ready_at > now() THEN 1 ELSE 0 END)::int FROM farm_works WHERE farm_id = @farm GROUP BY kind", new { farm })).ToDictionary(w => w.Kind, w => w.Level));
    private static Task<int> StoredAsync(NpgsqlConnection db, Guid farm) => db.ExecuteScalarAsync<int>("SELECT coalesce(sum(quantity), 0)::int FROM farm_store WHERE farm_id = @farm", new { farm });
    private static Task<long> SoldTodayAsync(NpgsqlConnection db, Guid farm) => db.ExecuteScalarAsync<long>("SELECT coalesce(sum(amount), 0)::bigint FROM farm_log WHERE farm_id = @farm AND kind = 'sale' AND at >= date_trunc('day', now())", new { farm });
    /// <summary>Adds experience. Every level brings its present once: the key of the payment is the level.</summary>
    private static async Task<Grown> GrowAsync(NpgsqlConnection db, FarmRow f, int xp)
    {
        var total = xp > 0 ? await db.ExecuteScalarAsync<int>("UPDATE farms SET xp = xp + @xp WHERE id = @Id RETURNING xp", new { f.Id, xp }) : await db.ExecuteScalarAsync<int>("SELECT xp FROM farms WHERE id = @Id", new { f.Id }); int before = FarmRules.Level(total - xp), level = FarmRules.Level(total); long money = 0;
        for (var l = before + 1; l <= level; l++) { var (cash, feed) = FarmRules.Reward(l); var paid = await PayAsync(db, f, cash, "reward", $"farm-level:{f.Id}:{l}", $"Thưởng cấp nông trại {l}"); await AddAsync(db, f.Id, "phan_bon", feed); await LogAsync(db, f.Id, "level", $"Lên cấp {l}, {FarmRules.Title(l)}", null, feed, cash, paid); money += cash; }
        return new(xp, total, level, level - before, money);
    }
    /// <summary>Only a farm that owns the plot may change it. Asked again here, inside the transaction.</summary>
    private static async Task OwnAsync(NpgsqlConnection db, Guid farm, int plot) { if (!await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM farm_plots WHERE plot = @plot AND farm_id = @farm)", new { plot, farm })) throw AppException.Conflict("not_yours", "Khu đất này không phải của bạn."); }

    // --- the farm itself
    public async Task EnsureOwnedAsync(Guid user, Guid character) { await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, user, character); }
    /// <summary>The farm of a character; whoever has none gets a farmstead with the first plot, near the gate as long as there is room.</summary>
    public async Task<(FarmRow Farm, bool Fresh)> EnsureAsync(Guid character)
    {
        await using var db = await source.OpenConnectionAsync(); Task<FarmRow?> Find() => db.QuerySingleOrDefaultAsync<FarmRow>($"SELECT {FarmColumns} FROM farms f JOIN characters c ON c.id = f.character_id WHERE f.character_id = @character", new { character })!;
        if (await Find() is { } own) return (own, false); await using var tx = await db.BeginTransactionAsync(); await db.ExecuteAsync("SELECT pg_advisory_xact_lock(hashtext('farm_estates'))"); if (await Find() is { } meanwhile) return (meanwhile, false);
        var taken = (await db.QueryAsync<int>("SELECT estate FROM farms")).ToHashSet(); var free = FarmGround.Estates.FirstOrDefault(e => !taken.Contains(e.Number)) ?? throw AppException.Conflict("full", "Các nông trại đều đã có chủ. Thành phố sẽ mở thêm đất, bạn quay lại sau nhé.");
        var name = await db.ExecuteScalarAsync<string?>("SELECT name::text FROM characters WHERE id = @character AND deleted_at IS NULL", new { character }) ?? throw AppException.NotFound("Character"); var title = $"Nông trại {name.Split(' ').Last()}"; if (!FarmRules.GoodName(title)) title = "Nông trại Xanh";
        var id = await db.ExecuteScalarAsync<Guid>("INSERT INTO farms(character_id, estate, name) VALUES (@character, @Number, @title) RETURNING id", new { character, free.Number, title }); var plot = FarmGround.Starter(free.Number).Id;
        await db.ExecuteAsync("INSERT INTO farm_plots(plot, farm_id, paid, starter) VALUES (@plot, @id, 0, true)", new { plot, id }); await AddAsync(db, id, "seed:rau_muong", 8); await AddAsync(db, id, "phan_bon", 4); await AddAsync(db, id, "thuoc_sinh_hoc", 2); await LogAsync(db, id, "land_grant", "Nhận khu khởi đầu 100 m² và hạt giống đầu tiên", plot); await tx.CommitAsync(); return ((await Find())!, true);
    }
    public async Task<string> RenameAsync(Guid farm, string? name) { name = string.Join(' ', (name ?? "").Split(' ', StringSplitOptions.RemoveEmptyEntries)); if (!FarmRules.GoodName(name)) throw AppException.Invalid($"Tên nông trại dài {FarmRules.NameLeast} đến {FarmRules.NameMost} ký tự, chỉ gồm chữ, số và dấu cách."); await using var db = await source.OpenConnectionAsync(); await db.ExecuteAsync("UPDATE farms SET name = @name WHERE id = @farm", new { farm, name }); return name; }

    // --- land
    public async Task<Grown?> BuyLandAsync(Guid farm, FarmPlot plot, string key, string? ip)
    {
        Check(key); var price = await PriceAsync(plot); await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync(); var f = await LockAsync(db, farm); if (await DoneAsync(db, f.UserId, key)) return null;
        if (plot.Estate >= 0 && plot.Estate != f.Estate) throw AppException.Conflict("not_next", "Khu đất này nằm trong nông trại của người khác."); var level = FarmRules.Level(f.Xp); if (level < price.MinLevel) throw AppException.Conflict("level", $"{price.Name} cần cấp nông nghiệp {price.MinLevel}. Bạn đang ở cấp {level}.");
        // The primary key decides when two players press at the same moment: the second one waits here and then finds the land taken.
        if (await db.ExecuteAsync("INSERT INTO farm_plots(plot, farm_id, paid) VALUES (@Id, @farm, @Price) ON CONFLICT (plot) DO NOTHING", new { plot.Id, farm, price.Price }) == 0) throw AppException.Conflict("taken", "Khu đất này đã có chủ.");
        var ledger = await PayAsync(db, f, -price.Price, "purchase", key, $"Mua đất nông trại: {price.Name}"); var first = !await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM farm_log WHERE farm_id = @farm AND kind = 'land_buy' AND plot = @Id)", new { farm, plot.Id });
        await LogAsync(db, farm, "land_buy", $"{price.Name}, {plot.Size:0} m²", plot.Id, 1, -price.Price, ledger); await Audit.WriteAsync(db, f.UserId, "farm.land.buy", "farm_plot", plot.Id.ToString(), ip, new { price.Price });
        // Land bought back brings nothing new, so nobody learns by selling and buying in circles.
        if (first) await CountAsync(db, farm, "land", 1); var grown = await GrowAsync(db, f, first ? 40 + price.MinLevel * 25 : 0); await tx.CommitAsync(); return grown;
    }
    public async Task<(long Paid, Guid[] Works)> SellLandAsync(Guid farm, FarmPlot plot, bool confirm, string key, string? ip)
    {
        Check(key); await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync(); var f = await LockAsync(db, farm); if (await DoneAsync(db, f.UserId, key)) return (0, []);
        var own = await db.QuerySingleOrDefaultAsync<(long Paid, bool Starter)?>("SELECT paid, starter FROM farm_plots WHERE plot = @Id AND farm_id = @farm", new { plot.Id, farm }) ?? throw AppException.Conflict("not_yours", "Khu đất này không phải của bạn."); if (own.Starter) throw AppException.Conflict("starter", "Khu khởi đầu là đất gốc của nông trại, không bán được.");
        var plants = await db.ExecuteScalarAsync<int>("SELECT count(*)::int FROM farm_cells WHERE plot = @Id AND crop_code IS NOT NULL", new { plot.Id }); var built = (await db.QueryAsync<(Guid Id, string Kind)>("SELECT id, kind FROM farm_works WHERE plot = @Id", new { plot.Id })).ToArray();
        if (!confirm && (plants > 0 || built.Length > 0)) throw AppException.Conflict("in_use", $"Trên đất còn {plants} ô cây và {built.Length} công trình. Bán đất là mất hết, hãy xác nhận lại.");
        // A store that goes with the land must not leave more behind than fits into what is left.
        if (built.Any(b => b.Kind == "nha_kho") && await StoredAsync(db, farm) > FarmRules.Storage) throw AppException.Conflict("store_full", "Trong nhà kho còn nhiều nông sản. Hãy bán bớt trước.");
        await db.ExecuteAsync("DELETE FROM farm_works WHERE plot = @Id; DELETE FROM farm_plots WHERE plot = @Id", new { plot.Id }); var price = FarmRules.Resale(own.Paid); var name = (await PriceAsync(plot)).Name; var ledger = await PayAsync(db, f, price, "resale", key, $"Bán đất nông trại: {name}");
        await LogAsync(db, farm, "land_sell", $"{name}, {plot.Size:0} m²", plot.Id, 1, price, ledger); await Audit.WriteAsync(db, f.UserId, "farm.land.sell", "farm_plot", plot.Id.ToString(), ip, new { price, plants, works = built.Length }); await tx.CommitAsync(); return (price, [.. built.Select(b => b.Id)]);
    }

    // --- work in the field
    /// <summary>What will befall a plant. A good fence keeps some of the insects away, a greenhouse all of them: such a plant draws a number that no insect likes.</summary>
    private static int Draw(int fence, bool glass) { var seed = Random.Shared.Next(1000); return glass || Random.Shared.NextDouble() < 0.25 * fence ? 990 + seed % 10 : seed; }
    /// <summary>Does one kind of work on some squares of a plot. Squares on which it makes no sense any more are left alone; when none is left, the reason is told.</summary>
    public async Task<Worked> WorkAsync(Guid farm, int plot, int[] cells, string what, string? code, Func<int, double> paceOf, Func<int, bool> glass, string weather)
    {
        var all = await CropsAsync(); await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync(); var f = await LockAsync(db, farm); await OwnAsync(db, farm, plot); var powers = await PowersAsync(db, farm); var now = DateTimeOffset.UtcNow; var level = FarmRules.Level(f.Xp);
        var rows = (await db.QueryAsync<Row>($"SELECT {CellColumns} FROM farm_cells WHERE plot = @plot AND cell = ANY(@cells) FOR UPDATE", new { plot, cells })).Select(r => r.Read).ToDictionary(r => r.Cell); var next = new List<CellRow>(); var xp = 0; var picked = 0; var quality = 0; string refusal = "Chỗ này chưa cần làm việc đó.";
        CellRow At(int c) => rows.GetValueOrDefault(c) ?? new(plot, c, FarmSoil.Wild, null); FarmPlant? Now(CellRow r) => r.Plant is { } p ? p.At(all[p.Crop], now) with { Pace = paceOf(r.Cell) } : null;
        switch (what)
        {
            case "clear": foreach (var c in cells) if (At(c) is { Plant: null, Soil: FarmSoil.Wild or FarmSoil.Stubble } r) { next.Add(r with { Soil = FarmSoil.Bare }); xp++; } break;
            case "till": foreach (var c in cells) if (At(c) is { Plant: null, Soil: FarmSoil.Bare } r) { next.Add(r with { Soil = FarmSoil.Tilled }); xp++; } break;
            case "sow":
            {
                var crop = all.GetValueOrDefault(code ?? "") ?? throw AppException.NotFound("Crop"); if (level < crop.MinLevel) throw AppException.Conflict("level", $"{crop.Name} cần cấp nông nghiệp {crop.MinLevel}. Bạn đang ở cấp {level}.");
                var bag = await db.ExecuteScalarAsync<int>("SELECT coalesce((SELECT quantity FROM farm_items WHERE farm_id = @farm AND code = @item), 0)", new { farm, item = $"seed:{crop.Code}" }); if (bag == 0) throw AppException.Conflict("no_seed", $"Hết hạt {crop.Name.ToLowerInvariant()}. Mua thêm ở cửa hàng hạt giống nhé.");
                foreach (var c in cells) if (next.Count < bag && At(c) is { Plant: null, Soil: FarmSoil.Tilled } r) next.Add(r with { Plant = FarmPlant.Sown(crop, now, Draw(powers.Fence, glass(c)), paceOf(c)) with { WetUntil = weather is "rain" or "storm" && !glass(c) ? now.AddSeconds(FarmRules.RainMoist) : now } });
                if (next.Count > 0) { if (!await TakeAsync(db, farm, $"seed:{crop.Code}", next.Count)) throw AppException.Conflict("no_seed", "Không đủ hạt giống."); xp += next.Count * Math.Max(1, crop.Xp / 8); await CountAsync(db, farm, $"sow:{crop.Code}", next.Count); await CountAsync(db, farm, $"sow:{crop.Family}", next.Count); } else refusal = "Đất chưa cuốc, hoặc đã có cây."; break;
            }
            case "water": foreach (var c in cells) if (At(c) is var r && Now(r) is { } p && all[p.Crop] is var k && p.Thirsty(k, now)) { next.Add(r with { Plant = p with { WetUntil = now.AddSeconds(k.Moist * powers.Moist * FarmRules.Keeps(weather)) } }); xp++; } refusal = "Đất còn ẩm, chưa cần tưới."; await CountAsync(db, farm, "water", next.Count); break;
            case "feed":
                foreach (var c in cells) if (At(c) is var r && Now(r) is { } p && all[p.Crop] is var k && p.Hungry(k, now) && await TakeAsync(db, farm, "phan_bon", 1)) { next.Add(r with { Plant = p with { FedUntil = now.AddSeconds(k.Seconds / 2) } }); xp++; }
                if (next.Count == 0) refusal = await db.ExecuteScalarAsync<int>("SELECT coalesce((SELECT quantity FROM farm_items WHERE farm_id = @farm AND code = 'phan_bon'), 0)", new { farm }) == 0 ? "Hết phân bón. Mua thêm ở cửa hàng hạt giống nhé." : "Cây còn đủ phân."; break;
            case "weed": foreach (var c in cells) if (At(c) is var r && Now(r) is { } p && p.Weeds(all[p.Crop])) { next.Add(r with { Plant = p with { Care = p.Care | FarmCare.Weeded } }); xp += 2; } refusal = "Chưa có cỏ dại."; await CountAsync(db, farm, "weed", next.Count); break;
            case "cure":
                foreach (var c in cells) if (At(c) is var r && Now(r) is { } p && p.Bugs(all[p.Crop])) { if (!await TakeAsync(db, farm, "thuoc_sinh_hoc", 1)) { refusal = "Hết thuốc sinh học. Mua thêm ở cửa hàng hạt giống nhé."; break; } next.Add(r with { Plant = p with { Care = p.Care | FarmCare.Cured } }); xp += 3; } else refusal = "Cây không có sâu bệnh.";
                await CountAsync(db, farm, "cure", next.Count); break;
            case "pick":
            {
                var room = powers.Store - await StoredAsync(db, farm); var got = new Dictionary<(string Crop, int Quality), int>(); double learnt = 0; refusal = "Chưa có gì chín.";
                foreach (var c in cells) if (At(c) is var r && Now(r) is { } p && all[p.Crop] is var k && p.Ripe(k))
                {
                    var n = p.Yield(k); if (n > room) { refusal = $"Kho đầy, chỉ chứa được {powers.Store}. Bán bớt hoặc nâng cấp nhà kho nhé."; break; } room -= n; picked += n; quality = Math.Max(quality, p.Quality); got[(k.Code, p.Quality)] = got.GetValueOrDefault((k.Code, p.Quality)) + n; learnt += k.Xp * (0.8 + 0.2 * p.Quality) * (p.Harvest == 0 ? 1 : 0.6);
                    next.Add(p.Picked(k, now, Draw(powers.Fence, glass(c))) is { } on ? r with { Plant = on } : new(plot, c, FarmSoil.Stubble, null));
                }
                xp += (int)Math.Round(learnt * (1 + 0.03 * powers.Gate));
                foreach (var ((crop, q), n) in got) { await db.ExecuteAsync("INSERT INTO farm_store AS s VALUES (@farm, @crop, @q, @n) ON CONFLICT (farm_id, crop_code, quality) DO UPDATE SET quantity = s.quantity + excluded.quantity", new { farm, crop, q = (short)q, n }); await CountAsync(db, farm, $"pick:{crop}", n); if (q == 3) await CountAsync(db, farm, "fine", n); await LogAsync(db, farm, "harvest", all[crop].Name, plot, n); }
                await CountAsync(db, farm, "pick", picked); break;
            }
            case "uproot": foreach (var c in cells) if (At(c) is { Plant: not null }) next.Add(new(plot, c, FarmSoil.Stubble, null)); refusal = "Ở đây không có cây."; break;
            default: throw AppException.Invalid("Unknown work.");
        }
        if (next.Count == 0) throw AppException.Conflict("nothing_to_do", refusal); await SaveAsync(db, next); var grown = await GrowAsync(db, f, what == "uproot" ? 0 : xp); var energy = await JobService.ChangeStatAsync(db, f.CharacterId, "energy", -FarmRules.Effort(next.Count, powers.Rest)); await tx.CommitAsync(); return new(next, grown, (double)energy, picked, quality);
    }
    private static Task SaveAsync(NpgsqlConnection db, IReadOnlyCollection<CellRow> rows)
    {
        var epoch = DateTimeOffset.UtcNow; return db.ExecuteAsync("""
            INSERT INTO farm_cells AS c (plot, cell, soil, crop_code, grown, health, since, wet_until, fed_until, care, harvest, seed, pace, sown_at)
            SELECT *, CASE WHEN crop IS NULL THEN NULL ELSE now() END FROM unnest(@plots, @cells, @soils, @crops, @growns, @healths, @sinces, @wets, @feds, @cares, @harvests, @seeds, @paces) AS t(plot, cell, soil, crop, grown, health, since, wet, fed, care, harvest, seed, pace)
            ON CONFLICT (plot, cell) DO UPDATE SET soil = excluded.soil, crop_code = excluded.crop_code, grown = excluded.grown, health = excluded.health, since = excluded.since, wet_until = excluded.wet_until, fed_until = excluded.fed_until, care = excluded.care, harvest = excluded.harvest, seed = excluded.seed, pace = excluded.pace,
              sown_at = CASE WHEN excluded.crop_code IS NULL THEN NULL WHEN c.crop_code = excluded.crop_code THEN c.sown_at ELSE now() END
            """, new
        {
            plots = rows.Select(r => r.Plot).ToArray(), cells = rows.Select(r => (short)r.Cell).ToArray(), soils = rows.Select(r => (short)r.Soil).ToArray(), crops = rows.Select(r => r.Plant?.Crop).ToArray(), growns = rows.Select(r => r.Plant?.Grown ?? 0).ToArray(), healths = rows.Select(r => r.Plant?.Health ?? FarmPlant.Fresh).ToArray(),
            sinces = rows.Select(r => (r.Plant?.Since ?? epoch).UtcDateTime).ToArray(), wets = rows.Select(r => (r.Plant?.WetUntil ?? epoch).UtcDateTime).ToArray(), feds = rows.Select(r => (r.Plant?.FedUntil ?? epoch).UtcDateTime).ToArray(), cares = rows.Select(r => (short)(r.Plant?.Care ?? 0)).ToArray(), harvests = rows.Select(r => (short)(r.Plant?.Harvest ?? 0)).ToArray(), seeds = rows.Select(r => r.Plant?.Seed ?? 0).ToArray(), paces = rows.Select(r => r.Plant?.Pace ?? 1).ToArray()
        });
    }
    /// <summary>Writes down what the weather did to many squares at once. The running game calls this in turn with every other change, so no square can lose its land meanwhile.</summary>
    public async Task WeatherAsync(IReadOnlyCollection<CellRow> rows) { await using var db = await source.OpenConnectionAsync(); foreach (var some in rows.Chunk(1000)) await SaveAsync(db, some); }

    // --- buying, building, selling
    public async Task BuyAsync(Guid farm, FarmBuy r, string key, string? ip)
    {
        Check(key); if (r.Quantity is < 1 or > FarmRules.MaxBuy) throw AppException.Invalid($"Mỗi lần mua 1 đến {FarmRules.MaxBuy}."); var code = r.Code ?? ""; var crop = code.StartsWith("seed:") ? (await CropsAsync()).GetValueOrDefault(code[5..]) : null; var supply = FarmSupply.All.FirstOrDefault(s => s.Code == code); if (crop is null && supply is null) throw AppException.NotFound("Thing");
        await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync(); var f = await LockAsync(db, farm); if (await DoneAsync(db, f.UserId, key)) return; var level = FarmRules.Level(f.Xp); if (crop is not null && level < crop.MinLevel) throw AppException.Conflict("level", $"{crop.Name} cần cấp nông nghiệp {crop.MinLevel}. Bạn đang ở cấp {level}.");
        var name = crop is not null ? $"Hạt {crop.Name.ToLowerInvariant()}" : supply!.Name; var price = (crop?.SeedPrice ?? supply!.Price) * r.Quantity; var ledger = await PayAsync(db, f, -price, "purchase", key, $"{name} × {r.Quantity}"); await AddAsync(db, farm, code, r.Quantity); await LogAsync(db, farm, "seed_buy", name, null, r.Quantity, -price, ledger); await Audit.WriteAsync(db, f.UserId, "farm.buy", "farm", farm.ToString(), ip, new { code, r.Quantity, price }); await tx.CommitAsync();
    }
    public async Task<(long Paid, Grown Grown)> SellAsync(Guid farm, FarmSale r, string key, string? ip)
    {
        Check(key); var crop = (await CropsAsync()).GetValueOrDefault(r.Crop ?? "") ?? throw AppException.NotFound("Crop"); if (r.Quality is < 1 or > 3 || r.Quantity is < 1 or > 5000) throw AppException.Invalid("The quantity is not valid."); await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync(); var f = await LockAsync(db, farm);
        if (await db.ExecuteScalarAsync<long?>("SELECT l.amount FROM ledger_transactions t JOIN farm_log l ON l.ledger_transaction_id = t.id WHERE t.idempotency_scope = @scope AND t.idempotency_key = @key AND l.kind = 'sale'", new { scope = $"user:{f.UserId}", key }) is { } before) return (before, new(0, f.Xp, FarmRules.Level(f.Xp), 0, 0));
        var total = FarmRules.PriceOf(crop, r.Quality, (await PowersAsync(db, farm)).Stall) * r.Quantity; var left = FarmRules.Market(FarmRules.Level(f.Xp)) - await SoldTodayAsync(db, farm); if (total > left) throw AppException.Conflict("market_full", $"Hôm nay chợ chỉ mua thêm được {Math.Max(0, left) / 100} RC. Mai bán tiếp, hoặc lên cấp để chợ mua nhiều hơn.");
        if (await db.ExecuteAsync("UPDATE farm_store SET quantity = quantity - @Quantity WHERE farm_id = @farm AND crop_code = @Code AND quality = @q AND quantity >= @Quantity", new { farm, crop.Code, q = (short)r.Quality, r.Quantity }) == 0) throw AppException.Conflict("none_left", $"Trong kho không đủ {crop.Name.ToLowerInvariant()}.");
        var ledger = await PayAsync(db, f, total, "resale", key, $"Bán {crop.Name.ToLowerInvariant()} × {r.Quantity}"); await LogAsync(db, farm, "sale", crop.Name, null, r.Quantity, total, ledger); await CountAsync(db, farm, "sold", r.Quantity);
        // Only what was grown can be sold, so this experience has its limit in the fields.
        var grown = await GrowAsync(db, f, (int)Math.Min(400, total / 2500)); await Audit.WriteAsync(db, f.UserId, "farm.sell", "farm", farm.ToString(), ip, new { crop.Code, r.Quality, r.Quantity, total }); await tx.CommitAsync(); return (total, grown);
    }
    /// <summary>Begins a building. cells: the squares it stands on, which must be free.</summary>
    public async Task<(WorkRow Work, Grown Grown)> BuildAsync(Guid farm, FarmWork work, int? plot, int? cell, int[] cells, string key, string? ip)
    {
        Check(key); var price = (await WorksAsync())[(work.Kind, 1)]; await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync(); var f = await LockAsync(db, farm); if (await DoneAsync(db, f.UserId, key)) throw AppException.Conflict("repeated", "Đã xây rồi."); if (plot is { } p) await OwnAsync(db, farm, p);
        var level = FarmRules.Level(f.Xp); if (level < price.MinLevel) throw AppException.Conflict("level", $"{work.Name} cần cấp nông nghiệp {price.MinLevel}. Bạn đang ở cấp {level}."); if (await db.ExecuteScalarAsync<int>("SELECT count(*)::int FROM farm_works WHERE farm_id = @farm AND kind = @Kind", new { farm, work.Kind }) >= work.Only) throw AppException.Conflict("enough", $"Mỗi nông trại chỉ có {work.Only} {work.Name.ToLowerInvariant()}.");
        if (plot is not null && work.Kind != "nha_kinh" && await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM farm_cells WHERE plot = @plot AND cell = ANY(@cells) AND crop_code IS NOT NULL)", new { plot, cells })) throw AppException.Conflict("not_free", "Chỗ này đang có cây. Hãy chọn ô trống.");
        // An ornament won in a task is set up for nothing.
        var free = work.Decor && await TakeAsync(db, farm, work.Kind, 1); Guid? ledger = free ? null : await PayAsync(db, f, -price.Price, "construction", key, $"Xây {work.Name.ToLowerInvariant()} ở nông trại"); var ready = DateTime.UtcNow.AddMinutes(price.Minutes / pace);
        var row = await db.QuerySingleAsync<BuiltRow>($"INSERT INTO farm_works(farm_id, kind, plot, cell, ready_at, spent) VALUES (@farm, @Kind, @plot, @cell, @ready, @spent) RETURNING {WorkColumns}", new { farm, work.Kind, plot, cell = (short?)cell, ready, spent = free ? 0 : price.Price }); if (plot is not null && work.Kind != "nha_kinh") await db.ExecuteAsync("DELETE FROM farm_cells WHERE plot = @plot AND cell = ANY(@cells)", new { plot, cells });
        var first = !await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM farm_counters WHERE farm_id = @farm AND key = @k)", new { farm, k = $"build:{work.Kind}" }); await CountAsync(db, farm, $"build:{work.Kind}", 1); await LogAsync(db, farm, "build", work.Name, plot, 1, free ? 0 : -price.Price, ledger);
        var grown = await GrowAsync(db, f, first ? work.Decor ? 5 : 30 + price.MinLevel * 15 : 0); await Audit.WriteAsync(db, f.UserId, "farm.build", "farm", farm.ToString(), ip, new { work.Kind, plot, cell }); await tx.CommitAsync(); return (row.Read, grown);
    }
    public async Task<(WorkRow Work, Grown Grown)> UpgradeAsync(Guid farm, Guid id, string key, string? ip)
    {
        Check(key); await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync(); var f = await LockAsync(db, farm); if (await DoneAsync(db, f.UserId, key)) throw AppException.Conflict("repeated", "Đã nâng cấp rồi."); var old = (await db.QuerySingleOrDefaultAsync<BuiltRow>($"SELECT {WorkColumns} FROM farm_works WHERE id = @id AND farm_id = @farm FOR UPDATE", new { id, farm }))?.Read ?? throw AppException.NotFound("Công trình"); var work = FarmWork.Of(old.Kind)!;
        if (old.ReadyAt > DateTimeOffset.UtcNow) throw AppException.Conflict("busy", $"{work.Name} đang được xây."); if (old.Level >= work.Levels) throw AppException.Conflict("full", $"{work.Name} đã ở cấp cao nhất."); var price = (await WorksAsync())[(old.Kind, old.Level + 1)]; var level = FarmRules.Level(f.Xp); if (level < price.MinLevel) throw AppException.Conflict("level", $"Cấp {old.Level + 1} cần cấp nông nghiệp {price.MinLevel}. Bạn đang ở cấp {level}.");
        var ledger = await PayAsync(db, f, -price.Price, "construction", key, $"Nâng cấp {work.Name.ToLowerInvariant()} ở nông trại"); var row = await db.QuerySingleAsync<BuiltRow>($"UPDATE farm_works SET level = level + 1, ready_at = @ready, spent = spent + @Price WHERE id = @id RETURNING {WorkColumns}", new { id, price.Price, ready = DateTime.UtcNow.AddMinutes(price.Minutes / pace) });
        // Each step is counted once for the farm, however often a building is taken down and begun anew.
        var step = $"step:{old.Kind}:{old.Level + 1}"; var first = !await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM farm_counters WHERE farm_id = @farm AND key = @step)", new { farm, step }); await CountAsync(db, farm, step, 1); await LogAsync(db, farm, "build", $"{work.Name} cấp {old.Level + 1}", old.Plot, 1, -price.Price, ledger);
        var grown = await GrowAsync(db, f, first ? 30 + price.MinLevel * 15 : 0); await Audit.WriteAsync(db, f.UserId, "farm.upgrade", "farm", farm.ToString(), ip, new { old.Kind, level = old.Level + 1 }); await tx.CommitAsync(); return (row.Read, grown);
    }
    public async Task<long> ScrapAsync(Guid farm, Guid id, string key, string? ip)
    {
        Check(key); await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync(); var f = await LockAsync(db, farm); if (await DoneAsync(db, f.UserId, key)) return 0; var old = (await db.QuerySingleOrDefaultAsync<BuiltRow>($"SELECT {WorkColumns} FROM farm_works WHERE id = @id AND farm_id = @farm FOR UPDATE", new { id, farm }))?.Read ?? throw AppException.NotFound("Công trình"); var work = FarmWork.Of(old.Kind)!;
        if (old.Kind == "nha_kho" && await StoredAsync(db, farm) > FarmRules.Storage) throw AppException.Conflict("store_full", "Trong nhà kho còn nhiều nông sản. Hãy bán bớt trước."); await db.ExecuteAsync("DELETE FROM farm_works WHERE id = @id", new { id });
        var back = old.Spent * FarmRules.ScrapPercent / 100; Guid? ledger = back > 0 ? await PayAsync(db, f, back, "resale", key, $"Tháo dỡ {work.Name.ToLowerInvariant()}") : null; await LogAsync(db, farm, "scrap", work.Name, old.Plot, 1, back, ledger); await Audit.WriteAsync(db, f.UserId, "farm.scrap", "farm", farm.ToString(), ip, new { old.Kind, back }); await tx.CommitAsync(); return back;
    }
    public async Task<Grown> ClaimAsync(Guid farm, string code)
    {
        var quest = FarmQuest.All.FirstOrDefault(q => q.Code == code) ?? throw AppException.NotFound("Nhiệm vụ"); await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync(); var f = await LockAsync(db, farm);
        var reached = quest.Key == "level" ? FarmRules.Level(f.Xp) : await db.ExecuteScalarAsync<long>("SELECT coalesce((SELECT value FROM farm_counters WHERE farm_id = @farm AND key = @Key), 0)", new { farm, quest.Key }); if (reached < quest.Target) throw AppException.Conflict("not_done", "Nhiệm vụ này chưa xong.");
        if (await db.ExecuteAsync("INSERT INTO farm_quest_claims(farm_id, quest) VALUES (@farm, @code) ON CONFLICT DO NOTHING", new { farm, code }) == 0) throw AppException.Conflict("claimed", "Bạn đã nhận thưởng này rồi.");
        var ledger = await PayAsync(db, f, quest.Money, "reward", $"farm-quest:{farm}:{code}", $"Nhiệm vụ nông trại: {quest.Title}"); if (quest.Item is { } item) await AddAsync(db, farm, item, quest.Items); await LogAsync(db, farm, "quest", quest.Title, null, quest.Items, quest.Money, ledger); var grown = await GrowAsync(db, f, quest.Xp); await tx.CommitAsync(); return grown;
    }

    // --- the pages
    public async Task<object> GetAsync(Guid userId, FarmRow known, Func<int, int> planted)
    {
        var all = await CropsAsync(); var prices = await LandAsync(); var building = await WorksAsync(); await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, known.CharacterId); var id = known.Id;
        var f = await db.QuerySingleAsync<FarmRow>($"SELECT {FarmColumns} FROM farms f JOIN characters c ON c.id = f.character_id WHERE f.id = @id", new { id }); var level = FarmRules.Level(f.Xp); var powers = await PowersAsync(db, id);
        var plots = (await db.QueryAsync<(int Plot, long Paid, bool Starter, DateTime At)>("SELECT plot, paid, starter, bought_at FROM farm_plots WHERE farm_id = @id ORDER BY plot", new { id })).ToArray(); var items = (await db.QueryAsync<(string, int)>("SELECT code, quantity FROM farm_items WHERE farm_id = @id AND quantity > 0", new { id })).ToDictionary(i => i.Item1, i => i.Item2);
        var store = (await db.QueryAsync<(string Crop, int Quality, int Quantity)>("SELECT crop_code, quality::int, quantity FROM farm_store WHERE farm_id = @id AND quantity > 0", new { id })).ToArray(); var counters = (await db.QueryAsync<(string, long)>("SELECT key, value FROM farm_counters WHERE farm_id = @id", new { id })).ToDictionary(c => c.Item1, c => c.Item2);
        var claimed = (await db.QueryAsync<string>("SELECT quest FROM farm_quest_claims WHERE farm_id = @id", new { id })).ToHashSet(); var built = (await db.QueryAsync<BuiltRow>($"SELECT {WorkColumns} FROM farm_works WHERE farm_id = @id ORDER BY built_at", new { id })).Select(w => w.Read).ToArray(); var (cash, feed) = FarmRules.Reward(Math.Min(FarmRules.MaxLevel, level + 1));
        return new
        {
            f.Id, f.Name, f.Owner, f.Estate, f.Xp, level, title = FarmRules.Title(level), from = FarmRules.Start(level), next = level < FarmRules.MaxLevel ? FarmRules.Start(level + 1) : (int?)null, reward = level < FarmRules.MaxLevel ? new { level = level + 1, money = cash, feed } : null, brush = FarmRules.Brush(level),
            area = plots.Sum(p => FarmGround.Plot(p.Plot)?.Size ?? 0), stored = store.Sum(s => s.Quantity), capacity = powers.Store, sold = await SoldTodayAsync(db, id), market = FarmRules.Market(level), stall = powers.Stall,
            plots = plots.Where(p => FarmGround.Plot(p.Plot) is not null).Select(p => { var g = FarmGround.Plot(p.Plot)!; return new { id = p.Plot, name = prices[g.Estate >= 0 ? g.Kind : $"canh_dong_{g.Zone}"].Name, size = g.Size, p.Paid, p.Starter, resale = FarmRules.Resale(p.Paid), planted = planted(p.Plot), works = built.Count(w => w.Plot == p.Plot), boughtAt = Utc(p.At) }; }),
            land = prices.Values.Select(l => new { l.Kind, l.Name, l.Price, l.MinLevel }), items, supplies = FarmSupply.All, store = store.Select(s => new { s.Crop, s.Quality, s.Quantity, price = FarmRules.PriceOf(all[s.Crop], s.Quality, powers.Stall) }),
            crops = all.Values.Select(c => new { c.Code, c.Name, c.About, c.Family, c.Rarity, c.MinLevel, c.SeedPrice, c.Price, c.Seconds, c.Moist, c.Least, c.Most, c.Xp, c.Harvests, c.Again, c.Bugs, picked = counters.GetValueOrDefault($"pick:{c.Code}") }),
            works = built.Select(w => new { w.Id, w.Kind, w.Level, w.Plot, w.Cell, w.ReadyAt, scrap = w.Spent * FarmRules.ScrapPercent / 100 }), kinds = FarmWork.All.Select(w => new { w.Kind, w.Name, w.About, w.Wide, w.Deep, w.Only, w.Decor, levels = Enumerable.Range(1, w.Levels).Select(l => building[(w.Kind, l)]).Select(p => new { p.Price, p.Minutes, p.MinLevel }) }),
            quests = FarmQuest.All.Select(q => new { q.Code, q.Title, q.Target, q.Money, q.Xp, q.Item, q.Items, done = Math.Min(q.Target, q.Key == "level" ? level : counters.GetValueOrDefault(q.Key)), claimed = claimed.Contains(q.Code) })
        };
    }
    public async Task<object> HistoryAsync(Guid farm, string? kind, int page)
    {
        const int size = 20; await using var db = await source.OpenConnectionAsync(); var kinds = kind switch { "land" => new[] { "land_grant", "land_buy", "land_sell" }, "trade" => ["seed_buy", "sale"], "field" => ["harvest"], "work" => ["build", "scrap"], "gift" => ["quest", "level"], _ => [] }; var at = Math.Clamp(page, 1, 1000);
        var rows = (await db.QueryAsync("SELECT kind, what, quantity, amount, at, count(*) OVER ()::int AS total FROM farm_log WHERE farm_id = @farm AND (cardinality(@kinds) = 0 OR kind = ANY(@kinds)) ORDER BY id DESC LIMIT @size OFFSET @skip", new { farm, kinds, size, skip = (at - 1) * size })).ToArray();
        return new { page = at, pages = rows.Length == 0 ? 1 : ((int)rows[0].total + size - 1) / size, rows = rows.Select(r => new { r.kind, r.what, r.quantity, r.amount, r.at }) };
    }
}
