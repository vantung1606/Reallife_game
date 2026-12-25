using Dapper;
using Npgsql;
using Realm.Api.Characters;
using Realm.Api.Common;
using Realm.Domain;

namespace Realm.Api.Jobs;

public static class JobEndpoints
{
    private sealed record State { public decimal Xp { get; init; } public int ShiftsToday { get; init; } public int MaxShifts { get; init; } public long MealPrice { get; init; } public int TaxBps { get; init; } }

    public static void MapJobs(this RouteGroupBuilder api) => api.MapGet("/characters/{id:guid}/work", async (Guid id, NpgsqlDataSource source, HttpContext http) =>
    {
        await using var db = await source.OpenConnectionAsync();
        await CharacterService.EnsureOwnedAsync(db, http.User.UserId(), id);
        var state = await db.QuerySingleAsync<State>("""
            SELECT (SELECT value FROM character_stats WHERE character_id = @id AND stat_key = 'career_xp') AS xp,
              (SELECT count(*)::int FROM salaries s JOIN employment e ON e.id = s.employment_id WHERE e.character_id = @id AND s.period_end >= date_trunc('day', now())) AS shifts_today,
              (SELECT (value #>> '{}')::int FROM system_configs WHERE key = 'max_shifts_per_day') AS max_shifts, (SELECT (value #>> '{}')::bigint FROM system_configs WHERE key = 'meal_price_cents') AS meal_price,
              (SELECT rate_bps FROM taxes WHERE code = 'income') AS tax_bps
            """, new { id });
        var level = ShiftPay.Level(state.Xp); var jobs = await db.QueryAsync<JobType>("SELECT code, title, hourly_wage, tasks::int, task_seconds::int, energy_cost::int, skill_key, min_level::int, about FROM job_types ORDER BY hourly_wage DESC");
        return Reply.Ok(new { care = ShiftPay.Care, level, state.Xp, nextLevelXp = level < ShiftPay.MaxLevel ? level * ShiftPay.XpPerLevel : (int?)null, state.ShiftsToday, state.MaxShifts, state.MealPrice, state.TaxBps, jobs = jobs.Select(j => new { j.Code, j.Title, wage = ShiftPay.Wage(j.HourlyWage, level), j.Tasks, j.TaskSeconds, j.EnergyCost, j.MinLevel, j.About }) });
    });
}
