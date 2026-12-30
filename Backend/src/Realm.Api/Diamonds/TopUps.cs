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
/// <summary>The owner's bank account. Topping up is only open when all of it is set: Realm__TopUp__BankNumber (six digits), Realm__TopUp__BankName, Realm__TopUp__Account, Realm__TopUp__Holder. With Realm__TopUp__Secret SePay reports the transfers; without it the owner looks at the account and confirms each order with /duyet in the admin bot.</summary>
/// <param name="Open">Realm__TopUp__Open: only "true" lets anybody order. While it is off no screen shows the account, but a transfer for an order from before is still booked, so nobody loses money.</param>
public sealed record TopUpAccount(string BankNumber, string BankName, string Account, string Holder, string Secret, bool Open)
{
    public static TopUpAccount? From(IConfiguration c)
    {
        string[] names = ["BankNumber", "BankName", "Account", "Holder", "Secret"]; var v = names.Select(n => c[$"Realm:TopUp:{n}"]?.Trim() ?? "").ToArray();
        if (v.All(x => x.Length == 0)) return null;
        for (var i = 0; i < v.Length - 1; i++) if (v[i].Length == 0) throw new InvalidOperationException($"Configuration 'Realm:TopUp:{names[i]}' is required once topping up is configured.");
        if (v[0].Length != 6 || !v[0].All(char.IsAsciiDigit)) throw new InvalidOperationException("'Realm:TopUp:BankNumber' must be the six digits of the bank.");
        return v[4].Length == 0 || Encoding.UTF8.GetByteCount(v[4]) >= 16 ? new(v[0], v[1], v[2], v[3], v[4], string.Equals(c["Realm:TopUp:Open"]?.Trim(), "true", StringComparison.OrdinalIgnoreCase)) : throw new InvalidOperationException("'Realm:TopUp:Secret' must be at least 16 bytes.");
    }
}

/// <param name="ByHand">Confirmed by the owner instead of reported by the bank.</param>
public sealed record Receipt(Guid? UserId, string? Code, string Pack, int Gems, long Amount, string Outcome, string Content, bool ByHand);

/// <summary>Diamonds for real money: an order is a code to write into a bank transfer, and SePay reports every transfer that arrives. The client never decides that something was paid.</summary>
public sealed partial class TopUps(NpgsqlDataSource source, TimeProvider time, ILogger<TopUps> logger, TopUpAccount? account = null)
{
    private const string Letters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private const int OpenHours = 24, MostOpen = 5, ClockDrift = 300;
    private sealed record Order { public string Code { get; init; } = ""; public Guid UserId { get; init; } public Guid? CharacterId { get; init; } public string Pack { get; init; } = ""; public int Gems { get; init; } public int PriceVnd { get; init; } public DateTime CreatedAt { get; init; } public DateTime? PaidAt { get; init; } }
    private sealed record Transfer(long Id, string? AccountNumber, string? Content, string? TransferType, long TransferAmount, string? ReferenceCode, string? SubAccount = null);
    /// <summary>A transfer has been booked: paid, or what was wrong with it. Raised after everything is stored; the player's screen and the owner's bot listen.</summary>
    public event Action<Receipt>? Settled;
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    /// <summary>What can be bought and the orders of the last day, or nothing while topping up is closed.</summary>
    public async Task<object?> ViewAsync(NpgsqlConnection db, Guid userId) => account is not { Open: true } ? null : new
    {
        packs = Gems.Packs, bundles = await BundlesAsync(db), byHand = account.Secret.Length == 0,
        orders = (await db.QueryAsync<Order>("SELECT code, user_id, character_id, pack, gems, price_vnd, created_at, paid_at FROM gem_orders WHERE user_id = @userId AND created_at > now() - make_interval(hours => @OpenHours) ORDER BY created_at DESC LIMIT @MostOpen", new { userId, OpenHours, MostOpen })).Select(View)
    };
    /// <summary>Every bundle with what its things cost one by one today.</summary>
    private static async Task<object[]> BundlesAsync(NpgsqlConnection db)
    {
        var wear = (await db.QueryAsync<(string Code, string Name, long Price)>("SELECT code, name, reference_price FROM clothing_items WHERE code = ANY(@codes)", new { codes = Bundle.All.SelectMany(b => b.Wear).Distinct().ToArray() })).ToDictionary(w => w.Code); var cars = (await db.QueryAsync<(string Code, string Name, long Price)>("SELECT code, name, price FROM vehicle_models")).ToDictionary(c => c.Code);
        return [.. Bundle.All.Select(b => (object)new { b.Code, b.Name, wear = b.Wear.Select(w => new { code = w, wear[w].Name }), car = b.Car is { } c ? new { code = c, cars[c].Name } : null, b.Gems, b.Price, worth = b.Worth(b.Wear.Select(w => wear[w].Price), b.Car is { } m ? cars[m].Price : 0) })];
    }
    private object View(Order o) => new { o.Code, o.Pack, o.Gems, price = o.PriceVnd, o.PaidAt, bank = account!.BankName, account = account.Account, holder = account.Holder, qr = VietQr.For(account.BankNumber, account.Account, o.PriceVnd, o.Code) };

