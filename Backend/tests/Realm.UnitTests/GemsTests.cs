using Realm.Domain;

namespace Realm.UnitTests;

public class GemsTests
{
    [Fact]
    public void A_week_begins_on_monday_at_midnight_in_viet_nam()
    {
        var late = new DateTimeOffset(2026, 12, 27, 16, 59, 59, TimeSpan.Zero); var next = late.AddSeconds(1);   // Sunday 23:59:59 and Monday 00:00:00 in Viet Nam
        Assert.Equal("2026-W52", Gems.Week(late).Key); Assert.Equal("2026-W53", Gems.Week(next).Key); Assert.Equal(Gems.Week(late).To, Gems.Week(next).From); Assert.Equal(next, Gems.Week(next).From);
        Assert.Equal(TimeSpan.FromDays(7), Gems.Week(next).To - Gems.Week(next).From);
    }

    [Fact]
    public void Every_week_has_five_different_quests_and_all_take_their_turn()
    {
        var seen = new HashSet<string>();
        for (var w = 0; w < 6; w++) { var quests = Gems.Quests(new DateTimeOffset(2026, 12, 21, 5, 0, 0, TimeSpan.Zero).AddDays(7 * w)); Assert.Equal(5, quests.Select(q => q.Code).Distinct().Count()); Assert.InRange(quests.Sum(q => q.Gems), 40, 60); seen.UnionWith(quests.Select(q => q.Code)); }
        Assert.Equal(Gems.All.Length, seen.Count); Assert.Equal(Gems.All.Length, Gems.All.Select(q => q.Code).Distinct().Count());
        Assert.Contains("play_sport", seen); Assert.Contains("race", seen);
    }

    [Fact]
    public void Bigger_packs_give_more_for_the_same_money_and_prices_round_up()
    {
        for (var i = 1; i < Gems.Packs.Length; i++) Assert.True((double)Gems.Packs[i].Gems / Gems.Packs[i].Price > (double)Gems.Packs[i - 1].Gems / Gems.Packs[i - 1].Price);
        Assert.Equal(1, Gems.For(1)); Assert.Equal(1, Gems.For(Gems.Rate)); Assert.Equal(2, Gems.For(Gems.Rate + 1));
    }

    [Fact]
    public void The_transfer_code_is_built_as_banks_expect_it()
    {
        // A code published with the npm package vietnam-qr-pay, without its checksum.
        const string Known = "00020101021138530010A0000007270123000697041601092576788590208QRIBFTTA53037045802VN6304"; Assert.Equal("AE9F", VietQr.Sum(Known).ToString("X4")); Assert.Equal(0x29B1, VietQr.Sum("123456789"));
        var text = VietQr.For("970416", "257678859", 10_000, "RLMABCDEFGH"); Assert.StartsWith("00020101021238530010A0000007270123000697041601092576788590208QRIBFTTA53037045405100005802VN62150811RLMABCDEFGH6304", text);
        Assert.Equal(VietQr.Sum(text[..^4]).ToString("X4"), text[^4..]);
    }
}
