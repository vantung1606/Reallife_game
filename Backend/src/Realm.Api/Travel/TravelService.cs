using System.Collections.Concurrent;
using Dapper;
using Npgsql;
using Realm.Api.Characters;
using Realm.Api.Common;
using Realm.Api.Homes;
using Realm.Api.Jobs;
using Realm.Api.Realtime;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.Travel;

/// <summary>Where a taxi should go, and what the player was told it costs.</summary>
public sealed record RideRequest(double X, double Z, long ExpectedFare);

/// <summary>Going far without walking: home for nothing now and then, and by taxi to anywhere for a fare.</summary>
public sealed class TravelService(NpgsqlDataSource source, WorldMap map, WorldServer world, TimeProvider time)
{
    /// <summary>Seconds between two free ways home.</summary>
    public const int HomeRest = 60;
    /// <summary>The player keeps walking while the price is on the screen, so it may grow by this much.</summary>
    private const long Drift = 100;
    private readonly ConcurrentDictionary<Guid, DateTimeOffset> homeward = new();

    public async Task HomeAsync(Guid userId, Guid characterId)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, characterId);
        var lot = await HomeOfAsync(db, characterId) ?? throw AppException.NotFound("Home"); Ready(characterId);
        var now = time.GetUtcNow(); var before = homeward.GetValueOrDefault(characterId); var wait = HomeRest - (now - before).TotalSeconds;
        if (wait > 0) throw AppException.Conflict("too_soon", $"Bạn vừa về nhà. Đợi {Math.Ceiling(wait)} giây nữa.");
        // Two presses at once: only one of them takes the turn.
        if (before == default ? !homeward.TryAdd(characterId, now) : !homeward.TryUpdate(characterId, now, before)) return;
        var (x, z) = HomeService.Gate(lot); await world.BringAsync(characterId, x, z, lot.Building!.Facing > 0 ? Math.PI : 0);
    }

    public async Task<long> RideAsync(Guid userId, Guid characterId, RideRequest r, string key, string? ip)
    {
        if (key.Length is < 8 or > 90) throw AppException.Invalid("Header 'Idempotency-Key' must have 8-90 characters.");
        if (!double.IsFinite(r.X) || !double.IsFinite(r.Z)) throw AppException.Invalid("Điểm đến không hợp lệ.");
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, characterId);
        // The same request sent again was already paid, and the ride has been made.
        if (await db.ExecuteScalarAsync<long?>("SELECT -e.amount FROM ledger_transactions t JOIN ledger_entries e ON e.transaction_id = t.id AND e.amount < 0 WHERE t.idempotency_scope = @scope AND t.idempotency_key = @key", new { scope = $"user:{userId}", key = $"taxi:{key}" }) is { } paid) return paid;
        var (fromX, fromZ) = Ready(characterId); var (x, z) = map.Resolve(r.X, r.Z); var away = Taxi.Distance(fromX, fromZ, x, z);
        if (away < Taxi.Shortest) throw AppException.Conflict("too_near", "Chỗ đó ngay gần đây, bạn đi bộ là tới.");
        var fare = Taxi.Fare(away, map.TaxiStands.Any(s => Taxi.Distance(s.X, s.Z, fromX, fromZ) <= Taxi.AtStand));
        if (fare > r.ExpectedFare + Drift) throw AppException.Conflict("price_changed", $"Giá cước giờ là {fare / 100m:0.##} RC. Hãy xem lại.");
        await using var tx = await db.BeginTransactionAsync();
        if (await JobService.TransferAsync(db, userId, characterId, -fare, "purchase", $"taxi:{key}", $"Taxi {away / 1000:0.0} km") is null) return fare;
        await Audit.WriteAsync(db, userId, "travel.taxi", "character", characterId.ToString(), ip, new { x, z, fare }); await tx.CommitAsync();
        await world.BringAsync(characterId, x, z, null); return fare;
    }

    /// <summary>Where the player is, if a journey may begin there.</summary>
    private (double X, double Z) Ready(Guid characterId)
    {
        if (world.WhereIs(characterId) is not { } at) throw AppException.Conflict("not_playing", "Bạn cần đang ở trong thành phố.");
        if (world.Kept(characterId) is { } kept) throw AppException.Conflict("held", kept);
        return world.Working(characterId) ? throw AppException.Conflict("on_shift", "Bạn đang trong ca làm. Làm xong hoặc nghỉ ca rồi hãy đi.") : at;
    }
    private async Task<Lot?> HomeOfAsync(NpgsqlConnection db, Guid characterId) => await db.ExecuteScalarAsync<Guid?>("SELECT g.parcel_id FROM starter_grants g JOIN homes h ON h.parcel_id = g.parcel_id JOIN characters c ON c.user_id = g.user_id WHERE c.id = @characterId", new { characterId }) is { } parcel ? map.Lots[map.IndexOf(parcel)] : null;
}

public static class TravelEndpoints
{
    public static void MapTravel(this RouteGroupBuilder api)
    {
        api.MapGet("/travel", (WorldMap map) => Reply.Ok(new { stands = map.TaxiStands, start = Taxi.Start, perHundred = Taxi.PerHundred, pickUp = Taxi.PickUp, atStand = Taxi.AtStand, shortest = Taxi.Shortest, homeRest = TravelService.HomeRest }));
        var travel = api.MapGroup("/characters/{id:guid}/travel");
        travel.MapPost("/home", async (Guid id, TravelService s, HttpContext h) => { await s.HomeAsync(h.User.UserId(), id); return Reply.Ok(null); });
        travel.MapPost("/taxi", async (Guid id, RideRequest r, TravelService s, HttpContext h) => Reply.Ok(new { fare = await s.RideAsync(h.User.UserId(), id, r, h.Request.Headers["Idempotency-Key"].ToString(), h.Ip()) }));
    }
}
