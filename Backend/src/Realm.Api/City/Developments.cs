using System.Collections.Concurrent;
using Dapper;
using Npgsql;
using Realm.Api.Common;
using Realm.Api.Jobs;
using Realm.Api.Realtime;
using Realm.Api.Vehicles;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.City;

public sealed record BuildRequest(string? Type, int Floors, double X0, double Z0, double X1, double Z1, long ExpectedPrice)
{
    public Ground Ground => new(Math.Round(X0, 1), Math.Round(Z0, 1), Math.Round(X1, 1), Math.Round(Z1, 1));
}

/// <summary>Buildings that go up on whole plots: the rules, the payment, the building site, and the day the fence comes down.</summary>
public sealed class Developments(NpgsqlDataSource source, WorldMap map, WorldServer world, Activities activities, Garage garage, IConfiguration settings, ILogger<Developments> logger)
{
    private sealed record Row
    {
        public Guid Id { get; init; } public Guid ParcelId { get; init; } public string TypeCode { get; init; } = ""; public int Floors { get; init; } public double X0 { get; init; } public double Z0 { get; init; } public double X1 { get; init; } public double Z1 { get; init; }
        public DateTime StartedAt { get; init; } public DateTime EndsAt { get; init; } public DateTime? FinishedAt { get; init; }
    }
    private const string Columns = "id, parcel_id, type_code, floors::int, (footprint[1])[0] AS x0, (footprint[1])[1] AS z0, (footprint[0])[0] AS x1, (footprint[0])[1] AS z1, started_at, ends_at, finished_at";
    private readonly ConcurrentDictionary<Guid, Row> open = new();
    private readonly SemaphoreSlim changing = new(1, 1);

    /// <summary>Puts everything that was rebuilt since the founding on the map. Called once, before anything else reads it.</summary>
    public static async Task ApplyAsync(NpgsqlConnection db, WorldMap map)
    {
        foreach (var r in await db.QueryAsync<Row>($"SELECT {Columns} FROM developments WHERE replaced_at IS NULL ORDER BY finished_at NULLS LAST")) if (map.Find(r.ParcelId) is { } i) map.Replace(i, With(map.Lots[i], map, r));
    }
    private static Lot With(Lot lot, WorldMap map, Row r)
    {
        var type = BuildingType.Of(r.TypeCode)!; var plan = new Building(type.Style, new(r.X0, r.Z0, r.X1, r.Z1), r.Floors, BuildingPlan.Seed(r.Id.ToString()), map.Street(lot).Facing);
        if (r.FinishedAt is null) return lot with { Building = null, Grounds = null, Site = new(r.TypeCode, plan, Ms(r.StartedAt), Ms(r.EndsAt)) };
        return type.Style is "garden" or "lane" ? lot with { Building = null, Site = null, Grounds = plan, Kind = type.Kind } : lot with { Building = plan, Site = null, Grounds = null, Kind = type.Kind };
    }
    private static long Ms(DateTime at) => new DateTimeOffset(DateTime.SpecifyKind(at, DateTimeKind.Utc)).ToUnixTimeMilliseconds();

    public async Task ResumeAsync() { await using var db = await source.OpenConnectionAsync(); foreach (var r in await db.QueryAsync<Row>($"SELECT {Columns} FROM developments WHERE finished_at IS NULL")) if (map.Find(r.ParcelId) is not null) open[r.Id] = r; }
    public int Open => open.Count;

    public Plot PlotOf(Lot lot) { var b = lot.Bounds; var (facing, width) = map.Street(lot); return new(new(b.X0, b.Z0, b.X1, b.Z1), facing, width); }
    /// <summary>Plots with a public place, a player's first home or a lake view for everybody are not building land.</summary>
    public static bool Protected(Lot lot) => lot.Name is not null || lot.Kind is "park" or "parking" or "home" or "lane" or "farm" or "yard" || lot.Starter;

