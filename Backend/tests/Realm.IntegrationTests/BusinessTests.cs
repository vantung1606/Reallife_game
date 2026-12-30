using System.Text.Json;
using Realm.Api.Business;
using Realm.Api.Realtime;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.IntegrationTests;

/// <summary>Shops of players: opening, stock, prices, hours of trade, customers who play, and closing.</summary>
public sealed partial class WorkTests
{
    private static async Task<JsonElement> OfficeAsync(Player p, Guid c) => await p.Http.GetAsync($"/api/v1/characters/{c}/business").DataAsync();
    private static async Task<JsonElement> ShopAsync(Player p, Guid c) => (await OfficeAsync(p, c)).GetProperty("shops")[0];
    private async Task<(Player P, Guid C, Lot Lot, Guid Shop, string Name)> TraderAsync(string style, long capital, Player? player = null, Guid? character = null)
    {
        var p = player ?? await realm.RegisterAsync(); var c = character ?? await RealmFixture.CreateCharacterAsync(p); await GiveAsync(c, 1_000_000); var place = (await OfficeAsync(p, c)).GetProperty("places").EnumerateArray().First(q => !q.GetProperty("own").GetBoolean());
        var parcel = place.GetProperty("parcelId").GetGuid(); var name = $"Quán {Guid.NewGuid().ToString("N")[..8]}"; var key = Guid.NewGuid().ToString(); var cost = Trade.Licence + place.GetProperty("lease").GetInt64() + capital; var before = await CashAsync(c);
        var body = new { parcelId = parcel, name, style, capital, expectedCost = cost }; foreach (var r in await Task.WhenAll(Enumerable.Range(0, 4).Select(_ => PostAsync(p, $"/characters/{c}/business", body, key)))) r.EnsureSuccessStatusCode();
        Assert.Equal(before - cost, await CashAsync(c)); return (p, c, Map.Lots[Map.IndexOf(parcel)], (await OfficeAsync(p, c)).GetProperty("shops").EnumerateArray().Single(s => s.GetProperty("parcelId").GetGuid() == parcel).GetProperty("id").GetGuid(), name);
    }

