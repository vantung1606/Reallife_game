using System.Text.Json;
using Realm.Domain.Cards;
using Xunit.Abstractions;

namespace Realm.UnitTests;

public sealed class CardTests(ITestOutputHelper log)
{
    /// <summary>Cards as people write them: 3s, 10h, Ah; s, c, d, h for the suits.</summary>
    private static int[] C(string text) => [.. text.Split(' ', StringSplitOptions.RemoveEmptyEntries).Select(t => Array.IndexOf(["3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A", "2"], t[..^1]) * 4 + "scdh".IndexOf(t[^1]))];
    private static Combo? R(string text) => TienLen.Read(C(text));

    [Theory]
    [InlineData("3s", Kind.Single)] [InlineData("4s 4h", Kind.Pair)] [InlineData("2s 2c 2h", Kind.Triple)] [InlineData("9s 9c 9d 9h", Kind.Four)] [InlineData("10s Jh Qc Kd As", Kind.Run)] [InlineData("3s 3c 4d 4h 5s 5h", Kind.Pairs)]
    [InlineData("3s 4s", null)] [InlineData("Ks As 2s", null)] [InlineData("Qs Qh Ks Kh As Ah 2s 2h", null)] [InlineData("3s 4s 6s", null)] [InlineData("3s 3c 5d 5h 6s 6h", null)] [InlineData("As 3s 4s", null)]
    public void Cards_are_read(string cards, Kind? kind) => Assert.Equal(kind, R(cards)?.Kind);

    [Theory]
    [InlineData("3h", "3s", true)] [InlineData("4s", "3h", true)] [InlineData("2s", "Ah", true)] [InlineData("2s", "2h", false)] [InlineData("4s 4c", "3d", false)] [InlineData("8s 8d", "8c 8h", false)] [InlineData("5s 6s 7h", "5h 6h 7d", true)] [InlineData("5s 6s 7h 8s", "3h 4h 5d", false)]
    [InlineData("3s 3c 4d 4h 5s 5h", "2h", true)] [InlineData("3s 3c 4d 4h 5s 5h", "2s 2h", false)] [InlineData("3s 3c 4d 4h 5s 5h", "Ah", false)] [InlineData("4s 4c 4d 4h", "2h", true)] [InlineData("4s 4c 4d 4h", "2s 2h", true)] [InlineData("4s 4c 4d 4h", "2s 2c 2h", false)] [InlineData("4s 4c 4d 4h", "Qs Qc Kd Kh As Ah", true)] [InlineData("5s 5c 5d 5h", "4s 4c 4d 4h", true)]
    [InlineData("3s 3c 4d 4h 5s 5h 6s 6h", "2s 2h", true)] [InlineData("3s 3c 4d 4h 5s 5h 6s 6h", "As Ac Ad Ah", true)] [InlineData("3s 3c 4d 4h 5s 5h 6s 6h", "Qs Qc Kd Kh As Ah", true)] [InlineData("As Ac Ad Ah", "3s 3c 4d 4h 5s 5h 6s 6h", false)] [InlineData("9s 9c 9d 9h", "Ks Kh", false)]
    public void What_beats_what(string a, string b, bool beats) => Assert.Equal(beats, TienLen.Beats(R(a)!, R(b)!));

    [Theory] [InlineData("3s 4s 5s 6s 7s 8s 9s 10s Js Qs Ks As 2h", "Sảnh rồng")] [InlineData("2s 2c 2d 2h 3s 4s 5s 6h 7h 9h Jh Qh Kh", "Tứ quý heo")] [InlineData("3s 3h 5s 5h 7s 7h 9s 9h Js Jh Ks Kh 2s", "Sáu đôi")] [InlineData("3s 3h 4s 4h 5s 5h 6s 6h 7s 7h Ks Ah 2s", "Năm đôi thông")] [InlineData("3s 3h 4s 4h 5s 5h 6s 6h 8s 7h Ks Ah 2s", null)]
    public void Hands_that_win_as_dealt(string hand, string? what) => Assert.Equal(what, TienLen.White(C(hand)));

