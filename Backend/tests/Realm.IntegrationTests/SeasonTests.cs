using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Realm.Api.Diamonds;
using Realm.Domain;
using Xunit;

namespace Realm.IntegrationTests;

/// <summary>Seasons with badges, the present of the day, waiting vehicles and bundles.</summary>
public sealed partial class WorkTests
{
    private static Task<HttpResponseMessage> Badges(Player p, Guid c, string path, object? body = null) => p.Http.PostAsJsonAsync($"/api/v1/characters/{c}/seasons/{path}", body ?? new { });
    private static async Task<int> DiamondsOf(Player p, Guid c) => (await p.Http.GetAsync($"/api/v1/characters/{c}/gems").DataAsync()).GetProperty("balance").GetInt32();
    private static Task GiveBadges(Guid c, string season, int n) => SqlAsync($"INSERT INTO season_wallets(character_id, season) VALUES ('{c}', '{season}') ON CONFLICT DO NOTHING; INSERT INTO season_entries(character_id, season, amount, kind, key) VALUES ('{c}', '{season}', {n}, 'task', 'test-{Guid.NewGuid():N}')");

    [Fact]
    public async Task The_present_of_the_day_comes_once_for_an_account_even_with_many_presses()
    {
        var (p, c) = await CitizenAsync(); var other = await RealmFixture.CreateCharacterAsync(p); var cash = await CashAsync(c); var total = await TotalAsync();
        var tries = await Task.WhenAll(Enumerable.Range(0, 5).Select(_ => Badges(p, c, "login"))); Assert.Equal(1, tries.Count(t => t.IsSuccessStatusCode)); Assert.Equal(cash + LoginGift.Steps[0].Cash, await CashAsync(c)); await Badges(p, other, "login").FailsAsync(409, "taken");
        var login = (await SeeAsync(p, c, "seasons")).GetProperty("login"); Assert.True(login.GetProperty("taken").GetBoolean()); Assert.Equal(0, login.GetProperty("step").GetInt32()); Assert.Equal(7, login.GetProperty("gifts").GetArrayLength());
        // The next day brings the next step, with diamonds.
        await SqlAsync($"UPDATE login_gifts SET day = day - 1 WHERE character_id = '{c}'"); await Badges(p, c, "login").DataAsync(); Assert.Equal(LoginGift.Steps[1].Gems, await DiamondsOf(p, c)); _ = total;
        var (stranger, _) = await CitizenAsync(); Assert.Equal(HttpStatusCode.NotFound, (await Badges(stranger, c, "login")).StatusCode);
    }

