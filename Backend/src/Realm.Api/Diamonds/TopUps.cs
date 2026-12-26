using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Dapper;
using Npgsql;
using Realm.Api.Characters;
using Realm.Api.Common;
using Realm.Domain;

namespace Realm.Api.Diamonds;

public sealed record OrderRequest(string Pack);
/// <summary>The owner's bank account. Topping up is only open when all of it is set: Realm__TopUp__BankNumber (six digits), Realm__TopUp__BankName, Realm__TopUp__Account, Realm__TopUp__Holder and Realm__TopUp__Secret.</summary>
public sealed record TopUpAccount(string BankNumber, string BankName, string Account, string Holder, string Secret)
{
    public static TopUpAccount? From(IConfiguration c)
    {
        string[] names = ["BankNumber", "BankName", "Account", "Holder", "Secret"]; var v = names.Select(n => c[$"Realm:TopUp:{n}"]?.Trim() ?? "").ToArray();
        if (v.All(x => x.Length == 0)) return null;
        for (var i = 0; i < v.Length; i++) if (v[i].Length == 0) throw new InvalidOperationException($"Configuration 'Realm:TopUp:{names[i]}' is required once topping up is configured.");
        if (v[0].Length != 6 || !v[0].All(char.IsAsciiDigit)) throw new InvalidOperationException("'Realm:TopUp:BankNumber' must be the six digits of the bank.");
        return Encoding.UTF8.GetByteCount(v[4]) >= 16 ? new(v[0], v[1], v[2], v[3], v[4]) : throw new InvalidOperationException("'Realm:TopUp:Secret' must be at least 16 bytes.");
    }
}

/// <summary>Diamonds for real money: an order is a code to write into a bank transfer, and SePay reports every transfer that arrives. The client never decides that something was paid.</summary>
public sealed partial class TopUps(NpgsqlDataSource source, TimeProvider time, ILogger<TopUps> logger, TopUpAccount? account = null)
{
    private const string Letters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private const int OpenHours = 24, MostOpen = 5, ClockDrift = 300;
    private sealed record Order { public string Code { get; init; } = ""; public Guid UserId { get; init; } public int Gems { get; init; } public int PriceVnd { get; init; } public DateTime CreatedAt { get; init; } public DateTime? PaidAt { get; init; } }
    private sealed record Transfer(long Id, string? AccountNumber, string? Content, string? TransferType, long TransferAmount, string? ReferenceCode);
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    /// <summary>What can be bought and the orders of the last day, or nothing while topping up is closed.</summary>
    public async Task<object?> ViewAsync(NpgsqlConnection db, Guid userId) => account is null ? null : new
    {
        packs = Gems.Packs,
        orders = (await db.QueryAsync<Order>("SELECT code, user_id, gems, price_vnd, created_at, paid_at FROM gem_orders WHERE user_id = @userId AND created_at > now() - make_interval(hours => @OpenHours) ORDER BY created_at DESC LIMIT @MostOpen", new { userId, OpenHours, MostOpen })).Select(View)
    };
    private object View(Order o) => new { o.Code, o.Gems, price = o.PriceVnd, o.PaidAt, bank = account!.BankName, account = account.Account, holder = account.Holder, qr = VietQr.For(account.BankNumber, account.Account, o.PriceVnd, o.Code) };

