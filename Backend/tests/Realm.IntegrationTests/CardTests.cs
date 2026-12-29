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
        await Deal(a, "open"); var id = Table(await a.UntilAsync("tl", m => Phase(m, "wait"))).GetProperty("id").GetInt32(); await Deal(a, "lock", 1); await a.UntilAsync("tl", m => Phase(m, "wait") && !Table(m).GetProperty("open").GetBoolean()); await Deal(d, "join", id); await d.UntilAsync("notice", m => m.GetProperty("text").GetString()!.Contains("Nhập mã phòng"));
        await Deal(b, "start"); await Deal(a, "bots", 0); await Deal(a, "start"); await a.UntilAsync("notice", m => m.GetProperty("text").GetString()!.Contains("ít nhất hai người")); await Deal(a, "invite", 0, cb.ToString()); Assert.Equal(id, (await b.UntilAsync("tlinvite")).GetProperty("room").GetInt32()); await Deal(b, "join", id); await b.UntilAsync("tl", m => Phase(m, "wait")); await Deal(a, "start");
        // Two people and no computer: play whole games by the rules, each knowing only their own cards.
        for (var games = 0; games < 2; games++)
        {
            var number = games + 1; bool Now(JsonElement m) => (Phase(m, "play") || Phase(m, "over")) && Table(m).GetProperty("games").GetInt32() == number; JsonElement? sa = null, sb = null; for (var guard = 0; guard < 200; guard++)
            {
                sa = await a.UntilAsync("tl", Now); sb = await b.UntilAsync("tl", Now); if (Phase(sa.Value, "over")) break; var ta = Table(sa.Value); var tb = Table(sb.Value); int[] ha = Cards(ta.GetProperty("hand")), hb = Cards(tb.GetProperty("hand")); Assert.Empty(ha.Intersect(hb)); Assert.All(ta.GetProperty("seats").EnumerateArray(), s => Assert.Equal(JsonValueKind.Null, s.GetProperty("rest").ValueKind)); Assert.DoesNotContain($"[{string.Join(",", hb)}]", sa.Value.GetRawText());
                var turn = ta.GetProperty("turn").GetInt32(); var (who, hand, me, other) = turn == 0 ? (a, ha, ta, b) : (b, hb, tb, a); var on = Cards(me.GetProperty("pile")) is { Length: > 0 } pile ? TienLen.Read(pile) : null; var must = me.GetProperty("must").GetInt32(); var move = TienLen.Moves(hand, on).Where(m => must < 0 || m.Contains(must)).OrderBy(m => m.Max()).ThenByDescending(m => m.Length).FirstOrDefault();
                if (guard == 0) { await Deal(other, "play", 0, "0"); await other.UntilAsync("notice"); await other.UntilAsync("tl"); var strange = Enumerable.Range(0, 52).First(q => !hand.Contains(q)); await Deal(who, "play", 0, strange.ToString()); Assert.Contains("không có lá", (await who.UntilAsync("notice")).GetProperty("text").GetString()); await who.UntilAsync("tl"); }
                if (move is null) await Deal(who, "pass"); else await Deal(who, "play", 0, string.Join(",", move));
            }
            Assert.True(Phase(sa!.Value, "over")); var seats = Table(sa.Value).GetProperty("seats").EnumerateArray().ToArray(); Assert.Equal(0, seats.Sum(s => s.GetProperty("won").GetInt32())); Assert.Equal([1, 2], seats.Select(s => s.GetProperty("place").GetInt32()).Order()); if (games == 0) await Deal(a, "start");
        }
        // The chips only went from one to the other, and every round is closed.
        async Task<long> Chips(Guid who) => await RealmFixture.ScalarAsync<long>("SELECT balance FROM casino_chips WHERE character_id = $1", who); for (var k = 0; k < 40 && await RealmFixture.ScalarAsync<long>("SELECT count(*) FROM casino_rounds WHERE game = 'tienlen' AND payout IS NULL") > 0; k++) await Task.Delay(100); Assert.Equal(2000, await Chips(ca) + await Chips(cb)); Assert.Equal(4L, await RealmFixture.ScalarAsync<long>("SELECT count(*) FROM casino_rounds WHERE game = 'tienlen' AND payout <> bet AND character_id = ANY($1)", new[] { ca, cb })); Assert.Equal(4L, await RealmFixture.ScalarAsync<long>("SELECT count(*) FROM casino_rounds WHERE game = 'tienlen' AND payout IS NOT NULL AND character_id = ANY($1)", new[] { ca, cb }));
        // Somebody with too few chips turns the table to fun; nothing is taken from the others.
        await SqlAsync($"UPDATE casino_chips SET balance = 3 WHERE character_id = '{cb}'"); var mine = await Chips(ca); await Deal(a, "start"); await b.UntilAsync("tl", m => Phase(m, "play") && Table(m).GetProperty("stake").GetInt32() == 0, 30); Assert.Equal(mine, await Chips(ca)); await SqlAsync($"UPDATE casino_chips SET balance = 1000 WHERE character_id = '{cb}'"); await Deal(b, "leave"); await b.UntilAsync("tl", m => Table(m).ValueKind == JsonValueKind.Null); await Deal(a, "leave"); await a.UntilAsync("tl", m => Table(m).ValueKind == JsonValueKind.Null);
        // Both leave a game for chips in the middle: it is played out for them and settled.
        await Deal(a, "open"); id = Table(await a.UntilAsync("tl", m => Phase(m, "wait"))).GetProperty("id").GetInt32(); await Deal(b, "join", id); await b.UntilAsync("tl", m => Phase(m, "wait")); await Deal(a, "start"); await a.UntilAsync("tl", m => Phase(m, "play"), 50); Assert.Equal(mine - 100, await Chips(ca)); await Deal(a, "leave"); await Deal(b, "leave"); for (var k = 0; k < 50 && await RealmFixture.ScalarAsync<long>("SELECT count(*) FROM casino_rounds WHERE game = 'tienlen' AND payout IS NULL") > 0; k++) await Task.Delay(100); Assert.Equal(0L, await RealmFixture.ScalarAsync<long>("SELECT count(*) FROM casino_rounds WHERE game = 'tienlen' AND payout IS NULL")); Assert.InRange(await Chips(ca), mine - 100, mine + 300);
        Assert.Equal([30, 10, -10, -30], Realm.Api.Casino.CardStakes.Split([3, 1, -1, -3], 10, 100)); Assert.Equal([100, -100], Realm.Api.Casino.CardStakes.Split([14, -14], 10, 100)); Assert.Equal(0, Realm.Api.Casino.CardStakes.Split([7, 4, -11, 0], 20, 200).Sum()); await Deal(a, "open"); id = Table(await a.UntilAsync("tl", m => Phase(m, "wait"))).GetProperty("id").GetInt32(); await Deal(b, "join", id); await b.UntilAsync("tl", m => Phase(m, "wait"));
        // Whoever goes in the middle of a game leaves the cards to the computer; money never moves.
        await Deal(a, "bots", 1); await Deal(a, "start"); await a.UntilAsync("tl", m => Phase(m, "play") && Table(m).GetProperty("seats").GetArrayLength() == 4, 50); await Deal(b, "leave"); await b.UntilAsync("tl", m => Table(m).ValueKind == JsonValueKind.Null); await a.UntilAsync("tl", m => Phase(m, "play") && Table(m).GetProperty("seats").EnumerateArray().Count(s => s.GetProperty("bot").GetBoolean()) == 3); await Deal(a, "leave"); await a.UntilAsync("tls", m => m.GetProperty("rooms").GetArrayLength() == 0); Assert.Equal(cash, await CashAsync(ca));
    }

    [Fact]
    public async Task Rooms_are_found_by_their_number_or_at_random()
    {
        var (a, _, _) = await FootballerAsync(); using var da = a; var (b, _, _) = await FootballerAsync(2); using var db = b; var (d, _, _) = await FootballerAsync(4); using var dd = d; await Deal(a, "open"); var room = Table(await a.UntilAsync("tl", m => Phase(m, "wait"))); var code = room.GetProperty("code").GetString()!; Assert.Matches("^[1-9][0-9]{4}$", code); await Deal(a, "lock", 1); await a.UntilAsync("tl", m => Phase(m, "wait") && !Table(m).GetProperty("open").GetBoolean());
        // A locked room is listed without its number, and is not taken by chance; whoever knows the number comes in.
        await b.UntilAsync("tls", m => m.GetProperty("rooms").EnumerateArray().Any(r => !r.GetProperty("open").GetBoolean() && r.GetProperty("code").ValueKind == JsonValueKind.Null)); await Deal(b, "code", 0, "00000"); await b.UntilAsync("notice", m => m.GetProperty("text").GetString()!.Contains("Không có phòng")); await Deal(b, "code", 0, code); Assert.Equal(room.GetProperty("id").GetInt32(), Table(await b.UntilAsync("tl", m => Phase(m, "wait"))).GetProperty("id").GetInt32());
        await Deal(d, "quick"); var other = Table(await d.UntilAsync("tl", m => Phase(m, "wait"))); Assert.NotEqual(room.GetProperty("id").GetInt32(), other.GetProperty("id").GetInt32()); await Deal(b, "leave"); await b.UntilAsync("tl", m => Table(m).ValueKind == JsonValueKind.Null); await Deal(b, "quick"); Assert.Equal(other.GetProperty("id").GetInt32(), Table(await b.UntilAsync("tl", m => Phase(m, "wait"))).GetProperty("id").GetInt32());
        // Whoever makes another room leaves the one before, with the settings they chose.
        await Deal(b, "open", 0, "5:0:1"); var mine = Table(await b.UntilAsync("tl", m => Phase(m, "wait") && Table(m).GetProperty("id").GetInt32() != other.GetProperty("id").GetInt32())); Assert.Equal(5, mine.GetProperty("stake").GetInt32()); Assert.False(mine.GetProperty("bots").GetBoolean()); Assert.False(mine.GetProperty("open").GetBoolean()); await d.UntilAsync("tl", m => Phase(m, "wait") && Table(m).GetProperty("seats").GetArrayLength() == 1);
        // Guessing is slowed down.
        await Deal(a, "leave"); await a.UntilAsync("tl", m => Table(m).ValueKind == JsonValueKind.Null); for (var k = 0; k < 9; k++) { await Deal(a, "code", 0, "0000" + k); await Task.Delay(70); } await a.UntilAsync("notice", m => m.GetProperty("text").GetString()!.Contains("Đợi một phút")); foreach (var q in new[] { b, d }) await Deal(q, "leave"); await a.UntilAsync("tls", m => m.GetProperty("rooms").GetArrayLength() == 0);
    }
}
