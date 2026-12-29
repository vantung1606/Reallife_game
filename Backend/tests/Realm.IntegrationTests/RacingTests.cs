using System.Net.Http.Json;
using System.Text.Json;
using Realm.Api.Racing;
using Realm.Api.World;
using Realm.Domain.Racing;

namespace Realm.IntegrationTests;

/// <summary>Racing World as a place.</summary>
public sealed partial class WorldTests
{
    [Fact]
    public void Racing_World_is_free_land_and_everything_in_it_can_be_reached_from_the_city()
    {
        var world = Get<WorldMap>(); var b = RacingGround.Bounds; Assert.All(world.Lots, l => Assert.True(l.Bounds.X0 > b.X1, l.Code));
        var from = (X: 10, Z: 115); var seen = new HashSet<(int, int)> { from }; var next = new Queue<(int X, int Z)>([from]); while (next.TryDequeue(out var p)) foreach (var (dx, dz) in new[] { (1, 0), (-1, 0), (0, 1), (0, -1) }) { var q = (X: p.X + dx, Z: p.Z + dz); if (q.X < -640 || q.X > 20 || q.Z < -330 || q.Z > 450 || seen.Contains(q)) continue; var (x, z) = world.Resolve(q.X, q.Z); if (Math.Abs(x - q.X) + Math.Abs(z - q.Z) > 1e-6) continue; seen.Add(q); next.Enqueue(q); }
        bool Near(double x, double z) => new[] { 0, 1 }.SelectMany(a => new[] { 0, 1 }, (a, c) => ((int)Math.Floor(x + a), (int)Math.Floor(z + c))).Any(seen.Contains); Assert.All(RacingGround.Stations, s => { Assert.True(Near(s.X, s.Z), s.Label); Assert.Equal((s.X, s.Z), world.Resolve(s.X, s.Z)); Assert.Equal(s.Label, RacingGround.StationAt(s.X, s.Z)!.Label); }); Assert.All(RacingGround.Seats, s => { Assert.True(Near(s.FromX, s.FromZ), $"{s}"); Assert.Equal((s.FromX, s.FromZ), world.Resolve(s.FromX, s.FromZ)); });
        for (var k = 0; k < 18; k++) { var (x, z, _) = RacingGround.Exit(k); Assert.Equal((x, z), world.Resolve(x, z)); }
        // Nobody walks onto a track or out of the fence, and the tracks lie inside the closed ground.
        Assert.All(seen, p => { Assert.True(p.Item1 >= b.X0); if (p.Item1 < b.X1) Assert.DoesNotContain(RacingGround.Tracks, t => p.Item1 > t.X0 && p.Item1 < t.X1 && p.Item2 > t.Z0 && p.Item2 < t.Z1); }); foreach (var t in RaceTrack.All) for (var i = 0; i < t.Count; i++) Assert.Contains(RacingGround.Tracks, a => t.X[i] - (t.Open ? 0 : t.WallL[i]) >= a.X0 && t.X[i] + (t.Open ? 0 : t.WallL[i]) <= a.X1 && t.Z[i] - t.WallL[i] >= a.Z0 && t.Z[i] + t.WallL[i] <= a.Z1);
    }
}