    [Fact] public void Turns_passes_and_rounds()
    {
        var d = new Deal([C("3s 5h 9s"), C("4s 6h 9c"), C("7s 8h Ks")], -1); Assert.Equal(0, d.Turn); Assert.Equal("Lượt đầu phải có lá nhỏ nhất.", d.Refuses(0, C("5h"))); Assert.False(d.Pass(0)); Assert.False(d.Play(1, C("4s"))); Assert.True(d.Play(0, C("3s"))); Assert.True(d.Play(1, C("4s"))); Assert.True(d.Pass(2)); Assert.True(d.Play(0, C("5h"))); Assert.NotNull(d.Refuses(2, C("Ks")));
        Assert.True(d.Play(1, C("6h"))); Assert.Equal(0, d.Turn); Assert.True(d.Pass(0)); Assert.Equal(1, d.Turn); Assert.Null(d.On); Assert.False(d.Passed[2]);
        // The first one out ends it here: one never played a card, so that only one is left.
        Assert.True(d.Play(1, C("9c"))); Assert.Equal([2], d.Stuck); Assert.True(d.Over); Assert.Equal([1, 0, 2], d.Order); Assert.Equal(0, d.Points.Sum());
    }
    [Fact] public void A_two_is_cut_and_cut_again_and_the_last_one_pays_for_all()
    {
        var d = new Deal([C("3s 2h 9s 9h"), C("4s 4c 5s 5c 6s 6c Kh"), C("7s 7c 7d 7h 8s"), C("3c 10s")], 0); Assert.True(d.Play(0, C("2h"))); Assert.True(d.Play(1, C("4s 4c 5s 5c 6s 6c"))); Assert.True(d.Play(2, C("7s 7c 7d 7h"))); Assert.True(d.Pass(3)); Assert.True(d.Pass(0)); Assert.True(d.Pass(1)); Assert.Equal([0, -5, 5, 0], d.Points); Assert.Equal(2, d.Turn);
    }
    [Fact] public void Four_pairs_in_a_row_cut_out_of_turn()
    {
        var d = new Deal([C("3s 2h 9s"), C("4s 4c 5s 5c 6s 6c 7s 7c Kh"), C("8s 9c"), C("3c 2s Ks")], 3); d.Play(3, C("3c")); d.Pass(0); d.Pass(1); d.Play(2, C("9c")); Assert.True(d.Play(3, C("2s"))); Assert.Null(d.Refuses(1, C("4s 4c 5s 5c 6s 6c 7s 7c"))); Assert.NotNull(d.Refuses(1, C("Kh")));
    }
    [Fact] public void Computers_play_whole_games_by_the_rules()
    {
        var random = new Random(7); int games = 0, turns = 0, cuts = 0, whites = 0; var won = new int[4]; for (var g = 0; g < 1200; g++)
        {
            var n = 2 + g % 3; var d = new Deal(n, g % 5 == 0 ? -1 : g % n, random); var guard = 0; while (!d.Over) { Assert.True(guard++ < 400); var seat = d.Turn; Assert.True(d.Hands[seat].Count > 0); if (Player.Choose(d, seat, random) is { } cards) Assert.True(d.Play(seat, cards), string.Join(",", cards)); else Assert.True(d.Pass(seat)); }
            games++; turns += guard; cuts += d.News.Count(e => e.What == "cut"); if (d.White is not null) whites++; Assert.Equal(n, d.Order.Distinct().Count()); Assert.Equal(0, d.Points.Sum()); won[d.Order[0]]++;
        }
        log.WriteLine($"{games} games, {(double)turns / games:0} turns each, {cuts} cuts, {whites} won as dealt, first places {string.Join(" ", won)}"); Assert.True(cuts > 10);
    }
    /// <summary>Computers against somebody who always plays the lowest single card: thinking has to pay.</summary>
    [Fact] public void The_computer_is_better_than_playing_the_lowest_card()
    {
        var random = new Random(3); var points = 0; for (var g = 0; g < 400; g++) { var d = new Deal(4, -1, random); while (!d.Over) { var seat = d.Turn; if (seat == 0) { var m = TienLen.Moves(d.Hands[0], d.On).Where(q => d.Refuses(0, q) is null).OrderBy(q => q.Length).ThenBy(q => q.Max()).FirstOrDefault(); if (m is null) d.Pass(0); else d.Play(0, m); } else if (Player.Choose(d, seat, random) is { } c) d.Play(seat, c); else d.Pass(seat); } points += d.Points[0]; } log.WriteLine($"the simple one: {points} points in 400 games"); Assert.True(points < -60);
    }
    /// <summary>Samples that the browser's test reads: both sides must read and compare cards alike.</summary>
    [Fact] public void The_browser_knows_the_same_rules()
    {
        var random = new Random(11); var rows = new List<object>(); while (rows.Count < 900) { var deck = Enumerable.Range(0, 52).ToArray(); random.Shuffle(deck); var hand = deck[..13]; var moves = TienLen.Moves(hand, null); var a = rows.Count % 6 == 0 ? hand[..random.Next(2, 7)] : moves[random.Next(moves.Count)]; random.Shuffle(deck); var big = TienLen.Moves(deck[..22], null).Where(m => m.Length <= 13).GroupBy(m => TienLen.Read(m)!.Kind).ToArray(); var group = big[random.Next(big.Length)].ToArray(); var b = group[random.Next(group.Length)]; var on = TienLen.Read(b)!; rows.Add(new { a, b, kind = TienLen.Read(a) is { } w ? (int)w.Kind : -1, beats = TienLen.Read(a) is { } x && TienLen.Beats(x, on), can = TienLen.Moves(hand, on).Count > 0, hand }); }
        var file = Path.Combine(AppContext.BaseDirectory, "../../../../../../WebClient/tests/tienlen.json"); var text = JsonSerializer.Serialize(rows); if (!File.Exists(file)) File.WriteAllText(file, text); Assert.Equal(text, File.ReadAllText(file).Trim());
    }
}