    [Fact]
    public async Task Badges_come_from_what_was_done_and_buy_every_thing_once()
    {
        var (p, c) = await CitizenAsync(); var now = DateTimeOffset.UtcNow; var season = Season.Around(now).FirstOrDefault(s => s.Open(now)); if (season is null) return; var s = season.Code;
        await Badges(p, c, $"{s}/tasks/d_shift").FailsAsync(409, "not_done"); await Badges(p, c, $"{s}/tasks/nothing").FailsAsync(404, "not_found"); await Badges(p, c, "tet1999/tasks/d_shift").FailsAsync(404, "not_found");
        await Badges(p, c, $"{s}/trades/suit", new { expected = 260 }).FailsAsync(409, "insufficient_badges"); await GiveBadges(c, s, 1500);
        await Badges(p, c, $"{s}/trades/suit", new { expected = 1 }).FailsAsync(409, "price_changed"); var tries = await Task.WhenAll(Enumerable.Range(0, 4).Select(_ => Badges(p, c, $"{s}/trades/suit", new { expected = 260 }))); Assert.Equal(1, tries.Count(t => t.IsSuccessStatusCode));
        var wear = (await p.Http.GetAsync($"/api/v1/characters/{c}/wardrobe").DataAsync()).GetProperty("items").EnumerateArray().Select(i => i.GetString()).ToHashSet(); Assert.All(season.Trades.First(t => t.Code == "suit").Codes, i => Assert.Contains(i, wear));
        async Task<JsonElement> Here() => (await SeeAsync(p, c, "seasons")).GetProperty("seasons").EnumerateArray().First(x => x.GetProperty("code").GetString() == s); Assert.Equal(1240, (await Here()).GetProperty("balance").GetInt32());
        for (var k = 0; k < 3; k++) await Badges(p, c, $"{s}/trades/gems", new { expected = 80 }).DataAsync(); await Badges(p, c, $"{s}/trades/gems", new { expected = 80 }).FailsAsync(409, "taken"); Assert.Equal(45, await DiamondsOf(p, c)); Assert.Equal(1000, (await Here()).GetProperty("balance").GetInt32());
        // A second person of the same account cannot draw the diamonds again.
        var twin = await RealmFixture.CreateCharacterAsync(p); await GiveBadges(twin, s, 80); await Badges(p, twin, $"{s}/trades/gems", new { expected = 80 }).FailsAsync(409, "taken"); Assert.Equal(80, await RealmFixture.ScalarAsync<int>("SELECT balance FROM season_wallets WHERE character_id = $1", twin));
        // The vehicle waits in the bag; it is fetched once.
        await Badges(p, c, $"{s}/trades/moto", new { expected = 480 }).DataAsync(); var voucher = (await SeeAsync(p, c, "seasons")).GetProperty("vouchers")[0].GetProperty("id").GetGuid(); var (thief, tc) = await CitizenAsync(); await Badges(thief, tc, $"vouchers/{voucher}", new { color = 1 }).FailsAsync(404, "not_found");
        var cash = await CashAsync(c); var takes = await Task.WhenAll(Enumerable.Range(0, 3).Select(_ => Badges(p, c, $"vouchers/{voucher}", new { color = 2 }))); Assert.Equal(1L, await RealmFixture.ScalarAsync<long>("SELECT count(*) FROM vehicles WHERE character_id = $1 AND sold_at IS NULL", c)); Assert.Contains(takes, t => t.IsSuccessStatusCode); Assert.Equal(cash, await CashAsync(c)); Assert.Equal(0, (await SeeAsync(p, c, "seasons")).GetProperty("vouchers").GetArrayLength());
        // With a vehicle of that kind already there, the voucher stays.
        await SqlAsync($"INSERT INTO vehicle_vouchers(character_id, model_code, source) VALUES ('{c}', 'moto_cub', 'test')"); var second = (await SeeAsync(p, c, "seasons")).GetProperty("vouchers")[0].GetProperty("id").GetGuid(); await Badges(p, c, $"vouchers/{second}", new { color = 2 }).FailsAsync(409, "already_owned"); Assert.Equal(1, (await SeeAsync(p, c, "seasons")).GetProperty("vouchers").GetArrayLength());
    }

