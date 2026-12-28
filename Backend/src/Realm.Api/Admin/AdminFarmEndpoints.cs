using Dapper;
using Npgsql;
using Realm.Api.Common;
using Realm.Api.Farming;
using Realm.Api.Realtime;
using Realm.Domain.Farming;

namespace Realm.Api.Admin;

public sealed record FarmCropPriceRequest(long SeedPrice, long Price, int MinLevel, int Minutes, string? Reason);
public sealed record FarmLandPriceRequest(long Price, int MinLevel, string? Reason);
public sealed record FarmWorkPriceRequest(long Price, int Minutes, int MinLevel, string? Reason);

/// <summary>Prices and levels of the farm land, changed while the game runs. What somebody already owns or has sown stays as it is.</summary>
public static class AdminFarmEndpoints
{
    private const long MostExpensive = 1_000_000_000;
    private static void Check(long price, int level, int minutes = 1, long least = 1)
    {
        if (price < least || price > MostExpensive) throw AppException.Invalid("Giá không hợp lệ."); if (level is < 1 or > FarmRules.MaxLevel) throw AppException.Invalid($"Cấp mở khóa phải từ 1 đến {FarmRules.MaxLevel}."); if (minutes is < 0 or > 20_000) throw AppException.Invalid("Thời gian không hợp lệ.");
    }
    public static void MapAdminFarm(this RouteGroupBuilder admin)
    {
        admin.MapGet("/farm", async (NpgsqlDataSource source) =>
        {
            await using var db = await source.OpenConnectionAsync(); var names = FarmWork.All.ToDictionary(w => w.Kind, w => w.Name);
            var totals = await db.QuerySingleAsync("SELECT (SELECT count(*)::int FROM farms) AS farms, (SELECT count(*)::int FROM farm_plots) AS plots, (SELECT count(*)::int FROM farm_cells WHERE crop_code IS NOT NULL) AS planted, (SELECT coalesce(sum(amount), 0)::bigint FROM farm_log WHERE kind = 'sale' AND at > now() - interval '1 day') AS sold");
            return Reply.Ok(new
            {
                estates = FarmGround.Estates.Count, totals = new { totals.farms, totals.plots, totals.planted, totals.sold }, crops = await db.QueryAsync("SELECT code, name, family, rarity::int AS rarity, min_level::int AS \"minLevel\", seed_price AS \"seedPrice\", price, minutes, again, harvests::int AS harvests, least::int AS least, most::int AS most FROM farm_crops ORDER BY sort_order"),
                land = await db.QueryAsync("SELECT kind, name, price, min_level::int AS \"minLevel\" FROM farm_land_prices ORDER BY sort_order"), works = (await db.QueryAsync<WorkPrice>("SELECT kind, level::int, price, minutes::int, min_level::int FROM farm_work_prices ORDER BY kind, level")).Select(w => new { w.Kind, name = names.GetValueOrDefault(w.Kind, w.Kind), w.Level, w.Price, w.Minutes, w.MinLevel })
            });
        }).RequireScope(AdminScope.EconomyRead);

        admin.MapPatch("/farm/crops/{code}", async (string code, FarmCropPriceRequest r, NpgsqlDataSource source, Farms farms, HttpContext h) =>
        {
            Check(r.Price, r.MinLevel, r.Minutes); Check(r.SeedPrice, r.MinLevel); var reason = AdminAuth.NeedReason(r.Reason); await using (var db = await source.OpenConnectionAsync())
            {
                await using var tx = await db.BeginTransactionAsync(); var before = await db.QuerySingleOrDefaultAsync("SELECT code, name, seed_price, price, min_level::int AS min_level, minutes, again FROM farm_crops WHERE code = @code FOR UPDATE", new { code }) ?? throw AppException.NotFound("Cây trồng");
                // A plant that is picked several times must keep its leaves: the way back may not be longer than that.
                if ((int)before.again * 100 > r.Minutes * 46) throw AppException.Invalid($"Cây này ra lứa mới sau {before.again} phút, nên thời gian lớn phải từ {(int)Math.Ceiling((int)before.again / 0.46)} phút."); await db.ExecuteAsync("UPDATE farm_crops SET seed_price = @SeedPrice, price = @Price, min_level = @MinLevel, minutes = @Minutes WHERE code = @code", new { code, r.SeedPrice, r.Price, r.MinLevel, r.Minutes });
                await AdminAuth.WriteAuditAsync(db, h, "economy", "farm.crop.update", "farm_crop", code, reason, before, new { code, r.SeedPrice, r.Price, r.MinLevel, r.Minutes }, "warning"); await tx.CommitAsync();
            }
            await farms.ReloadAsync(); return Reply.Ok(new { code });
        }).RequireScope(AdminScope.EconomyWrite);

        admin.MapPatch("/farm/land/{kind}", async (string kind, FarmLandPriceRequest r, NpgsqlDataSource source, Farms farms, HttpContext h) =>
        {
            Check(r.Price, r.MinLevel, least: 0); var reason = AdminAuth.NeedReason(r.Reason); await using (var db = await source.OpenConnectionAsync())
            {
                await using var tx = await db.BeginTransactionAsync(); var before = await db.QuerySingleOrDefaultAsync("SELECT kind, name, price, min_level::int AS min_level FROM farm_land_prices WHERE kind = @kind FOR UPDATE", new { kind }) ?? throw AppException.NotFound("Loại đất");
                await db.ExecuteAsync("UPDATE farm_land_prices SET price = @Price, min_level = @MinLevel WHERE kind = @kind", new { kind, r.Price, r.MinLevel }); await AdminAuth.WriteAuditAsync(db, h, "economy", "farm.land.update", "farm_land", kind, reason, before, new { kind, r.Price, r.MinLevel }, "warning"); await tx.CommitAsync();
            }
            await farms.ReloadAsync(); return Reply.Ok(new { kind });
        }).RequireScope(AdminScope.EconomyWrite);

        admin.MapPatch("/farm/works/{kind}/{level:int}", async (string kind, int level, FarmWorkPriceRequest r, NpgsqlDataSource source, Farms farms, HttpContext h) =>
        {
            Check(r.Price, r.MinLevel, r.Minutes); var reason = AdminAuth.NeedReason(r.Reason); await using (var db = await source.OpenConnectionAsync())
            {
                await using var tx = await db.BeginTransactionAsync(); var before = await db.QuerySingleOrDefaultAsync("SELECT kind, level::int AS level, price, minutes::int AS minutes, min_level::int AS min_level FROM farm_work_prices WHERE kind = @kind AND level = @level FOR UPDATE", new { kind, level }) ?? throw AppException.NotFound("Công trình");
                await db.ExecuteAsync("UPDATE farm_work_prices SET price = @Price, minutes = @Minutes, min_level = @MinLevel WHERE kind = @kind AND level = @level", new { kind, level, r.Price, r.Minutes, r.MinLevel }); await AdminAuth.WriteAuditAsync(db, h, "economy", "farm.work.update", "farm_work", $"{kind}:{level}", reason, before, new { kind, level, r.Price, r.Minutes, r.MinLevel }, "warning"); await tx.CommitAsync();
            }
            await farms.ReloadAsync(); return Reply.Ok(new { kind, level });
        }).RequireScope(AdminScope.EconomyWrite);
    }
}
