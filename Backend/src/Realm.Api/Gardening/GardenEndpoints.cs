using Realm.Api.Common;
using Realm.Api.Realtime;

namespace Realm.Api.Gardening;

public static class GardenEndpoints
{
    public static void MapGardens(this RouteGroupBuilder api)
    {
        var me = api.MapGroup("/characters/{id:guid}/garden");
        me.MapGet("", async (Guid id, GardenService garden, HttpContext h) => Reply.Ok(await garden.GetAsync(h.User.UserId(), id)));
        me.MapPost("/sales", async (Guid id, ProduceRequest r, GardenService garden, Gardens gardens, WorldServer world, HttpContext h) =>
        {
            // The van stops at the own plot only.
            if (world.WhereIs(id) is not { } at || !gardens.Home(h.User.UserId(), id, at.X, at.Z)) throw AppException.Conflict("not_here", "Hãy về vườn nhà bạn để bán cho xe thu mua.");
            return Reply.Ok(new { paid = await garden.SellAsync(h.User.UserId(), id, r.Code, r.Quantity, h.Request.Headers["Idempotency-Key"].ToString(), h.Ip()) });
        });
    }
}
