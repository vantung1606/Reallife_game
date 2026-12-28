using Realm.Api.Characters;
using Realm.Api.Common;
using Realm.Api.Realtime;
using Realm.Domain.Farming;

namespace Realm.Api.Farming;

public static class FarmEndpoints
{
    public static void MapFarms(this RouteGroupBuilder api)
    {
        var me = api.MapGroup("/characters/{id:guid}/farm"); static string Key(HttpContext h) => h.Request.Headers["Idempotency-Key"].ToString();
        // Every answer begins with the question whose character it is; land, seeds and buildings are bought on the spot.
        static async Task<FarmRow> Mine(Guid id, Farms farms, FarmService service, HttpContext h) { await service.EnsureOwnedAsync(h.User.UserId(), id); return await farms.OfAsync(id); }
        static void Here(WorldServer world, Guid id) { if (world.WhereIs(id) is not { } at || !FarmGround.Holds(at.X, at.Z, 3)) throw AppException.Conflict("not_here", $"Hãy tới {FarmGround.Name} trước đã."); }
        static async Task<IResult> Page(Guid id, Farms farms, FarmService service, HttpContext h) => Reply.Ok(await service.GetAsync(h.User.UserId(), await farms.OfAsync(id), farms.Planted));
        me.MapGet("", async (Guid id, Farms farms, FarmService service, HttpContext h) => { await Mine(id, farms, service, h); return await Page(id, farms, service, h); });
        me.MapGet("/history", async (Guid id, string? kind, int? page, Farms farms, FarmService service, HttpContext h) => Reply.Ok(await service.HistoryAsync((await Mine(id, farms, service, h)).Id, kind, page ?? 1)));
        me.MapPut("/name", async (Guid id, FarmName r, Farms farms, FarmService service, HttpContext h) => { await Mine(id, farms, service, h); return Reply.Ok(new { name = await farms.RenameAsync(id, r.Name) }); });
        me.MapPost("/plots/{plot:int}/buy", async (Guid id, int plot, Farms farms, FarmService service, WorldServer world, HttpContext h) => { await Mine(id, farms, service, h); Here(world, id); await farms.BuyLandAsync(id, plot, Key(h), h.Ip()); world.Tell(id, new { t = "money" }); return await Page(id, farms, service, h); });
        me.MapPost("/plots/{plot:int}/sell", async (Guid id, int plot, FarmConfirm r, Farms farms, FarmService service, WorldServer world, HttpContext h) => { await Mine(id, farms, service, h); Here(world, id); await farms.SellLandAsync(id, plot, r.Confirm, Key(h), h.Ip()); world.Tell(id, new { t = "money" }); return await Page(id, farms, service, h); });
        me.MapPost("/purchases", async (Guid id, FarmBuy r, Farms farms, FarmService service, WorldServer world, HttpContext h) => { var f = await Mine(id, farms, service, h); Here(world, id); await service.BuyAsync(f.Id, r, Key(h), h.Ip()); world.Tell(id, new { t = "money" }); return await Page(id, farms, service, h); });
        me.MapPost("/sales", async (Guid id, FarmSale r, Farms farms, FarmService service, WorldServer world, HttpContext h) =>
        {
            await Mine(id, farms, service, h); if (world.WhereIs(id) is not { } at || !farms.MaySell(id, at.X, at.Z)) throw AppException.Conflict("not_here", "Hãy tới Chợ nông sản để bán, hoặc xây khu bán nông sản ở nông trại của bạn."); var (paid, _) = await farms.SellAsync(id, r, Key(h), h.Ip()); world.Tell(id, new { t = "money" }); return Reply.Ok(new { paid });
        });
        me.MapPost("/works", async (Guid id, FarmBuild r, Farms farms, FarmService service, WorldServer world, HttpContext h) => { await Mine(id, farms, service, h); Here(world, id); await farms.BuildAsync(id, r, Key(h), h.Ip()); world.Tell(id, new { t = "money" }); return await Page(id, farms, service, h); });
        me.MapPost("/works/{work:guid}/upgrade", async (Guid id, Guid work, Farms farms, FarmService service, WorldServer world, HttpContext h) => { await Mine(id, farms, service, h); Here(world, id); await farms.UpgradeAsync(id, work, Key(h), h.Ip()); world.Tell(id, new { t = "money" }); return await Page(id, farms, service, h); });
        me.MapPost("/works/{work:guid}/scrap", async (Guid id, Guid work, Farms farms, FarmService service, WorldServer world, HttpContext h) => { await Mine(id, farms, service, h); Here(world, id); await farms.ScrapAsync(id, work, Key(h), h.Ip()); world.Tell(id, new { t = "money" }); return await Page(id, farms, service, h); });
        me.MapPost("/quests/{code}/claim", async (Guid id, string code, Farms farms, FarmService service, WorldServer world, HttpContext h) => { await Mine(id, farms, service, h); await farms.ClaimAsync(id, code); world.Tell(id, new { t = "money" }); return await Page(id, farms, service, h); });
    }
}
