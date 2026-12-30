using System.Net;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;
using Realm.Domain;

namespace Realm.IntegrationTests;

/// <summary>Diamonds: the quests of the week, what they buy, and topping up by bank transfer.</summary>
public sealed partial class WorldTests
{
    private const string BankSecret = "a-secret-only-for-tests-123456";
    private static Task OwnerSqlAsync(string sql) => RealmFixture.ExecuteAsync(RealmFixture.OwnerConnection + ";Search Path=realm,public", sql);
    private static async Task<HttpResponseMessage> KeyedAsync(Player p, string path, object body, string? key = null)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/v1/characters/" + path) { Content = JsonContent.Create(body) }; request.Headers.Add("Idempotency-Key", key ?? Guid.NewGuid().ToString()); return await p.Http.SendAsync(request);
    }
    private static async Task<int> GemsAsync(Player p, Guid c) => (await p.Http.GetAsync($"/api/v1/characters/{c}/gems").DataAsync()).GetProperty("balance").GetInt32();
    /// <summary>Shifts that were worked and paid, one minute long each.</summary>
    private static Task WorkedAsync(Guid c, int shifts, string until) => OwnerSqlAsync($"""
        DO $$ DECLARE e uuid; t uuid; k int; BEGIN
          INSERT INTO employment(character_id, job_title, hourly_wage, ended_at) VALUES ('{c}', 'Thử việc', 100, now()) RETURNING id INTO e;
          FOR k IN 1..{shifts} LOOP
            INSERT INTO ledger_transactions(kind, idempotency_scope, idempotency_key, description) VALUES ('salary', 'test:{c}', 'shift-' || k || '-' || e, 'Lương') RETURNING id INTO t;
            INSERT INTO ledger_entries(transaction_id, account_id, amount, balance_after) SELECT t, a.id, CASE WHEN a.code IS NULL THEN 10000 ELSE -10000 END, 0 FROM ledger_accounts a WHERE a.code = 'CITY_TREASURY' OR a.id = (SELECT ledger_account_id FROM wallets WHERE character_id = '{c}');
            INSERT INTO salaries(employment_id, period_start, period_end, gross, tax, ledger_transaction_id) VALUES (e, {until} - make_interval(mins => 2 * k), {until} - make_interval(mins => 2 * k - 1), 10000, 0, t);
          END LOOP; END $$
        """);

    [Fact]
    public async Task A_quest_of_the_week_pays_once_and_only_when_it_was_done()
    {
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); var view = await p.Http.GetAsync($"/api/v1/characters/{c}/gems").DataAsync();
        Assert.Equal(0, view.GetProperty("balance").GetInt32()); Assert.Equal(5, view.GetProperty("quests").GetArrayLength()); Assert.Equal(JsonValueKind.Null, view.GetProperty("topUp").ValueKind);
        await p.Http.PostAsJsonAsync($"/api/v1/characters/{c}/gems/weekly/shifts", new { }).FailsAsync(409, "not_done"); await p.Http.PostAsJsonAsync($"/api/v1/characters/{c}/gems/weekly/nothing", new { }).FailsAsync(404, "not_found");
        await WorkedAsync(c, 9, "(now() - interval '8 days')"); await p.Http.PostAsJsonAsync($"/api/v1/characters/{c}/gems/weekly/shifts", new { }).FailsAsync(409, "not_done");   // last week does not count
        await WorkedAsync(c, 5, "(now() + interval '20 minutes')"); var reward = Gems.All.Single(q => q.Code == "shifts").Gems;
        var both = await Task.WhenAll(Enumerable.Range(0, 4).Select(_ => p.Http.PostAsJsonAsync($"/api/v1/characters/{c}/gems/weekly/shifts", new { }))); Assert.Single(both, r => r.StatusCode == HttpStatusCode.OK); Assert.Equal(3, both.Count(r => r.StatusCode == HttpStatusCode.Conflict));
        view = await p.Http.GetAsync($"/api/v1/characters/{c}/gems").DataAsync(); Assert.Equal(reward, view.GetProperty("balance").GetInt32()); Assert.True(view.GetProperty("quests").EnumerateArray().Single(q => q.GetProperty("code").GetString() == "shifts").GetProperty("claimed").GetBoolean()); Assert.Equal(1, view.GetProperty("history").GetArrayLength());
        // Another character of the same account cannot take the reward again.
        var second = await RealmFixture.CreateCharacterAsync(p); await WorkedAsync(second, 5, "(now() + interval '20 minutes')"); await p.Http.PostAsJsonAsync($"/api/v1/characters/{second}/gems/weekly/shifts", new { }).FailsAsync(409, "claimed");
        var stranger = await realm.RegisterAsync(); await stranger.Http.GetAsync($"/api/v1/characters/{c}/gems").FailsAsync(404, "not_found"); await stranger.Http.PostAsJsonAsync($"/api/v1/characters/{c}/gems/weekly/shifts", new { }).FailsAsync(404, "not_found");
    }

    [Fact]
    public async Task Diamonds_buy_money_and_outfits_but_never_more_than_there_are()
    {
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); await KeyedAsync(p, $"{c}/gems/exchange", new { gems = 1 }).FailsAsync(409, "insufficient_gems");
        await OwnerSqlAsync($"INSERT INTO gem_wallets(user_id) SELECT user_id FROM characters WHERE id = '{c}' ON CONFLICT DO NOTHING; INSERT INTO gem_entries(user_id, amount, kind, key) SELECT user_id, 100, 'weekly', 'test-gift' FROM characters WHERE id = '{c}'");
        var cash = await CashAsync(c); var key = Guid.NewGuid().ToString(); for (var k = 0; k < 2; k++) (await KeyedAsync(p, $"{c}/gems/exchange", new { gems = 10 }, key)).EnsureSuccessStatusCode();
        Assert.Equal(cash + 10 * Gems.Rate, await CashAsync(c)); Assert.Equal(90, await GemsAsync(p, c)); foreach (var bad in new[] { 0, -5, Gems.MostAtOnce + 1 }) await KeyedAsync(p, $"{c}/gems/exchange", new { gems = bad }).FailsAsync(400, "invalid_request");
        var shop = (await p.Http.GetAsync($"/api/v1/characters/{c}/outfits/shop").DataAsync()).EnumerateArray().ToArray(); Assert.NotEmpty(shop);
        foreach (var o in shop) Assert.Equal(Gems.For(o.GetProperty("price").GetInt64()), o.GetProperty("gems").GetInt32());
        Assert.DoesNotContain(shop, o => o.GetProperty("code").GetString()!.StartsWith("canh_sat", StringComparison.Ordinal));   // a uniform is no merchandise
        var first = shop[0]; var code = first.GetProperty("code").GetString()!; int gems = first.GetProperty("gems").GetInt32(); long price = first.GetProperty("price").GetInt64(); cash = await CashAsync(c);
        await KeyedAsync(p, $"{c}/outfits/shop", new { code, withGems = true, expected = gems - 1 }).FailsAsync(409, "price_changed"); await KeyedAsync(p, $"{c}/outfits/shop", new { code = "canh_sat-1", withGems = false, expected = 1 }).FailsAsync(404, "not_found");
        for (var k = 0; k < 2; k++) (await KeyedAsync(p, $"{c}/outfits/shop", new { code, withGems = true, expected = gems })).EnsureSuccessStatusCode();
        Assert.Equal(90 - gems, await GemsAsync(p, c)); Assert.Equal(cash, await CashAsync(c)); Assert.Contains(code, (await p.Http.GetAsync($"/api/v1/characters/{c}/wardrobe").DataAsync()).GetProperty("items").EnumerateArray().Select(i => i.GetString()));
        if (shop.Length > 1) { var second = shop[1]; price = second.GetProperty("price").GetInt64(); (await KeyedAsync(p, $"{c}/outfits/shop", new { code = second.GetProperty("code").GetString(), withGems = false, expected = price })).EnsureSuccessStatusCode(); Assert.Equal(cash - price, await CashAsync(c)); }
    }

    [Fact]
    public async Task A_bank_transfer_brings_diamonds_once_and_only_with_the_right_signature()
    {
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); await p.Http.PostAsJsonAsync($"/api/v1/characters/{c}/gems/orders", new { pack = "g50" }).FailsAsync(409, "top_up_closed"); Assert.Equal(HttpStatusCode.NotFound, (await p.Http.PostAsJsonAsync("/api/v1/payments/sepay", new { })).StatusCode);
        await using var open = realm.CreateApp(100_000).WithWebHostBuilder(b => { foreach (var (k, v) in new[] { ("Open", "true"), ("BankNumber", "970416"), ("BankName", "Ngân hàng thử"), ("Account", "257678859"), ("Holder", "NGUYEN VAN THU"), ("Secret", BankSecret) }) b.UseSetting("Realm:TopUp:" + k, v); });
        using var http = open.CreateClient(); http.DefaultRequestHeaders.Authorization = p.Http.DefaultRequestHeaders.Authorization; using var bank = open.CreateClient();
        async Task<JsonElement> OrderAsync(string pack) => await http.PostAsJsonAsync($"/api/v1/characters/{c}/gems/orders", new { pack }).DataAsync(201);
        async Task<HttpStatusCode> PaidAsync(long id, string content, long amount, string? secret = null, int late = 0, string account = "257678859", string type = "in")
        {
            var body = JsonSerializer.Serialize(new { id, gateway = "Test", transactionDate = "2026-12-26 11:08:33", accountNumber = account, subAccount = "", code = (string?)null, content, transferType = type, description = "", transferAmount = amount, accumulated = 0, referenceCode = "FT" + id });
            var at = DateTimeOffset.UtcNow.ToUnixTimeSeconds() - late; using var request = new HttpRequestMessage(HttpMethod.Post, "/api/v1/payments/sepay") { Content = new StringContent(body, Encoding.UTF8, "application/json") };
            request.Headers.Add("X-SePay-Timestamp", at.ToString()); request.Headers.Add("X-SePay-Signature", "sha256=" + Convert.ToHexStringLower(HMACSHA256.HashData(Encoding.UTF8.GetBytes(secret ?? BankSecret), Encoding.UTF8.GetBytes($"{at}.{body}"))));
            using var answer = await bank.SendAsync(request); if (answer.IsSuccessStatusCode) Assert.Equal("{\"success\":true}", await answer.Content.ReadAsStringAsync()); return answer.StatusCode;
        }
        var order = await OrderAsync("g50"); var code = order.GetProperty("code").GetString()!; Assert.Equal(code, (await OrderAsync("g50")).GetProperty("code").GetString()); Assert.Contains(code, order.GetProperty("qr").GetString()); var id = Random.Shared.NextInt64(1, long.MaxValue / 2);
        Assert.Equal(HttpStatusCode.Unauthorized, await PaidAsync(id, code, 10_000, "another-secret-of-somebody")); Assert.Equal(HttpStatusCode.Unauthorized, await PaidAsync(id, code, 10_000, late: 900)); Assert.Equal(HttpStatusCode.Unauthorized, (await bank.PostAsJsonAsync("/api/v1/payments/sepay", new { id, content = code })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, await PaidAsync(id, code, 9_999)); Assert.Equal(HttpStatusCode.OK, await PaidAsync(id + 1, code, 10_000, account: "1")); Assert.Equal(HttpStatusCode.OK, await PaidAsync(id + 1, code, 10_000, type: "out")); Assert.Equal(0, await GemsAsync(p, c));
        for (var k = 0; k < 2; k++) Assert.Equal(HttpStatusCode.OK, await PaidAsync(id + 2, $"NGUYEN VAN A chuyen {code.ToLowerInvariant()} nap", 10_000));
        Assert.Equal(HttpStatusCode.OK, await PaidAsync(id + 3, code, 10_000)); Assert.Equal(HttpStatusCode.OK, await PaidAsync(id + 4, "chuyen tien an trua", 10_000)); Assert.Equal(50, await GemsAsync(p, c));
        Assert.Equal(["already_paid", "no_order", "paid", "too_little"], (await Task.WhenAll(new[] { id, id + 2, id + 3, id + 4 }.Select(x => RealmFixture.ScalarAsync<string>("SELECT outcome FROM gem_payments WHERE provider_id = $1", x)))).Order());
        Assert.NotEqual(code, (await OrderAsync("g50")).GetProperty("code").GetString());   // a paid order is not used again

        // The switch is off: nothing is sold or shown, though the bank account is still set. Money for the order from before arrives all the same.
        var before = (await OrderAsync("g50")).GetProperty("code").GetString()!;
        await using var shut = realm.CreateApp(100_000).WithWebHostBuilder(b => { foreach (var (k, v) in new[] { ("BankNumber", "970416"), ("BankName", "Ngân hàng thử"), ("Account", "257678859"), ("Holder", "NGUYEN VAN THU"), ("Secret", BankSecret) }) b.UseSetting("Realm:TopUp:" + k, v); });
        using var late = shut.CreateClient(); late.DefaultRequestHeaders.Authorization = p.Http.DefaultRequestHeaders.Authorization;
        foreach (var pack in new[] { "g50", Bundle.All[0].Code }) await late.PostAsJsonAsync($"/api/v1/characters/{c}/gems/orders", new { pack }).FailsAsync(409, "top_up_closed");
        Assert.Equal(JsonValueKind.Null, (await late.GetAsync($"/api/v1/characters/{c}/gems").DataAsync()).GetProperty("topUp").ValueKind);
        Assert.Null(await shut.Services.GetRequiredService<Realm.Api.Diamonds.TopUps>().ConfirmAsync(before)); Assert.Equal(100, await GemsAsync(p, c));
    }
}
