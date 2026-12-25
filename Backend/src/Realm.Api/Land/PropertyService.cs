using Dapper;
using Npgsql;
using Realm.Api.Characters;
using Realm.Api.Common;
using Realm.Domain;

namespace Realm.Api.Land;

public sealed record CreateListingRequest(Guid CharacterId, long Price);
public sealed record PurchaseRequest(Guid CharacterId, long ExpectedPrice);
public sealed record PurchaseResult { public Guid TransactionId { get; init; } public Guid ParcelId { get; init; } public string CertificateNumber { get; init; } = ""; public long Price { get; init; } public long Tax { get; init; } }

public sealed class PropertyService(NpgsqlDataSource source)
{
    private sealed record ListingRow
    {
        public Guid Id { get; init; } public Guid ParcelId { get; init; } public Guid OwnershipId { get; init; } public long Price { get; init; } public string Status { get; init; } = "";
        public string OwnerType { get; init; } = ""; public Guid? SellerUserId { get; init; } public Guid? SellerAccountId { get; init; } public bool Tradable { get; init; }
    }

    public async Task<Guid> CreateListingAsync(Guid userId, Guid parcelId, CreateListingRequest request, string? ip)
    {
        if (request.Price is < 100 or > 1_000_000_000_000) throw AppException.Invalid("Price must be between 1 and 10,000,000,000 RC.");
        await using var db = await source.OpenConnectionAsync();
        await CharacterService.EnsureOwnedAsync(db, userId, request.CharacterId);
        await using var tx = await db.BeginTransactionAsync();
        var ownership = await db.QuerySingleOrDefaultAsync<Guid?>("""
            SELECT o.id FROM parcel_ownership o JOIN land_parcels p ON p.id = o.parcel_id JOIN zoning_rules z ON z.code = p.zoning_code
            WHERE o.parcel_id = @parcelId AND o.character_id = @CharacterId AND o.released_at IS NULL AND p.status = 'active' AND z.is_tradable FOR UPDATE OF o
            """, new { parcelId, request.CharacterId }) ?? throw new AppException(403, "not_owner", "This character cannot sell this parcel.");
        if (await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM starter_grants WHERE parcel_id = @parcelId)", new { parcelId })) throw AppException.Conflict("starter_home", "The plot the city gave you to start with cannot be sold.");
        await City.Developments.EnsureNoShopAsync(db, parcelId); Guid id;
        try { id = await db.ExecuteScalarAsync<Guid>("INSERT INTO property_listings(parcel_id, ownership_id, price) VALUES (@parcelId, @ownership, @Price) RETURNING id", new { parcelId, ownership, request.Price }); }
        catch (PostgresException e) when (e.SqlState == PostgresErrorCodes.UniqueViolation) { throw AppException.Conflict("already_listed", "This parcel is already for sale."); }
        await Audit.WriteAsync(db, userId, "property.list", "parcel", parcelId.ToString(), ip, new { listingId = id, request.Price });
        await tx.CommitAsync();
        return id;
    }

    public async Task CancelListingAsync(Guid userId, Guid listingId, string? ip)
    {
        await using var db = await source.OpenConnectionAsync();
        await using var tx = await db.BeginTransactionAsync();
        var changed = await db.ExecuteAsync("""
            UPDATE property_listings pl SET status = 'cancelled', closed_at = now() FROM parcel_ownership o JOIN characters c ON c.id = o.character_id
            WHERE pl.id = @listingId AND pl.status = 'active' AND o.id = pl.ownership_id AND c.user_id = @userId
            """, new { listingId, userId });
        if (changed == 0) throw AppException.NotFound("Active listing");
        await Audit.WriteAsync(db, userId, "property.unlist", "listing", listingId.ToString(), ip);
        await tx.CommitAsync();
    }

