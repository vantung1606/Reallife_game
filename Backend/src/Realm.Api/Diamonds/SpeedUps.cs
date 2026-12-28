using Dapper;
using Npgsql;
using Realm.Api.Characters;
using Realm.Api.City;
using Realm.Api.Common;
using Realm.Api.Homes;
using Realm.Domain;

namespace Realm.Api.Diamonds;

/// <param name="ExpectedGems">The price that was shown. Time only makes it cheaper, so the player never pays more than this.</param>
/// <param name="EndsAt">The end of the work as it was shown. Two presses at once see the same end, and only the first one finds it unchanged.</param>
public sealed record SpeedRequest(int Percent, int ExpectedGems, DateTime EndsAt);

/// <summary>Diamonds that make builders finish sooner, at one's own house and on one's own land.</summary>
public sealed class SpeedUps(NpgsqlDataSource source, HomeWorks homes, Developments land)
{
    private sealed record Work { public Guid Id { get; init; } public long Price { get; init; } public DateTime StartedAt { get; init; } public DateTime EndsAt { get; init; } public DateTime Now { get; init; } public double Left => Math.Max(0, (EndsAt - Now).TotalSeconds); }

    /// <param name="parcelId">A plot of the player on which something is being built; null for the own house.</param>
    private static Task<Work?> FindAsync(NpgsqlConnection db, Guid userId, Guid id, Guid? parcelId, bool hold)
    {
        var sql = parcelId is null
            ? "SELECT w.id, w.price, w.started_at, w.ends_at, clock_timestamp() AS now FROM home_works w JOIN starter_grants g ON g.parcel_id = w.parcel_id WHERE g.user_id = @userId AND w.finished_at IS NULL"
            : "SELECT w.id, w.price, w.started_at, w.ends_at, clock_timestamp() AS now FROM developments w JOIN parcel_ownership o ON o.parcel_id = w.parcel_id AND o.released_at IS NULL WHERE w.parcel_id = @parcelId AND o.character_id = @id AND w.character_id = @id AND w.finished_at IS NULL";
        return db.QuerySingleOrDefaultAsync<Work>(sql + (hold ? " FOR UPDATE OF w" : ""), new { userId, id, parcelId });
    }
    private static object View(Work? w, int balance) => new { balance, work = w is null ? null : new { w.Price, w.StartedAt, w.EndsAt, w.Now, options = Gems.Shares.Select(p => new { percent = p, gems = Gems.SpeedUp(w.Left, w.Price, p), seconds = (int)Math.Round(w.Left * p / 100) }) } };

    public async Task<object> LookAsync(Guid userId, Guid id, Guid? parcelId)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id); return View(await FindAsync(db, userId, id, parcelId, false), await GemService.BalanceAsync(db, userId));
    }

    /// <summary>Takes the diamonds and moves the end of the work in one transaction: both happen once, or neither.</summary>
    public async Task<object> HurryAsync(Guid userId, Guid id, Guid? parcelId, SpeedRequest r, string key, string? ip)
    {
        if (!Gems.Shares.Contains(r.Percent)) throw AppException.Invalid("'percent' must be 25, 50, 75 or 100.");
        await using (var db = await source.OpenConnectionAsync())
        {
            await CharacterService.EnsureOwnedAsync(db, userId, id); await using var tx = await db.BeginTransactionAsync(); var w = await FindAsync(db, userId, id, parcelId, true);
            // The same request sent again, after a lost answer: it was paid already.
            if (await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM gem_entries WHERE user_id = @userId AND kind = 'speed' AND key = @key)", new { userId, key })) return View(w, await GemService.BalanceAsync(db, userId));
            if (w is null || w.Left <= 0) throw AppException.Conflict("finished", "Thợ vừa làm xong, không cần tăng tốc nữa."); if (Math.Abs((w.EndsAt - r.EndsAt.ToUniversalTime()).TotalMilliseconds) > 1) throw AppException.Conflict("work_changed", "Tiến độ vừa thay đổi. Hãy xem lại.");
            var gems = Gems.SpeedUp(w.Left, w.Price, r.Percent); if (gems > r.ExpectedGems) throw AppException.Conflict("price_changed", "Giá vừa thay đổi. Hãy xem lại.");
            var balance = await GemService.BalanceAsync(db, userId); if (balance < gems) throw AppException.Conflict("insufficient_gems", $"Bạn còn thiếu {gems - balance} kim cương.");
            var cut = w.Left * r.Percent / 100; var ends = r.Percent == 100 ? w.Now : w.EndsAt.AddSeconds(-cut); if (ends < w.StartedAt) ends = w.StartedAt;
            if (!await GemService.BookAsync(db, userId, id, -gems, "speed", key)) throw AppException.Conflict("used_key", "Yêu cầu này đã được dùng. Hãy thử lại.");
            await db.ExecuteAsync($"UPDATE {(parcelId is null ? "home_works" : "developments")} SET ends_at = @ends WHERE id = @Id", new { ends, w.Id });
            await db.ExecuteAsync($"INSERT INTO work_speedups(gem_entry_id, {(parcelId is null ? "home_work_id" : "development_id")}, percent, gems, seconds) SELECT id, @Id, @Percent, @gems, @seconds FROM gem_entries WHERE user_id = @userId AND kind = 'speed' AND key = @key", new { w.Id, r.Percent, gems, seconds = (int)Math.Round(cut), userId, key });
            await Audit.WriteAsync(db, userId, "work.speed", parcelId is null ? "home_work" : "development", w.Id.ToString(), ip, new { r.Percent, gems }); await tx.CommitAsync();
            if (parcelId is null) homes.Reschedule(w.Id, ends); else await land.RescheduleAsync(w.Id, ends);
        }
        return await LookAsync(userId, id, parcelId);
    }
}

public static class SpeedEndpoints
{
    public static void MapSpeedUps(this RouteGroupBuilder api)
    {
        var me = api.MapGroup("/characters/{id:guid}");
        me.MapGet("/home/speed", async (Guid id, SpeedUps s, HttpContext h) => Reply.Ok(await s.LookAsync(h.User.UserId(), id, null)));
        me.MapPost("/home/speed", async (Guid id, SpeedRequest r, SpeedUps s, HttpContext h) => Reply.Ok(await s.HurryAsync(h.User.UserId(), id, null, r, GemEndpoints.Key(h), h.Ip())));
        me.MapGet("/estate/{parcel:guid}/speed", async (Guid id, Guid parcel, SpeedUps s, HttpContext h) => Reply.Ok(await s.LookAsync(h.User.UserId(), id, parcel)));
        me.MapPost("/estate/{parcel:guid}/speed", async (Guid id, Guid parcel, SpeedRequest r, SpeedUps s, HttpContext h) => Reply.Ok(await s.HurryAsync(h.User.UserId(), id, parcel, r, GemEndpoints.Key(h), h.Ip())));
    }
}
