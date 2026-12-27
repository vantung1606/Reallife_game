using Dapper;
using Npgsql;
using Realm.Api.Characters;
using Realm.Api.Common;

namespace Realm.Api.World;

/// <summary>Places a player marked with a star, to be led there again without searching.</summary>
public static class FavouritePlaces
{
    public const int Most = 20;

    public static void MapFavourites(this RouteGroupBuilder api)
    {
        var places = api.MapGroup("/characters/{id:guid}/favourites");
        places.MapGet("/", async (Guid id, NpgsqlDataSource source, HttpContext h) =>
        {
            await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, h.User.UserId(), id);
            return Reply.Ok(await db.QueryAsync<Guid>("SELECT parcel_id FROM favourite_places f JOIN land_parcels p ON p.id = f.parcel_id JOIN locations l ON l.id = p.location_id JOIN streets s ON s.id = l.street_id AND s.is_open WHERE character_id = @id ORDER BY saved_at, parcel_id", new { id }));
        });
        places.MapPut("/{parcel:guid}", async (Guid id, Guid parcel, NpgsqlDataSource source, HttpContext h) => { await SaveAsync(source, h.User.UserId(), id, parcel); return Reply.Ok(null); });
        places.MapDelete("/{parcel:guid}", async (Guid id, Guid parcel, NpgsqlDataSource source, HttpContext h) =>
        {
            await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, h.User.UserId(), id);
            await db.ExecuteAsync("DELETE FROM favourite_places WHERE character_id = @id AND parcel_id = @parcel", new { id, parcel }); return Reply.Ok(null);
        });
    }

    private static async Task SaveAsync(NpgsqlDataSource source, Guid user, Guid id, Guid parcel)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, user, id); await using var work = await db.BeginTransactionAsync();
        // Two requests at once wait for each other here, so together they cannot pass the limit.
        await db.ExecuteAsync("SELECT pg_advisory_xact_lock(hashtextextended('favourites' || @id::text, 0))", new { id }, work);
        var (known, saved, count) = await db.QuerySingleAsync<(bool, bool, int)>("SELECT EXISTS (SELECT 1 FROM land_parcels WHERE id = @parcel), EXISTS (SELECT 1 FROM favourite_places WHERE character_id = @id AND parcel_id = @parcel), (SELECT count(*)::int FROM favourite_places WHERE character_id = @id)", new { id, parcel }, work);
        if (!known) throw AppException.NotFound("Parcel"); if (saved) return;
        if (count >= Most) throw AppException.Conflict("favourites_full", $"Bạn chỉ giữ được {Most} địa điểm yêu thích. Hãy bỏ bớt một nơi trước.");
        await db.ExecuteAsync("INSERT INTO favourite_places(character_id, parcel_id) VALUES (@id, @parcel)", new { id, parcel }, work); await work.CommitAsync();
    }
}