    public static string Explain(string problem, ZoneRule zone) => problem switch
    {
        "zone" => "Phân khu này không cho xây loại công trình đó.", "floors" => "Số tầng không phù hợp với loại công trình.", "height" => $"Phân khu này chỉ cho cao tối đa {zone.MaxFloors} tầng.",
        "size" => "Kích thước công trình không phù hợp.", "bounds" => "Công trình phải nằm trong lô đất: cách ranh bên 2 m, phía đường 3 m, phía sau 2 m.", "street" => "Cửa chính phải cách ranh phía đường không quá 16 m.",
        "coverage" => $"Phân khu này chỉ cho xây trên {zone.Coverage}% diện tích đất.", "road" => "Công trình lớn cần mặt đường rộng từ 10 m.", _ => "Không thể xây như vậy."
    };

    /// <summary>A player builds on their own land.</summary>
    public async Task BuildAsync(Guid userId, Guid characterId, Guid parcelId, BuildRequest r, string key, Func<Lot, BuildingType, Ground, int, string?> shortage, string? ip)
    {
        if (key.Length is < 8 or > 100) throw AppException.Invalid("Header 'Idempotency-Key' must have 8-100 characters."); var type = BuildingType.Of(r.Type ?? "") ?? throw AppException.Invalid("Unknown building type.");
        await using var db = await source.OpenConnectionAsync(); await Characters.CharacterService.EnsureOwnedAsync(db, userId, characterId); await using var tx = await db.BeginTransactionAsync();
        var mine = await db.ExecuteScalarAsync<Guid?>("SELECT id FROM parcel_ownership WHERE parcel_id = @parcelId AND character_id = @characterId AND released_at IS NULL FOR UPDATE", new { parcelId, characterId }); if (mine is null) throw new AppException(403, "not_owner", "Bạn chỉ xây được trên đất của mình.");
        if (await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM ledger_transactions WHERE idempotency_scope = @scope AND idempotency_key = @key)", new { scope = $"user:{userId}", key })) return;
        if (type.Public) throw AppException.Conflict("public_only", "Công viên, trường học và bệnh viện là công trình công cộng: hãy đề xuất để thành phố xây.");
        if (await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM property_listings WHERE parcel_id = @parcelId AND status = 'active')", new { parcelId })) throw AppException.Conflict("listed", "Lô đất đang rao bán. Hãy hủy rao bán trước khi xây.");
        var price = await StartAsync(db, parcelId, characterId, type, r.Ground, r.Floors, "", shortage); if (price != r.ExpectedPrice) throw AppException.Conflict("price_changed", "Giá vừa thay đổi. Hãy xem lại.");
        if (await JobService.TransferAsync(db, userId, characterId, -price, "construction", key, $"Xây {type.Name.ToLowerInvariant()}") is null) return;
        await Audit.WriteAsync(db, userId, "land.build", "parcel", parcelId.ToString(), ip, new { type.Code, r.Floors, price }); await tx.CommitAsync(); await OpenAsync(parcelId);
    }

    /// <summary>Checks the plan and writes the building site down. The caller pays and commits, then calls OpenAsync.</summary>
    public async Task<long> StartAsync(NpgsqlConnection db, Guid parcelId, Guid? characterId, BuildingType type, Ground area, int floors, string reason, Func<Lot, BuildingType, Ground, int, string?> shortage)
    {
        var lot = map.Lots[map.IndexOf(parcelId)]; if (Protected(lot)) throw AppException.Conflict("protected", "Lô đất này không được xây lại."); if (lot.Site is not null) throw AppException.Conflict("already_building", "Lô đất này đang được xây rồi.");
        await EnsureNoShopAsync(db, parcelId); await EnsureNobodyLivesThereAsync(db, parcelId); var zone = await ZoneAsync(db, parcelId); if (LandRules.Problem(PlotOf(lot), zone, type, area, floors) is { } problem) throw AppException.Conflict("land_rule", Explain(problem, zone));
        if (shortage(lot, type, area, floors) is { } missing) throw AppException.Conflict("infrastructure", missing);
        var price = LandRules.Cost(type, area, floors); var seconds = settings.GetValue<double?>("Realm:BuildSeconds") ?? LandRules.Minutes(area, floors) * 60;
        try
        {
            await db.ExecuteAsync("INSERT INTO developments(parcel_id, character_id, type_code, floors, footprint, price, reason, ends_at) VALUES (@parcelId, @characterId, @Code, @floors, box(point(@X0, @Z0), point(@X1, @Z1)), @price, @reason, now() + make_interval(secs => @seconds))",
                new { parcelId, characterId, type.Code, floors, area.X0, area.Z0, area.X1, area.Z1, price, reason, seconds });
        }
        catch (PostgresException e) when (e.SqlState == PostgresErrorCodes.UniqueViolation) { throw AppException.Conflict("already_building", "Lô đất này đang được xây rồi."); }
        return price;
    }
    public static Task<ZoneRule> ZoneAsync(NpgsqlConnection db, Guid parcelId) => db.QuerySingleAsync<ZoneRule>("SELECT z.code, z.max_floors::int AS maxfloors, z.max_coverage_pct::int AS coverage FROM land_parcels p JOIN zoning_rules z ON z.code = p.zoning_code WHERE p.id = @parcelId", new { parcelId });

