using System.Text.Json;
using Realm.Api.World;

namespace Realm.IntegrationTests;

/// <summary>The city park and its badminton courts, over the network and with the database.</summary>
public sealed partial class WorkTests
{
    private async Task<(Bot Bot, Player Player, Guid Character)> ParkGuestAsync(double dx = 0) { var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); var s = Map.Park!.Stations.First(s => s.Action == "gear"); await PlaceAsync(c, s.X + dx, s.Z - 1); return (await EnterAsync(p, c), p, c); }
    private static string Court(Guid c, string rest = "") => $"/api/v1/characters/{c}/badminton{rest}";
    private static Task Play(Bot b, string what, int n = 0, string text = "", double x = 0, double z = 0) => b.SendAsync(new { t = "bd", a = what, n, text, x, z });

    [Fact]
    public async Task Rackets_and_courts_are_paid_for_once_and_a_court_belongs_to_one_person()
    {
        await SqlAsync("DELETE FROM badminton_bookings"); var (bot, p, c) = await ParkGuestAsync(); using var _ = bot; var (other, q, d) = await ParkGuestAsync(-3); using var __ = other; var cash = await CashAsync(c); var key = Guid.NewGuid().ToString();
        JsonElement Racket(JsonElement f, string code) => f.GetProperty("rackets").EnumerateArray().Single(g => g.GetProperty("code").GetString() == code);
        var lent = await Task.WhenAll(Enumerable.Range(0, 4).Select(_ => SendAsync(p, Court(c, "/rackets/vot_san"), new { how = "rent" }, key).DataAsync())); Assert.Equal(cash - 1500, await CashAsync(c)); Assert.Equal("vot_san", lent[0].GetProperty("racket").GetString()); Assert.InRange((Racket(lent[0], "vot_san").GetProperty("until").GetDateTime() - DateTime.UtcNow).TotalMinutes, 28, 31);
        await SendAsync(p, Court(c, "/rackets/vot_san"), new { how = "buy" }).FailsAsync(409, "not_offered"); await SendAsync(p, Court(c, "/rackets/vot_nova"), new { how = "rent" }).FailsAsync(409, "not_offered"); await SendAsync(p, Court(c, "/rackets/vot_la"), new { how = "use" }).FailsAsync(409, "not_yours"); await SendAsync(q, Court(c, "/rackets/vot_san"), new { how = "rent" }).FailsAsync(404, "not_found"); await SendAsync(p, Court(c, "/rackets/vot_san"), new { how = "steal" }).FailsAsync(400, "invalid_request");
        // Both want the same court at the same moment.
        var before = await CashAsync(c) + await CashAsync(d); var tries = await Task.WhenAll(Enumerable.Range(0, 6).Select(i => i % 2 == 0 ? SendAsync(p, Court(c, "/courts"), new { court = 1, minutes = 15 }, "court-key-c") : SendAsync(q, Court(d, "/courts"), new { court = 1, minutes = 15 }, "court-key-d"))); Assert.Equal(3, tries.Count(r => r.IsSuccessStatusCode)); Assert.Equal(before - 3000, await CashAsync(c) + await CashAsync(d)); Assert.Equal(1L, await RealmFixture.ScalarAsync<long>("SELECT count(*) FROM badminton_bookings WHERE ends_at > now()"));
        await SendAsync(p, Court(c, "/courts"), new { court = 0, minutes = 17 }).FailsAsync(400, "invalid_request"); await SendAsync(p, Court(c, "/courts"), new { court = 5, minutes = 15 }).FailsAsync(400, "invalid_request"); await PlaceAsync(c, 60, 103); Assert.Equal(0m, await RealmFixture.ScalarAsync<decimal>("SELECT sum(balance) FROM ledger_accounts"));
    }

    [Fact]
    public async Task Two_people_play_and_whoever_leaves_has_lost()
    {
        await SqlAsync("DELETE FROM badminton_bookings"); var (a, p, c) = await ParkGuestAsync(); using var _ = a; var (b, q, d) = await ParkGuestAsync(-3); using var __ = b;
        // Nobody plays without a racket, and nobody stands on a court twice.
        await Play(a, "open", 0, "-1:11:1:1"); await a.UntilAsync("notice", m => m.GetProperty("text").GetString()!.Contains("chưa có vợt")); await SendAsync(p, Court(c, "/rackets/vot_san"), new { how = "rent" }).DataAsync(); await SendAsync(q, Court(d, "/rackets/vot_san"), new { how = "rent" }).DataAsync();
        await Play(a, "open", 0, "-1:21:3:1"); var wait = await a.UntilAsync("bm", m => m.GetProperty("phase").GetString() == "wait"); Assert.Equal(11, wait.GetProperty("to").GetInt32()); await Play(b, "join", 0); var seat = await b.UntilAsync("bplay", m => m.GetProperty("court").GetInt32() == 0); Assert.Equal(0, seat.GetProperty("side").GetInt32()); await b.UntilAsync("bm", m => m.GetProperty("phase").GetString() == "serve");
        // The server puts both on their own ground, whatever they send. Then somebody serves and everybody sees the same stroke.
        var park = Map.Park!; for (var i = 0; i < 25 ; i++) { await Play(a, "hit", 1); await Play(b, "hit", 1); await Task.Delay(60); } var hit = await a.UntilAsync("bh", _ => true); Assert.True(hit.GetProperty("serve").GetBoolean()); await b.UntilAsync("bh", m => m.GetProperty("v")[0].GetDouble() == hit.GetProperty("v")[0].GetDouble()); var point = await a.UntilAsync("be", m => m.GetProperty("e").GetString() == "point"); Assert.InRange(point.GetProperty("s").GetInt32(), 0, 1);
        await Play(b, "leave"); var over = await a.UntilAsync("bm", m => m.GetProperty("phase").GetString() == "over"); Assert.Equal(1, over.GetProperty("won").GetInt32()); Assert.True(over.GetProperty("givenUp").GetBoolean()); await a.UntilAsync("bend", _ => true);
        var log = (await p.Http.GetAsync(Court(c)).DataAsync()).GetProperty("log")[0]; Assert.True(log.GetProperty("won").GetBoolean()); Assert.True(log.GetProperty("givenUp").GetBoolean()); var theirs = (await q.Http.GetAsync(Court(d)).DataAsync()); Assert.False(theirs.GetProperty("log")[0].GetProperty("won").GetBoolean()); Assert.Equal(0, theirs.GetProperty("xp").GetInt32()); await Play(a, "leave"); await a.UntilAsync("bplay", m => m.GetProperty("court").GetInt32() == -1); Assert.True(park.Courts.Count == 2);
    }
}
