using Dapper;
using Npgsql;
using Realm.Api.Characters;
using Realm.Api.Common;
using Realm.Api.Jobs;
using Realm.Api.Realtime;
using Realm.Domain;

namespace Realm.Api.Safety;

public sealed record EmergencyCall(string? Service);

/// <summary>The numbers 113, 114 and 115. Whether something really happens is decided by the simulation, never by the caller.</summary>
public sealed class EmergencyService(NpgsqlDataSource source, WorldServer world)
{
    private const string Law = "ORD-01";

    public async Task<object> ViewAsync(Guid userId, Guid id)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id);
        var (helped, wrong) = await db.QuerySingleAsync<(int, int)>("SELECT (count(*) FILTER (WHERE status = 'closed'))::int, (count(*) FILTER (WHERE status = 'false_alarm' AND created_at > now() - interval '1 day'))::int FROM emergency_calls WHERE caller_character_id = @id", new { id });
        var recent = await db.QueryAsync("""
            SELECT i.about, i.status, i.created_at AS "createdAt", EXISTS (SELECT 1 FROM emergency_calls c WHERE c.incident_id = i.id AND c.caller_character_id = @id) AS mine
            FROM public_incidents i WHERE i.about <> '' AND i.created_at > now() - interval '1 day' ORDER BY i.created_at DESC LIMIT 8
            """, new { id });
        return new { thanks = Trouble.Thanks, fine = Trouble.FalseCall, helped, wrong, recent };
    }

    public async Task<CallResult> CallAsync(Guid userId, Guid id, string? service, string? ip)
    {
        if (!Trouble.Services.Contains(service)) throw AppException.Invalid("Unknown service."); await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id);
        var (what, refusal) = await world.CallHelpAsync(id, service!) ?? throw AppException.Conflict("not_playing", "Bạn cần đang ở trong thành phố để gọi.");
        if (what is not null) return new("coming", $"{Trouble.Name(service!)} đang tới. Bạn đứng gần đó giúp chỉ chỗ nhé."); if (refusal is not null) return new("wait", refusal);
        return await FalseCallAsync(db, userId, id, service!, ip);
    }

    /// <summary>The first call for nothing is a warning, every further one within a day costs money.</summary>
    private static async Task<CallResult> FalseCallAsync(NpgsqlConnection db, Guid userId, Guid id, string service, string? ip)
    {
        await using var tx = await db.BeginTransactionAsync(); await db.ExecuteAsync("SELECT 1 FROM characters WHERE id = @id FOR NO KEY UPDATE", new { id });
        var before = await db.ExecuteScalarAsync<int>("SELECT count(*)::int FROM emergency_calls WHERE caller_character_id = @id AND status = 'false_alarm' AND created_at > now() - interval '1 day'", new { id });
        var call = await db.ExecuteScalarAsync<Guid>("INSERT INTO emergency_calls(caller_character_id, service, position, status) SELECT @id, @service, point(last_x, last_z), 'false_alarm' FROM characters WHERE id = @id RETURNING id", new { id, service });
        if (before == 0) { await tx.CommitAsync(); return new("warning", $"Quanh bạn không có việc gì cần {Trouble.Name(service).ToLowerInvariant()}. Lần này chỉ nhắc, gọi báo giả lần nữa trong ngày sẽ bị phạt {Trouble.FalseCall / 100} RC."); }
        await db.ExecuteAsync("SAVEPOINT fine");
        try
        {
            var ledger = await JobService.TransferAsync(db, userId, id, -Trouble.FalseCall, "fine", $"fine:{call}", "Phạt gọi báo giả"); var violation = await db.ExecuteScalarAsync<Guid>("INSERT INTO violations(law_code, suspect_character_id, status) VALUES (@Law, @id, 'convicted') RETURNING id", new { Law, id });
            await db.ExecuteAsync("INSERT INTO fines(violation_id, character_id, amount, status, ledger_transaction_id, due_at) VALUES (@violation, @id, @FalseCall, 'paid', @ledger, now())", new { violation, id, Trouble.FalseCall, ledger });
        }
        catch (AppException e) when (e.Code == "insufficient_funds") { await db.ExecuteAsync("ROLLBACK TO SAVEPOINT fine"); await JobService.ChangeStatAsync(db, id, "reputation", -2); await tx.CommitAsync(); return new("fined", "Lại báo giả! Bạn không đủ tiền nộp phạt nên bị trừ uy tín."); }
        await JobService.ChangeStatAsync(db, id, "reputation", -1); await Audit.WriteAsync(db, userId, "emergency.false_call", "emergency_call", call.ToString(), ip); await tx.CommitAsync(); return new("fined", $"Không có việc gì cả. Bạn bị phạt {Trouble.FalseCall / 100} RC vì gọi báo giả.");
    }
}

public static class EmergencyEndpoints
{
    public static void MapEmergency(this RouteGroupBuilder api)
    {
        var me = api.MapGroup("/characters/{id:guid}/emergency");
        me.MapGet("", async (Guid id, EmergencyService s, HttpContext h) => Reply.Ok(await s.ViewAsync(h.User.UserId(), id)));
        me.MapPost("", async (Guid id, EmergencyCall r, EmergencyService s, HttpContext h) => Reply.Ok(await s.CallAsync(h.User.UserId(), id, r.Service, h.Ip())));
    }
}