    [Fact]
    public async Task A_shop_is_opened_stocked_and_earns_by_the_hour()
    {
        var (p, c, lot, id, name) = await TraderAsync("shop", 50_000); var shops = Get<Shops>(); Assert.Equal(name, shops.At(Map.IndexOf(lot.ParcelId))!.Name); Assert.Equal("mall", Get<Activities>().Room(Map.IndexOf(lot.ParcelId) + 1).Style);
        var second = new { lot.ParcelId, name = "Tiệm khác", style = "cafe", capital = 0, expectedCost = 0 }; await PostAsync(p, $"/characters/{c}/business", second with { name = "<b>x</b>" }).FailsAsync(400, "invalid_request"); await PostAsync(p, $"/characters/{c}/business", second).FailsAsync(409, "price_changed");
        await PostAsync(p, $"/characters/{c}/business", second with { expectedCost = (int)(Trade.Licence + (await ShopAsync(p, c)).GetProperty("lease").GetInt64()) }).FailsAsync(409, "taken");
        var items = new[] { new { code = "banh_mi", quantity = 40 }, new { code = "nuoc_suoi", quantity = 40 } }; var total = 40 * (Trade.Wholesale(900) + Trade.Wholesale(250));
        await PostAsync(p, $"/business/{id}/order", new { items, expectedTotal = total + 1 }).FailsAsync(409, "price_changed"); await PostAsync(p, $"/business/{id}/order", new { items = new[] { new { code = "ca_phe", quantity = 1 } }, expectedTotal = 385 }).FailsAsync(404, "not_found");
        var key = Guid.NewGuid().ToString(); for (var i = 0; i < 2; i++) (await PostAsync(p, $"/business/{id}/order", new { items, expectedTotal = total }, key)).EnsureSuccessStatusCode(); Assert.Equal(50_000 - total, (await ShopAsync(p, c)).GetProperty("balance").GetInt64());
        await PostAsync(p, $"/business/{id}/order", new { items = new[] { new { code = "banh_mi", quantity = 61 } }, expectedTotal = 61 * Trade.Wholesale(900) }).FailsAsync(409, "shelf_full");
        await PostAsync(p, $"/business/{id}/price", new { code = "banh_mi", price = 2701 }).FailsAsync(400, "invalid_request"); (await PostAsync(p, $"/business/{id}/price", new { code = "banh_mi", price = 1000 })).EnsureSuccessStatusCode(); (await PostAsync(p, $"/business/{id}/staff", new { staff = 2 })).EnsureSuccessStatusCode();
        var service = Get<ShopService>(); var random = new Random(3); for (var h = 0; h < 24; h++) await service.PassHourAsync(h, _ => null, random, e => throw e);
        var shop = await ShopAsync(p, c); var day = shop.GetProperty("days").EnumerateArray().Last(); var revenue = day.GetProperty("revenue").GetInt64(); Assert.True(revenue > 0); Assert.Equal(15 * 2 * Trade.StaffWage, day.GetProperty("wages").GetInt64());
        var minBalance = 50_000 - total + revenue - ShopService.SalesTax(revenue, 500) - 15 * 2 * Trade.StaffWage;
        Assert.InRange(shop.GetProperty("balance").GetInt64(), minBalance, minBalance + 15); var stock = shop.GetProperty("goods").EnumerateArray().Sum(g => g.GetProperty("stock").GetInt32()); Assert.Equal(80 - day.GetProperty("customers").GetInt32(), stock);
        // Strangers can neither see nor touch it.
        var stranger = await realm.RegisterAsync(); await PostAsync(stranger, $"/business/{id}/money", new { amount = -100 }).FailsAsync(404, "not_found"); await PostAsync(stranger, $"/business/{id}/close", new { }).FailsAsync(404, "not_found"); Assert.NotEqual(System.Net.HttpStatusCode.OK, (await stranger.Http.GetAsync($"/api/v1/characters/{c}/business")).StatusCode);
        // Money goes both ways, never below nothing; closing returns the rest.
        await PostAsync(p, $"/business/{id}/money", new { amount = -10_000_000 }).FailsAsync(409, "insufficient_funds"); var cash = await CashAsync(c); (await PostAsync(p, $"/business/{id}/money", new { amount = -1_000 })).EnsureSuccessStatusCode(); Assert.Equal(cash + 1_000, await CashAsync(c));
        var left = (await ShopAsync(p, c)).GetProperty("balance").GetInt64(); (await PostAsync(p, $"/business/{id}/close", new { })).EnsureSuccessStatusCode(); Assert.True(await CashAsync(c) >= cash + 1_000 + left); Assert.Null(shops.At(Map.IndexOf(lot.ParcelId))); Assert.Equal("cafe", Get<Activities>().Room(Map.IndexOf(lot.ParcelId) + 1).Style);
        Assert.Empty((await OfficeAsync(p, c)).GetProperty("shops").EnumerateArray()); Assert.Equal(0, await RealmFixture.ScalarAsync<long>("SELECT sum(balance)::bigint FROM ledger_accounts"));
    }

    [Fact]
    public async Task Players_buy_in_a_shop_at_the_owners_price_from_what_is_on_the_shelf()
    {
        var (p, c, lot, id, _) = await TraderAsync("cafe", 20_000); (await PostAsync(p, $"/business/{id}/price", new { code = "ca_phe", price = 550 })).EnsureSuccessStatusCode(); (await PostAsync(p, $"/business/{id}/order", new { items = new[] { new { code = "ca_phe", quantity = 5 } }, expectedTotal = 5 * Trade.Wholesale(700) })).EnsureSuccessStatusCode();
        var (bot, guest, g) = await ArriveAsync(lot); using var _b = bot; await bot.EnterAsync(lot); var before = await CashAsync(g); var balance = (await ShopAsync(p, c)).GetProperty("balance").GetInt64();
        var seen = (await guest.Http.GetAsync($"/api/v1/characters/{g}/bag").DataAsync()).EnumerateArray().Single(x => x.GetProperty("code").GetString() == "ca_phe"); Assert.Equal(550, seen.GetProperty("price").GetInt64()); Assert.Equal(5, seen.GetProperty("stock").GetInt32());
        Assert.Equal(System.Net.HttpStatusCode.Conflict, (await guest.Http.SendAsync(Basket(g, "ca_phe", 2, 1400, Guid.NewGuid().ToString()))).StatusCode); await guest.Http.SendAsync(Basket(g, "xoi", 1, 800, Guid.NewGuid().ToString())).FailsAsync(409, "sold_out");
        var key = Guid.NewGuid().ToString(); foreach (var r in await Task.WhenAll(Enumerable.Range(0, 4).Select(_ => guest.Http.SendAsync(Basket(g, "ca_phe", 2, 1100, key))))) r.EnsureSuccessStatusCode();
        Assert.Equal(before - 1100, await CashAsync(g)); Assert.Equal(balance + 1100 - ShopService.SalesTax(1100, 500), (await ShopAsync(p, c)).GetProperty("balance").GetInt64()); await guest.Http.SendAsync(Basket(g, "ca_phe", 4, 2200, Guid.NewGuid().ToString())).FailsAsync(409, "sold_out"); Assert.Equal(before - 1100, await CashAsync(g));
        // The place empties before the furniture changes.
        (await PostAsync(p, $"/business/{id}/close", new { })).EnsureSuccessStatusCode(); await UntilAsync(() => Get<WorldServer>().LotOf(g) is null, "The guest is still inside.");
    }

