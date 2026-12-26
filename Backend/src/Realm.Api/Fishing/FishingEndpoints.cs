using Realm.Api.Common;
using Realm.Api.Realtime;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.Fishing;

public static class FishingEndpoints
{
    /// <summary>Tackle is bought and fish are sold where the stalls are.</summary>
    private static void AtStall(WorldServer world, WorldMap map, Guid id)
    {
        if (world.WhereIs(id) is not { } at || !map.Piers.Any(p => Math.Sqrt(Math.Pow(p.X - at.X, 2) + Math.Pow(p.Z - at.Z, 2)) <= Domain.Fishing.AtStall)) throw AppException.Conflict("not_here", "Hãy tới quầy ở một bến câu.");
    }
    public static void MapFishing(this RouteGroupBuilder api)
    {
        var me = api.MapGroup("/characters/{id:guid}/fishing"); string Key(HttpContext h) => h.Request.Headers["Idempotency-Key"].ToString();
        me.MapGet("", async (Guid id, FishingService fishing, HttpContext h) => Reply.Ok(await fishing.GetAsync(h.User.UserId(), id)));
        me.MapGet("/ranks", async (Guid id, string? by, FishingService fishing, HttpContext h) => Reply.Ok(await fishing.RanksAsync(h.User.UserId(), id, by)));
        me.MapPost("/gear", async (Guid id, GearRequest r, FishingService fishing, WorldServer world, WorldMap map, HttpContext h) => { AtStall(world, map, id); await fishing.BuyAsync(h.User.UserId(), id, r.Code, Key(h), h.Ip()); return Reply.Ok(null); });
        me.MapPost("/sales", async (Guid id, FishRequest r, FishingService fishing, WorldServer world, WorldMap map, HttpContext h) => { AtStall(world, map, id); return Reply.Ok(new { paid = await fishing.SellAsync(h.User.UserId(), id, r.Ids, Key(h), h.Ip()) }); });
        me.MapPost("/releases", async (Guid id, FishRequest r, FishingService fishing, HttpContext h) => { await fishing.ReleaseAsync(h.User.UserId(), id, r.Ids); return Reply.Ok(null); });
        me.MapPost("/boasts", async (Guid id, GearRequest r, FishingService fishing, WorldServer world, HttpContext h) => { var text = await fishing.BoastAsync(h.User.UserId(), id, r.Code); if (!await world.SayAsync(id, text)) throw AppException.Conflict("offline", "Hãy vào thành phố trước đã."); return Reply.Ok(new { text }); });
    }
}