    /// <summary>Money, ownership, certificate, history and audit commit together or not at all.</summary>
    public async Task<PurchaseResult> PurchaseAsync(Guid userId, Guid listingId, PurchaseRequest request, string idempotencyKey, string? ip)
    {
        if (idempotencyKey.Length is < 8 or > 100) throw AppException.Invalid("Header 'Idempotency-Key' must have 8-100 characters.");
        await using var db = await source.OpenConnectionAsync();
        await CharacterService.EnsureOwnedAsync(db, userId, request.CharacterId);
        await using var tx = await db.BeginTransactionAsync();
        // Locking the listing first serialises competing buyers and retries of the same request.
        var listing = await LockListingAsync(db, listingId) ?? throw AppException.NotFound("Listing");
        if (await FindPreviousAsync(db, userId, idempotencyKey, listingId, request.CharacterId) is { } previous) return previous;
        if (listing.Status != "active") throw AppException.Conflict("listing_closed", "This listing is no longer available.");
        if (!listing.Tradable) throw AppException.Conflict("not_tradable", "This parcel cannot be traded.");
        if (listing.Price != request.ExpectedPrice) throw AppException.Conflict("price_changed", "The price has changed. Review it and try again.");
        if (listing.SellerUserId == userId) throw AppException.Conflict("self_trade", "An account cannot buy from its own characters.");

        // Tenants may buy the house their shop is in; for everybody else it is not free.
        await db.ExecuteAsync("SELECT 1 FROM parcel_ownership WHERE id = @OwnershipId FOR UPDATE", listing);
        if (await db.ExecuteAsync("UPDATE businesses SET leased = false WHERE parcel_id = @ParcelId AND status = 'active' AND founder_character_id = @CharacterId", new { listing.ParcelId, request.CharacterId }) == 0) await City.Developments.EnsureNoShopAsync(db, listing.ParcelId);

        var isGovernment = listing.OwnerType == "government";
        if (!isGovernment && listing.SellerAccountId is null) throw AppException.Conflict("seller_unavailable", "The seller cannot receive payment.");
        var rate = await db.ExecuteScalarAsync<int>("SELECT rate_bps FROM taxes WHERE code = 'property_transfer'");
        var tax = PropertyTax.Calculate(listing.Price, rate, isGovernment);
        var ledgerId = await PostPaymentAsync(db, userId, request.CharacterId, listing, tax, idempotencyKey);
        var result = await TransferAsync(db, listing, request.CharacterId, tax, ledgerId);
        await Audit.WriteAsync(db, userId, "property.purchase", "parcel", listing.ParcelId.ToString(), ip, new { listingId, listing.Price, tax, ledgerId });
        await tx.CommitAsync();
        return result;
    }

    private static Task<ListingRow?> LockListingAsync(NpgsqlConnection db, Guid id) => db.QuerySingleOrDefaultAsync<ListingRow>("""
        SELECT pl.id, pl.parcel_id, pl.ownership_id, pl.price, pl.status, o.owner_type, c.user_id AS seller_user_id, w.ledger_account_id AS seller_account_id,
               (z.is_tradable AND p.status = 'active') AS tradable
        FROM property_listings pl JOIN parcel_ownership o ON o.id = pl.ownership_id JOIN land_parcels p ON p.id = pl.parcel_id JOIN zoning_rules z ON z.code = p.zoning_code
        LEFT JOIN characters c ON c.id = o.character_id LEFT JOIN wallets w ON w.character_id = o.character_id
        WHERE pl.id = @id FOR UPDATE OF pl
        """, new { id });

    private static string Scope(Guid userId) => $"user:{userId}";

