using Dapper;
using Npgsql;
using Realm.Api.Common;
using Realm.Domain;

namespace Realm.Api.Jobs;

public sealed record JobType { public string Code { get; init; } = ""; public string Title { get; init; } = ""; public long HourlyWage { get; init; } public int Tasks { get; init; } public int TaskSeconds { get; init; } public int EnergyCost { get; init; } public string? SkillKey { get; init; } public int MinLevel { get; init; } = 1; public string About { get; init; } = ""; }
/// <summary>A shift in progress. Lives in server memory; only finished work is paid.</summary>
public sealed class Shift(Guid id, Guid employmentId, JobType job, int level, long wage, DateTimeOffset started)
{
    public Guid Id { get; } = id;
    public Guid EmploymentId { get; } = employmentId;
    public JobType Job { get; } = job;
    public int Level { get; } = level;
    public long Wage { get; } = wage;
    public DateTimeOffset Started { get; } = started;
    public int Done;
    /// <summary>Tasks that were right at the first attempt.</summary>
    public int Good;
    public int Station = -1;
    /// <summary>What has to be answered at the station now, and whether a wrong answer was given.</summary>
    public WorkTask? Open; public bool Slipped;
    /// <summary>The plot a parcel has to be brought to, when it should be there, and where the courier has been.</summary>
    public int Target = -1; public DateTimeOffset Due; public List<int> Visited { get; } = [];
}
public sealed record Payslip(long Gross, long Tax, double Energy, int Level, int Extra);

/// <summary>Everything about work, food and rest that changes money or character stats.</summary>
public sealed class JobService(NpgsqlDataSource source, TimeProvider time)
{
    public const double MealEnergy = 35, RestEnergy = 50;

    public async Task<JobType?> FindAsync(string code)
    {
        await using var db = await source.OpenConnectionAsync();
        return await db.QuerySingleOrDefaultAsync<JobType>("SELECT code, title, hourly_wage, tasks::int, task_seconds::int, energy_cost::int, skill_key, min_level::int, about FROM job_types WHERE code = @code", new { code });
    }

    /// <summary>True when the building belongs to another player, so its private rooms are closed to this one.</summary>
    public async Task<(bool Mine, bool Closed)> HomeAsync(Guid characterId, Guid parcelId)
    {
        await using var db = await source.OpenConnectionAsync();
        return await db.QuerySingleOrDefaultAsync<(bool, bool)>("""
            -- Characters of one account share a household.
            SELECT coalesce(o.user_id = me.user_id, false), o.owner_type <> 'government' AND o.user_id IS DISTINCT FROM me.user_id
            FROM (SELECT o.*, c.user_id FROM parcel_ownership o LEFT JOIN characters c ON c.id = o.character_id) o, characters me WHERE me.id = @characterId AND o.parcel_id = @parcelId AND o.released_at IS NULL
            """, new { characterId, parcelId });
    }

    public async Task<Shift> StartAsync(Guid characterId, string jobCode)
    {
        var job = await FindAsync(jobCode) ?? throw AppException.NotFound("Job");
        await using var db = await source.OpenConnectionAsync();
        await using var tx = await db.BeginTransactionAsync();
        // The row lock serialises starts for one character.
        await db.ExecuteAsync("SELECT 1 FROM characters WHERE id = @characterId FOR UPDATE", new { characterId });
        var worked = await db.ExecuteScalarAsync<int>("SELECT count(*) FROM salaries s JOIN employment e ON e.id = s.employment_id WHERE e.character_id = @characterId AND s.period_end >= date_trunc('day', now())", new { characterId });
        var limit = await db.ExecuteScalarAsync<int>("SELECT (value #>> '{}')::int FROM system_configs WHERE key = 'max_shifts_per_day'");
        if (worked >= limit) throw AppException.Conflict("shift_limit", $"Hôm nay bạn đã làm đủ {limit} ca. Hãy quay lại vào ngày mai.");
        var level = ShiftPay.Level(await db.ExecuteScalarAsync<decimal>("SELECT value FROM character_stats WHERE character_id = @characterId AND stat_key = 'career_xp'", new { characterId }));
        if (level < job.MinLevel) throw AppException.Conflict("level", $"{job.Title} cần bậc nghề {job.MinLevel}. Bạn đang ở bậc {level}.");
        var wage = ShiftPay.Wage(job.HourlyWage, level);
        var employment = await db.ExecuteScalarAsync<Guid>("""
            -- now() is when this transaction began, which can be before the contract it waited for; clock_timestamp() is not.
            UPDATE employment SET ended_at = clock_timestamp() WHERE character_id = @characterId AND ended_at IS NULL AND job_title <> @Title;
            INSERT INTO employment(character_id, job_title, level, hourly_wage) VALUES (@characterId, @Title, @level, @wage)
            ON CONFLICT (character_id) WHERE ended_at IS NULL DO UPDATE SET level = excluded.level, hourly_wage = excluded.hourly_wage RETURNING id
            """, new { characterId, job.Title, level, wage });
        await tx.CommitAsync();
        return new(Guid.NewGuid(), employment, job, level, wage, time.GetUtcNow());
    }

