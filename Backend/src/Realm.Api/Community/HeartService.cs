using Dapper;
using Npgsql;
using Realm.Api.Characters;
using Realm.Api.Common;
using Realm.Api.Realtime;
using Realm.Api.World;

namespace Realm.Api.Community;

/// <summary>Hearts that visitors leave in the homes they are in. The homes with the most of them stand on a board of the week.</summary>
public sealed class HeartService(NpgsqlDataSource source, WorldServer world, WorldMap map)
{
    public const int ADay = 10; private const string Week = "date_trunc('week', now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date";
    /// <summary>Who lives where the character stands now; null outside, in shops and offices, and in one's own home.</summary>
    private async Task<Guid?> HostAsync(NpgsqlConnection db, Guid me)
    {
        if (world.SpaceOf(me) is not (> 0 and var space)) return null; var parcel = map.Lots[Activities.LotOf(space)].ParcelId; var code = Activities.SuiteOf(space);
        var who = code == 0 ? await db.ExecuteScalarAsync<Guid?>("SELECT character_id FROM starter_grants WHERE parcel_id = @parcel", new { parcel }) : await db.ExecuteScalarAsync<Guid?>("SELECT coalesce((SELECT character_id FROM suite_leases WHERE parcel_id = @parcel AND code = @code AND ended_at IS NULL AND NOT is_hotel), (SELECT character_id FROM suite_ownership WHERE parcel_id = @parcel AND code = @code AND released_at IS NULL))", new { parcel, code });
        return who == me ? null : who;
    }
    public async Task<object?> LookAsync(Guid user, Guid me)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, user, me); if (await HostAsync(db, me) is not { } host) return null;
        var (name, all, given) = await db.QuerySingleAsync<(string, int, bool)>($"SELECT c.name::text, (SELECT count(*)::int FROM home_hearts WHERE owner_id = @host), EXISTS (SELECT 1 FROM home_hearts WHERE owner_id = @host AND by_id = @me AND week = {Week}) FROM characters c WHERE c.id = @host", new { host, me }); return new { name, hearts = all, given };
    }
    public async Task GiveAsync(Guid user, Guid me)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, user, me); var host = await HostAsync(db, me) ?? throw AppException.Conflict("no_host", "Hãy vào nhà của người khác rồi thả tim.");
        if (await db.ExecuteScalarAsync<int>("SELECT count(*)::int FROM home_hearts WHERE by_id = @me AND given_at > now() - interval '1 day'", new { me }) >= ADay) throw AppException.Conflict("too_many", $"Mỗi ngày thả tối đa {ADay} tim.");
        if (await db.ExecuteAsync($"INSERT INTO home_hearts(owner_id, by_id, week) VALUES (@host, @me, {Week}) ON CONFLICT DO NOTHING", new { host, me }) == 1) world.Tell(host, new { t = "notice", text = $"{await db.ExecuteScalarAsync<string>("SELECT name::text FROM characters WHERE id = @me", new { me })} thả tim cho nhà bạn." });
    }
}
