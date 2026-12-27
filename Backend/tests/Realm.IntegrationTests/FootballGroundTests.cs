using System.Net.Http.Json;
using System.Text.Json;
using Realm.Api.Football;
using Realm.Api.Realtime;
using Realm.Api.World;
using Realm.Domain.Football;

namespace Realm.IntegrationTests;

/// <summary>The football ground as a place.</summary>
public sealed partial class WorldTests
{
    [Fact]
    public void The_football_ground_is_free_land_and_everything_in_it_can_be_reached()
    {
        var world = Get<WorldMap>(); var b = SportsGround.Bounds; Assert.All(world.Lots, l => Assert.False(l.Bounds.X0 < b.X1 && l.Bounds.X1 > b.X0 && l.Bounds.Z0 < b.Z1 && l.Bounds.Z1 > b.Z0, l.Code)); Assert.All(world.Roads, r => Assert.False(Math.Min(r.X0, r.X1) - r.Width / 2 < b.X1 && Math.Max(r.X0, r.X1) + r.Width / 2 > b.X0 && Math.Min(r.Z0, r.Z1) - r.Width / 2 < b.Z1 && Math.Max(r.Z0, r.Z1) + r.Width / 2 > b.Z0, r.Name));
        // From the square in the old city on foot, over a grid of half metres.
        var from = (X: (int)(WorldMap.SpawnX * 2), Z: (int)(WorldMap.SpawnZ * 2)); var seen = new HashSet<(int, int)> { from }; var next = new Queue<(int X, int Z)>([from]); while (next.TryDequeue(out var p)) foreach (var (dx, dz) in new[] { (1, 0), (-1, 0), (0, 1), (0, -1) }) { var q = (X: p.X + dx, Z: p.Z + dz); if (q.X < -40 || q.X > 220 || q.Z < -160 || q.Z > 240 || seen.Contains(q)) continue; var (x, z) = world.Resolve(q.X / 2.0, q.Z / 2.0); if (Math.Abs(x - q.X / 2.0) + Math.Abs(z - q.Z / 2.0) > 1e-6) continue; seen.Add(q); next.Enqueue(q); }
        bool Reached(double x, double z) => new[] { 0, 0.5 }.SelectMany(a => new[] { 0, 0.5 }, (a, c) => ((int)Math.Floor((x + a) * 2), (int)Math.Floor((z + c) * 2))).Any(seen.Contains);
        Assert.All(SportsGround.Stations, s => { Assert.True(Reached(s.X, s.Z), s.Label); Assert.Equal(s.Label, SportsGround.StationAt(s.X, s.Z)!.Label); }); Assert.All(SportsGround.Seats, s => { Assert.True(Reached(s.FromX, s.FromZ), $"seat {s}"); Assert.Equal((s.FromX, s.FromZ), world.Resolve(s.FromX, s.FromZ)); });
        // Nobody walks onto a pitch: people come in by the gate, through a room.
        Assert.All(SportsGround.Pitches, p => Assert.False(Reached(p.X, p.Y))); Assert.True(SportsGround.Seats.Count > 150);
    }
}