    /// <summary>Pays for the finished tasks. Safe to call twice: the shift's id is the ledger's idempotency key.</summary>
    public async Task<Payslip?> PayAsync(Guid userId, Guid characterId, Shift shift, double energy, int feeling = 0)
    {
        var done = Math.Min(shift.Done, shift.Job.Tasks); if (done == 0) return null;
        await using var db = await source.OpenConnectionAsync();
        await using var tx = await db.BeginTransactionAsync();
        var extra = ShiftPay.Care * Math.Min(shift.Good, done) / done + feeling;
        var (gross, tax) = ShiftPay.For(shift.Wage, done, shift.Job.Tasks, energy < ShiftPay.Tired, await db.ExecuteScalarAsync<int>("SELECT rate_bps FROM taxes WHERE code = 'income'"), extra);
        if (await TransferAsync(db, userId, characterId, gross - tax, "salary", $"shift:{shift.Id}", $"Lương {shift.Job.Title.ToLowerInvariant()}, {done}/{shift.Job.Tasks} việc") is not { } ledger) return null;
        await db.ExecuteAsync("INSERT INTO salaries(employment_id, period_start, period_end, gross, tax, ledger_transaction_id) VALUES (@EmploymentId, @start, greatest(@end, @start + interval '1 second'), @gross, @tax, @ledger)",
            new { shift.EmploymentId, start = shift.Started, end = time.GetUtcNow(), gross, tax, ledger });
        var part = (decimal)done / shift.Job.Tasks;
        await ChangeStatAsync(db, characterId, "career_xp", ShiftPay.XpPerShift * part);
        if (shift.Job.SkillKey is { } skill) await ChangeStatAsync(db, characterId, skill, 0.5m * part);
        var left = await ChangeStatAsync(db, characterId, "energy", -shift.Job.EnergyCost * part);
        var level = ShiftPay.Level(await db.ExecuteScalarAsync<decimal>("SELECT value FROM character_stats WHERE character_id = @characterId AND stat_key = 'career_xp'", new { characterId }));
        await tx.CommitAsync();
        return new(gross, tax, (double)left, level, extra);
    }

    public async Task<double> EatAsync(Guid userId, Guid characterId, Guid key)
    {
        await using var db = await source.OpenConnectionAsync();
        await using var tx = await db.BeginTransactionAsync();
        var price = await db.ExecuteScalarAsync<long>("SELECT (value #>> '{}')::bigint FROM system_configs WHERE key = 'meal_price_cents'");
        await TransferAsync(db, userId, characterId, -price, "purchase", $"meal:{key}", "Suất ăn");
        var energy = await ChangeStatAsync(db, characterId, "energy", (decimal)MealEnergy);
        await tx.CommitAsync();
        return (double)energy;
    }

    public async Task<double> RestAsync(Guid characterId)
    {
        await using var db = await source.OpenConnectionAsync();
        return (double)await ChangeStatAsync(db, characterId, "energy", (decimal)RestEnergy);
    }

    internal static Task<decimal> ChangeStatAsync(NpgsqlConnection db, Guid characterId, string key, decimal amount) => db.ExecuteScalarAsync<decimal>("""
        UPDATE character_stats s SET value = least(d.max_value, greatest(d.min_value, s.value + @amount)), updated_at = now() FROM stat_definitions d
        WHERE s.character_id = @characterId AND s.stat_key = @key AND d.key = s.stat_key RETURNING s.value
        """, new { characterId, key, amount });

    /// <summary>Moves money between the city and a wallet; positive amounts go to the wallet. Null when this key was used before.</summary>
    internal static async Task<Guid?> TransferAsync(NpgsqlConnection db, Guid userId, Guid characterId, long amount, string kind, string key, string description)
    {
        var id = await db.ExecuteScalarAsync<Guid?>("""
            INSERT INTO ledger_transactions(kind, idempotency_scope, idempotency_key, actor_user_id, description) VALUES (@kind, @scope, @key, @userId, @description)
            ON CONFLICT (idempotency_scope, idempotency_key) DO NOTHING RETURNING id
            """, new { kind, scope = $"user:{userId}", key, userId, description });
        if (id is null) return null;
        try
        {
            // A fixed account order prevents deadlocks between simultaneous payments.
            await db.ExecuteAsync("""
                INSERT INTO ledger_entries(transaction_id, account_id, amount, balance_after)
                SELECT @id, a.id, CASE WHEN a.code = 'CITY_TREASURY' THEN -@amount ELSE @amount END, 0 FROM ledger_accounts a
                WHERE a.code = 'CITY_TREASURY' OR a.id = (SELECT ledger_account_id FROM wallets WHERE character_id = @characterId) ORDER BY a.id
                """, new { id, amount, characterId });
        }
        catch (PostgresException e) when (e.ConstraintName == "ck_sufficient_funds") { throw AppException.Conflict("insufficient_funds", amount < 0 ? "Bạn không đủ tiền." : "Ngân sách thành phố đã hết, chưa trả lương được."); }
        return id;
    }
}