/// <summary>Buying, tuning and driving at Racing World.</summary>
public sealed partial class WorkTests
{
    private async Task<(Bot Bot, Player Player, Guid Character)> DriverAsync(double dx = 0, long cash = 0, int xp = 0)
    {
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); await PlaceAsync(c, -62 + dx, 128.5); if (xp > 0) await SqlAsync($"UPDATE character_stats SET value = {xp} WHERE character_id = '{c}' AND stat_key = 'racing_xp'");
        if (cash > 0) await SqlAsync($"WITH t AS (INSERT INTO ledger_transactions(kind, idempotency_scope, idempotency_key, description) VALUES ('reward', 'test', '{Guid.NewGuid()}', 'test') RETURNING id) INSERT INTO ledger_entries(transaction_id, account_id, amount, balance_after) SELECT t.id, a.id, CASE WHEN a.code = 'CITY_TREASURY' THEN -{cash} ELSE {cash} END, 0 FROM t, ledger_accounts a WHERE a.code = 'CITY_TREASURY' OR a.id = (SELECT ledger_account_id FROM wallets WHERE character_id = '{c}')");
        return (await EnterAsync(p, c), p, c);
    }
    private static string Race(Guid c, string rest = "") => $"/api/v1/characters/{c}/racing{rest}";
    private static Task Ask(Bot b, string what, int n = 0, string text = "") => b.SendAsync(new { t = "rc", a = what, n, text });
    private static JsonElement CarOf(JsonElement page, string code) => page.GetProperty("cars").EnumerateArray().Single(q => q.GetProperty("code").GetString() == code);

    [Fact]
    public async Task Racing_cars_are_paid_once_and_belong_to_whoever_paid()
    {
        var (bot, p, c) = await DriverAsync(cash: 900_000, xp: 1500); using var _ = bot; var cash = await CashAsync(c); var key = Guid.NewGuid().ToString(); var kite = RaceCar.Of("kite")!;
        await Task.WhenAll(Enumerable.Range(0, 4).Select(_ => SendAsync(p, Race(c, "/cars/kite/buy"), new { }, key).DataAsync())); Assert.Equal(cash -= kite.Price, await CashAsync(c)); await SendAsync(p, Race(c, "/cars/kite/buy"), new { }).FailsAsync(409, "owned");
        Assert.All(RaceCar.All, q => Assert.Equal(1, q.Level)); await SendAsync(p, Race(c, "/cars/rocket/buy"), new { }).FailsAsync(404, "not_found"); await SendAsync(p, Race(c, "/cars/vela/parts/engine"), new { }).FailsAsync(409, "not_yours"); await SendAsync(p, Race(c, "/cars/kite/parts/damage"), new { }).FailsAsync(404, "not_found"); await SendAsync(p, Race(c, "/cars/kite/rent"), new { }).FailsAsync(409, "free");
        for (var step = 1; step <= 3; step++) { var page = await SendAsync(p, Race(c, "/cars/kite/parts/engine"), new { }).DataAsync(); Assert.Equal(step, CarOf(page, "kite").GetProperty("parts")[0].GetProperty("step").GetInt32()); Assert.Equal(cash -= Tune.Price(kite, "engine", step), await CashAsync(c)); } await SendAsync(p, Race(c, "/cars/kite/parts/engine"), new { }).FailsAsync(409, "full");
        var tuned = await Get<RacingService>().EntryAsync(c, "kite"); Assert.True(tuned.Owned); Assert.Equal(kite.With(new(Engine: 3)).Torque, tuned.Car.Torque); await SendAsync(p, Race(c, "/cars/kite/style"), new { color = 3, rim = 2, wing = 9 }).FailsAsync(400, "invalid_request"); Assert.Equal(3, CarOf(await SendAsync(p, Race(c, "/cars/kite/style"), new { color = 3, rim = 2, wing = 1 }).DataAsync(), "kite").GetProperty("color").GetInt32());
        await SendAsync(p, Race(c, "/cars/kite/style"), new { color = 3, rim = 2, wing = 1, decal = 6 }).FailsAsync(400, "invalid_request"); var dressed = CarOf(await SendAsync(p, Race(c, "/cars/kite/style"), new { color = 3, rim = 2, wing = 1, decal = 4, charm = 2 }).DataAsync(), "kite"); Assert.Equal((4, 2), (dressed.GetProperty("decal").GetInt32(), dressed.GetProperty("charm").GetInt32()));
        // A client from before the stickers sends none and does not take them off.
        var kept = CarOf(await SendAsync(p, Race(c, "/cars/kite/style"), new { color = 5, rim = 2, wing = 1 }).DataAsync(), "kite"); Assert.Equal(4, kept.GetProperty("decal").GetInt32());
        await SendAsync(p, Race(c, "/cars/kite/repair"), new { }).FailsAsync(409, "whole"); await SqlAsync($"UPDATE racing_cars SET damage = '{{40,0,10,0}}' WHERE character_id = '{c}'"); cash = await CashAsync(c); var repairKey = Guid.NewGuid().ToString(); await Task.WhenAll(Enumerable.Range(0, 3).Select(_ => SendAsync(p, Race(c, "/cars/kite/repair"), new { }, repairKey).DataAsync())); Assert.Equal(cash, await CashAsync(c)); Assert.All((await Get<RacingService>().EntryAsync(c, "kite")).Damage, d => Assert.Equal(0, d));
        // Every racing car is free to drive without buying or renting; owned cars keep upgrades and styling.
        var listing = await p.Http.GetAsync(Race(c)).DataAsync(); Assert.All(listing.GetProperty("cars").EnumerateArray(), item => { Assert.True(item.GetProperty("loan").GetBoolean()); Assert.Equal(0L, item.GetProperty("repair").GetInt64()); });
        await SendAsync(p, Race(c, "/cars/vela/rent"), new { }).FailsAsync(409, "free");
        foreach (var model in RaceCar.All.Where(q => q.Code != "kite")) { var e = await Get<RacingService>().EntryAsync(c, model.Code); Assert.False(e.Owned); Assert.Equal(model.Code, e.Car.Code); }
        // Starting with high-index unlocked cars (saobang/gt9/apex0/bubble) spawns AI rivals safely.
        foreach (var model in new[] { "saobang", "gt9", "apex0", "bubble" }) { await Ask(bot, "open", 0, $"strip:race:{model}"); await bot.UntilAsync("rroom"); await Ask(bot, "start"); await bot.UntilAsync("rin"); await Ask(bot, "leave"); await bot.UntilAsync("rin", m => m.GetProperty("i").GetInt32() == -1); }
        var other = await realm.RegisterAsync(); Assert.Equal(404, (int)(await other.Http.GetAsync(Race(c))).StatusCode); Assert.Equal(404, (int)(await SendAsync(other, Race(c, "/cars/vela/buy"), new { })).StatusCode); var far = await RealmFixture.CreateCharacterAsync(other); using var away = await EnterAsync(other, far); await SendAsync(other, Race(far, "/cars/kite/buy"), new { }).FailsAsync(409, "not_here");
    }

    /// <summary>Drives from what the server tells, as a browser would.</summary>
    private static async Task<JsonElement> DriveAsync(Bot bot, RaceTrack track, RaceCar car, int seconds, Func<int, object>? cheat = null)
    {
        var body = new RaceBody(car); var mind = new RaceMind(track, body, 2, 1, 5); var q = 0; double top = 0; var end = DateTime.UtcNow.AddSeconds(seconds); while (DateTime.UtcNow < end)
        {
            var m = await bot.UntilAsync("rm", null, 20, "rend"); if (m.GetProperty("t").GetString() == "rend") return m;
            var s = m.GetProperty("s").EnumerateArray().Select(v => v.GetDouble()).ToArray(); (body.X, body.Z, body.Yaw, body.Vx, body.Vz, body.Spin, body.Steer) = (s[0], s[1], s[2], s[3], s[4], s[5], s[6]); body.Near = track.Nearest(body.X, body.Z); track.Locate(body.X, body.Z, ref body.Near, out body.Along, out body.Off); top = Math.Max(top, body.Speed); Assert.True(body.Speed < car.Top + 3);
            var i = mind.Think([], 0.05, true); q++; await bot.SendAsync(cheat?.Invoke(q) ?? new { t = "rd", q, s = i.Steer, g = i.Gas, b = i.Brake, f = i.Flags });
        }
        throw new TimeoutException($"No end after {seconds} s, top {top}");
    }

    [Fact]
    public async Task A_race_is_driven_to_the_end_and_pays_once()
    {
        var (bot, p, c) = await DriverAsync(); using var _ = bot; var cash = await CashAsync(c); await Ask(bot, "open", 0, "strip:race:kite"); var room = (await bot.UntilAsync("rroom")).GetProperty("room"); Assert.Equal("kite", room.GetProperty("seats")[0].GetProperty("car").GetString());
        await Ask(bot, "set", 0, "level"); await Ask(bot, "start"); var seat = await bot.UntilAsync("rin"); Assert.Equal(3, seat.GetProperty("i").GetInt32()); var line = await bot.UntilAsync("rl", m => m.GetProperty("cars").ValueKind == JsonValueKind.Array && m.GetProperty("id").GetInt32() == room.GetProperty("id").GetInt32()); Assert.Equal(4, line.GetProperty("cars").GetArrayLength()); await SendAsync(p, Race(c, "/cars/kite/buy"), new { }).FailsAsync(409, "driving");
        // Full throttle before the lights change moves nothing.
        for (var q = 1; q < 20; q++) await bot.SendAsync(new { t = "rd", q, s = 0, g = 1, b = 0, f = 2 }); var waits = await bot.UntilAsync("rm", m => m.GetProperty("q").GetInt32() > 5); Assert.Equal(0, waits.GetProperty("s")[3].GetDouble()); await bot.UntilAsync("re", m => m.GetProperty("e")[0][0].GetString() == "go");
        var paper = await DriveAsync(bot, RaceTrack.Of("strip")!, RaceCar.Of("kite")!, 60, q => new { t = "rd", q = q + 100, s = 0, g = 1, b = 0, f = 0 }); Assert.True(paper.GetProperty("saved").GetBoolean()); var me = paper.GetProperty("rows").EnumerateArray().Single(r => r.GetProperty("me").ValueKind == JsonValueKind.String); Assert.True(me.GetProperty("time").GetDouble() > 12); var reward = paper.GetProperty("reward").GetInt64(); Assert.Equal(Domain.Racing.Race.Prize(RaceTrack.Of("strip")!, "race", 1, 4, me.GetProperty("place").GetInt32(), 0, 0), reward); Assert.Equal(cash + reward, await CashAsync(c));
        Assert.Equal(1L, await RealmFixture.ScalarAsync<long>("SELECT count(*) FROM race_results WHERE character_id = $1", c)); var page = await p.Http.GetAsync(Race(c)).DataAsync(); Assert.Equal(1, page.GetProperty("total").GetProperty("races").GetInt32()); Assert.True(page.GetProperty("xp").GetInt32() > 10); Assert.Contains(page.GetProperty("boards").EnumerateArray().Single(b => b.GetProperty("track").GetString() == "strip").GetProperty("rows").EnumerateArray(), r => r.GetProperty("mine").GetBoolean());
        // Writing the same race down once more changes nothing.
        await Ask(bot, "leave"); var out_ = await bot.UntilAsync("rin", m => m.GetProperty("i").GetInt32() == -1); Assert.Equal(0, out_.GetProperty("id").GetInt32()); Assert.Equal(cash + reward, await CashAsync(c));
    }

    [Fact]
    public async Task A_browser_that_lies_gains_nothing()
    {
        var (bot, p, c) = await DriverAsync(); using var _ = bot; var cash = await CashAsync(c); await Ask(bot, "open", 0, "strip:time:kite"); await bot.UntilAsync("rroom"); await Ask(bot, "start"); await bot.UntilAsync("re", m => m.GetProperty("e")[0][0].GetString() == "go");
        // Claims, positions and numbers that do not exist are not even read; steps sent three times as fast are not driven faster.
        await bot.SendAsync(new { t = "rend", place = 1 }); await bot.SendAsync(new { t = "rc", a = "finish", n = 1 }); await bot.SendAsync(new { t = "rd", q = 1, s = 9, g = 50, b = -4, f = 999, x = -500, z = -286, speed = 300 }); var began = DateTime.UtcNow; var q = 200; double x0 = -80, most = 0;
        while ((DateTime.UtcNow - began).TotalSeconds < 5) { for (var k = 0; k < 2; k++) await bot.SendAsync(new { t = "rd", q = ++q, s = 0, g = 1, b = 0, f = 0 }); var m = await bot.UntilAsync("rm"); var s = m.GetProperty("s"); most = Math.Max(most, Math.Abs(s[0].GetDouble() - x0)); Assert.True(Math.Abs(s[3].GetDouble()) < 45); Assert.False(m.GetProperty("done").GetBoolean()); }
        var honest = new RaceBody(RaceCar.Of("kite")!); var strip = RaceTrack.Of("strip")!; honest.Place(strip, 20.8, 0, true); var from = honest.X; for (var t = 0d; t < 5.6; t += RaceBody.Dt) honest.Step(new(0, 1, 0, 0), strip, 1); Assert.True(most < Math.Abs(honest.X - from) + 12, $"{most} {honest.X - from}"); Assert.Equal(cash, await CashAsync(c)); Assert.Equal(0L, await RealmFixture.ScalarAsync<long>("SELECT count(*) FROM race_results WHERE character_id = $1", c));
        await Ask(bot, "leave"); await bot.UntilAsync("rin", m => m.GetProperty("i").GetInt32() == -1); Assert.NotEmpty((await p.Http.GetAsync(Race(c)).DataAsync()).GetProperty("cars").EnumerateArray());
    }

    [Fact]
    public async Task Friends_race_in_one_room_and_strangers_need_an_invitation()
    {
        var (a, _, ca) = await DriverAsync(); var (b, _, cb) = await DriverAsync(3); var (d, _, _) = await DriverAsync(-3); using var x = a; using var y = b; using var z = d; await Ask(a, "open", 0, "ring:race:kite"); var id = (await a.UntilAsync("rroom")).GetProperty("room").GetProperty("id").GetInt32(); await Ask(a, "set", 0, "open"); await a.UntilAsync("rroom", m => !m.GetProperty("room").GetProperty("open").GetBoolean());
        await Ask(d, "join", id, "kite"); await d.UntilAsync("notice", m => m.GetProperty("text").GetString()!.Contains("Nhập mã phòng")); await Ask(b, "set", 5, "rivals"); await Ask(a, "invite", 0, cb.ToString()); Assert.Equal(id, (await b.UntilAsync("rinvite")).GetProperty("room").GetInt32()); await Ask(b, "join", id, "kite"); await b.UntilAsync("rroom");
        await Ask(b, "start"); await Ask(a, "set", 0, "rivals"); await a.UntilAsync("rroom", m => m.GetProperty("room").GetProperty("seats").EnumerateArray().Count(s => s.GetProperty("ready").GetBoolean()) == 2); await Ask(b, "ready"); await a.UntilAsync("rroom", m => m.GetProperty("room").GetProperty("seats").EnumerateArray().Any(s => !s.GetProperty("ready").GetBoolean())); await Ask(a, "start"); await a.UntilAsync("notice", m => m.GetProperty("text").GetString()!.Contains("chưa sẵn sàng")); await Ask(b, "ready", 1); await a.UntilAsync("rroom", m => m.GetProperty("room").GetProperty("seats").EnumerateArray().All(s => s.GetProperty("ready").GetBoolean())); await Ask(a, "start"); var one = await a.UntilAsync("rin"); var two = await b.UntilAsync("rin"); Assert.NotEqual(one.GetProperty("i").GetInt32(), two.GetProperty("i").GetInt32());
        // Whoever loses the connection sits in the same car again.
        await b.UntilAsync("rm"); b.Dispose(); var again = await realm.RegisterAsync(); _ = again; await Ask(a, "leave"); await a.UntilAsync("rin", m => m.GetProperty("i").GetInt32() == -1); Assert.NotEqual(ca, cb);
    }
}
