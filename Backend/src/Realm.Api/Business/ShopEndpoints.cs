using Realm.Api.City;
using Realm.Api.Common;
using Realm.Api.Realtime;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.Business;

/// <summary>Lets an hour of trade pass in every shop whenever the city clock strikes, as long as somebody plays.</summary>
public sealed class ShopOffice(ShopService service, Shops shops, WorldServer world, CityOffice office, IConfiguration settings, ILogger<ShopOffice> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stop)
    {
        await office.Ready; await service.LoadAsync(); foreach (var (lot, _) in shops.All) await world.RefitAsync(lot);
        // Tests may let the hours pass faster than the clock.
        var fast = settings.GetValue<double?>("Realm:ShopHourSeconds"); var last = Hour; double spent = 0; using var timer = new PeriodicTimer(TimeSpan.FromSeconds(1));
        while (await timer.WaitForNextTickAsync(stop))
            try { var due = fast is { } f ? ++spent >= f : Hour != last; if (!due) continue; (spent, last) = (0, Hour); if (world.Online > 0) await PassHourAsync(last); }
            catch (Exception e) when (e is not OperationCanceledException) { logger.LogError(e, "The shops could not finish their hour"); }
    }
    private static int Hour => (int)(CityClock.Minute(DateTimeOffset.UtcNow) / 60);
    public async Task PassHourAsync(int hour)
    {
        foreach (var n in await service.PassHourAsync(hour, world.LotOf, Random.Shared, e => logger.LogError(e, "A shop could not finish its hour")))
        {
            if (n.Closed) await AnnounceAsync(n.Lot); if (n.Text is not null) world.Tell(n.Owner, new { t = "notice", text = n.Text }); world.Tell(n.Owner, new { t = "business" });
        }
    }
    /// <summary>A shop has opened or closed: other furniture inside, another sign outside.</summary>
    public async Task AnnounceAsync(int lot) { await world.RefitAsync(lot); world.Tell(shops.Message()); }
}

public static class ShopEndpoints
{
    public static void MapShops(this RouteGroupBuilder api)
    {
        static string Key(HttpContext h) => h.Request.Headers["Idempotency-Key"].ToString();
        api.MapGet("/characters/{id:guid}/business", async (Guid id, ShopService s, CityOffice office, HttpContext h) => { await office.Ready; return Reply.Ok(await s.OfficeAsync(h.User.UserId(), id)); });
        api.MapPost("/characters/{id:guid}/business", async (Guid id, OpenShopRequest r, ShopService s, ShopOffice shops, CityOffice office, HttpContext h) => { await office.Ready; if (await s.OpenAsync(h.User.UserId(), id, r, Key(h), h.Ip()) is { } lot) await shops.AnnounceAsync(lot); return Reply.Ok(null); });
        api.MapPost("/business/{id:guid}/price", async (Guid id, ShopPriceRequest r, ShopService s, HttpContext h) => { await s.SetPriceAsync(h.User.UserId(), id, r); return Reply.Ok(null); });
        api.MapPost("/business/{id:guid}/order", async (Guid id, ShopOrderRequest r, ShopService s, HttpContext h) => { await s.OrderAsync(h.User.UserId(), id, r, Key(h)); return Reply.Ok(null); });
        api.MapPost("/business/{id:guid}/staff", async (Guid id, ShopStaffRequest r, ShopService s, HttpContext h) => { await s.SetStaffAsync(h.User.UserId(), id, r); return Reply.Ok(null); });
        api.MapPost("/business/{id:guid}/money", async (Guid id, ShopMoneyRequest r, ShopService s, HttpContext h) => { await s.MoveMoneyAsync(h.User.UserId(), id, r, Key(h)); return Reply.Ok(null); });
        api.MapPost("/business/{id:guid}/close", async (Guid id, ShopService s, ShopOffice shops, HttpContext h) => { await shops.AnnounceAsync(await s.CloseAsync(h.User.UserId(), id, h.Ip())); return Reply.Ok(null); });
    }
}