    [Fact]
    public async Task A_shop_that_cannot_pay_loses_its_staff_and_then_its_place()
    {
        var (p, c, lot, id, name) = await TraderAsync("cafe", 100); (await PostAsync(p, $"/business/{id}/staff", new { staff = 1 })).EnsureSuccessStatusCode(); var service = Get<ShopService>(); Exception? failed = null;
        var news = await service.PassHourAsync(12, _ => null, new Random(1), e => failed = e); Assert.Null(failed); Assert.Contains(news, n => n.Owner == c && !n.Closed && n.Text!.Contains("trả lương")); Assert.Equal(0, (await ShopAsync(p, c)).GetProperty("staff").GetInt32());
        // Nobody buys the house from under a tenant, and the city does not rebuild it.
        var listing = await RealmFixture.ScalarAsync<Guid?>("SELECT id FROM property_listings WHERE parcel_id = $1 AND status = 'active'", lot.ParcelId);
        if (listing is { } l) { var rich = await realm.RegisterAsync(); var r = await RealmFixture.CreateCharacterAsync(rich); await GiveAsync(r, 900_000_000); var price = await RealmFixture.ScalarAsync<long>("SELECT price FROM property_listings WHERE id = $1", l); await PostAsync(rich, $"/listings/{l}/purchase", new { characterId = r, expectedPrice = price }).FailsAsync(409, "shop_open"); }
        await SqlAsync($"UPDATE businesses SET paid_day = paid_day - 1 WHERE id = '{id}'"); news = await service.PassHourAsync(3, _ => null, new Random(1), e => failed = e); Assert.Null(failed); Assert.Contains(news, n => n.Owner == c && n.Closed);
        Assert.Null(Get<Shops>().At(Map.IndexOf(lot.ParcelId))); Assert.Equal(name, (await OfficeAsync(p, c)).GetProperty("closed")[0].GetProperty("name").GetString());
    }

    [Fact]
    public async Task Owners_run_a_shop_in_their_own_house_without_paying_a_lease()
    {
        var (p, c, lot) = await LandlordAsync("C1", "shophouse"); var path = $"/characters/{c}/estate/{lot.ParcelId}"; var rent = (await p.Http.GetAsync("/api/v1" + path).DataAsync()).GetProperty("daily").GetInt64(); var place = (await OfficeAsync(p, c)).GetProperty("places")[0]; Assert.True(place.GetProperty("own").GetBoolean()); Assert.Equal(0, place.GetProperty("lease").GetInt64());
        (await PostAsync(p, $"/characters/{c}/business", new { lot.ParcelId, name = $"Nhà {lot.Code}", style = "cafe", capital = 0, expectedCost = Trade.Licence })).EnsureSuccessStatusCode(); var less = (await p.Http.GetAsync("/api/v1" + path).DataAsync()); Assert.InRange(less.GetProperty("daily").GetInt64(), 1, rent - 1); Assert.Equal($"Nhà {lot.Code}", less.GetProperty("shop").GetString());
        await PostAsync(p, $"/parcels/{lot.ParcelId}/listings", new { characterId = c, price = 5_000_000 }).FailsAsync(409, "shop_open"); (await PostAsync(p, $"/business/{(await ShopAsync(p, c)).GetProperty("id").GetGuid()}/close", new { })).EnsureSuccessStatusCode();
    }
}