    public async Task<object> OrderAsync(Guid userId, Guid characterId, string pack)
    {
        if (account is null) throw AppException.Conflict("top_up_closed", "Nạp tiền chưa mở.");
        var p = Gems.Packs.FirstOrDefault(x => x.Code == pack) ?? throw AppException.NotFound("Pack");
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, characterId);
        // An unpaid order for the same pack is used again.
        const string Columns = "code, user_id, gems, price_vnd, created_at, paid_at"; var recent = (await db.QueryAsync<(string Code, string Pack)>("SELECT code, pack FROM gem_orders WHERE user_id = @userId AND paid_at IS NULL AND created_at > now() - make_interval(hours => @OpenHours)", new { userId, OpenHours })).ToArray();
        if (recent.FirstOrDefault(r => r.Pack == p.Code).Code is { } open) return View(await db.QuerySingleAsync<Order>($"SELECT {Columns} FROM gem_orders WHERE code = @open", new { open }));
        var code = "RLM" + RandomNumberGenerator.GetString(Letters, 8);
        return View(await db.QuerySingleAsync<Order>($"INSERT INTO gem_orders(code, user_id, pack, gems, price_vnd) VALUES (@code, @userId, @Pack, @Gems, @Price) RETURNING {Columns}", new { code, userId, Pack = p.Code, p.Gems, p.Price }));
    }

    /// <summary>Called by SePay for every transfer. Answers "success" also for transfers that were seen before or fit nothing, otherwise they would be sent again and again.</summary>
    public async Task<IResult> ReceiveAsync(HttpContext http)
    {
        if (account is null) return Results.NotFound();
        using var reader = new StreamReader(http.Request.Body, Encoding.UTF8); var body = await reader.ReadToEndAsync();
        if (!Signed(http.Request.Headers["X-SePay-Timestamp"].ToString(), http.Request.Headers["X-SePay-Signature"].ToString(), body)) return Results.Json(new { success = false, message = "Invalid signature" }, statusCode: 401);
        Transfer? t; try { t = JsonSerializer.Deserialize<Transfer>(body, Json); } catch (JsonException) { t = null; }
        if (t is null) return Results.Json(new { success = false, message = "Invalid body" }, statusCode: 400);
        if (t.TransferType == "in" && t.AccountNumber == account.Account) await SettleAsync(t);
        return Results.Json(new { success = true });
    }
    private bool Signed(string timestamp, string signature, string body)
    {
        if (!long.TryParse(timestamp, NumberStyles.None, CultureInfo.InvariantCulture, out var at) || Math.Abs(time.GetUtcNow().ToUnixTimeSeconds() - at) > ClockDrift) return false;
        var expected = "sha256=" + Convert.ToHexStringLower(HMACSHA256.HashData(Encoding.UTF8.GetBytes(account!.Secret), Encoding.UTF8.GetBytes($"{timestamp}.{body}")));
        return CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(expected), Encoding.UTF8.GetBytes(signature.ToLowerInvariant()));
    }

    private async Task SettleAsync(Transfer t)
    {
        await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync(); var content = t.Content ?? "";
        // Banks may change the case of the message and put words around the code.
        var code = OrderCode().Match(content.ToUpperInvariant()) is { Success: true } m ? m.Value : null;
        var order = code is null ? null : await db.QuerySingleOrDefaultAsync<Order>("SELECT code, user_id, gems, price_vnd, created_at, paid_at FROM gem_orders WHERE code = @code FOR UPDATE", new { code });
        var outcome = order is null ? "no_order" : order.PaidAt is not null ? "already_paid" : t.TransferAmount < order.PriceVnd ? "too_little" : "paid";
        var fresh = await db.ExecuteAsync("INSERT INTO gem_payments(provider_id, order_code, amount_vnd, content, reference, outcome) VALUES (@Id, @order, @TransferAmount, @content, @reference, @outcome) ON CONFLICT (provider_id) DO NOTHING",
            new { t.Id, order = order?.Code, t.TransferAmount, content, reference = t.ReferenceCode ?? "", outcome }) == 1;
        if (!fresh) return;
        if (outcome == "paid")
        {
            await db.ExecuteAsync("UPDATE gem_orders SET paid_at = now() WHERE code = @Code", new { order!.Code }); await GemService.BookAsync(db, order.UserId, null, order.Gems, "top_up", order.Code);
        }
        else logger.LogWarning("Transfer {Id} was not turned into diamonds: {Outcome}", t.Id, outcome);
        await tx.CommitAsync();
    }

    [GeneratedRegex("RLM[A-Z2-9]{8}")] private static partial Regex OrderCode();
}
