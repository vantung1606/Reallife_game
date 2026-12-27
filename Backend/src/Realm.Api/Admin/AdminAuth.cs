using System.Security.Claims;
using System.Text.Json;
using Dapper;
using Npgsql;
using Realm.Api.Common;

namespace Realm.Api.Admin;

/// <summary>Permission scopes enforced on every /api/v1/admin/* endpoint at the backend.</summary>
public static class AdminScope
{
    public const string Overview = "overview.read";
    public const string CityRead = "city.read";
    public const string CityWrite = "city.write";
    public const string ZoningRead = "zoning.read";
    public const string ZoningWrite = "zoning.write";
    public const string BuildingsRead = "buildings.read";
    public const string ResidentsRead = "residents.read";
    public const string EconomyRead = "economy.read";
    public const string EconomyWrite = "economy.write";
    public const string TreasuryAdjust = "treasury.adjust";
    public const string TrafficRead = "traffic.read";
    public const string UtilitiesRead = "utilities.read";
    public const string UtilitiesWrite = "utilities.write";
    public const string SafetyRead = "safety.read";
    public const string SafetyWrite = "safety.write";
    public const string EventsRead = "events.read";
    public const string EventsWrite = "events.write";
    public const string SimulationRead = "simulation.read";
    public const string SimulationWrite = "simulation.write";
    public const string PlayersRead = "players.read";
    public const string PlayersWrite = "players.write";
    public const string AuditRead = "audit.read";
    public const string RolesManage = "roles.manage";
    public const string SettingsRead = "settings.read";
    public const string SettingsWrite = "settings.write";

    public static readonly string[] All =
    [
        Overview, CityRead, CityWrite, ZoningRead, ZoningWrite, BuildingsRead, ResidentsRead,
        EconomyRead, EconomyWrite, TreasuryAdjust, TrafficRead, UtilitiesRead, UtilitiesWrite,
        SafetyRead, SafetyWrite, EventsRead, EventsWrite, SimulationRead, SimulationWrite,
        PlayersRead, PlayersWrite, AuditRead, RolesManage, SettingsRead, SettingsWrite
    ];

    public static readonly Dictionary<string, string[]> ByRole = new(StringComparer.OrdinalIgnoreCase)
    {
        ["admin"] = All,
        ["super_admin"] = All,
        ["city_admin"] = [Overview, CityRead, CityWrite, ZoningRead, ZoningWrite, BuildingsRead, ResidentsRead, TrafficRead, UtilitiesRead, UtilitiesWrite, SafetyRead, SafetyWrite, EventsRead, EventsWrite, SimulationRead, SimulationWrite, AuditRead],
        ["finance_admin"] = [Overview, CityRead, EconomyRead, EconomyWrite, TreasuryAdjust, AuditRead],
        ["infrastructure_admin"] = [Overview, CityRead, ZoningRead, ZoningWrite, BuildingsRead, TrafficRead, UtilitiesRead, UtilitiesWrite, AuditRead],
        ["environment_admin"] = [Overview, CityRead, UtilitiesRead, UtilitiesWrite, SafetyRead, EventsRead, AuditRead],
        ["moderator"] = [Overview, CityRead, ResidentsRead, SafetyRead, SafetyWrite, PlayersRead, PlayersWrite, AuditRead],
        ["viewer"] = [Overview, CityRead, ZoningRead, BuildingsRead, ResidentsRead, EconomyRead, TrafficRead, UtilitiesRead, SafetyRead, EventsRead, SimulationRead, AuditRead]
    };

    public static readonly string[] AdminRoleCodes = [.. ByRole.Keys];
}

public static class AdminAuth
{
    public static string[] RolesOf(ClaimsPrincipal user) =>
        [.. user.FindAll("role").Select(c => c.Value).Distinct(StringComparer.OrdinalIgnoreCase)];

    public static string[] ScopesOf(IEnumerable<string> roles) =>
        [.. roles.SelectMany(r => AdminScope.ByRole.TryGetValue(r, out var s) ? s : []).Distinct(StringComparer.Ordinal)];

    public static bool HasAdminAccess(ClaimsPrincipal user) => ScopesOf(RolesOf(user)).Length > 0;

    public static bool HasScope(ClaimsPrincipal user, string scope) =>
        RolesOf(user).Any(r => AdminScope.ByRole.TryGetValue(r, out var list) && list.Contains(scope, StringComparer.Ordinal));

    public static async Task<string[]> LiveRolesAsync(NpgsqlDataSource source, Guid userId)
    {
        await using var db = await source.OpenConnectionAsync();
        return [.. await db.QueryAsync<string>("SELECT role_code FROM user_roles WHERE user_id = @userId ORDER BY role_code", new { userId })];
    }

    /// <summary>Re-verifies roles directly from PostgreSQL on every admin request so revocations take effect immediately.</summary>
    public static RouteHandlerBuilder RequireScope(this RouteHandlerBuilder builder, string scope) =>
        builder.AddEndpointFilter(async (ctx, next) =>
        {
            var http = ctx.HttpContext;
            var source = http.RequestServices.GetRequiredService<NpgsqlDataSource>();
            var roles = await LiveRolesAsync(source, http.User.UserId());
            var scopes = ScopesOf(roles);
            if (!scopes.Contains(scope, StringComparer.Ordinal))
                return Reply.Fail(403, "forbidden", "Bạn không có quyền thực hiện thao tác quản trị này.");
            http.Items["admin.roles"] = roles;
            http.Items["admin.scopes"] = scopes;
            return await next(ctx);
        });

    public static string NeedReason(string? reason)
    {
        var clean = (reason ?? "").Trim();
        if (clean.Length < 10 || clean.Length > 300)
            throw AppException.Invalid("Lý do thao tác phải dài từ 10 đến 300 ký tự.");
        return clean;
    }

    /// <summary>Writes both immutable compliance log (admin_actions) and detailed JSON diff (audit_logs).</summary>
    public static async Task WriteAuditAsync(
        NpgsqlConnection db, HttpContext http, string module, string action,
        string targetType, string targetId, string reason,
        object? before = null, object? after = null, string severity = "info", string outcome = "success")
    {
        var actor = http.User.UserId();
        var ip = http.Ip();
        await db.ExecuteAsync("""
            INSERT INTO admin_actions(admin_user_id, action, target_type, target_id, reason)
            VALUES (@actor, @action, @targetType, @targetId, @reason)
            """, new { actor, action, targetType, targetId, reason });
        var payload = JsonSerializer.Serialize(new { module, severity, outcome, reason, before, after });
        await db.ExecuteAsync("""
            INSERT INTO audit_logs(actor_user_id, action, entity_type, entity_id, ip, data)
            VALUES (@actor, @action, @targetType, @targetId, @ip::inet, @payload::jsonb)
            """, new { actor, action, targetType, targetId, ip, payload });
    }
}

public sealed record ReasonRequest(string? Reason);

