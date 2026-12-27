using Dapper;
using Npgsql;
using Realm.Api.City;
using Realm.Api.Common;
using Realm.Api.Events;
using Realm.Api.Realtime;
using Realm.Api.Safety;
using Realm.Api.Vehicles;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.Admin;

public sealed record CityConfigUpdateRequest(string? Name, string? Code, string? Reason);
public sealed record ZoneRuleUpdateRequest(string? Name, string? About, int MaxFloors, int MaxCoveragePct, int ValuePct, bool IsTradable, string? Reason);
public sealed record RezoneParcelRequest(string? ZoningCode, string? Reason);

public static class AdminCityEndpoints
{
    private static readonly string[] ResidentialZones = ["R1", "RM", "R2"];
    private static readonly string[] CommercialZones = ["C1", "O1", "S1", "E1"];
    private static readonly string[] IndustrialZones = ["I1"];

    public static void MapAdminCity(this RouteGroupBuilder admin)
    {
        // --- MODULE 1: TỔNG QUAN THÀNH PHỐ ---
        admin.MapGet("/overview", async (string? range, CityState city, CityOffice office, WorldServer world, WorldMap map, Garage garage, Incidents incidents, Festivals festivals, NpgsqlDataSource source) =>
        {
            await office.Ready;
            var limitDays = range switch { "24h" => 2, "7d" => 7, "30d" => 30, "90d" => 90, "all" => 3650, _ => 30 };
            await using var db = await source.OpenConnectionAsync();

            var reports = city.Reports();
            var treasury = await CityLedger.TreasuryAsync(db);
            var quality = CityState.Quality(reports);
            var employment = city.Employment(reports);
            var housing = (int)reports.Sum(r => r.Stock.Housing);
            var jobs = (int)reports.Sum(r => r.Stock.Jobs);
            var totalArea = Math.Round(map.Lots.Sum(l => l.Bounds.Width * l.Bounds.Depth), 0);
            var developedArea = Math.Round(map.Lots.Where(l => l.Building is not null).Sum(l => l.Bounds.Width * l.Bounds.Depth), 0);

            var households = await db.ExecuteScalarAsync<int>("SELECT count(*)::int FROM parcel_ownership WHERE released_at IS NULL AND owner_type = 'character'");
            var openDevelopments = await db.ExecuteScalarAsync<int>("SELECT count(*)::int FROM developments WHERE finished_at IS NULL");
            var openProposals = await db.ExecuteScalarAsync<int>("SELECT count(*)::int FROM city_proposals WHERE status = 'open'");
            var openIncidents = await db.ExecuteScalarAsync<int>("SELECT count(*)::int FROM public_incidents WHERE status <> 'resolved'");
            var activePlayers = await db.ExecuteScalarAsync<int>("SELECT count(*)::int FROM users WHERE status = 'active'");
            var activeCharacters = await db.ExecuteScalarAsync<int>("SELECT count(*)::int FROM characters WHERE deleted_at IS NULL");

            var flowSpan = await db.QuerySingleAsync("""
                SELECT
                  coalesce(sum(e.amount) FILTER (WHERE e.amount > 0), 0)::bigint AS revenue,
                  coalesce(sum(-e.amount) FILTER (WHERE e.amount < 0), 0)::bigint AS spending
                FROM ledger_entries e
                JOIN ledger_accounts a ON a.id = e.account_id AND a.code = 'CITY_TREASURY'
                JOIN ledger_transactions t ON t.id = e.transaction_id
                WHERE @limitDays >= 3650 OR t.created_at >= now() - make_interval(days => @limitDays)
                """, new { limitDays });

            var history = (await db.QueryAsync("""
                SELECT day, population, housing, jobs, quality::float8 AS quality, treasury, ended_at AS "endedAt"
                FROM city_days ORDER BY day DESC LIMIT @limitDays
                """, new { limitDays })).Reverse().ToArray();

            var stretches = await garage.Ask(() => garage.Flow.Report().ToArray());
            var avgSpeed = stretches.Length == 0 ? 0 : Math.Round(stretches.Average(s => s.Speed), 2);
            var congested = stretches.Count(s => s.Vehicles >= 1 && s.Speed < 4.5);

            var cityName = await ReadConfigStringAsync(db, "city.name", "Thành phố NOVA");
            var cityCode = await ReadConfigStringAsync(db, "city.code", "NOVA-01");

            // Build real alerts derived purely from live simulation & database metrics.
            var alerts = new List<object>();
            for (var w = 0; w < reports.Length; w++)
            {
                var r = reports[w]; var wn = map.Wards[w].Name;
                foreach (var s in WardModel.Services)
                    if (r.Coverage[s] < 0.90)
                        alerts.Add(new { id = $"svc-{w}-{s}", severity = r.Coverage[s] < 0.70 ? "critical" : "warning", module = s is "power" or "lighting" ? "energy" : "environment", title = $"{wn}: thiếu {CityState.Name(s)}", detail = $"Đáp ứng {r.Coverage[s] * 100:0}% nhu cầu phường (cấp {city.Levels(w)[s]}/{WardModel.MaxLevel})." });
                if (r.Occupancy >= 0.95 && r.Stock.Housing > 0)
                    alerts.Add(new { id = $"occ-{w}", severity = "warning", module = "city", title = $"{wn}: sắp hết nhà ở", detail = $"Tỷ lệ lấp đầy đạt {r.Occupancy * 100:0}% ({r.Population}/{(int)r.Stock.Housing})." });
                if (r.Coverage["park"] < 0.40 && r.Population >= 200)
                    alerts.Add(new { id = $"park-{w}", severity = "info", module = "services", title = $"{wn}: thiếu mảng xanh", detail = $"Chỉ đáp ứng {r.Coverage["park"] * 100:0}% diện tích công viên khuyến nghị." });
            }
            if (employment < 0.85)
                alerts.Add(new { id = "jobs-low", severity = employment < 0.7 ? "critical" : "warning", module = "economy", title = "Thiếu việc làm toàn thành phố", detail = $"Tỷ lệ việc làm {employment * 100:0}% ({jobs} việc làm / {city.Population} dân)." });
            if (treasury < 0)
                alerts.Add(new { id = "treasury-neg", severity = "critical", module = "economy", title = "Ngân sách thành phố âm", detail = $"Số dư hiện tại {treasury / 100m:0.##} RC." });
            else if (treasury < 500_000)
                alerts.Add(new { id = "treasury-low", severity = "warning", module = "economy", title = "Ngân sách thành phố thấp", detail = $"Còn {treasury / 100m:0.##} RC, cân nhắc hạn chế chi xây dựng." });
            if (congested > 0)
                alerts.Add(new { id = "traffic-jam", severity = congested >= 4 ? "warning" : "info", module = "traffic", title = $"Có {congested} đoạn đường chạy chậm", detail = $"Tốc độ trung bình toàn mạng {avgSpeed} m/s." });
            if (openIncidents > 0)
                alerts.Add(new { id = "incidents-open", severity = openIncidents >= 3 ? "critical" : "warning", module = "safety", title = $"{openIncidents} sự cố công cộng chưa đóng", detail = "Mở mục An ninh & Cứu hộ để theo dõi và xử lý." });
            if (openProposals > 0)
                alerts.Add(new { id = "proposals-open", severity = "info", module = "policies", title = $"{openProposals} đề xuất quy hoạch đang mở", detail = "Đang lấy ý kiến người chơi / chờ quyết định." });

            return Reply.Ok(new
            {
                city = new { name = cityName, code = cityCode, day = city.Day, minute = Math.Round(CityClock.Minute(DateTimeOffset.UtcNow), 1), weather = garage.Weather.Kind },
                kpis = new
                {
                    population = city.Population,
                    households,
                    buildings = map.Lots.Count(l => l.Building is not null),
                    totalParcels = map.Lots.Count,
                    residentialCount = map.Lots.Count(l => ResidentialZones.Contains(l.Zone)),
                    commercialCount = map.Lots.Count(l => CommercialZones.Contains(l.Zone)),
                    industrialCount = map.Lots.Count(l => IndustrialZones.Contains(l.Zone)),
                    totalAreaM2 = totalArea,
                    developedAreaM2 = developedArea,
                    revenueCents = (long)flowSpan.revenue,
                    spendingCents = (long)flowSpan.spending,
                    treasuryCents = treasury,
                    employmentRate = Math.Round(employment, 4),
                    unemploymentRate = Math.Round(1 - employment, 4),
                    quality = Math.Round(quality, 4),
                    housing,
                    jobs,
                    avgTrafficSpeed = avgSpeed,
                    congestedStretches = congested,
                    onlinePlayers = world.Online,
                    npcResidents = world.Residents.All.Count,
                    openDevelopments,
                    openIncidents,
                    openProposals,
                    activePlayers,
                    activeCharacters
                },
                history,
                alerts = alerts.Take(20),
                festival = festivals.Message(DateTimeOffset.UtcNow),
                range = range ?? "30d"
            });
        }).RequireScope(AdminScope.Overview);

        // --- MODULE 2: QUẢN LÝ TOÀN BỘ THÀNH PHỐ & PHƯỜNG ---
        admin.MapGet("/city", async (CityState city, CityOffice office, WorldMap map, NpgsqlDataSource source) =>
        {
            await office.Ready;
            await using var db = await source.OpenConnectionAsync();
            var reports = city.Reports();
            var cityName = await ReadConfigStringAsync(db, "city.name", "Thành phố NOVA");
            var cityCode = await ReadConfigStringAsync(db, "city.code", "NOVA-01");
            var ownerRows = (await db.QueryAsync<(Guid ParcelId, string OwnerType)>("SELECT parcel_id, owner_type FROM parcel_ownership WHERE released_at IS NULL")).ToDictionary(x => x.ParcelId, x => x.OwnerType);

            var wards = reports.Select((r, i) =>
            {
                var w = map.Wards[i];
                var lots = map.Lots.Where(l => l.Ward == i).ToArray();
                var area = lots.Sum(l => l.Bounds.Width * l.Bounds.Depth);
                var avgVal = lots.Length == 0 ? 0 : Math.Round(r.Value, 3);
                return new
                {
                    id = city.WardId(i),
                    index = i,
                    name = w.Name,
                    district = w.District,
                    look = w.Look,
                    bounds = new { x0 = w.Bounds.X0, z0 = w.Bounds.Z0, x1 = w.Bounds.X1, z1 = w.Bounds.Z1 },
                    areaM2 = Math.Round(area, 0),
                    parcelCount = lots.Length,
                    buildingCount = lots.Count(l => l.Building is not null),
                    cityOwned = lots.Count(l => ownerRows.GetValueOrDefault(l.ParcelId) == "government"),
                    privateOwned = lots.Count(l => ownerRows.GetValueOrDefault(l.ParcelId) == "character"),
                    population = r.Population,
                    housing = (int)r.Stock.Housing,
                    jobs = (int)r.Stock.Jobs,
                    occupancy = Math.Round(r.Occupancy, 3),
                    quality = Math.Round(r.Quality, 3),
                    landValueIndex = avgVal,
                    levels = city.Levels(i),
                    coverage = r.Coverage.ToDictionary(c => c.Key, c => Math.Round(c.Value, 3))
                };
            }).ToArray();

            var news = await db.QueryAsync("SELECT id, body, parcel_id AS \"parcelId\", created_at AS \"createdAt\" FROM city_news ORDER BY id DESC LIMIT 30");
            var proposals = await db.QueryAsync("""
                SELECT p.id, p.kind, p.title, p.reason, p.cost, p.status, p.outcome, p.opened_at AS "openedAt", p.closes_at AS "closesAt",
                  p.residents_yes::int AS "residentsYes",
                  (SELECT count(*)::int FROM proposal_votes v WHERE v.proposal_id = p.id AND v.in_favour) AS yes,
                  (SELECT count(*)::int FROM proposal_votes v WHERE v.proposal_id = p.id AND NOT v.in_favour) AS no,
                  c.name::text AS proposer, w.name AS "wardName"
                FROM city_proposals p
                JOIN wards w ON w.id = p.ward_id
                LEFT JOIN characters c ON c.id = p.character_id
                ORDER BY (p.status = 'open') DESC, p.opened_at DESC LIMIT 50
                """);

            return Reply.Ok(new
            {
                name = cityName,
                code = cityCode,
                day = city.Day,
                bounds = new { minX = map.Limits.X0, minZ = map.Limits.Z0, maxX = map.Limits.X1, maxZ = map.Limits.Z1 },
                totalAreaM2 = Math.Round(map.Lots.Sum(l => l.Bounds.Width * l.Bounds.Depth), 0),
                developedAreaM2 = Math.Round(map.Lots.Where(l => l.Building is not null).Sum(l => l.Bounds.Width * l.Bounds.Depth), 0),
                vacantAreaM2 = Math.Round(map.Lots.Where(l => l.Building is null).Sum(l => l.Bounds.Width * l.Bounds.Depth), 0),
                roads = map.Roads.Select(r => new { r.Name, r.X0, r.Z0, r.X1, r.Z1, r.Width }),
                lakes = map.Lakes.Select(l => new { l.Name, l.Kind, l.X, l.Z, l.Rx, l.Rz }),
                wards,
                news,
                proposals,
                mapLots = map.Lots.Select(l => new { id = l.ParcelId, x0 = l.Bounds.X0, z0 = l.Bounds.Z0, x1 = l.Bounds.X1, z1 = l.Bounds.Z1, zone = l.Zone, built = l.Building is not null, kind = l.Kind })
            });
        }).RequireScope(AdminScope.CityRead);

        admin.MapPatch("/city/config", async (CityConfigUpdateRequest r, NpgsqlDataSource source, HttpContext h) =>
        {
            var name = (r.Name ?? "").Trim();
            var code = (r.Code ?? "").Trim();
            if (name.Length is < 2 or > 60) throw AppException.Invalid("Tên thành phố phải từ 2 đến 60 ký tự.");
            if (code.Length is < 2 or > 20) throw AppException.Invalid("Mã thành phố phải từ 2 đến 20 ký tự.");
            var reason = AdminAuth.NeedReason(r.Reason);
            await using var db = await source.OpenConnectionAsync();
            await using var tx = await db.BeginTransactionAsync();
            var oldName = await ReadConfigStringAsync(db, "city.name", "Thành phố NOVA");
            var oldCode = await ReadConfigStringAsync(db, "city.code", "NOVA-01");
            var nameJson = System.Text.Json.JsonSerializer.Serialize(name);
            var codeJson = System.Text.Json.JsonSerializer.Serialize(code);
            await db.ExecuteAsync("""
                INSERT INTO system_configs(key, value, description, updated_at) VALUES ('city.name', @nameJson::jsonb, 'Tên hiển thị của thành phố', now())
                ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = now();
                INSERT INTO system_configs(key, value, description, updated_at) VALUES ('city.code', @codeJson::jsonb, 'Mã định danh thành phố', now())
                ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = now();
                """, new { nameJson, codeJson });
            await AdminAuth.WriteAuditAsync(db, h, "city", "city.rename", "system_config", "city.identity", reason, new { name = oldName, code = oldCode }, new { name, code }, "warning");
            await tx.CommitAsync();
            return Reply.Ok(new { name, code });
        }).RequireScope(AdminScope.CityWrite);

        admin.MapPost("/wards/{wardId:guid}/services/{service}/raise", async (Guid wardId, string service, ReasonRequest r, CityState city, WorldServer world, NpgsqlDataSource source, HttpContext h) =>
        {
            if (!WardModel.Services.Contains(service)) throw AppException.Invalid("Dịch vụ hạ tầng không hợp lệ.");
            var wardIndex = city.WardOf(wardId);
            if (wardIndex < 0) throw AppException.NotFound("Phường");
            var reason = AdminAuth.NeedReason(r.Reason);
            var before = city.Levels(wardIndex)[service];
            if (before >= WardModel.MaxLevel) throw AppException.Conflict("top_level", "Mạng lưới này đã ở cấp tối đa.");
            await using var db = await source.OpenConnectionAsync();
            await using var tx = await db.BeginTransactionAsync();
            await city.RaiseServiceAsync(db, wardIndex, service);
            var after = city.Levels(wardIndex)[service];
            await AdminAuth.WriteAuditAsync(db, h, "utilities", "ward.service.raise", "ward_service", $"{wardId}:{service}", reason, new { level = before }, new { level = after }, "warning");
            await tx.CommitAsync();
            world.Tell(new { t = "city" });
            return Reply.Ok(new { wardId, service, before, after });
        }).RequireScope(AdminScope.UtilitiesWrite);

        // --- MODULE 3: QUY HOẠCH ĐÔ THỊ ---
        admin.MapGet("/zoning", async (WorldMap map, NpgsqlDataSource source) =>
        {
            await using var db = await source.OpenConnectionAsync();
            var rules = (await db.QueryAsync("""
                SELECT code, name, land_type AS "landType", about, max_floors::int AS "maxFloors", max_coverage_pct::int AS "maxCoveragePct",
                  value_pct::int AS "valuePct", is_tradable AS "isTradable", sort_order::int AS "sortOrder"
                FROM zoning_rules ORDER BY sort_order, code
                """)).ToArray();
            var ruleMap = rules.ToDictionary(r => (string)r.code, r => (int)r.maxFloors);

            var statsByZone = map.Lots.GroupBy(l => l.Zone).ToDictionary(g => g.Key, g => new
            {
                count = g.Count(),
                built = g.Count(l => l.Building is not null),
                vacant = g.Count(l => l.Building is null),
                areaM2 = Math.Round(g.Sum(l => l.Bounds.Width * l.Bounds.Depth), 0),
                mismatches = g.Count(l => l.Building is { } b && b.Floors > ruleMap.GetValueOrDefault(l.Zone, 99))
            });

            var mismatches = map.Lots
                .Where(l => l.Building is { } b && b.Floors > ruleMap.GetValueOrDefault(l.Zone, 99))
                .Take(40)
                .Select(l => new { id = l.ParcelId, code = l.Code, address = $"{l.Number} {l.Street}", zone = l.Zone, floors = l.Building!.Floors, maxFloors = ruleMap.GetValueOrDefault(l.Zone, 0) });

            return Reply.Ok(new { rules, stats = statsByZone, mismatches });
        }).RequireScope(AdminScope.ZoningRead);

        admin.MapPatch("/zoning/{code}", async (string code, ZoneRuleUpdateRequest r, NpgsqlDataSource source, HttpContext h) =>
        {
            var name = (r.Name ?? "").Trim();
            if (name.Length is < 2 or > 60) throw AppException.Invalid("Tên phân khu từ 2 đến 60 ký tự.");
            if (r.MaxFloors is < 0 or > 80) throw AppException.Invalid("Số tầng tối đa từ 0 đến 80.");
            if (r.MaxCoveragePct is < 5 or > 100) throw AppException.Invalid("Mật độ xây dựng từ 5% đến 100%.");
            if (r.ValuePct is < 10 or > 500) throw AppException.Invalid("Hệ số giá trị đất từ 10% đến 500%.");
            var reason = AdminAuth.NeedReason(r.Reason);
            await using var db = await source.OpenConnectionAsync();
            await using var tx = await db.BeginTransactionAsync();
            var before = await db.QuerySingleOrDefaultAsync("SELECT code, name, about, max_floors::int, max_coverage_pct::int, value_pct::int, is_tradable FROM zoning_rules WHERE code = @code FOR UPDATE", new { code }) ?? throw AppException.NotFound("Phân khu");
            await db.ExecuteAsync("""
                UPDATE zoning_rules SET name = @name, about = @about, max_floors = @MaxFloors, max_coverage_pct = @MaxCoveragePct, value_pct = @ValuePct, is_tradable = @IsTradable
                WHERE code = @code
                """, new { code, name, about = (r.About ?? "").Trim(), r.MaxFloors, r.MaxCoveragePct, r.ValuePct, r.IsTradable });
            var after = new { code, name, r.MaxFloors, r.MaxCoveragePct, r.ValuePct, r.IsTradable };
            await AdminAuth.WriteAuditAsync(db, h, "zoning", "zoning.update", "zoning_rule", code, reason, before, after, "warning");
            await tx.CommitAsync();
            return Reply.Ok(after);
        }).RequireScope(AdminScope.ZoningWrite);

        admin.MapGet("/parcels", async (string? q, string? zone, int? ward, string? owner, int? page, int? limit, WorldMap map, CityState city, NpgsqlDataSource source) =>
        {
            var curPage = Math.Max(1, page ?? 1);
            var curLimit = Math.Clamp(limit ?? 25, 5, 100);
            await using var db = await source.OpenConnectionAsync();
            var owners = (await db.QueryAsync<(Guid ParcelId, string OwnerType, string? OwnerName)>("""
                SELECT o.parcel_id, o.owner_type, c.name::text
                FROM parcel_ownership o LEFT JOIN characters c ON c.id = o.character_id
                WHERE o.released_at IS NULL
                """)).ToDictionary(x => x.ParcelId, x => (x.OwnerType, x.OwnerName));

            var term = q?.Trim();
            var filtered = map.Lots.Where(l =>
            {
                if (!string.IsNullOrWhiteSpace(zone) && l.Zone != zone) return false;
                if (ward is { } w && l.Ward != w) return false;
                var o = owners.GetValueOrDefault(l.ParcelId, ("government", null));
                if (owner == "city" && o.OwnerType != "government") return false;
                if (owner == "player" && o.OwnerType != "character") return false;
                if (!string.IsNullOrWhiteSpace(term))
                {
                    var hay = $"{l.Code} {l.Number} {l.Street} {l.Name} {o.OwnerName}";
                    if (!hay.Contains(term, StringComparison.OrdinalIgnoreCase)) return false;
                }
                return true;
            }).ToArray();

            var items = filtered.Skip((curPage - 1) * curLimit).Take(curLimit).Select(l =>
            {
                var o = owners.GetValueOrDefault(l.ParcelId, ("government", null));
                return new
                {
                    id = l.ParcelId, code = l.Code, address = $"{l.Number} {l.Street}", placeName = l.Name,
                    kind = l.Kind, zone = l.Zone, ward = l.Ward, wardName = map.Wards[l.Ward].Name,
                    areaM2 = Math.Round(l.Bounds.Width * l.Bounds.Depth, 0),
                    ownerType = o.OwnerType, ownerName = o.OwnerName,
                    built = l.Building is not null, floors = l.Building?.Floors ?? 0, style = l.Building?.Style,
                    underConstruction = l.Site is not null, isProtected = Developments.Protected(l)
                };
            });
            return Reply.Ok(new { items, meta = new { page = curPage, limit = curLimit, total = filtered.Length } });
        }).RequireScope(AdminScope.ZoningRead);

        admin.MapPatch("/parcels/{parcelId:guid}/zone", async (Guid parcelId, RezoneParcelRequest r, WorldMap map, WorldServer world, NpgsqlDataSource source, HttpContext h) =>
        {
            var code = (r.ZoningCode ?? "").Trim();
            var reason = AdminAuth.NeedReason(r.Reason);
            int idx;
            try { idx = map.IndexOf(parcelId); } catch { throw AppException.NotFound("Lô đất"); }
            var lot = map.Lots[idx];
            await using var db = await source.OpenConnectionAsync();
            await using var tx = await db.BeginTransactionAsync();
            if (!await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM zoning_rules WHERE code = @code)", new { code }))
                throw AppException.Invalid("Mã phân khu không tồn tại.");
            var before = lot.Zone;
            await db.ExecuteAsync("UPDATE land_parcels SET zoning_code = @code WHERE id = @parcelId", new { code, parcelId });
            await AdminAuth.WriteAuditAsync(db, h, "zoning", "parcel.rezone", "land_parcel", parcelId.ToString(), reason, new { zone = before }, new { zone = code }, "warning");
            await tx.CommitAsync();
            map.SetZone(idx, code);
            world.ShowLot(idx);
            return Reply.Ok(new { id = parcelId, before, after = code });
        }).RequireScope(AdminScope.ZoningWrite);

        // --- MODULE 4: CÔNG TRÌNH & CƠ SỞ HẠ TẦNG ---
        admin.MapGet("/buildings", async (string? q, string? style, int? ward, string? status, int? page, int? limit, WorldMap map, NpgsqlDataSource source) =>
        {
            var curPage = Math.Max(1, page ?? 1);
            var curLimit = Math.Clamp(limit ?? 25, 5, 100);
            await using var db = await source.OpenConnectionAsync();
            var owners = (await db.QueryAsync<(Guid ParcelId, string OwnerType, string? OwnerName)>("""
                SELECT o.parcel_id, o.owner_type, c.name::text
                FROM parcel_ownership o LEFT JOIN characters c ON c.id = o.character_id
                WHERE o.released_at IS NULL
                """)).ToDictionary(x => x.ParcelId, x => (x.OwnerType, x.OwnerName));
            var devs = (await db.QueryAsync<(Guid ParcelId, string TypeCode, int Floors, DateTime StartedAt, DateTime EndsAt)>("""
                SELECT parcel_id, type_code, floors::int, started_at, ends_at FROM developments WHERE finished_at IS NULL
                """)).ToDictionary(x => x.ParcelId);

            var term = q?.Trim();
            var list = map.Lots.Where(l =>
            {
                if (l.Building is null && l.Site is null) return false;
                if (!string.IsNullOrWhiteSpace(style) && l.Building?.Style != style) return false;
                if (ward is { } w && l.Ward != w) return false;
                if (status == "constructing" && l.Site is null) return false;
                if (status == "active" && l.Site is not null) return false;
                if (!string.IsNullOrWhiteSpace(term))
                {
                    var hay = $"{l.Code} {l.Name} {l.Number} {l.Street} {l.Building?.Style} {l.Kind}";
                    if (!hay.Contains(term, StringComparison.OrdinalIgnoreCase)) return false;
                }
                return true;
            }).ToArray();

            var items = list.Skip((curPage - 1) * curLimit).Take(curLimit).Select(l =>
            {
                var use = CityState.Use(l.Building, l.Kind);
                var o = owners.GetValueOrDefault(l.ParcelId, ("government", null));
                var dev = devs.GetValueOrDefault(l.ParcelId);
                return new
                {
                    id = l.ParcelId, code = l.Code, name = l.Name ?? $"{l.Number} {l.Street}",
                    address = $"{l.Number} {l.Street}", kind = l.Kind, style = l.Building?.Style ?? dev.TypeCode,
                    zone = l.Zone, ward = l.Ward, wardName = map.Wards[l.Ward].Name,
                    x = Math.Round((l.Bounds.X0 + l.Bounds.X1) / 2, 1),
                    z = Math.Round((l.Bounds.Z0 + l.Bounds.Z1) / 2, 1),
                    floors = l.Building?.Floors ?? dev.Floors,
                    worthCents = use.Worth,
                    people = (int)use.People,
                    jobs = (int)use.Jobs,
                    ownerType = o.OwnerType,
                    ownerName = o.OwnerName,
                    isProtected = Developments.Protected(l),
                    status = l.Site is not null ? "constructing" : "active",
                    endsAt = l.Site is not null ? dev.EndsAt : (DateTime?)null
                };
            });

            var styles = map.Lots.Where(l => l.Building is not null).Select(l => l.Building!.Style).Distinct().Order().ToArray();
            return Reply.Ok(new { items, styles, meta = new { page = curPage, limit = curLimit, total = list.Length } });
        }).RequireScope(AdminScope.BuildingsRead);

        admin.MapGet("/buildings/{parcelId:guid}", async (Guid parcelId, WorldMap map, CityState city, NpgsqlDataSource source) =>
        {
            int idx;
            try { idx = map.IndexOf(parcelId); } catch { throw AppException.NotFound("Công trình"); }
            var lot = map.Lots[idx];
            var use = CityState.Use(lot.Building, lot.Kind);
            await using var db = await source.OpenConnectionAsync();
            var developments = await db.QueryAsync("""
                SELECT d.id, d.type_code AS "typeCode", d.floors::int AS floors, d.price, d.reason,
                  d.started_at AS "startedAt", d.ends_at AS "endsAt", d.finished_at AS "finishedAt", d.replaced_at AS "replacedAt",
                  c.name::text AS builder
                FROM developments d LEFT JOIN characters c ON c.id = d.character_id
                WHERE d.parcel_id = @parcelId ORDER BY d.started_at DESC LIMIT 20
                """, new { parcelId });
            var ownership = await db.QueryAsync("""
                SELECT o.owner_type AS "ownerType", c.name::text AS "ownerName", o.acquired_at AS "acquiredAt", o.released_at AS "releasedAt"
                FROM parcel_ownership o LEFT JOIN characters c ON c.id = o.character_id
                WHERE o.parcel_id = @parcelId ORDER BY o.acquired_at DESC LIMIT 10
                """, new { parcelId });
            return Reply.Ok(new
            {
                id = lot.ParcelId, code = lot.Code, name = lot.Name ?? $"{lot.Number} {lot.Street}",
                address = $"{lot.Number} {lot.Street}", kind = lot.Kind, zone = lot.Zone,
                wardName = map.Wards[lot.Ward].Name,
                bounds = new { x0 = lot.Bounds.X0, z0 = lot.Bounds.Z0, x1 = lot.Bounds.X1, z1 = lot.Bounds.Z1 },
                building = lot.Building,
                site = lot.Site,
                worthCents = use.Worth,
                people = (int)use.People,
                jobs = (int)use.Jobs,
                isProtected = Developments.Protected(lot),
                developments,
                ownership
            });
        }).RequireScope(AdminScope.BuildingsRead);

        admin.MapPost("/proposals/{id:guid}/veto", async (Guid id, ReasonRequest r, Proposals proposals, NpgsqlDataSource source, HttpContext h) =>
        {
            var reason = AdminAuth.NeedReason(r.Reason);
            await proposals.VetoAsync(h.User.UserId(), id, h.Ip());
            await using var db = await source.OpenConnectionAsync();
            await AdminAuth.WriteAuditAsync(db, h, "policies", "proposal.veto", "city_proposal", id.ToString(), reason, new { status = "open" }, new { status = "vetoed" }, "warning");
            return Reply.Ok(new { id, status = "vetoed" });
        }).RequireScope(AdminScope.CityWrite);
    }

    private static async Task<string> ReadConfigStringAsync(NpgsqlConnection db, string key, string fallback)
    {
        var raw = await db.ExecuteScalarAsync<string?>("SELECT value::text FROM system_configs WHERE key = @key", new { key });
        if (string.IsNullOrWhiteSpace(raw)) return fallback;
        try { return System.Text.Json.JsonSerializer.Deserialize<string>(raw) ?? fallback; } catch { return raw.Trim('"'); }
    }
}
