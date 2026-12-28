using System.Text.Json;
using Realm.Domain;
using Xunit;

namespace Realm.IntegrationTests;

/// <summary>The casino: free chips that lead nowhere, rounds that count once, cards that stay hidden.</summary>
public sealed partial class WorkTests
{
    private static async Task<JsonElement> CasinoAsync(Player p, Guid c) => await p.Http.GetAsync($"/api/v1/characters/{c}/casino").DataAsync();
    private static Task<HttpResponseMessage> AtAsync(Player p, Guid c, string what, object body, string? key = null) => PostAsync(p, $"/characters/{c}/casino/{what}", body, key ?? Guid.NewGuid().ToString());
    [Fact]
    public async Task Chips_are_free_once_a_day_and_every_round_adds_up()
    {
        var hall = Map.Lots.First(l => l.Kind == "casino" && l.Building is not null); var (bot, p, c) = await ArriveAsync(hall); using var _b = bot; var cash = await CashAsync(c); await AtAsync(p, c, "gift", new { }).FailsAsync(409, "not_here"); await bot.EnterAsync(hall);
        await AtAsync(p, c, "play", new { game = "slot", bets = new[] { new { on = "line", chips = 10 } } }).FailsAsync(409, "no_chips"); var gifts = await Task.WhenAll(Enumerable.Range(0, 4).Select(_ => AtAsync(p, c, "gift", new { }))); Assert.Equal(1, gifts.Count(g => g.IsSuccessStatusCode)); Assert.Equal(Casino.Gift, (await CasinoAsync(p, c)).GetProperty("chips").GetInt64());
        foreach (var bad in new object[] { new { game = "slot", bets = new[] { new { on = "line", chips = 501 } } }, new { game = "slot", bets = new[] { new { on = "line", chips = -10 } } }, new { game = "roulette", bets = new[] { new { on = "n37", chips = 10 } } }, new { game = "roulette", bets = new[] { new { on = "red", chips = 300 }, new { on = "odd", chips = 300 } } }, new { game = "roulette", bets = new[] { new { on = "red", chips = 10 }, new { on = "red", chips = 10 } } }, new { game = "chess", bets = new[] { new { on = "red", chips = 10 } } }, new { game = "dice" } }) await AtAsync(p, c, "play", bad).FailsAsync(400, "invalid_request");
        // The same press five times is one round with one answer.
        var key = Guid.NewGuid().ToString(); var same = await Task.WhenAll(Enumerable.Range(0, 5).Select(async _ => await AtAsync(p, c, "play", new { game = "roulette", bets = new[] { new { on = "red", chips = 20 }, new { on = "n7", chips = 10 } } }, key).DataAsync())); Assert.Single(same.Select(s => s.GetProperty("detail").GetRawText()).Distinct()); Assert.Equal(1, (await CasinoAsync(p, c)).GetProperty("played").GetInt32());
        for (var i = 0; i < 12; i++) { var r = await AtAsync(p, c, "play", new { game = "dice", bets = new[] { new { on = "big", chips = 10 } } }).DataAsync(); var d = r.GetProperty("detail").GetProperty("drawn").EnumerateArray().Select(n => n.GetInt32()).ToArray(); Assert.Equal(10 * Casino.DicePays("big", d)!.Value, r.GetProperty("payout").GetInt64()); }
        // Blackjack: the hidden card is not sent, one hand at a time, the end is paid once.
        for (var i = 0; i < 6; i++) { var h = (await AtAsync(p, c, "blackjack", new { @do = "deal", bet = 20 }).DataAsync()).GetProperty("hand"); if (h.GetProperty("over").GetBoolean()) continue; Assert.Equal(1, h.GetProperty("dealer").GetArrayLength()); Assert.DoesNotContain("deck", h.GetRawText()); await AtAsync(p, c, "blackjack", new { @do = "deal", bet = 20 }).DataAsync(); h = (await AtAsync(p, c, "blackjack", new { @do = i % 2 == 0 ? "double" : "stand" }).DataAsync()).GetProperty("hand"); Assert.True(h.GetProperty("over").GetBoolean()); await AtAsync(p, c, "blackjack", new { @do = "hit" }).FailsAsync(409, "no_hand"); }
        async Task BalancedAsync() => Assert.Equal(Casino.Gift, await RealmFixture.ScalarAsync<long>("SELECT (c.balance + coalesce((SELECT sum(bet - coalesce(payout, 0)) FROM casino_rounds r WHERE r.character_id = c.character_id), 0))::bigint FROM casino_chips c WHERE c.character_id = $1", c)); await BalancedAsync();
        // Poker with neighbours: the cards of others stay face down, not one's turn is refused, and the hand is paid.
        await AtAsync(p, c, "poker", new { @do = "sit" }).DataAsync(); var over = false; for (var k = 0; k < 40 && !over; k++)
        {
            var t = (await bot.UntilAsync("poker", null, 40)).GetProperty("table"); if (t.GetProperty("hand") is not { ValueKind: JsonValueKind.Object } h) continue; over = h.GetProperty("over").GetBoolean(); if (!over) Assert.All(h.GetProperty("seats").EnumerateArray().Where(s => !s.GetProperty("me").GetBoolean()), s => Assert.All(s.GetProperty("cards").EnumerateArray(), q => Assert.Equal(-1, q.GetInt32())));
            if (!over && h.GetProperty("myTurn").GetBoolean()) await AtAsync(p, c, "poker", new { @do = "call" }).DataAsync();
        }
        Assert.True(over); await BalancedAsync(); await AtAsync(p, c, "poker", new { @do = "raise" }).FailsAsync(409, "not_your_turn"); (await AtAsync(p, c, "poker", new { @do = "leave" })).EnsureSuccessStatusCode();
        // A stranger's character is out of reach; the purse was never touched; the day has an end.
        var other = await realm.RegisterAsync(); await AtAsync(other, c, "gift", new { }).FailsAsync(404, "not_found"); Assert.Equal(cash, await CashAsync(c)); await SqlAsync($"INSERT INTO casino_rounds(character_id, key, game, bet, payout) SELECT '{c}', 'filler-' || n, 'dice', 10, 10 FROM generate_series(1, 200) n"); await AtAsync(p, c, "play", new { game = "dice", bets = new[] { new { on = "big", chips = 10 } } }).FailsAsync(409, "day_limit");
    }
}
