using System.IO.Compression;
using System.Text.Json;
using Realm.Api.Common;
using Realm.Api.Realtime;
using Realm.Domain.Racing;

namespace Realm.Api.Racing;

public static class RacingEndpoints
{
    public static void MapRacing(this RouteGroupBuilder api)
    {
        // Tracks and cars never change while the server runs. They are fetched only by those who come near Racing World, and never kept from an earlier
        // version of the game: a browser with other numbers than the server would drive another car.
        var packed = new Lazy<byte[]>(() => { using var bytes = new MemoryStream(); using (var gzip = new GZipStream(bytes, CompressionLevel.SmallestSize, true)) JsonSerializer.Serialize(gzip, new Envelope(true, new { tracks = RaceTrack.All.Select(t => t.View()), cars = RaceCar.All.Select(c => c.View()) }, null), JsonSerializerOptions.Web); return bytes.ToArray(); });
        api.MapGet("/racing/tracks", (HttpContext http) =>
        {
            http.Response.Headers.CacheControl = "no-cache"; http.Response.Headers.Vary = "Accept-Encoding"; if (!http.Request.Headers.AcceptEncoding.ToString().Contains("gzip")) return Results.Stream(new GZipStream(new MemoryStream(packed.Value), CompressionMode.Decompress), "application/json");
            http.Response.Headers.ContentEncoding = "gzip"; return Results.Bytes(packed.Value, "application/json");
        }).AllowAnonymous();
        var me = api.MapGroup("/characters/{id:guid}/racing"); static string Key(HttpContext h) => h.Request.Headers["Idempotency-Key"].ToString();
        // Whoever buys, rents or repairs has to be at the counter: nobody does it from the other end of the city, and nobody while driving.
        static void Here(WorldServer world, Guid id) { if (world.WhereIs(id) is not { } at || !RacingGround.Holds(at.X, at.Z, 3)) throw AppException.Conflict("not_here", "Hãy tới Racing World trước đã."); if (world.Playing(id)?.Race is not null) throw AppException.Conflict("driving", "Bạn đang ở trên đường đua."); }
        me.MapGet("", async (Guid id, RacingService racing, HttpContext h) => Reply.Ok(await racing.GetAsync(h.User.UserId(), id)));
        async Task<IResult> Do(Guid id, RacingService racing, WorldServer world, HttpContext h, Func<Guid, string, string?, Task> work) { Here(world, id); await work(h.User.UserId(), Key(h), h.Ip()); world.Tell(id, new { t = "money" }); return Reply.Ok(await racing.GetAsync(h.User.UserId(), id)); }
        me.MapPost("/cars/{model}/buy", (Guid id, string model, RacingService racing, WorldServer world, HttpContext h) => Do(id, racing, world, h, (user, key, ip) => racing.BuyAsync(user, id, model, key, ip)));
        me.MapPost("/cars/{model}/rent", (Guid id, string model, RacingService racing, WorldServer world, HttpContext h) => Do(id, racing, world, h, (user, key, ip) => racing.RentAsync(user, id, model, key, ip)));
        me.MapPost("/cars/{model}/parts/{part}", (Guid id, string model, string part, RacingService racing, WorldServer world, HttpContext h) => Do(id, racing, world, h, (user, key, ip) => racing.UpgradeAsync(user, id, model, part, key, ip)));
        me.MapPost("/cars/{model}/style", (Guid id, string model, StyleRequest r, RacingService racing, WorldServer world, HttpContext h) => Do(id, racing, world, h, (user, key, ip) => racing.StyleAsync(user, id, model, r, key, ip)));
        me.MapPost("/cars/{model}/repair", (Guid id, string model, RacingService racing, WorldServer world, HttpContext h) => Do(id, racing, world, h, (user, key, ip) => racing.RepairAsync(user, id, model, key, ip)));
    }
}
