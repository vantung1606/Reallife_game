using System.Text.Json;
using Realm.Domain.Cards;

namespace Realm.IntegrationTests;

/// <summary>Tiến lên at a table for friends, who may be anywhere.</summary>
public sealed partial class WorkTests
{
    private static Task Deal(Bot b, string what, int n = 0, string text = "") => b.SendAsync(new { t = "tl", a = what, n, text });
    private static JsonElement Table(JsonElement m) => m.GetProperty("room"); private static int[] Cards(JsonElement e) => [.. e.EnumerateArray().Select(q => q.GetInt32())];
    private static bool Phase(JsonElement m, string phase) => Table(m).ValueKind == JsonValueKind.Object && Table(m).GetProperty("phase").GetString() == phase;

    [Fact]
    public async Task Friends_play_cards_and_nobody_sees_the_hands_of_the_others()
    {
        var (a, _, ca) = await FootballerAsync(); using var da = a; var (b, _, cb) = await FootballerAsync(2); using var db = b; var (d, _, _) = await FootballerAsync(4); using var dd = d; var cash = await CashAsync(ca);
        await Deal(a, "open"); var id = Table(await a.UntilAsync("tl", m => Phase(m, "wait"))).GetProperty("id").GetInt32(); await Deal(a, "lock", 1); await a.UntilAsync("tl", m => Phase(m, "wait") && !Table(m).GetProperty("open").GetBoolean()); await Deal(d, "join", id); await d.UntilAsync("notice", m => m.GetProperty("text").GetString()!.Contains("được mời"));
        await Deal(b, "start"); await Deal(a, "bots", 0); await Deal(a, "start"); await a.UntilAsync("notice", m => m.GetProperty("text").GetString()!.Contains("ít nhất hai người")); await Deal(a, "invite", 0, cb.ToString()); Assert.Equal(id, (await b.UntilAsync("tlinvite")).GetProperty("room").GetInt32()); await Deal(b, "join", id); await b.UntilAsync("tl", m => Phase(m, "wait")); await Deal(a, "start");
        // Two people and no computer: play whole games by the rules, each knowing only their own cards.
        for (var games = 0; games < 2; games++)
        {
            JsonElement? sa = null, sb = null; for (var guard = 0; guard < 200; guard++)
            {
                sa = await a.UntilAsync("tl", m => Phase(m, "play") || Phase(m, "over")); sb = await b.UntilAsync("tl", m => Phase(m, "play") || Phase(m, "over")); if (Phase(sa.Value, "over")) break; var ta = Table(sa.Value); var tb = Table(sb.Value); int[] ha = Cards(ta.GetProperty("hand")), hb = Cards(tb.GetProperty("hand")); Assert.Empty(ha.Intersect(hb)); Assert.All(ta.GetProperty("seats").EnumerateArray(), s => Assert.Equal(JsonValueKind.Null, s.GetProperty("rest").ValueKind)); Assert.DoesNotContain($"[{string.Join(",", hb)}]", sa.Value.GetRawText());
                var turn = ta.GetProperty("turn").GetInt32(); var (who, hand, me, other) = turn == 0 ? (a, ha, ta, b) : (b, hb, tb, a); var on = Cards(me.GetProperty("pile")) is { Length: > 0 } pile ? TienLen.Read(pile) : null; var must = me.GetProperty("must").GetInt32(); var move = TienLen.Moves(hand, on).Where(m => must < 0 || m.Contains(must)).OrderBy(m => m.Max()).ThenByDescending(m => m.Length).FirstOrDefault();
                if (guard == 0) { await Deal(other, "play", 0, "0"); await other.UntilAsync("notice"); await other.UntilAsync("tl"); var strange = Enumerable.Range(0, 52).First(q => !hand.Contains(q)); await Deal(who, "play", 0, strange.ToString()); Assert.Contains("không có lá", (await who.UntilAsync("notice")).GetProperty("text").GetString()); await who.UntilAsync("tl"); }
                if (move is null) await Deal(who, "pass"); else await Deal(who, "play", 0, string.Join(",", move));
            }
            Assert.True(Phase(sa!.Value, "over")); var seats = Table(sa.Value).GetProperty("seats").EnumerateArray().ToArray(); Assert.Equal(0, seats.Sum(s => s.GetProperty("won").GetInt32())); Assert.Equal([1, 2], seats.Select(s => s.GetProperty("place").GetInt32()).Order()); if (games == 0) await Deal(a, "start");
        }
        // Whoever goes in the middle of a game leaves the cards to the computer; money never moves.
        await Deal(a, "bots", 1); await Deal(a, "start"); await a.UntilAsync("tl", m => Phase(m, "play") && Table(m).GetProperty("seats").GetArrayLength() == 4, 50); await Deal(b, "leave"); await b.UntilAsync("tl", m => Table(m).ValueKind == JsonValueKind.Null); await a.UntilAsync("tl", m => Phase(m, "play") && Table(m).GetProperty("seats").EnumerateArray().Count(s => s.GetProperty("bot").GetBoolean()) == 3); await Deal(a, "leave"); await a.UntilAsync("tls", m => m.GetProperty("rooms").GetArrayLength() == 0); Assert.Equal(cash, await CashAsync(ca));
    }
}
