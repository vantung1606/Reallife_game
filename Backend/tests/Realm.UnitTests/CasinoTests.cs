using Realm.Domain;
using Xunit;

namespace Realm.UnitTests;

/// <summary>The odds that players are shown are the odds they play with.</summary>
public class CasinoTests
{
    private static int Card(string s) => "23456789TJQKA".IndexOf(s[0]) + 13 * "shdc".IndexOf(s[1]);
    private static long Worth(string cards) => PokerHand.Value([.. cards.Split(' ').Select(Card)]);
    [Fact]
    public void Every_shown_chance_is_exact()
    {
        var stops = Enumerable.Range(0, 20).ToArray(); var ways = new Dictionary<int, int>(); double back = 0; foreach (var a in stops) foreach (var b in stops) foreach (var c in stops) { var q = new Queue<int>([a, b, c]); var f = Casino.Spin(_ => q.Dequeue()); var p = Casino.SlotPays(f); back += p; ways[p] = ways.GetValueOrDefault(p) + 1; }
        foreach (var g in Casino.Slot.GroupBy(s => s.Pays)) Assert.Equal(g.Sum(s => s.Ways), ways[g.Key]); Assert.Equal(Casino.Slot.Sum(s => s.Return), back / 8000, 9); Assert.InRange(back / 8000, 0.9, 0.99);
        foreach (var b in Casino.Roulette) { var on = b.Code == "n" ? "n17" : b.Code; var hits = Enumerable.Range(0, 37).Where(n => Casino.RoulettePays(on, n) > 0).ToArray(); Assert.Equal(b.Ways, hits.Length); Assert.All(hits, n => Assert.Equal(b.Pays, Casino.RoulettePays(on, n))); Assert.InRange(b.Return, 0.97, 0.98); }
        foreach (var bad in new[] { "n37", "n", "n01", "n-1", "x", "" }) Assert.Null(Casino.RoulettePays(bad, 3));
        var dice = from a in Enumerable.Range(1, 6) from b in Enumerable.Range(1, 6) from c in Enumerable.Range(1, 6) select new[] { a, b, c }; foreach (var b in Casino.Dice) { var hits = dice.Where(d => Casino.DicePays(b.Code, d) > 0).ToArray(); Assert.Equal(b.Ways, hits.Length); Assert.All(hits, d => Assert.Equal(b.Pays, Casino.DicePays(b.Code, d))); Assert.InRange(b.Return, 0.85, 0.99); }
    }
    [Fact]
    public void Blackjack_ends_as_often_as_it_says()
    {
        var r = new Random(5); int wins = 0, ties = 0; const int n = 200_000; double back = 0, put = 0;
        for (var i = 0; i < n; i++)
        {
            var h = new Blackjack(Casino.Deck(r.Next), 10); while (!h.Over) { var (sum, soft) = Casino.Count(h.Mine); var up = Casino.Count(h.Dealer.Take(1)).Sum; if (h.CanDouble && !soft && (sum == 11 || sum == 10 && up < 10 || sum == 9 && up is > 2 and < 7)) h.Double(); else if (soft ? sum < 18 || sum == 18 && up > 8 : sum < 12 || sum < 17 && (up > 6 || sum == 12 && up < 4)) h.Hit(); else h.Stand(); }
            if (h.Pays > h.Bet) wins++; else if (h.Pays == h.Bet) ties++; back += h.Pays; put += h.Bet;
        }
        Assert.InRange(wins / (double)n, Blackjack.Wins - 0.01, Blackjack.Wins + 0.01); Assert.InRange(ties / (double)n, Blackjack.Ties - 0.01, Blackjack.Ties + 0.01); Assert.InRange(back / put, Blackjack.Return - 0.012, Blackjack.Return + 0.012);
    }
    [Fact]
    public void Poker_hands_rank_in_the_known_order()
    {
        string[] order = ["2s 4h 6d 8c Ts Qh Ad", "2s 2h 6d 8c Ts Qh Ad", "As Ah 6d 8c Ts Qh 3d", "2s 2h 6d 6c Ts Qh 8d", "As Ah 2d 2c Ts Qh 8d", "2s 2h 2d 6c Ts Qh 8d", "As 2h 3d 4c 5s Qh 8d", "2s 3h 4d 5c 6s Qh Ad", "Ts Jh Qd Kc As 2h 3d", "2s 4s 6s 8s Ts Qh Ad", "2s 2h 2d 6c 6s Qh 8d", "3s 3h 3d 2c 2s Qh 8d", "2s 2h 2d 2c 6s Qh 8d", "As 2s 3s 4s 5s Qh 8d", "Ts Js Qs Ks As 2h 3d"];
        for (var i = 1; i < order.Length; i++) Assert.True(Worth(order[i]) > Worth(order[i - 1]), order[i]); Assert.Equal(Worth("As Ah Kd Kc Qs 2h 3d"), Worth("Ad Ac Ks Kh Qd 5h 4d")); Assert.Equal(5, Worth("2s 4s 6s 8s Ts Qh Ad") >> 20); Assert.Equal(6, Worth("2s 2h 2d 6c 6s 6h 8d") >> 20);
    }
    [Fact]
    public void A_poker_hand_always_ends_and_every_chip_is_won_by_somebody()
    {
        var r = new Random(11); for (var i = 0; i < 400; i++)
        {
            var h = new PokerHand([.. Enumerable.Range(0, 2 + i % 3).Select(k => new PokerSeat("s" + k, null, k * 0.15))], r.Next); var acts = 0; while (!h.Over) { h.Act(i % 3 == 0 ? new[] { "fold", "call", "raise" }[r.Next(3)] : h.Think(20)); Assert.True(++acts < 80); }
            Assert.Equal(h.Pot, h.Seats.Sum(s => s.Won)); Assert.All(h.Seats, s => { Assert.InRange(s.Put, PokerHand.Stake, PokerHand.Reserve); if (s.Folded) Assert.Equal(0, s.Won); }); Assert.Equal(h.Seats.Count * 2 + h.Board.Count, h.Seats.SelectMany(s => s.Cards).Concat(h.Board).Distinct().Count());
        }
    }
}