    /// <summary>The old building is cleared and the fence goes up.</summary>
    public async Task OpenAsync(Guid parcelId)
    {
        await using var db = await source.OpenConnectionAsync(); var row = await db.QuerySingleOrDefaultAsync<Row>($"SELECT {Columns} FROM developments WHERE parcel_id = @parcelId AND finished_at IS NULL", new { parcelId }); if (row is null) return;
        await ChangeAsync(parcelId, lot => With(lot, map, row)); open[row.Id] = row;
    }

    /// <summary>The work ends at another moment than planned; the database knows it already. Everybody near sees the building grow faster.</summary>
    internal async Task RescheduleAsync(Guid work, DateTime endsAt)
    {
        if (!open.TryGetValue(work, out var row)) return; var next = row with { EndsAt = endsAt }; if (!open.TryUpdate(work, next, row)) return;
        await ChangeAsync(row.ParcelId, lot => lot.Site is null ? lot : With(lot, map, next));
    }

    /// <summary>Writes to the news of the city and tells everybody who is there now, with the way to the place.</summary>
    public async Task TellAsync(NpgsqlConnection db, Lot lot, string body)
    {
        await db.ExecuteAsync("INSERT INTO city_news(body, parcel_id) VALUES (@body, @ParcelId)", new { body, lot.ParcelId }); var b = lot.Bounds; var (facing, _) = map.Street(lot);
        world.Tell(new { t = "city", news = new { text = body, label = $"{lot.Number} {lot.Street}", x = Math.Round((b.X0 + b.X1) / 2, 1), z = facing > 0 ? b.Z1 + 3 : b.Z0 - 3 } });
    }

    /// <summary>Finishes what is due. A building that could not be finished now is tried again at the next call.</summary>
    public async Task FinishDueAsync()
    {
        foreach (var due in open.Values.Where(r => r.EndsAt <= DateTime.UtcNow))
            try
            {
                await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync();
                await db.ExecuteAsync("UPDATE developments SET replaced_at = now() WHERE parcel_id = @ParcelId AND finished_at IS NOT NULL AND replaced_at IS NULL", due);
                await db.ExecuteAsync("UPDATE developments SET finished_at = now() WHERE id = @Id AND finished_at IS NULL", due); await tx.CommitAsync();
                await ChangeAsync(due.ParcelId, lot => With(lot, map, due with { FinishedAt = DateTime.UtcNow })); open.TryRemove(due.Id, out _); var done = map.Lots[map.IndexOf(due.ParcelId)]; if (due.TypeCode != BuildingType.Lane.Code) await TellAsync(db, done, $"Khánh thành {BuildingType.Of(due.TypeCode)!.Name.ToLowerInvariant()}{(due.Floors > 0 ? $" {due.Floors} tầng" : "")} tại {done.Number} {done.Street}."); logger.LogInformation("Building {Type} on {Parcel} is finished", due.TypeCode, due.ParcelId);
            }
            catch (Exception e) when (e is not OperationCanceledException) { logger.LogError(e, "Building on {Parcel} could not be finished", due.ParcelId); }
    }

