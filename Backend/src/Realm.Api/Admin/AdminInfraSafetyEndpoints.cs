using System.Text.Json;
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

public sealed record LawUpdateRequest(bool IsActive, long MinFine, long MaxFine, int MaxDetentionMinutes, string? Reason);
public sealed record CreateCityEventRequest(string? Kind, string? Title, DateTimeOffset StartsAt, DateTimeOffset EndsAt, string? Description, string? Reason);

public static class AdminInfraSafetyEndpoints
{
    public static void MapAdminInfraSafety(this RouteGroupBuilder admin)
    {
        // --- MODULE 7: GIAO THÔNG ---
        admin.MapGet("/traffic", async (Garage garage, WorldMap map, NpgsqlDataSource source) =>
        {
            var stretches = await garage.Ask(() => garage.Flow.Report().Select(s => new
            {
                x0 = Math.Round(s.X0, 1), z0 = Math.Round(s.Z0, 1), x1 = Math.Round(s.X1, 1), z1 = Math.Round(s.Z1, 1),
                vehicles = Math.Round(s.Vehicles, 2), speed = Math.Round(s.Speed, 2),
                congested = s.Vehicles >= 1 && s.Speed < 4.5
            }).ToArray());
            await using var db = await source.OpenConnectionAsync();
            var ownedVehicles = await db.ExecuteScalarAsync<int>("SELECT count(*)::int FROM vehicles WHERE sold_at IS NULL");
            var byModel = await db.QueryAsync("SELECT model_code AS model, count(*)::int AS count FROM vehicles WHERE sold_at IS NULL GROUP BY model_code ORDER BY count DESC");
            var totalRoadLength = Math.Round(map.Roads.Sum(r => Math.Sqrt((r.X1 - r.X0) * (r.X1 - r.X0) + (r.Z1 - r.Z0) * (r.Z1 - r.Z0))), 1);

            return Reply.Ok(new
            {
                bounds = new { minX = map.Limits.X0, minZ = map.Limits.Z0, maxX = map.Limits.X1, maxZ = map.Limits.Z1 },
                roads = map.Roads.Select(r => new { r.Name, r.X0, r.Z0, r.X1, r.Z1, r.Width }),
                roadCount = map.Roads.Count,
                totalRoadLengthM = totalRoadLength,
                bridgeCount = map.Bridges.Count,
                taxiStandCount = map.TaxiStands.Count,
                simulatedVehicles = garage.Traffic.Vehicles.Count,
                activePlayerCars = garage.Cars.Count,
                ownedVehicles,
                byModel,
                stretches,
                congestedCount = stretches.Count(s => s.congested),
                avgSpeed = stretches.Length == 0 ? 0 : Math.Round(stretches.Average(s => s.speed), 2),
                unsupported = new[] { "Đóng/mở tuyến đường trực tiếp", "Điều chỉnh giới hạn tốc độ & đèn giao thông", "Phát hiện tai nạn thời gian thực" }
            });
        }).RequireScope(AdminScope.TrafficRead);

        // --- MODULE 8 & 9: ĐIỆN, NƯỚC, MÔI TRƯỜNG & DỊCH VỤ CÔNG ---
        admin.MapGet("/utilities", (CityState city, WorldMap map) =>
        {
            var reports = city.Reports();
            var wards = reports.Select((r, i) => new
            {
                id = city.WardId(i),
                index = i,
                name = map.Wards[i].Name,
                district = map.Wards[i].District,
                r.Population,
                users = (int)WardModel.Users(r.Population, r.Stock.Jobs),
                capacityPerLevel = WardModel.UsersPerLevel,
                levelCost = WardModel.LevelCost,
                maxLevel = WardModel.MaxLevel,
                levels = city.Levels(i),
                coverage = r.Coverage.ToDictionary(c => c.Key, c => Math.Round(c.Value, 3)),
                parksM2 = Math.Round(r.Stock.Parks, 0),
                schoolPlaces = Math.Round(r.Stock.School, 0),
                hospitalCapacity = Math.Round(r.Stock.Hospital, 0),
                quality = Math.Round(r.Quality, 3)
            }).ToArray();

            var avgByService = WardModel.Services.ToDictionary(s => s, s => Math.Round(reports.Average(r => r.Coverage[s]), 3));
            return Reply.Ok(new
            {
                services = WardModel.Services,
                wards,
                averages = avgByService,
                totalParksM2 = Math.Round(reports.Sum(r => r.Stock.Parks), 0),
                totalSchoolPlaces = Math.Round(reports.Sum(r => r.Stock.School), 0),
                totalHospitalCapacity = Math.Round(reports.Sum(r => r.Stock.Hospital), 0),
                lakes = map.Lakes.Select(l => new { l.Name, l.Kind, l.X, l.Z, l.Rx, l.Rz }),
                unsupported = new[] { "Cảm biến ô nhiễm không khí / nước / tiếng ồn", "Khối lượng rác thải (tấn/ngày)", "Sơ đồ đường dây điện cao thế & ống nước chi tiết" }
            });
        }).RequireScope(AdminScope.UtilitiesRead);

        admin.MapGet("/services", async (CityState city, WorldMap map, NpgsqlDataSource source) =>
        {
            var reports = city.Reports();
            await using var db = await source.OpenConnectionAsync();
            var civicBuildings = map.Lots
                .Where(l => l.Kind is "hospital" or "school" or "police" or "fire_station" or "city_hall" or "court" or "park" or "bus_station" or "post_office")
                .GroupBy(l => l.Kind)
                .Select(g => new { kind = g.Key, count = g.Count() })
                .OrderByDescending(g => g.count);

            var openCalls = await db.ExecuteScalarAsync<int>("SELECT count(*)::int FROM emergency_calls WHERE status NOT IN ('closed','false_alarm')");
            var openIncidents = await db.ExecuteScalarAsync<int>("SELECT count(*)::int FROM public_incidents WHERE status <> 'resolved'");
            var npcs = await db.QueryAsync("SELECT role, count(*)::int AS count FROM npc_profiles WHERE is_active GROUP BY role ORDER BY count DESC");

            return Reply.Ok(new
            {
                civicBuildings,
                openCalls,
                openIncidents,
                npcStaff = npcs,
                wards = reports.Select((r, i) => new
                {
                    id = city.WardId(i),
                    name = map.Wards[i].Name,
                    district = map.Wards[i].District,
                    r.Population,
                    parkCoverage = Math.Round(r.Coverage["park"], 3),
                    schoolCoverage = Math.Round(r.Coverage["school"], 3),
                    hospitalCoverage = Math.Round(r.Coverage["hospital"], 3),
                    parksM2 = Math.Round(r.Stock.Parks, 0),
                    schoolPlaces = Math.Round(r.Stock.School, 0),
                    hospitalCapacity = Math.Round(r.Stock.Hospital, 0),
                    quality = Math.Round(r.Quality, 3)
                })
            });
        }).RequireScope(AdminScope.CityRead);

        // --- MODULE 10 & 12: AN NINH, LUẬT, SỰ KIỆN & THIÊN TAI ---
        admin.MapGet("/safety", async (Incidents incidents, Festivals festivals, Garage garage, NpgsqlDataSource source) =>
        {
            await using var db = await source.OpenConnectionAsync();
            var laws = await db.QueryAsync("""
                SELECT code, title, description, severity::int AS severity, min_fine AS "minFine",
                  max_fine AS "maxFine", max_detention_minutes::int AS "maxDetentionMinutes",
                  appeal_window_hours::int AS "appealWindowHours", is_active AS "isActive"
                FROM laws ORDER BY severity, code
                """);
            var incidentRows = await db.QueryAsync("""
                SELECT id, kind, severity::int AS severity, status, position[0] AS x, position[1] AS z,
                  created_at AS "createdAt", resolved_at AS "resolvedAt"
                FROM public_incidents ORDER BY created_at DESC LIMIT 60
                """);
            var calls = await db.QueryAsync("""
                SELECT ec.id, ec.service, ec.status, ec.created_at AS "createdAt",
                  c.name::text AS "callerName", ec.incident_id AS "incidentId"
                FROM emergency_calls ec
                LEFT JOIN characters c ON c.id = ec.caller_character_id
                ORDER BY ec.created_at DESC LIMIT 50
                """);
            var violations = await db.QueryAsync("""
                SELECT v.id, v.law_code AS "lawCode", l.title AS "lawTitle", v.status, v.occurred_at AS "occurredAt",
                  s.name::text AS "suspectName"
                FROM violations v
                JOIN laws l ON l.code = v.law_code
                LEFT JOIN characters s ON s.id = v.suspect_character_id
                ORDER BY v.occurred_at DESC LIMIT 40
                """);
            var finesSummary = await db.QuerySingleAsync("""
                SELECT count(*)::int AS total,
                  count(*) FILTER (WHERE status = 'unpaid')::int AS unpaid,
                  coalesce(sum(amount) FILTER (WHERE status = 'unpaid'), 0)::bigint AS "unpaidCents",
                  coalesce(sum(amount) FILTER (WHERE status = 'paid'), 0)::bigint AS "paidCents"
                FROM fines
                """);
            var policies = await db.QueryAsync("SELECT p.id, p.title, p.body, p.status, p.effective_at AS \"effectiveAt\", p.created_at AS \"createdAt\", c.name::text AS proposer FROM public_policies p LEFT JOIN characters c ON c.id = p.proposed_by ORDER BY p.created_at DESC LIMIT 40");

            return Reply.Ok(new
            {
                liveIncidents = incidents.Count,
                weather = garage.Weather.Kind,
                activeFestival = festivals.Message(DateTimeOffset.UtcNow),
                laws,
                incidents = incidentRows,
                calls,
                violations,
                finesSummary,
                policies
            });
        }).RequireScope(AdminScope.SafetyRead);

        admin.MapPatch("/laws/{code}", async (string code, LawUpdateRequest r, NpgsqlDataSource source, HttpContext h) =>
        {
            if (r.MinFine < 0 || r.MaxFine < r.MinFine) throw AppException.Invalid("Mức phạt tối đa phải lớn hơn hoặc bằng mức phạt tối thiểu.");
            if (r.MaxDetentionMinutes is < 0 or > 60) throw AppException.Invalid("Thời gian tạm giữ phải từ 0 đến 60 phút.");
            var reason = AdminAuth.NeedReason(r.Reason);
            await using var db = await source.OpenConnectionAsync();
            await using var tx = await db.BeginTransactionAsync();
            var before = await db.QuerySingleOrDefaultAsync("SELECT code, is_active, min_fine, max_fine, max_detention_minutes::int FROM laws WHERE code = @code FOR UPDATE", new { code }) ?? throw AppException.NotFound("Luật");
            await db.ExecuteAsync("UPDATE laws SET is_active = @IsActive, min_fine = @MinFine, max_fine = @MaxFine, max_detention_minutes = @MaxDetentionMinutes WHERE code = @code", new { code, r.IsActive, r.MinFine, r.MaxFine, r.MaxDetentionMinutes });
            await AdminAuth.WriteAuditAsync(db, h, "safety", "law.update", "law", code, reason, before, new { code, r.IsActive, r.MinFine, r.MaxFine, r.MaxDetentionMinutes }, "warning");
            await tx.CommitAsync();
            return Reply.Ok(new { code, r.IsActive, r.MinFine, r.MaxFine, r.MaxDetentionMinutes });
        }).RequireScope(AdminScope.SafetyWrite);

        admin.MapPost("/incidents/{id:guid}/resolve", async (Guid id, ReasonRequest r, NpgsqlDataSource source, HttpContext h) =>
        {
            var reason = AdminAuth.NeedReason(r.Reason);
            await using var db = await source.OpenConnectionAsync();
            await using var tx = await db.BeginTransactionAsync();
            var before = await db.QuerySingleOrDefaultAsync("SELECT id, kind, status FROM public_incidents WHERE id = @id FOR UPDATE", new { id }) ?? throw AppException.NotFound("Sự cố");
            if ((string)before.status == "resolved") throw AppException.Conflict("already_resolved", "Sự cố này đã được đóng.");
            await db.ExecuteAsync("UPDATE public_incidents SET status = 'resolved', resolved_at = now() WHERE id = @id", new { id });
            await AdminAuth.WriteAuditAsync(db, h, "safety", "incident.resolve", "public_incident", id.ToString(), reason, before, new { id, status = "resolved" }, "info");
            await tx.CommitAsync();
            return Reply.Ok(new { id, status = "resolved" });
        }).RequireScope(AdminScope.SafetyWrite);

        admin.MapGet("/events", async (Festivals festivals, Garage garage, NpgsqlDataSource source) =>
        {
            await using var db = await source.OpenConnectionAsync();
            var scheduled = await db.QueryAsync("SELECT id, kind, title, starts_at AS \"startsAt\", ends_at AS \"endsAt\", config::text AS config FROM city_events ORDER BY starts_at DESC LIMIT 60");
            return Reply.Ok(new
            {
                weather = garage.Weather.Kind,
                festivals = festivals.Message(DateTimeOffset.UtcNow),
                scheduled,
                unsupported = new[] { "Kích hoạt thiên tai động đất/bão/ngập lụt tức thì (hệ thống hiện có thời tiết tự nhiên + lịch lễ hội)" }
            });
        }).RequireScope(AdminScope.EventsRead);

        admin.MapPost("/events", async (CreateCityEventRequest r, NpgsqlDataSource source, HttpContext h) =>
        {
            var kind = (r.Kind ?? "").Trim();
            var title = (r.Title ?? "").Trim();
            if (kind.Length is < 2 or > 40) throw AppException.Invalid("Loại sự kiện từ 2 đến 40 ký tự.");
            if (title.Length is < 3 or > 120) throw AppException.Invalid("Tiêu đề sự kiện từ 3 đến 120 ký tự.");
            if (r.EndsAt <= r.StartsAt) throw AppException.Invalid("Thời gian kết thúc phải sau thời gian bắt đầu.");
            var reason = AdminAuth.NeedReason(r.Reason);
            var cfg = JsonSerializer.Serialize(new { description = (r.Description ?? "").Trim() });
            await using var db = await source.OpenConnectionAsync();
            await using var tx = await db.BeginTransactionAsync();
            var id = await db.ExecuteScalarAsync<Guid>("INSERT INTO city_events(kind, title, starts_at, ends_at, config) VALUES (@kind, @title, @StartsAt, @EndsAt, @cfg::jsonb) RETURNING id", new { kind, title, r.StartsAt, r.EndsAt, cfg });
            await AdminAuth.WriteAuditAsync(db, h, "events", "event.create", "city_event", id.ToString(), reason, null, new { id, kind, title, r.StartsAt, r.EndsAt }, "info");
            await tx.CommitAsync();
            return Reply.Created(new { id });
        }).RequireScope(AdminScope.EventsWrite);

        admin.MapDelete("/events/{id:guid}", async (Guid id, string? reason, NpgsqlDataSource source, HttpContext h) =>
        {
            var clean = AdminAuth.NeedReason(reason);
            await using var db = await source.OpenConnectionAsync();
            await using var tx = await db.BeginTransactionAsync();
            var before = await db.QuerySingleOrDefaultAsync("SELECT id, kind, title, starts_at, ends_at FROM city_events WHERE id = @id FOR UPDATE", new { id }) ?? throw AppException.NotFound("Sự kiện");
            await db.ExecuteAsync("DELETE FROM city_events WHERE id = @id", new { id });
            await AdminAuth.WriteAuditAsync(db, h, "events", "event.delete", "city_event", id.ToString(), clean, before, null, "warning");
            await tx.CommitAsync();
            return Reply.Ok(null);
        }).RequireScope(AdminScope.EventsWrite);
    }
}