/// <summary>Renting, buying and playing at the football ground.</summary>
public sealed partial class WorkTests
{
    private async Task<(Bot Bot, Player Player, Guid Character)> FootballerAsync(double dx = 0) { var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); await PlaceAsync(c, 44 + dx, -38.6); return (await EnterAsync(p, c), p, c); }
    private static string Path(Guid c, string rest = "") => $"/api/v1/characters/{c}/football{rest}";
    private static Task Want(Bot b, string what, int n = 0, string text = "") => b.SendAsync(new { t = "fb", a = what, n, text });
    private static object Rental(int pitch, DateTimeOffset? from, int minutes = 60) => new { pitch, minutes, startsAt = from, mode = "friendly", players = 10 };
    private static DateTimeOffset HalfHour(int ahead) { var n = DateTimeOffset.UtcNow; return new DateTimeOffset(n.Year, n.Month, n.Day, n.Hour, 0, 0, TimeSpan.Zero).AddMinutes(30 * (ahead + 2)); }

    [Fact]
    public async Task Things_are_bought_and_borrowed_once_and_worn_only_by_their_owner()
    {
        var (bot, p, c) = await FootballerAsync(); using var _ = bot; var cash = await CashAsync(c); var key = Guid.NewGuid().ToString(); JsonElement Good(JsonElement f, string code) => f.GetProperty("goods").EnumerateArray().Single(g => g.GetProperty("code").GetString() == code);
        var bought = await Task.WhenAll(Enumerable.Range(0, 4).Select(_ => SendAsync(p, Path(c, "/goods/ao_bong_da"), new { rent = false }, key).DataAsync())); Assert.True(Good(bought[0], "ao_bong_da").GetProperty("owned").GetBoolean()); Assert.Equal(cash - 9500, await CashAsync(c)); await SendAsync(p, Path(c, "/goods/ao_bong_da"), new { rent = false }).FailsAsync(409, "owned");
        var lent = await SendAsync(p, Path(c, "/goods/giay_futsal"), new { rent = true }).DataAsync(); var until = Good(lent, "giay_futsal").GetProperty("until").GetDateTime(); Assert.InRange((until - DateTime.UtcNow).TotalMinutes, 118, 121); Assert.False(Good(lent, "giay_futsal").GetProperty("owned").GetBoolean()); lent = await SendAsync(p, Path(c, "/goods/giay_futsal"), new { rent = true }).DataAsync(); Assert.InRange((Good(lent, "giay_futsal").GetProperty("until").GetDateTime() - until).TotalMinutes, 119, 121);
        await SendAsync(p, Path(c, "/goods/bang_co_tay"), new { rent = true }).FailsAsync(409, "not_lent"); await SendAsync(p, Path(c, "/goods/bong_dac_biet"), new { rent = false }).FailsAsync(409, "level"); await SendAsync(p, Path(c, "/goods/no_such"), new { rent = false }).FailsAsync(404, "not_found");
        await p.Http.PutAsJsonAsync(Path(c, "/kit"), new { items = new[] { "ao_bong_da", "giay_futsal" }, number = 7 }).DataAsync(); await p.Http.PutAsJsonAsync(Path(c, "/kit"), new { items = new[] { "gang_thu_mon" }, number = 7 }).FailsAsync(409, "not_yours"); await p.Http.PutAsJsonAsync(Path(c, "/kit"), new { items = new[] { "ao_bong_da" }, number = 0 }).FailsAsync(400, "invalid_request");
        // What was borrowed is gone when the time is over, also from the kit.
        await SqlAsync($"UPDATE character_football_goods SET rented_until = now() - interval '1 second' WHERE character_id = '{c}' AND good_code = 'giay_futsal'"); Assert.Equal(["ao_bong_da"], (await Get<FootballService>().KitAsync(c)).Items);
        // With an almost empty purse nothing is sold, lent or rented out, and nothing is taken.
        await BankAsync(p, c, "deposit", new { amount = await CashAsync(c) - 100 }); await SendAsync(p, Path(c, "/goods/giay_san_co"), new { rent = false }).FailsAsync(409, "insufficient_funds"); await SendAsync(p, Path(c, "/goods/giay_san_co"), new { rent = true }).FailsAsync(409, "insufficient_funds"); await SendAsync(p, Path(c, "/bookings"), Rental(0, HalfHour(30))).FailsAsync(409, "insufficient_funds");
        Assert.Equal(100, await CashAsync(c)); Assert.Equal(0L, await RealmFixture.ScalarAsync<long>("SELECT count(*) FROM pitch_bookings WHERE character_id = $1", c)); Assert.False(Good(await p.Http.GetAsync(Path(c)).DataAsync(), "giay_san_co").GetProperty("owned").GetBoolean());
        // Nobody buys far from the shop, or for somebody else.
        var (far, q, d) = await ArriveAsync(Map.Lots.First(l => l.Kind == "cafe")); using (far) { await SendAsync(q, Path(d, "/goods/ao_tap"), new { rent = false }).FailsAsync(409, "not_here"); await SendAsync(q, Path(c, "/goods/ao_tap"), new { rent = false }).FailsAsync(404, "not_found"); } Assert.Equal(0m, await RealmFixture.ScalarAsync<decimal>("SELECT sum(balance) FROM ledger_accounts"));
    }

    [Fact]
    public async Task A_pitch_is_rented_by_one_person_at_a_time_and_given_back_for_money()
    {
        var (bot, p, c) = await FootballerAsync(); using var _ = bot; var (other, q, d) = await FootballerAsync(1); using var __ = other; var cash = await CashAsync(c); var from = HalfHour(20);
        // Eight people want the same hour at the same moment: one gets it, and only one pays.
        var tries = await Task.WhenAll(Enumerable.Range(0, 8).Select(i => i % 2 == 0 ? SendAsync(p, Path(c, "/bookings"), Rental(1, from)) : SendAsync(q, Path(d, "/bookings"), Rental(1, from.AddMinutes(30))))); Assert.Equal(1, tries.Count(r => r.IsSuccessStatusCode)); Assert.All(tries.Where(r => !r.IsSuccessStatusCode), r => Assert.Equal(409, (int)r.StatusCode)); Assert.Equal(cash * 2 - 7000, await CashAsync(c) + await CashAsync(d));
        await SqlAsync($"UPDATE pitch_bookings SET cancelled_at = now() WHERE character_id IN ('{c}','{d}')"); var before = await CashAsync(c); var key = Guid.NewGuid().ToString(); var made = await Task.WhenAll(Enumerable.Range(0, 3).Select(_ => SendAsync(p, Path(c, "/bookings"), Rental(1, from), key).DataAsync())); var id = made[0].GetProperty("booking").GetGuid(); Assert.All(made, m => Assert.Equal(id, m.GetProperty("booking").GetGuid())); Assert.Equal(before - 7000, await CashAsync(c));
        await SendAsync(q, Path(d, "/bookings"), Rental(1, from.AddMinutes(-30))).FailsAsync(409, "taken"); await SendAsync(p, Path(c, "/bookings"), Rental(1, from.AddMinutes(7))).FailsAsync(400, "invalid_request"); await SendAsync(p, Path(c, "/bookings"), Rental(1, from.AddDays(9))).FailsAsync(409, "too_far"); await SendAsync(p, Path(c, "/bookings"), Rental(1, from.AddHours(4), 45)).FailsAsync(400, "invalid_request"); await SendAsync(p, Path(c, "/bookings"), Rental(7, from.AddHours(4))).FailsAsync(400, "invalid_request");
        await q.Http.GetAsync(Path(c, "/pitches")).FailsAsync(404, "not_found"); await q.Http.DeleteAsync(Path(d, $"/bookings/{id}")).FailsAsync(404, "not_found"); var back = await p.Http.DeleteAsync(Path(c, $"/bookings/{id}")).DataAsync(); Assert.Equal(7000, back.GetProperty("back").GetInt64()); Assert.Equal(before, await CashAsync(c)); await p.Http.DeleteAsync(Path(c, $"/bookings/{id}")).FailsAsync(404, "not_found"); Assert.Equal(before, await CashAsync(c));
        // Given up late, half of the price is lost; after the start nothing comes back.
        await SendAsync(p, Path(c, "/bookings"), Rental(1, from)).DataAsync(); await SqlAsync($"UPDATE pitch_bookings SET starts_at = now() + interval '10 minutes' WHERE character_id = '{c}' AND cancelled_at IS NULL"); id = await RealmFixture.ScalarAsync<Guid>("SELECT id FROM pitch_bookings WHERE character_id = $1 AND cancelled_at IS NULL", c); Assert.Equal(3500, (await p.Http.DeleteAsync(Path(c, $"/bookings/{id}")).DataAsync()).GetProperty("back").GetInt64());
        await SendAsync(p, Path(c, "/bookings"), Rental(1, from)).DataAsync(); await SqlAsync($"UPDATE pitch_bookings SET starts_at = now() - interval '1 minute' WHERE character_id = '{c}' AND cancelled_at IS NULL"); id = await RealmFixture.ScalarAsync<Guid>("SELECT id FROM pitch_bookings WHERE character_id = $1 AND cancelled_at IS NULL", c); await p.Http.DeleteAsync(Path(c, $"/bookings/{id}")).FailsAsync(409, "started");
        // While it is theirs nobody else opens a room on it.
        await Get<FootballService>().RefreshAsync(); await Want(other, "open", 1, "ai"); Assert.Contains("đang thuê", (await other.UntilAsync("notice")).GetProperty("text").GetString()); await Want(bot, "open", 1, "ai"); var room = (await bot.UntilAsync("froom")).GetProperty("room"); Assert.Equal(5, room.GetProperty("minutes").GetInt32()); await Want(bot, "set", 10, "minutes"); Assert.Equal(10, (await bot.UntilAsync("froom")).GetProperty("room").GetProperty("minutes").GetInt32()); await Want(bot, "leave");
        await SqlAsync($"UPDATE pitch_bookings SET cancelled_at = now() WHERE character_id = '{c}'"); await Get<FootballService>().RefreshAsync(); Assert.Equal(0m, await RealmFixture.ScalarAsync<decimal>("SELECT sum(balance) FROM ledger_accounts"));
    }

    [Fact]
    public async Task Two_players_play_a_whole_match_that_is_written_down_once()
    {
        var (bot, p, c) = await FootballerAsync(); using var _ = bot; var (other, q, d) = await FootballerAsync(1); using var __ = other; await Want(bot, "open", 0, "pvp"); Assert.Equal(3, (await bot.UntilAsync("froom")).GetProperty("room").GetProperty("minutes").GetInt32());
        await Want(bot, "set", 15, "minutes"); Assert.Contains("Thuê sân", (await bot.UntilAsync("notice")).GetProperty("text").GetString()); await Want(bot, "start"); Assert.Contains("mỗi đội", (await bot.UntilAsync("notice")).GetProperty("text").GetString());
        await Want(other, "join", 0); var room = (await other.UntilAsync("froom")).GetProperty("room"); Assert.Equal([4, 9], room.GetProperty("seats").EnumerateArray().Select(s => s.GetProperty("place").GetInt32()).Order()); await Want(bot, "start"); Assert.Contains("chưa sẵn sàng", (await bot.UntilAsync("notice")).GetProperty("text").GetString()); await Want(other, "ready", 1); await other.UntilAsync("froom"); await Want(bot, "start");
        Assert.Equal(4, (await bot.UntilAsync("fin")).GetProperty("i").GetInt32()); Assert.Equal(9, (await other.UntilAsync("fin")).GetProperty("i").GetInt32()); var line = await bot.UntilAsync("fl", m => m.GetProperty("k").ValueKind == JsonValueKind.Array && !m.GetProperty("show").GetBoolean()); Assert.Equal(10, line.GetProperty("k").GetArrayLength()); Assert.Equal(c, line.GetProperty("k")[4].GetProperty("key").GetGuid());
        // Running moves the own player at no more than its speed, however much is sent.
        var play = await bot.UntilAsync("f", m => m.GetProperty("g").GetInt32() == 1, 20); for (var i = 1; i <= 40; i++) await bot.SendAsync(new { t = "i", q = i, x = 0, z = 1, p = 3 }); var a = await bot.UntilAsync("fm", m => m.GetProperty("q").GetInt32() > 0); var b = await bot.UntilAsync("fm", m => m.GetProperty("q").GetInt32() >= 30); Assert.InRange(Math.Abs(b.GetProperty("s")[1].GetDouble() - a.GetProperty("s")[1].GetDouble()), 0, 12);
        await Want(bot, "shoot"); await Want(bot, "nonsense"); await bot.SendAsync(new { t = "fb", a = "shoot", power = 5, x = 99, z = "a", curl = -7 }); await Want(bot, "switch"); Assert.NotEqual(4, (await bot.UntilAsync("fin")).GetProperty("i").GetInt32());
        var end = await bot.UntilAsync("fend", null, 150); var id = end.GetProperty("match").GetGuid(); var full = await p.Http.GetAsync(Path(c, $"/matches/{id}")).DataAsync(); Assert.Equal(10, full.GetProperty("players").GetArrayLength()); var score = full.GetProperty("score").EnumerateArray().Select(s => s.GetInt32()).ToArray(); Assert.Equal(score.Sum(), full.GetProperty("players").EnumerateArray().Sum(k => k.GetProperty("goals").GetInt32() + k.GetProperty("own").GetInt32())); Assert.Equal(score.Sum(), full.GetProperty("goals").GetArrayLength());
        Assert.Equal(1L, await RealmFixture.ScalarAsync<long>("SELECT count(*) FROM football_match_players WHERE character_id = $1", c)); Assert.Equal(1, (await q.Http.GetAsync(Path(d, "/matches")).DataAsync()).GetArrayLength()); Assert.Equal(end.GetProperty("xp").GetInt32(), (int)await StatAsync(c, "football_xp")); var (_, s, e) = await FootballerAsync(2); await s.Http.GetAsync(Path(e, $"/matches/{id}")).FailsAsync(404, "not_found");
        // Back at the gate, and the pitch is free for the next.
        await Want(bot, "leave"); var out_ = await bot.UntilAsync("room"); Assert.Equal(SportsGround.Gate(0).X, out_.GetProperty("x").GetDouble()); await Want(other, "leave");
    }

    [Fact]
    public async Task Whoever_loses_the_connection_comes_back_into_the_match()
    {
        var (bot, p, c) = await FootballerAsync(12); await Want(bot, "open", 1, "free"); await bot.UntilAsync("froom"); await Want(bot, "start"); await bot.UntilAsync("fin"); await bot.CloseAsync(); bot.Dispose(); using var again = await ConnectAsync(p, c); Assert.Equal(1, (await again.UntilAsync("fin", null, 10)).GetProperty("p").GetInt32()); Assert.NotEqual(0, (await again.UntilAsync("fl", m => m.GetProperty("p").GetInt32() == 1 && m.GetProperty("k").ValueKind == JsonValueKind.Array, 10)).GetProperty("k").GetArrayLength()); await Want(again, "leave"); Assert.Equal(JsonValueKind.Null, (await again.UntilAsync("froom", m => m.GetProperty("room").ValueKind == JsonValueKind.Null)).GetProperty("room").ValueKind); Assert.NotNull(await RealmFixture.ScalarAsync<double?>("SELECT last_x FROM characters WHERE id = $1", c));
    }
}
