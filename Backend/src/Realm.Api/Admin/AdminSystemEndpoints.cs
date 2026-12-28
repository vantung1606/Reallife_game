using System.Text.Json;
using Dapper;
using Npgsql;
using Realm.Api.City;
using Realm.Api.Common;
using Realm.Api.Events;
using Realm.Api.Realtime;
using Realm.Api.Vehicles;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.Admin;

public sealed record PlayerStatusRequest(string? Status, string? Reason);
public sealed record PlayerRolesRequest(string[]? Roles, string? Reason);
public sealed record SystemConfigUpdateRequest(string? ValueJson, string? Description, string? Reason);

public static class AdminSystemEndpoints
{
    public static void MapAdminSystem(this RouteGroupBuilder admin)
    {
        // --- SELF INFO ---
        admin.MapGet("/me", async (NpgsqlDataSource source, HttpContext h) =>
        {
            var userId = h.User.UserId();
            var roles = await AdminAuth.LiveRolesAsync(source, userId);
            var scopes = AdminAuth.ScopesOf(roles);
            if (scopes.Length == 0) return Reply.Fail(403, "forbidden", "Tài khoản này không có quyền truy cập trang quản trị.");
            await using var db = await source.OpenConnectionAsync();
            var account = await db.QuerySingleAsync("""
                SELECT u.id, u.username::text AS username, u.email::text AS email, p.display_name AS "displayName"
                FROM users u JOIN player_profiles p ON p.user_id = u.id WHERE u.id = @userId
                """, new { userId });
            var cityName = await db.ExecuteScalarAsync<string?>("SELECT value #>> '{}' FROM system_configs WHERE key = 'city.name'") ?? "Thành phố NOVA";
            var cityCode = await db.ExecuteScalarAsync<string?>("SELECT value #>> '{}' FROM system_configs WHERE key = 'city.code'") ?? "NOVA-01";
            return Reply.Ok(new { account, roles, scopes, city = new { name = cityName, code = cityCode }, serverTime = DateTimeOffset.UtcNow });
        });

        // --- MODULE 11: QUẢN LÝ THỜI GIAN & MÔ PHỎNG ---
        admin.MapGet("/simulation", (CityState city, WorldServer world, Garage garage, Festivals festivals) =>
        {
            var now = DateTimeOffset.UtcNow;
            var (usual, worst) = world.Load;
            return Reply.Ok(new
            {
                realTime = now,
                gameMinute = Math.Round(CityClock.Minute(now), 2),
                gameRate = CityClock.Rate,
                cityDay = city.Day,
                daySeconds = city.DaySeconds,
                onlinePlayers = world.Online,
                npcTotal = world.Residents.All.Count,
                npcOutdoors = world.Residents.Outdoors.Count(),
                trafficVehicles = garage.Traffic.Vehicles.Count,
                playerCarsActive = garage.Cars.Count,
                tickUsualMs = Math.Round(usual, 2),
                tickWorstMs = Math.Round(worst, 2),
                memoryMb = Environment.WorkingSet / 1048576,
                weather = garage.Weather.Kind,
                festival = festivals.Message(now),
                unsupported = new[] { "Tạm dừng / tăng giảm tốc độ vòng lặp mô phỏng trực tiếp (CityClock hiện neo theo thời gian thực để đồng bộ đa server)" }
            });
        }).RequireScope(AdminScope.SimulationRead);

        admin.MapPost("/simulation/advance-day", async (ReasonRequest r, CityOffice office, CityState city, NpgsqlDataSource source, HttpContext h) =>
        {
            var reason = AdminAuth.NeedReason(r.Reason);
            var beforeDay = city.Day;
            await office.PassDayAsync();
            await using var db = await source.OpenConnectionAsync();
            await AdminAuth.WriteAuditAsync(db, h, "simulation", "simulation.advance_day", "city", "day", reason, new { day = beforeDay }, new { day = city.Day }, "warning");
            return Reply.Ok(new { beforeDay, day = city.Day, population = city.Population });
        }).RequireScope(AdminScope.SimulationWrite);

        // --- MODULE 12: NGƯỜI CHƠI & TÀI KHOẢN ---
        admin.MapGet("/players", async (string? q, string? status, string? role, int? page, int? limit, NpgsqlDataSource source) =>
        {
            var curPage = Math.Max(1, page ?? 1);
            var curLimit = Math.Clamp(limit ?? 25, 5, 100);
            var offset = (curPage - 1) * curLimit;
            var filter = string.IsNullOrWhiteSpace(q) ? null : $"%{q.Trim()}%";
            var st = string.IsNullOrWhiteSpace(status) ? null : status.Trim();
            var rl = string.IsNullOrWhiteSpace(role) ? null : role.Trim();
            await using var db = await source.OpenConnectionAsync();

            var total = await db.ExecuteScalarAsync<int>("""
                SELECT count(*)::int FROM users u
                WHERE (@filter IS NULL OR u.username::text ILIKE @filter OR u.email::text ILIKE @filter)
                  AND (@st IS NULL OR u.status = @st)
                  AND (@rl IS NULL OR EXISTS (SELECT 1 FROM user_roles ur WHERE ur.user_id = u.id AND ur.role_code = @rl))
                """, new { filter, st, rl });

            // Never select password_hash or tokens.
            var items = await db.QueryAsync("""
                SELECT u.id, u.username::text AS username, u.email::text AS email, u.status,
                  p.display_name AS "displayName", p.max_characters::int AS "maxCharacters",
                  s.last_login_at AS "lastLoginAt", s.failed_login_count::int AS "failedLoginCount", s.locked_until AS "lockedUntil",
                  u.created_at AS "createdAt",
                  coalesce(gw.balance, 0)::int AS gems,
                  (SELECT count(*)::int FROM characters c WHERE c.user_id = u.id AND c.deleted_at IS NULL) AS "characterCount",
                  (SELECT coalesce(array_agg(ur.role_code ORDER BY ur.role_code), '{}') FROM user_roles ur WHERE ur.user_id = u.id) AS roles
                FROM users u
                JOIN player_profiles p ON p.user_id = u.id
                LEFT JOIN account_security s ON s.user_id = u.id
                LEFT JOIN gem_wallets gw ON gw.user_id = u.id
                WHERE (@filter IS NULL OR u.username::text ILIKE @filter OR u.email::text ILIKE @filter)
                  AND (@st IS NULL OR u.status = @st)
                  AND (@rl IS NULL OR EXISTS (SELECT 1 FROM user_roles ur WHERE ur.user_id = u.id AND ur.role_code = @rl))
                ORDER BY u.created_at DESC
                LIMIT @curLimit OFFSET @offset
                """, new { filter, st, rl, curLimit, offset });

            return Reply.Ok(new { items, meta = new { page = curPage, limit = curLimit, total } });
        }).RequireScope(AdminScope.PlayersRead);

        admin.MapGet("/players/{id:guid}", async (Guid id, NpgsqlDataSource source) =>
        {
            await using var db = await source.OpenConnectionAsync();
            var user = await db.QuerySingleOrDefaultAsync("""
                SELECT u.id, u.username::text AS username, u.email::text AS email, u.status,
                  p.display_name AS "displayName", p.bio, p.max_characters::int AS "maxCharacters",
                  s.last_login_at AS "lastLoginAt", s.failed_login_count::int AS "failedLoginCount", s.locked_until AS "lockedUntil",
                  u.created_at AS "createdAt", coalesce(gw.balance, 0)::int AS gems,
                  (SELECT count(*)::int FROM user_sessions us WHERE us.user_id = u.id AND us.revoked_at IS NULL AND us.expires_at > now()) AS "activeSessions",
                  (SELECT coalesce(array_agg(ur.role_code ORDER BY ur.role_code), '{}') FROM user_roles ur WHERE ur.user_id = u.id) AS roles
                FROM users u
                JOIN player_profiles p ON p.user_id = u.id
                LEFT JOIN account_security s ON s.user_id = u.id
                LEFT JOIN gem_wallets gw ON gw.user_id = u.id
                WHERE u.id = @id
                """, new { id }) ?? throw AppException.NotFound("Người chơi");

            var characters = await db.QueryAsync("""
                SELECT c.id, c.name::text AS name, c.age::int AS age, c.display_gender AS "displayGender", c.created_at AS "createdAt",
                  coalesce(la.balance, 0) AS "cashCents",
                  (SELECT count(*)::int FROM parcel_ownership po WHERE po.character_id = c.id AND po.released_at IS NULL) AS "parcelCount"
                FROM characters c
                LEFT JOIN wallets w ON w.character_id = c.id
                LEFT JOIN ledger_accounts la ON la.id = w.ledger_account_id
                WHERE c.user_id = @id AND c.deleted_at IS NULL ORDER BY c.created_at
                """, new { id });

            var logins = await db.QueryAsync("""
                SELECT action, ip::text AS ip, created_at AS "createdAt"
                FROM audit_logs WHERE actor_user_id = @id AND action LIKE 'auth.%'
                ORDER BY id DESC LIMIT 15
                """, new { id });

            var txs = await db.QueryAsync("""
                SELECT id, kind, description, created_at AS "createdAt"
                FROM ledger_transactions WHERE actor_user_id = @id ORDER BY created_at DESC LIMIT 20
                """, new { id });

            return Reply.Ok(new { user, characters, logins, transactions = txs });
        }).RequireScope(AdminScope.PlayersRead);

        admin.MapPatch("/players/{id:guid}/status", async (Guid id, PlayerStatusRequest r, NpgsqlDataSource source, HttpContext h) =>
        {
            if (r.Status is not ("active" or "suspended" or "banned")) throw AppException.Invalid("Trạng thái hợp lệ: active, suspended, banned.");
            if (id == h.User.UserId() && r.Status != "active") throw AppException.Conflict("self_action", "Bạn không thể tự khóa tài khoản của chính mình.");
            var reason = AdminAuth.NeedReason(r.Reason);
            await using var db = await source.OpenConnectionAsync();
            await using var tx = await db.BeginTransactionAsync();
            var before = await db.QuerySingleOrDefaultAsync("SELECT id, username::text AS username, status FROM users WHERE id = @id FOR UPDATE", new { id }) ?? throw AppException.NotFound("Người chơi");
            if ((string)before.status == "deleted") throw AppException.Conflict("deleted", "Tài khoản đã bị xóa.");
            await db.ExecuteAsync("UPDATE users SET status = @Status, updated_at = now() WHERE id = @id", new { id, r.Status });
            if (r.Status != "active")
                await db.ExecuteAsync("UPDATE user_sessions SET revoked_at = now(), revoke_reason = @why WHERE user_id = @id AND revoked_at IS NULL", new { id, why = $"admin_{r.Status}" });
            await AdminAuth.WriteAuditAsync(db, h, "players", "player.status", "user", id.ToString(), reason, before, new { id, status = r.Status }, r.Status == "banned" ? "critical" : "warning");
            await tx.CommitAsync();
            return Reply.Ok(new { id, status = r.Status });
        }).RequireScope(AdminScope.PlayersWrite);

        admin.MapPut("/players/{id:guid}/roles", async (Guid id, PlayerRolesRequest r, NpgsqlDataSource source, HttpContext h) =>
        {
            var reason = AdminAuth.NeedReason(r.Reason);
            var desired = (r.Roles ?? []).Select(x => x.Trim()).Where(x => x.Length > 0).Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
            if (id == h.User.UserId() && !desired.Contains("admin", StringComparer.OrdinalIgnoreCase) && !desired.Contains("super_admin", StringComparer.OrdinalIgnoreCase))
                throw AppException.Conflict("self_demote", "Bạn không thể tự gỡ quyền quản trị tối cao của chính mình.");
            await using var db = await source.OpenConnectionAsync();
            await using var tx = await db.BeginTransactionAsync();
            if (!await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM users WHERE id = @id)", new { id })) throw AppException.NotFound("Người chơi");
            var valid = (await db.QueryAsync<string>("SELECT code FROM roles")).ToHashSet(StringComparer.OrdinalIgnoreCase);
            if (desired.Any(d => !valid.Contains(d))) throw AppException.Invalid("Có mã vai trò không hợp lệ.");
            var before = (await db.QueryAsync<string>("SELECT role_code FROM user_roles WHERE user_id = @id ORDER BY role_code", new { id })).ToArray();
            await db.ExecuteAsync("DELETE FROM user_roles WHERE user_id = @id", new { id });
            foreach (var role in desired)
                await db.ExecuteAsync("INSERT INTO user_roles(user_id, role_code, granted_by) VALUES (@id, @role, @actor)", new { id, role, actor = h.User.UserId() });
            await AdminAuth.WriteAuditAsync(db, h, "roles", "player.roles", "user", id.ToString(), reason, new { roles = before }, new { roles = desired }, "critical");
            await tx.CommitAsync();
            return Reply.Ok(new { id, roles = desired });
        }).RequireScope(AdminScope.RolesManage);

        // --- MODULE 13: NHẬT KÝ HỆ THỐNG & PHÂN QUYỀN ---
        admin.MapGet("/audit", async (string? q, string? module, string? severity, string? sourceType, int? page, int? limit, NpgsqlDataSource source) =>
        {
            var curPage = Math.Max(1, page ?? 1);
            var curLimit = Math.Clamp(limit ?? 30, 5, 100);
            var offset = (curPage - 1) * curLimit;
            var filter = string.IsNullOrWhiteSpace(q) ? null : $"%{q.Trim()}%";
            var mod = string.IsNullOrWhiteSpace(module) ? null : module.Trim();
            var sev = string.IsNullOrWhiteSpace(severity) ? null : severity.Trim();
            await using var db = await source.OpenConnectionAsync();

            var total = await db.ExecuteScalarAsync<int>("""
                SELECT count(*)::int FROM audit_logs a
                LEFT JOIN users u ON u.id = a.actor_user_id
                WHERE (@filter IS NULL OR a.action ILIKE @filter OR coalesce(a.entity_id, '') ILIKE @filter OR coalesce(u.username::text, '') ILIKE @filter OR a.data::text ILIKE @filter)
                  AND (@mod IS NULL OR a.data ->> 'module' = @mod)
                  AND (@sev IS NULL OR a.data ->> 'severity' = @sev)
                  AND (@src IS NULL OR (@src = 'admin' AND a.data ? 'module') OR (@src = 'system' AND NOT (a.data ? 'module')))
                """, new { filter, mod, sev, src = string.IsNullOrWhiteSpace(sourceType) ? null : sourceType.Trim() });

            var items = await db.QueryAsync("""
                SELECT a.id, a.action, a.entity_type AS "entityType", a.entity_id AS "entityId",
                  a.ip::text AS ip, a.data::text AS data, a.created_at AS "createdAt",
                  u.username::text AS actor
                FROM audit_logs a
                LEFT JOIN users u ON u.id = a.actor_user_id
                WHERE (@filter IS NULL OR a.action ILIKE @filter OR coalesce(a.entity_id, '') ILIKE @filter OR coalesce(u.username::text, '') ILIKE @filter OR a.data::text ILIKE @filter)
                  AND (@mod IS NULL OR a.data ->> 'module' = @mod)
                  AND (@sev IS NULL OR a.data ->> 'severity' = @sev)
                  AND (@src IS NULL OR (@src = 'admin' AND a.data ? 'module') OR (@src = 'system' AND NOT (a.data ? 'module')))
                ORDER BY a.id DESC
                LIMIT @curLimit OFFSET @offset
                """, new { filter, mod, sev, src = string.IsNullOrWhiteSpace(sourceType) ? null : sourceType.Trim(), curLimit, offset });

            var adminActions = await db.QueryAsync("""
                SELECT aa.id, u.username::text AS admin, aa.action, aa.target_type AS "targetType", aa.target_id AS "targetId", aa.reason, aa.created_at AS "createdAt"
                FROM admin_actions aa JOIN users u ON u.id = aa.admin_user_id
                ORDER BY aa.id DESC LIMIT 20
                """);

            return Reply.Ok(new { items, adminActions, meta = new { page = curPage, limit = curLimit, total } });
        }).RequireScope(AdminScope.AuditRead);

        admin.MapGet("/roles", async (NpgsqlDataSource source) =>
        {
            await using var db = await source.OpenConnectionAsync();
            var rows = (await db.QueryAsync<(string Code, string Description, int Users)>("""
                SELECT r.code, r.description, (SELECT count(*)::int FROM user_roles ur WHERE ur.role_code = r.code) AS users
                FROM roles r ORDER BY r.code
                """)).Select(r => new
            {
                r.Code, r.Description, r.Users,
                scopes = AdminScope.ByRole.TryGetValue(r.Code, out var s) ? s : []
            });
            return Reply.Ok(new { roles = rows, allScopes = AdminScope.All });
        }).RequireScope(AdminScope.AuditRead);

        // --- MODULE 14: CÀI ĐẶT & TOÀN VẸN DỮ LIỆU ---
        admin.MapGet("/settings", async (NpgsqlDataSource source) =>
        {
            await using var db = await source.OpenConnectionAsync();
            var configs = await db.QueryAsync("SELECT key, value::text AS value, description, updated_at AS \"updatedAt\" FROM system_configs ORDER BY key");
            var migrations = await db.ExecuteScalarAsync<int>("SELECT count(*)::int FROM database_migrations");
            var unbalancedTx = await db.ExecuteScalarAsync<int>("""
                SELECT count(*)::int FROM (
                  SELECT transaction_id FROM ledger_entries GROUP BY transaction_id HAVING sum(amount) <> 0
                ) bad
                """);
            var negativeWallets = await db.ExecuteScalarAsync<int>("SELECT count(*)::int FROM ledger_accounts WHERE kind IN ('wallet','bank','treasury') AND balance < 0");
            var activeSessions = await db.ExecuteScalarAsync<int>("SELECT count(*)::int FROM user_sessions WHERE revoked_at IS NULL AND expires_at > now()");

            return Reply.Ok(new
            {
                configs,
                integrity = new { migrations, unbalancedTx, negativeWallets, activeSessions, healthy = unbalancedTx == 0 && negativeWallets == 0 }
            });
        }).RequireScope(AdminScope.SettingsRead);

        admin.MapPatch("/settings/{key}", async (string key, SystemConfigUpdateRequest r, NpgsqlDataSource source, HttpContext h) =>
        {
            var reason = AdminAuth.NeedReason(r.Reason);
            if (string.IsNullOrWhiteSpace(r.ValueJson)) throw AppException.Invalid("Giá trị JSON không được để trống.");
            try { using var _ = JsonDocument.Parse(r.ValueJson); } catch { throw AppException.Invalid("Giá trị phải là JSON hợp lệ (ví dụ: \"NOVA\", 500000, true)."); }
            await using var db = await source.OpenConnectionAsync();
            await using var tx = await db.BeginTransactionAsync();
            var before = await db.QuerySingleOrDefaultAsync("SELECT key, value::text AS value, description FROM system_configs WHERE key = @key FOR UPDATE", new { key }) ?? throw AppException.NotFound("Cấu hình");
            await db.ExecuteAsync("UPDATE system_configs SET value = @ValueJson::jsonb, description = coalesce(@desc, description), updated_at = now() WHERE key = @key", new { key, r.ValueJson, desc = r.Description?.Trim() });
            await AdminAuth.WriteAuditAsync(db, h, "settings", "config.update", "system_config", key, reason, before, new { key, value = r.ValueJson }, "critical");
            await tx.CommitAsync();
            return Reply.Ok(new { key, value = r.ValueJson });
        }).RequireScope(AdminScope.SettingsWrite);

        admin.MapGet("/export/{kind}", async (string kind, CityState city, WorldMap map, NpgsqlDataSource source) =>
        {
            await using var db = await source.OpenConnectionAsync();
            object payload = kind switch
            {
                "wards" => city.Reports().Select((r, i) => new { name = map.Wards[i].Name, district = map.Wards[i].District, r.Population, housing = (int)r.Stock.Housing, jobs = (int)r.Stock.Jobs, quality = Math.Round(r.Quality, 4), occupancy = Math.Round(r.Occupancy, 4), levels = city.Levels(i) }),
                "economy" => await db.QueryAsync("SELECT day, population, housing, jobs, quality::float8 AS quality, treasury, ended_at FROM city_days ORDER BY day DESC LIMIT 365"),
                "audit" => await db.QueryAsync("SELECT id, actor_user_id, action, entity_type, entity_id, data::text AS data, created_at FROM audit_logs ORDER BY id DESC LIMIT 500"),
                _ => throw AppException.Invalid("Loại xuất dữ liệu hợp lệ: wards, economy, audit.")
            };
            return Reply.Ok(new { exportedAt = DateTimeOffset.UtcNow, kind, rows = payload });
        }).RequireScope(AdminScope.AuditRead);
    }

    public static void MapCityAdmin(this RouteGroupBuilder api)
    {
        var admin = api.MapGroup("/admin");
        admin.MapAdminSystem();
        admin.MapAdminCity();
        admin.MapAdminPeopleEconomy(); admin.MapAdminFarm();
        admin.MapAdminInfraSafety();
    }
}
