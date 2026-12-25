using Dapper;
using Npgsql;
using Realm.Api.Characters;
using Realm.Api.Common;

namespace Realm.Api.Land;

public static class PropertyEndpoints
{
    private sealed record WalletRow { public long Id { get; init; } public string Kind { get; init; } = ""; public string Description { get; init; } = ""; public long Amount { get; init; } public long BalanceAfter { get; init; } public DateTime CreatedAt { get; init; } }

    public static void MapProperty(this RouteGroupBuilder api)
    {
        api.MapPost("/parcels/{id:guid}/listings", async (Guid id, CreateListingRequest r, PropertyService s, HttpContext h) => Reply.Created(new { listingId = await s.CreateListingAsync(h.User.UserId(), id, r, h.Ip()) }));
        api.MapDelete("/listings/{id:guid}", async (Guid id, PropertyService s, HttpContext h) => { await s.CancelListingAsync(h.User.UserId(), id, h.Ip()); return Reply.Ok(null); });
        api.MapPost("/listings/{id:guid}/purchase", async (Guid id, PurchaseRequest r, PropertyService s, HttpContext h) =>
            Reply.Ok(await s.PurchaseAsync(h.User.UserId(), id, r, h.Request.Headers["Idempotency-Key"].ToString(), h.Ip())));
        api.MapGet("/characters/{id:guid}/wallet", async (Guid id, long? before, NpgsqlDataSource source, HttpContext h) =>
        {
            await using var db = await source.OpenConnectionAsync();
            await CharacterService.EnsureOwnedAsync(db, h.User.UserId(), id);
            var balance = await db.ExecuteScalarAsync<long>("SELECT a.balance FROM wallets w JOIN ledger_accounts a ON a.id = w.ledger_account_id WHERE w.character_id = @id", new { id });
            var entries = await db.QueryAsync<WalletRow>("""
                SELECT e.id, t.kind, t.description, e.amount, e.balance_after, t.created_at FROM wallets w JOIN ledger_entries e ON e.account_id = w.ledger_account_id
                JOIN ledger_transactions t ON t.id = e.transaction_id WHERE w.character_id = @id AND e.id < @before ORDER BY e.id DESC LIMIT 50
                """, new { id, before = before ?? long.MaxValue });
            return Reply.Ok(new { balance, entries });
        });
    }
}
