using Dapper;
using Npgsql;
using Realm.Api.Characters;
using Realm.Api.Common;
using Realm.Api.Jobs;
using Realm.Api.Realtime;
using Realm.Api.Vehicles;
using Realm.Domain;

namespace Realm.Api.Safety;

public sealed record PayFineRequest(Guid? Fine);

/// <summary>Fines: what is open, paying it, and waiting it out for those who cannot. The money moves in the ledger; nobody's balance goes below zero.</summary>
public sealed class PoliceDesk(NpgsqlDataSource source, WorldServer world, Garage garage)
{
    private sealed record Row { public Guid Id { get; init; } public string Law { get; init; } = ""; public string Reason { get; init; } = ""; public long Amount { get; init; } public string Status { get; init; } = ""; public bool Custody { get; init; } public bool Served { get; init; } public DateTime IssuedAt { get; init; } public DateTime DueAt { get; init; } }
    public async Task<object> ViewAsync(Guid userId, Guid id)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id);
        var rows = (await db.QueryAsync<Row>("SELECT f.id, l.title AS law, f.reason, f.amount, f.status, f.custody, f.served, f.issued_at, f.due_at FROM fines f JOIN violations v ON v.id = f.violation_id JOIN laws l ON l.code = v.law_code WHERE f.character_id = @id ORDER BY f.status <> 'unpaid', f.issued_at DESC LIMIT 20", new { id })).ToArray();
        var cash = await db.ExecuteScalarAsync<long>("SELECT coalesce((SELECT a.balance FROM wallets w JOIN ledger_accounts a ON a.id = w.ledger_account_id WHERE w.character_id = @id), 0)::bigint", new { id }); var held = world.Playing(id)?.Held; var due = rows.Where(r => r.Status == "unpaid").Sum(r => r.Amount); var here = rows.Where(r => r is { Status: "unpaid", Custody: true }).Sum(r => r.Amount);
        return new { held = held is not null, serving = held?.Serving is { } s ? Math.Ceiling(Math.Max(0, s)) : (double?)null, whole = held?.Whole ?? 0, cash, due, custody = here, missing = Math.Max(0, (here > 0 ? here : due) - cash), serve = here > 0 ? Penalty.Seconds(here) : 0, fines = rows };
    }

    /// <summary>Pays one fine, or all of those a person is held for.</summary>
    public async Task PayAsync(Guid userId, Guid id, Guid? fine, string? ip)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id); await using var tx = await db.BeginTransactionAsync();
        var open = (await db.QueryAsync<(Guid Id, long Amount, string Reason)>("SELECT id, amount, reason FROM fines WHERE character_id = @id AND status = 'unpaid' AND (id = @fine OR @fine IS NULL AND custody) ORDER BY id FOR UPDATE", new { id, fine })).ToArray();
        if (open.Length == 0) { if (fine is not null && await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM fines WHERE id = @fine AND character_id = @id)", new { fine, id })) return; if (fine is not null) throw AppException.NotFound("Fine"); await LetGoAsync(db, id); return; }
        foreach (var f in open)
        {
            var ledger = await JobService.TransferAsync(db, userId, id, -f.Amount, "fine", $"fine:{f.Id}", f.Reason.Length > 0 ? $"Nộp phạt: {f.Reason}" : "Nộp phạt") ?? throw AppException.Conflict("already_paid", "Khoản này đã nộp rồi.");
            await db.ExecuteAsync("UPDATE fines SET status = 'paid', ledger_transaction_id = @ledger, custody = false, settled_at = now() WHERE id = @Id", new { ledger, f.Id });
        }
        await Audit.WriteAsync(db, userId, "police.pay", "character", id.ToString(), ip, new { fines = open.Select(f => f.Id), amount = open.Sum(f => f.Amount) }); await tx.CommitAsync(); await LetGoAsync(db, id);
    }
    private async Task LetGoAsync(NpgsqlConnection db, Guid id) { if (await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM fines WHERE character_id = @id AND custody AND status = 'unpaid')", new { id })) return; await garage.Ask(() => { if (world.Playing(id) is { } c) Police.Release(c, "Bạn đã nộp phạt xong và được về."); return true; }); }

    /// <summary>For those who cannot pay: time in the waiting room instead. It runs only while the player is there.</summary>
    public async Task ServeAsync(Guid userId, Guid id)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id); var due = await db.ExecuteScalarAsync<long>("SELECT coalesce(sum(amount), 0)::bigint FROM fines WHERE character_id = @id AND custody AND status = 'unpaid'", new { id }); if (due == 0) throw AppException.Conflict("nothing_due", "Bạn không bị tạm giữ.");
        var cash = await db.ExecuteScalarAsync<long>("SELECT coalesce((SELECT a.balance FROM wallets w JOIN ledger_accounts a ON a.id = w.ledger_account_id WHERE w.character_id = @id), 0)::bigint", new { id }); if (cash >= due) throw AppException.Conflict("can_pay", "Bạn đủ tiền nộp phạt nên không được chấp hành thay.");
        await garage.Ask(() => { if (world.Playing(id)?.Held is not { } h) throw AppException.Conflict("not_held", "Bạn cần đang ở đồn công an."); if (h.Serving is null) { h.Whole = Penalty.Seconds(due); h.Serving = h.Whole; } return true; });
    }
    /// <summary>The city does not sell cars or pets to somebody who owes it a fine.</summary>
    public static async Task EnsureCleanAsync(NpgsqlConnection db, Guid id) { if (await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM fines WHERE character_id = @id AND status = 'unpaid')", new { id })) throw AppException.Conflict("fines_open", "Bạn còn tiền phạt chưa nộp. Nộp phạt trước rồi hãy mua."); }
}

public static class PoliceEndpoints
{
    public static void MapPolice(this RouteGroupBuilder api)
    {
        var me = api.MapGroup("/characters/{id:guid}/police");
        me.MapGet("", async (Guid id, PoliceDesk s, HttpContext h) => Reply.Ok(await s.ViewAsync(h.User.UserId(), id)));
        me.MapPost("/pay", async (Guid id, PayFineRequest r, PoliceDesk s, HttpContext h) => { await s.PayAsync(h.User.UserId(), id, r.Fine, h.Ip()); return Reply.Ok(await s.ViewAsync(h.User.UserId(), id)); });
        me.MapPost("/serve", async (Guid id, PoliceDesk s, HttpContext h) => { await s.ServeAsync(h.User.UserId(), id); return Reply.Ok(await s.ViewAsync(h.User.UserId(), id)); });
    }
}
