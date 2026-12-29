using Dapper;
using Npgsql;
using Realm.Api.Characters;
using Realm.Api.Common;
using Realm.Domain;

namespace Realm.Api.Community;

/// <summary>The present of the day while a feast lasts.</summary>
public sealed class HolidayService(NpgsqlDataSource source)
{
    public async Task<object?> LookAsync(Guid user, Guid me)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, user, me); var now = DateTimeOffset.UtcNow; if (Holiday.At(now) is not { } h) return null;
        var taken = await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM holiday_gifts WHERE character_id = @me AND day = @day::date)", new { me, day = Day(now) }); return new { code = h.Code, name = h.Name, wish = h.Wish, last = h.To.AddDays(-1).ToString("yyyy-MM-dd"), gift = h.Gift, taken };
    }
    private static string Day(DateTimeOffset now) => Holiday.Today(now).ToString("yyyy-MM-dd");
    public async Task TakeAsync(Guid user, Guid me)
    {
        var now = DateTimeOffset.UtcNow; var h = Holiday.At(now) ?? throw AppException.Conflict("no_holiday", "Hôm nay không phải ngày lễ."); await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, user, me); await using var tx = await db.BeginTransactionAsync(); var day = Day(now);
        if (await db.ExecuteAsync("INSERT INTO holiday_gifts(character_id, day, code, amount) VALUES (@me, @day::date, @Code, @Gift) ON CONFLICT DO NOTHING", new { me, day, h.Code, h.Gift }) == 0) throw AppException.Conflict("taken", "Hôm nay bạn đã nhận quà rồi.");
        await Purse.MoveAsync(db, user, "holiday", $"{me}:{day}", "reward", $"Quà {h.Name}", (await Purse.BankAsync(db), -h.Gift), (await Purse.WalletAsync(db, me), h.Gift)); await tx.CommitAsync();
    }
}
