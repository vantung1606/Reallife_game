using System.Security.Cryptography;
using System.Text;
using Dapper;
using Npgsql;
using Realm.Api.Characters;
using Realm.Api.Common;
using StackExchange.Redis;

namespace Realm.Api.Realtime;

/// <summary>One-time tickets let Nakama trust this API's identity decision without sharing passwords or JWT keys.</summary>
public static class RealtimeEndpoints
{
    public sealed record TicketRequest(Guid CharacterId);
    public sealed record RedeemRequest(string? Ticket);
    private static readonly TimeSpan TicketLifetime = TimeSpan.FromSeconds(30);
    private static RedisKey Key(string ticket) => "ticket:" + Convert.ToHexStringLower(Secrets.Hash(ticket));

    public static void MapRealtime(this WebApplication app, RouteGroupBuilder api)
    {
        api.MapPost("/realtime/tickets", async (TicketRequest r, NpgsqlDataSource source, IConnectionMultiplexer redis, HttpContext h) =>
        {
            await using var db = await source.OpenConnectionAsync();
            await CharacterService.EnsureOwnedAsync(db, h.User.UserId(), r.CharacterId);
            var ticket = Secrets.NewToken();
            await redis.GetDatabase().StringSetAsync(Key(ticket), r.CharacterId.ToString(), TicketLifetime);
            return Reply.Created(new { ticket, expiresInSeconds = (int)TicketLifetime.TotalSeconds });
        });
        app.MapPost("/internal/realtime/redeem", async (RedeemRequest r, Settings settings, NpgsqlDataSource source, IConnectionMultiplexer redis, HttpContext h) =>
        {
            var supplied = Encoding.UTF8.GetBytes(h.Request.Headers["X-Internal-Key"].ToString());
            if (!CryptographicOperations.FixedTimeEquals(supplied, Encoding.UTF8.GetBytes(settings.InternalKey))) throw AppException.NotFound("Resource");
            var value = await redis.GetDatabase().StringGetDeleteAsync(Key(r.Ticket ?? ""));
            if (value.IsNull) throw new AppException(401, "invalid_ticket", "Ticket is invalid, used or expired.");
            await using var db = await source.OpenConnectionAsync();
            var name = await db.QuerySingleOrDefaultAsync<string>("SELECT name::text FROM characters WHERE id = @id AND deleted_at IS NULL", new { id = Guid.Parse(value.ToString()) }) ?? throw AppException.NotFound("Character");
            return Reply.Ok(new { characterId = value.ToString(), name });
        }).AllowAnonymous();
    }
}