    /// <summary>Nobody builds or sells over the head of a running shop.</summary>
    public static async Task EnsureNoShopAsync(NpgsqlConnection db, Guid parcelId)
    {
        if (await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM businesses WHERE parcel_id = @parcelId AND status = 'active')", new { parcelId })) throw AppException.Conflict("shop_open", "Đang có cửa hàng hoạt động ở đây. Cửa hàng phải đóng cửa trước.");
    }

    /// <summary>Nobody pulls down a house in which others own or rent flats.</summary>
    public static async Task EnsureNobodyLivesThereAsync(NpgsqlConnection db, Guid parcelId) { if (await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM suite_ownership WHERE parcel_id = @parcelId AND released_at IS NULL) OR EXISTS (SELECT 1 FROM suite_leases WHERE parcel_id = @parcelId AND ended_at IS NULL AND ends_at > now())", new { parcelId })) throw AppException.Conflict("inhabited", "Trong tòa nhà còn căn hộ hoặc phòng có người mua hay thuê, chưa xây lại được."); }

    private static bool Lane(Lot lot) => lot.Grounds is { Style: "lane" };
    /// <summary>Work begins on both halves of a new lane. The caller pays and commits, then calls OpenAsync for both plots.</summary>
    public async Task StartLaneAsync(NpgsqlConnection db, LanePlan lane, string reason)
    {
        var seconds = settings.GetValue<double?>("Realm:BuildSeconds") ?? LandRules.Minutes(lane.NorthPart, 1) * 120;
        foreach (var (lot, part) in new[] { (lane.North, lane.NorthPart), (lane.South, lane.SouthPart) })
        {
            if (Protected(lot)) throw AppException.Conflict("protected", "Đường phải đi qua một lô đất được bảo vệ."); if (lot.Site is not null) throw AppException.Conflict("already_building", "Một trong hai lô đất đang được xây."); await EnsureNoShopAsync(db, lot.ParcelId); await EnsureNobodyLivesThereAsync(db, lot.ParcelId);
            try
            {
                await db.ExecuteAsync("INSERT INTO developments(parcel_id, type_code, floors, footprint, price, reason, ends_at) VALUES (@ParcelId, @Code, 0, box(point(@X0, @Z0), point(@X1, @Z1)), @price, @reason, now() + make_interval(secs => @seconds))",
                    new { lot.ParcelId, BuildingType.Lane.Code, part.X0, part.Z0, part.X1, part.Z1, price = lane.Cost / 2, reason, seconds });
            }
            catch (PostgresException e) when (e.SqlState == PostgresErrorCodes.UniqueViolation) { throw AppException.Conflict("already_building", "Một trong hai lô đất đang được xây."); }
            // A street is not for sale.
            await db.ExecuteAsync("UPDATE property_listings SET status = 'cancelled', closed_at = now() WHERE parcel_id = @ParcelId AND status = 'active'", new { lot.ParcelId });
        }
    }

    public Task RezoneAsync(Guid parcelId, string zone) => ChangeAsync(parcelId, lot => lot with { Zone = zone });

    /// <summary>Changes one plot for everybody at once: map, people, rooms, cars and screens. What people will do next is worked out before the simulation is touched.</summary>
    private async Task ChangeAsync(Guid parcelId, Func<Lot, Lot> change)
    {
        await changing.WaitAsync();
        try
        {
            var index = map.IndexOf(parcelId); var old = map.Lots[index]; var next = change(old); var stands = old.Building != next.Building || Lane(old) != Lane(next); Lot[] lots = [.. map.Lots]; lots[index] = next;
            var (city, lives) = stands ? await Task.Run(() => world.Residents.Imagine(lots)) : (world.Residents.Population, new Dictionary<int, Residents.Life>());
            await garage.Ask(() =>
            {
                if (stands) { world.TurnOut(index); map.Replace(index, next); activities.Forget(index); world.Residents.Adopt(city, lives, index, CityClock.Minute(DateTimeOffset.UtcNow)); garage.Clear(WorldMap.Solid(next)); }
                else map.Replace(index, next);
                world.ShowLot(index); return true;
            });
        }
        finally { changing.Release(); }
    }
}
