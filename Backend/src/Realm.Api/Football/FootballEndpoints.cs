using Realm.Api.Common;
using Realm.Api.Realtime;
using Realm.Domain.Football;

namespace Realm.Api.Football;

public static class FootballEndpoints
{
    public static void MapFootball(this RouteGroupBuilder api)
    {
        var me = api.MapGroup("/characters/{id:guid}/football"); static string Key(HttpContext h) => h.Request.Headers["Idempotency-Key"].ToString();
        me.MapGet("", async (Guid id, FootballService football, HttpContext h) => Reply.Ok(await football.GetAsync(h.User.UserId(), id)));
        me.MapGet("/pitches", async (Guid id, FootballService football, HttpContext h) => Reply.Ok(await football.PitchesAsync(h.User.UserId(), id)));
        me.MapPost("/goods/{code}", async (Guid id, string code, GoodRequest r, FootballService football, WorldServer world, HttpContext h) =>
        {
            // The counter is at the ground: nobody buys from the other end of the city.
            if (world.WhereIs(id) is not { } at || !SportsGround.Holds(at.X, at.Z, 3)) throw AppException.Conflict("not_here", "Hãy tới cửa hàng cạnh sân bóng để mua hoặc thuê đồ.");
            await football.BuyAsync(h.User.UserId(), id, code, r.Rent, Key(h), h.Ip()); return Reply.Ok(await football.GetAsync(h.User.UserId(), id));
        });
        me.MapPut("/kit", async (Guid id, KitRequest r, FootballService football, HttpContext h) => Reply.Ok(await football.SaveKitAsync(h.User.UserId(), id, r)));
        me.MapPost("/bookings", async (Guid id, BookingRequest r, FootballService football, HttpContext h) => { var booking = await football.BookAsync(h.User.UserId(), id, r, Key(h), h.Ip()); return Reply.Ok(new { booking, pitches = await football.PitchesAsync(h.User.UserId(), id) }); });
        me.MapDelete("/bookings/{booking:guid}", async (Guid id, Guid booking, FootballService football, HttpContext h) => { var back = await football.CancelAsync(h.User.UserId(), id, booking, h.Ip()); return Reply.Ok(new { back, pitches = await football.PitchesAsync(h.User.UserId(), id) }); });
        me.MapGet("/matches", async (Guid id, FootballService football, HttpContext h) => Reply.Ok(await football.HistoryAsync(h.User.UserId(), id)));
        me.MapGet("/matches/{match:guid}", async (Guid id, Guid match, FootballService football, HttpContext h) => Reply.Ok(await football.MatchAsync(h.User.UserId(), id, match)));
    }
}