    [Fact]
    public async Task A_bundle_is_worth_what_it_says_and_arrives_once_when_the_owner_confirms_the_transfer()
    {
        var (p, c) = await CitizenAsync(); await using var open = realm.CreateApp(100_000).WithWebHostBuilder(b => { foreach (var (k, v) in new[] { ("Open", "true"), ("BankNumber", "970416"), ("BankName", "Ngân hàng thử"), ("Account", "257678859"), ("Holder", "NGUYEN VAN THU") }) b.UseSetting("Realm:TopUp:" + k, v); });
        using var http = open.CreateClient(); http.DefaultRequestHeaders.Authorization = p.Http.DefaultRequestHeaders.Authorization; var desk = open.Services.GetRequiredService<TopUps>();
        var view = (await http.GetAsync($"/api/v1/characters/{c}/gems").DataAsync()).GetProperty("topUp"); Assert.True(view.GetProperty("byHand").GetBoolean()); var star = view.GetProperty("bundles")[0]; Assert.Equal(99_000, star.GetProperty("price").GetInt32()); Assert.Equal(300_000, star.GetProperty("worth").GetInt32());
        // The crossed-out price is the sum of what the VIP shop and the car dealer ask for the same things.
        var shop = await RealmFixture.ScalarAsync<long>("SELECT sum(reference_price)::bigint FROM clothing_items WHERE code = ANY($1) AND vip AND sold_until IS NULL", (object)Bundle.All[0].Wear); var car = await RealmFixture.ScalarAsync<long>("SELECT price FROM vehicle_models WHERE code = 'apex0' AND available"); Assert.Equal(300_000, (shop + car) / Gems.Rate * Bundle.GemPrice);
        Assert.Equal(Bundle.All.Sum(b => b.Wear.Length), Bundle.All.SelectMany(b => b.Wear).Distinct().Count());
        Assert.Equal(HttpStatusCode.NotFound, (await http.PostAsJsonAsync("/api/v1/payments/sepay", new { })).StatusCode);
        var order = await http.PostAsJsonAsync($"/api/v1/characters/{c}/gems/orders", new { pack = "b_star" }).DataAsync(201); var code = order.GetProperty("code").GetString()!; Assert.Contains("99000", order.GetProperty("qr").GetString()); Assert.NotNull(await desk.ConfirmAsync("RLMAAAAAAAA")); Assert.NotNull(await desk.ConfirmAsync("xin tiền"));
        Assert.Null(await desk.ConfirmAsync(code.ToLowerInvariant())); await Task.Delay(5); Assert.NotNull(await desk.ConfirmAsync(code)); Assert.Equal(4L, await RealmFixture.ScalarAsync<long>("SELECT count(*) FROM character_clothing WHERE character_id = $1 AND item_code LIKE 'vip_sao_%'", c)); Assert.Equal(1L, await RealmFixture.ScalarAsync<long>("SELECT count(*) FROM vehicle_vouchers WHERE character_id = $1", c)); Assert.Equal(0, await DiamondsOf(p, c));
        await http.PostAsJsonAsync($"/api/v1/characters/{c}/gems/orders", new { pack = "b_star" }).FailsAsync(409, "already_owned");
    }

    [Fact]
    public async Task The_owner_reads_what_was_sold_and_hears_of_every_transfer_at_once()
    {
        var (p, c) = await CitizenAsync(); await using var open = realm.CreateApp(100_000).WithWebHostBuilder(b => { foreach (var (k, v) in new[] { ("Open", "true"), ("BankNumber", "970416"), ("BankName", "Ngân hàng thử"), ("Account", "257678859"), ("Holder", "NGUYEN VAN THU") }) b.UseSetting("Realm:TopUp:" + k, v); });
        using var http = open.CreateClient(); http.DefaultRequestHeaders.Authorization = p.Http.DefaultRequestHeaders.Authorization; var desk = open.Services.GetRequiredService<TopUps>(); var sales = open.Services.GetRequiredService<Realm.Api.Admin.SalesReport>(); var heard = new List<Receipt>(); desk.Settled += heard.Add;
        var before = await RealmFixture.ScalarAsync<long>("SELECT coalesce(sum(amount_vnd), 0)::bigint FROM gem_payments WHERE outcome = 'paid'"); Assert.Contains("chưa mua gì", (await sales.HistoryAsync(0, p.Username)).Text);
        var code = (await http.PostAsJsonAsync($"/api/v1/characters/{c}/gems/orders", new { pack = "b_star" }).DataAsync(201)).GetProperty("code").GetString()!; Assert.Null(await desk.ConfirmAsync(code)); await Task.Delay(5); Assert.NotNull(await desk.ConfirmAsync(code));
        Assert.Equal(["paid", "already_paid"], heard.Select(r => r.Outcome)); Assert.All(heard, r => { Assert.True(r.ByHand); Assert.Equal(code, r.Code); Assert.Equal(99_000, r.Amount); });
        // Money that arrived twice for one order is not counted twice.
        var text = await sales.RevenueAsync(); Assert.Contains($"Tất cả: <b>{Realm.Api.Admin.SalesReport.Dong(before + 99_000)}</b>", text); Assert.Contains("Gói Ngân Hà", text); Assert.Contains("chưa khớp đơn nào", text);
        var (mine, more) = await sales.HistoryAsync(0, p.Username); Assert.False(more); Assert.Contains(code, mine); Assert.Contains("99.000đ", mine); Assert.Contains("duyệt tay", mine); Assert.Contains("chưa mua gì", (await sales.HistoryAsync(0, "%")).Text);
    }
}