    private static async Task<PurchaseResult?> FindPreviousAsync(NpgsqlConnection db, Guid userId, string key, Guid listingId, Guid characterId)
    {
        var row = await db.QuerySingleOrDefaultAsync("""
            SELECT t.id AS transaction_id, t.parcel_id, t.listing_id, t.price, t.tax, o.character_id, pc.certificate_number
            FROM ledger_transactions l LEFT JOIN property_transactions t ON t.ledger_transaction_id = l.id
            LEFT JOIN parcel_ownership o ON o.id = t.to_ownership_id LEFT JOIN property_certificates pc ON pc.ownership_id = o.id
            WHERE l.idempotency_scope = @scope AND l.idempotency_key = @key
            """, new { scope = Scope(userId), key });
        if (row is null) return null;
        if ((Guid?)row.listing_id != listingId || (Guid?)row.character_id != characterId) throw AppException.Conflict("idempotency_mismatch", "This Idempotency-Key was used for a different request.");
        return new() { TransactionId = row.transaction_id, ParcelId = row.parcel_id, CertificateNumber = row.certificate_number, Price = row.price, Tax = row.tax };
    }

    private static async Task<Guid> PostPaymentAsync(NpgsqlConnection db, Guid userId, Guid buyerId, ListingRow listing, long tax, string key)
    {
        var buyer = await db.ExecuteScalarAsync<Guid>("SELECT ledger_account_id FROM wallets WHERE character_id = @buyerId", new { buyerId });
        var treasury = await db.ExecuteScalarAsync<Guid>("SELECT id FROM ledger_accounts WHERE code = 'CITY_TREASURY'");
        var toTreasury = listing.OwnerType == "government" ? listing.Price : tax;
        // A fixed account order prevents deadlocks between simultaneous sales.
        var entries = new List<(Guid Account, long Amount)> { (buyer, -listing.Price), (treasury, toTreasury) }
            .Concat(listing.SellerAccountId is { } seller ? [(seller, listing.Price - tax)] : Array.Empty<(Guid, long)>())
            .Where(e => e.Item2 != 0).OrderBy(e => e.Item1).ToArray();
        try
        {
            var id = await db.ExecuteScalarAsync<Guid>("INSERT INTO ledger_transactions(kind, idempotency_scope, idempotency_key, actor_user_id, description) VALUES ('property_sale', @scope, @key, @userId, @description) RETURNING id",
                new { scope = Scope(userId), key, userId, description = $"Mua lô đất {listing.ParcelId}" });
            foreach (var (account, amount) in entries)
                await db.ExecuteAsync("INSERT INTO ledger_entries(transaction_id, account_id, amount, balance_after) VALUES (@id, @account, @amount, 0)", new { id, account, amount });
            return id;
        }
        catch (PostgresException e) when (e.ConstraintName == "ck_sufficient_funds") { throw AppException.Conflict("insufficient_funds", "Not enough RC in this character's wallet."); }
        catch (PostgresException e) when (e.SqlState == PostgresErrorCodes.UniqueViolation) { throw AppException.Conflict("idempotency_mismatch", "This Idempotency-Key was used for a different request."); }
    }

    private static Task<PurchaseResult> TransferAsync(NpgsqlConnection db, ListingRow listing, Guid buyerId, long tax, Guid ledgerId) => db.QuerySingleAsync<PurchaseResult>("""
        UPDATE parcel_ownership SET released_at = now() WHERE id = @OwnershipId;
        UPDATE property_certificates SET revoked_at = now() WHERE ownership_id = @OwnershipId;
        UPDATE property_listings SET status = 'sold', closed_at = now() WHERE id = @Id;
        INSERT INTO parcel_ownership(id, parcel_id, owner_type, character_id) VALUES (@next, @ParcelId, 'character', @buyerId);
        INSERT INTO property_certificates(ownership_id) VALUES (@next);
        INSERT INTO property_transactions(id, parcel_id, type, from_ownership_id, to_ownership_id, listing_id, price, tax, ledger_transaction_id)
        VALUES (@transactionId, @ParcelId, 'sale', @OwnershipId, @next, @Id, @Price, @tax, @ledgerId);
        SELECT @transactionId AS transaction_id, @ParcelId AS parcel_id, certificate_number, @Price AS price, @tax AS tax FROM property_certificates WHERE ownership_id = @next
        """, new { listing.Id, listing.ParcelId, listing.OwnershipId, listing.Price, tax, buyerId, ledgerId, next = Guid.NewGuid(), transactionId = Guid.NewGuid() });
}