    public async Task<object> OrderAsync(Guid userId, Guid characterId, string pack)
    {
        if (account is not { Open: true }) throw AppException.Conflict("top_up_closed", "Nạp tiền đang tắt.");
        var bundle = Bundle.All.FirstOrDefault(b => b.Code == pack); var p = bundle is not null ? new GemPack(bundle.Code, bundle.Gems, bundle.Price) : Gems.Packs.FirstOrDefault(x => x.Code == pack) ?? throw AppException.NotFound("Pack"); Guid? receiver = bundle is null ? null : characterId;
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, characterId);
        // Nobody pays for clothes that hang in the wardrobe already.
        if (bundle is { Wear.Length: > 0 } && await db.ExecuteScalarAsync<bool>("SELECT count(*) = @n FROM character_clothing WHERE character_id = @characterId AND item_code = ANY(@Wear)", new { n = bundle.Wear.Length, characterId, bundle.Wear })) throw AppException.Conflict("already_owned", "Nhân vật này đã có đủ đồ trong gói.");
        // An unpaid order for the same pack is used again.
        const string Columns = "code, user_id, character_id, pack, gems, price_vnd, created_at, paid_at"; var recent = (await db.QueryAsync<(string Code, string Pack)>("SELECT code, pack FROM gem_orders WHERE user_id = @userId AND character_id IS NOT DISTINCT FROM @receiver AND paid_at IS NULL AND created_at > now() - make_interval(hours => @OpenHours)", new { userId, receiver, OpenHours })).ToArray();
        if (recent.FirstOrDefault(r => r.Pack == p.Code).Code is { } open) return View(await db.QuerySingleAsync<Order>($"SELECT {Columns} FROM gem_orders WHERE code = @open", new { open }));
        var code = "RLM" + RandomNumberGenerator.GetString(Letters, 8);
        return View(await db.QuerySingleAsync<Order>($"INSERT INTO gem_orders(code, user_id, character_id, pack, gems, price_vnd) VALUES (@code, @userId, @receiver, @Pack, @Gems, @Price) RETURNING {Columns}", new { code, userId, receiver, Pack = p.Code, p.Gems, p.Price }));
    }

    /// <summary>Called by SePay for every transfer. Answers "success" also for transfers that were seen before or fit nothing, otherwise they would be sent again and again.</summary>
    public async Task<IResult> ReceiveAsync(HttpContext http)
    {
        if (account is null || account.Secret.Length == 0) return Results.NotFound();
        using var reader = new StreamReader(http.Request.Body, Encoding.UTF8); var body = await reader.ReadToEndAsync();
        if (!Signed(http.Request.Headers["X-SePay-Timestamp"].ToString(), http.Request.Headers["X-SePay-Signature"].ToString(), body)) return Results.Json(new { success = false, message = "Invalid signature" }, statusCode: 401);
        Transfer? t; try { t = JsonSerializer.Deserialize<Transfer>(body, Json); } catch (JsonException) { t = null; }
        if (t is null) return Results.Json(new { success = false, message = "Invalid body" }, statusCode: 400);
        if (t.TransferType == "in" && (t.AccountNumber == account.Account || t.SubAccount == account.Account)) await SettleAsync(t);
        return Results.Json(new { success = true });
    }
    private bool Signed(string timestamp, string signature, string body)
    {
        if (!long.TryParse(timestamp, NumberStyles.None, CultureInfo.InvariantCulture, out var at) || Math.Abs(time.GetUtcNow().ToUnixTimeSeconds() - at) > ClockDrift) return false;
        var expected = "sha256=" + Convert.ToHexStringLower(HMACSHA256.HashData(Encoding.UTF8.GetBytes(account!.Secret), Encoding.UTF8.GetBytes($"{timestamp}.{body}")));
        return CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(expected), Encoding.UTF8.GetBytes(signature.ToLowerInvariant()));
    }

    /// <summary>The owner has seen the money on the account and says so. Null when all is well, otherwise what is wrong. Goes the same way as a report of the bank, so an order is never paid twice.</summary>
    public async Task<string?> ConfirmAsync(string code)
    {
        if (account is null) return "Nạp tiền chưa mở."; if (OrderCode().Match(code.Trim().ToUpperInvariant()) is not { Success: true } m) return "Mã đơn không đúng dạng RLM…";
        int? price; await using (var db = await source.OpenConnectionAsync()) price = await db.ExecuteScalarAsync<int?>("SELECT price_vnd FROM gem_orders WHERE code = @code", new { code = m.Value }); if (price is not { } amount) return "Không có đơn này.";
        return await SettleAsync(new(-time.GetUtcNow().ToUnixTimeMilliseconds(), account.Account, m.Value, "in", amount, "manual")) switch { "paid" => null, "already_paid" => "Đơn này đã được cộng trước đó.", var other => other };
    }
    /// <summary>Orders of the last days that nobody has paid yet, for the owner.</summary>
    public async Task<(string Code, string Pack, int Price, string Name, DateTime At)[]> WaitingAsync() { await using var db = await source.OpenConnectionAsync(); return [.. await db.QueryAsync<(string, string, int, string, DateTime)>("SELECT o.code, o.pack, o.price_vnd, u.username, o.created_at FROM gem_orders o JOIN users u ON u.id = o.user_id WHERE o.paid_at IS NULL AND o.created_at > now() - interval '3 days' ORDER BY o.created_at DESC LIMIT 15")]; }

    private async Task<string> SettleAsync(Transfer t)
    {
        await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync(); var content = t.Content ?? "";
        // Banks may change the case of the message and put words around the code.
        var code = OrderCode().Match(content.ToUpperInvariant()) is { Success: true } m ? m.Value : null;
        var order = code is null ? null : await db.QuerySingleOrDefaultAsync<Order>("SELECT code, user_id, character_id, pack, gems, price_vnd, created_at, paid_at FROM gem_orders WHERE code = @code FOR UPDATE", new { code });
        var outcome = order is null ? "no_order" : order.PaidAt is not null ? "already_paid" : t.TransferAmount < order.PriceVnd ? "too_little" : "paid";
        var fresh = await db.ExecuteAsync("INSERT INTO gem_payments(provider_id, order_code, amount_vnd, content, reference, outcome) VALUES (@Id, @order, @TransferAmount, @content, @reference, @outcome) ON CONFLICT (provider_id) DO NOTHING",
            new { t.Id, order = order?.Code, t.TransferAmount, content, reference = t.ReferenceCode ?? "", outcome }) == 1;
        if (!fresh) return "seen";
        if (outcome == "paid")
        {
            await db.ExecuteAsync("UPDATE gem_orders SET paid_at = now() WHERE code = @Code", new { order!.Code }); if (order.Gems > 0) await GemService.BookAsync(db, order.UserId, null, order.Gems, "top_up", order.Code);
            if (order.CharacterId is { } receiver && Bundle.All.FirstOrDefault(b => b.Code == order.Pack) is { } bundle) { await Events.SeasonService.WearAsync(db, receiver, bundle.Wear); if (bundle.Car is { } car) await Events.SeasonService.VoucherAsync(db, receiver, car, "order:" + order.Code); }
        }
        else logger.LogWarning("Transfer {Id} was not turned into diamonds: {Outcome}", t.Id, outcome);
        await tx.CommitAsync();
        // Nobody who only listens may make a stored payment look like a failure: the bank would send it again.
        try { Settled?.Invoke(new(order?.UserId, order?.Code, order?.Pack ?? "", order?.Gems ?? 0, t.TransferAmount, outcome, content, t.Id < 0)); } catch (Exception e) { logger.LogWarning(e, "Could not tell about transfer {Id}", t.Id); }
        return outcome;
    }

    [GeneratedRegex("RLM[A-Z2-9]{8}")] private static partial Regex OrderCode();
}
