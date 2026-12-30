using System.Net.Http.Json;
using System.Net.WebSockets;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Realm.Api.Jobs;
using Realm.Api.World;

namespace Realm.IntegrationTests;

/// <summary>Finds a way through a room with the server's own collision rules.</summary>
internal static class Walk
{
    private const double Cell = 0.15;
    public static Dictionary<(int, int), (int, int)> Explore(Interior room, double x, double z)
    {
        var start = (0, 0); var from = new Dictionary<(int, int), (int, int)> { [start] = start }; var queue = new Queue<(int, int)>([start]);
        while (queue.TryDequeue(out var c)) foreach (var (dx, dz) in new[] { (1, 0), (-1, 0), (0, 1), (0, -1) })
        {
            var n = (c.Item1 + dx, c.Item2 + dz); if (from.ContainsKey(n)) continue; double nx = x + n.Item1 * Cell, nz = z + n.Item2 * Cell; var (rx, rz) = room.Resolve(nx, nz);
            if (Math.Abs(rx - nx) < 1e-9 && Math.Abs(rz - nz) < 1e-9) { from[n] = c; queue.Enqueue(n); }
        }
        return from;
    }
    public static List<(double X, double Z)>? Path(Interior room, double x, double z, double tx, double tz, double near)
    {
        var from = Explore(room, x, z); (double X, double Z) At((int, int) c) => (x + c.Item1 * Cell, z + c.Item2 * Cell); double Away((int, int) c) => Math.Sqrt(Math.Pow(At(c).X - tx, 2) + Math.Pow(At(c).Z - tz, 2));
        var goal = from.Keys.MinBy(Away); if (Away(goal) > near) return null;
        var path = new List<(double, double)>(); for (var c = goal; c != (0, 0); c = from[c]) path.Add(At(c)); path.Reverse(); return path;
    }
}

[Collection("realm")]
public sealed partial class WorkTests(RealmFixture realm, Xunit.Abstractions.ITestOutputHelper output)
{
    private WorldMap Map => realm.App.Services.GetRequiredService<WorldMap>();

    [Fact]
    public void Every_room_fits_its_building_and_every_station_can_be_reached()
    {
        var problems = new List<string>();
        foreach (var lot in Map.Lots.Where(l => l.Building is not null))
        {
            var room = InteriorPlan.For(lot); var f = lot.Building!.Footprint; var b = room.Bounds; var (x, z) = room.Inside;
            if (b.X0 < f.X0 || b.X1 > f.X1 || b.Z0 < f.Z0 || b.Z1 > f.Z1) problems.Add($"{lot.Code} leaves the building");
            if (room.Resolve(x, z) != (x, z) || !room.AtDoor(x, z)) problems.Add($"{lot.Code} {room.Style} {b.Width:0.0}x{b.Depth:0.0}: entrance is blocked");
            if (room.Job is not null && room.Stations.Count(s => s.Action == "work") < 3) problems.Add($"{lot.Code} {room.Style} has too little work");
            foreach (var i in room.Items) if (i.X < b.X0 || i.X > b.X1 || i.Z < b.Z0 || i.Z > b.Z1) problems.Add($"{lot.Code} {room.Style} {b.Width:0.0}x{b.Depth:0.0}: {i.Kind} is in the wall");
            var reached = Walk.Explore(room, x, z);
            foreach (var s in room.Stations) if (!reached.Keys.Any(c => room.StationAt(x + c.Item1 * 0.15, z + c.Item2 * 0.15) == s)) problems.Add($"{lot.Code} {room.Style} {b.Width:0.0}x{b.Depth:0.0}: cannot reach {s.Id} {s.Label} at {s.X - (b.X0 + b.X1) / 2:0.0},{s.Z - (b.Z0 + b.Z1) / 2:0.0}: {string.Join(" ", room.Stations.Select(q => $"{q.Id}{q.Action}"))}");
        }
        Assert.True(problems.Count == 0, $"{problems.Count} problems\n" + string.Join('\n', problems.Take(15)));
    }

    [Fact]
    public void Every_floor_can_be_walked_to_and_its_stairs_and_lift_can_be_reached()
    {
        var problems = new List<string>(); var floors = 0; var kinds = new HashSet<string>();
        // One building of every size and use stands for all that look the same inside.
        foreach (var lot in Map.Lots.Where(l => l.Building is not null).DistinctBy(l => { var r = InteriorPlan.For(l); return (r.Style, Math.Round(r.Bounds.Width, 1), Math.Round(r.Bounds.Depth, 1), r.Storeys?.Count ?? 1); }))
        {
            var count = InteriorPlan.For(lot).Storeys?.Count ?? 1;
            for (var floor = 0; floor < count; floor++)
            {
                var room = InteriorPlan.For(lot, null, floor); var b = room.Bounds; var (x, z) = room.Inside; var name = $"{lot.Code} {room.Style} {b.Width:0.0}x{b.Depth:0.0} floor {floor}/{count}"; floors++; kinds.Add(room.Style);
                if (room.Resolve(x, z) != (x, z)) { problems.Add($"{name}: the landing is blocked"); continue; }
                if (room.Passing(x, z) != 0) problems.Add($"{name}: the landing is on the stairs");
                foreach (var i in room.Items) if (i.X < b.X0 || i.X > b.X1 || i.Z < b.Z0 || i.Z > b.Z1) problems.Add($"{name}: {i.Kind} is in the wall");
                var reached = Walk.Explore(room, x, z).Keys.Select(c => (X: x + c.Item1 * 0.15, Z: z + c.Item2 * 0.15)).ToArray();
                foreach (var st in room.Stations) if (!reached.Any(c => room.StationAt(c.X, c.Z) == st)) problems.Add($"{name}: cannot reach {st.Label}");
                if (floor + 1 < count && !reached.Any(c => room.Passing(c.X, c.Z) > 0)) problems.Add($"{name}: no way up");
                if (floor > 0 && !reached.Any(c => room.Passing(c.X, c.Z) < 0)) problems.Add($"{name}: no way down");
            }
        }
        output.WriteLine($"{floors} floors, {kinds.Count} kinds"); Assert.True(problems.Count == 0, $"{problems.Count} problems\n" + string.Join('\n', problems.GroupBy(q => q.Split(' ')[1] + q[q.IndexOf(':')..]).Select(g => $"{g.Count()} x {g.First()}").Take(40))); Assert.True(floors > 60 && kinds.Count > 14, $"{floors} floors, {kinds.Count} kinds");
    }

    private sealed class Bot(WebSocket socket, WorldMap map) : IDisposable
    {
        public double X, Z; public Interior? Room; private int seq; private readonly byte[] buffer = new byte[256 * 1024];
        public Task SendAsync(object m) => socket.SendAsync(JsonSerializer.SerializeToUtf8Bytes(m), WebSocketMessageType.Text, true, CancellationToken.None);
        /// <param name="types">More kinds of message that will do.</param>
        public async Task<JsonElement> UntilAsync(string type, Func<JsonElement, bool>? match = null, int seconds = 10, params string[] types)
        {
            using var limit = new CancellationTokenSource(TimeSpan.FromSeconds(seconds));
            while (true)
            {
                var n = 0; ValueWebSocketReceiveResult r; do { r = await socket.ReceiveAsync(buffer.AsMemory(n), limit.Token); n += r.Count; } while (!r.EndOfMessage);
                var m = JsonDocument.Parse(Encoding.UTF8.GetString(buffer, 0, n)).RootElement; var t = m.GetProperty("t").GetString();
                if (t is "hello" or "s" or "room") (X, Z) = (m.GetProperty("x").GetDouble(), m.GetProperty("z").GetDouble());
                if ((t == type || types.Contains(t)) && (match is null || match(m))) return m;
            }
        }
        public int Last => seq;
        /// <summary>Walks blindly in one direction, whatever is there.</summary>
        public async Task PushAsync(double dx, double dz, int steps) { for (var k = 0; k < steps; k++) await SendAsync(new { t = "i", q = ++seq, x = dx, z = dz, p = 1 }); }
        /// <summary>Steps short enough for the server's limit on messages.</summary>
        private (double, double)[] Straight(double x, double z) { var n = (int)Math.Ceiling(Math.Sqrt((x - X) * (x - X) + (z - Z) * (z - Z)) / 2); double fx = X, fz = Z; return [.. Enumerable.Range(1, n).Select(i => (fx + (x - fx) * i / n, fz + (z - fz) * i / n))]; }
        public async Task ToAsync(double x, double z, double near = 0.8)
        {
            // Outside, on open ground, the straight line will do.
            foreach (var (px, pz) in Room is null ? Straight(x, z) : Walk.Path(Room, X, Z, x, z, near)!.Where((_, i) => i % 2 == 1))
            {
                var d = Math.Sqrt((px - X) * (px - X) + (pz - Z) * (pz - Z)); for (var k = 0; k < Math.Ceiling(d / 0.17); k++) { await SendAsync(new { t = "i", q = ++seq, x = px - X, z = pz - Z, p = 2 }); }
                var last = seq; await UntilAsync("s", m => m.GetProperty("q").GetInt32() >= last);
            }
        }
        public async Task EnterAsync(Lot lot) { await SendAsync(new { t = "u" }); var m = await UntilAsync("room"); Assert.Equal(JsonValueKind.Object, m.GetProperty("room").ValueKind); Room = InteriorPlan.For(lot); _ = map; }
        public void Continue(int from) => seq = from;
        public async Task CloseAsync() { await socket.CloseAsync(WebSocketCloseStatus.NormalClosure, null, CancellationToken.None); }
        public void Dispose() => socket.Dispose();
    }

    private async Task<(Bot Bot, Player Player, Guid Character)> ArriveAsync(Lot lot, Player? player = null, Guid? character = null)
    {
        var p = player ?? await realm.RegisterAsync(); var c = character ?? await RealmFixture.CreateCharacterAsync(p); var b = lot.Building!; var f = b.Footprint;
        await PlaceAsync(c, (f.X0 + f.X1) / 2, b.Facing > 0 ? f.Z1 + 1 : f.Z0 - 1);
        var ticket = (await p.Http.PostAsJsonAsync("/api/v1/realtime/tickets", new { characterId = c }).DataAsync(201)).GetProperty("ticket").GetString();
        var bot = new Bot(await realm.App.Server.CreateWebSocketClient().ConnectAsync(new($"ws://localhost/ws?ticket={ticket}"), CancellationToken.None), Map); await bot.UntilAsync("hello"); return (bot, p, c);
    }
    private static Task PlaceAsync(Guid c, double x, double z) => RealmFixture.ExecuteAsync(RealmFixture.OwnerConnection + ";Search Path=realm,public", FormattableString.Invariant($"UPDATE characters SET last_x = {x}, last_z = {z} WHERE id = '{c}'"));
    private static Task<long> CashAsync(Guid c) => RealmFixture.ScalarAsync<long>("SELECT a.balance FROM wallets w JOIN ledger_accounts a ON a.id = w.ledger_account_id WHERE w.character_id = $1", c);
    private static Task<decimal> StatAsync(Guid c, string key) => RealmFixture.ScalarAsync<decimal>("SELECT value FROM character_stats WHERE character_id = $1 AND stat_key = $2", c, key);
    private static Task SqlAsync(string sql) => RealmFixture.ExecuteAsync(RealmFixture.OwnerConnection + ";Search Path=realm,public", sql);

    /// <summary>Files in the order of their numbers, as the clerk's task asks.</summary>
    private static int[] Answer(JsonElement task) => [.. task.GetProperty("options").EnumerateArray().Select((o, i) => (Text: o.GetString()!, i)).OrderBy(o => o.Text, StringComparer.Ordinal).Select(o => o.i)];

    [Fact]
    public async Task A_shift_is_done_on_site_and_paid_once_with_tax()
    {
        await SqlAsync("UPDATE job_types SET tasks = 2, task_seconds = 1 WHERE code = 'clerk'");
        var (bot, _, c) = await ArriveAsync(Map.Lots.Single(l => l.Kind == "city_hall")); using var _b = bot; var before = await CashAsync(c);
        await bot.SendAsync(new { t = "w", a = "start" });   // outside: ignored
        await bot.EnterAsync(Map.Lots.Single(l => l.Kind == "city_hall")); await bot.SendAsync(new { t = "w", a = "start" });
        var shift = await bot.UntilAsync("shift");
        await bot.SendAsync(new { t = "u" });   // at the door, not at the workplace: this leaves the building and ends the shift unpaid
        Assert.Equal(JsonValueKind.Null, (await bot.UntilAsync("room")).GetProperty("room").ValueKind); Assert.Equal(before, await CashAsync(c));
        Assert.Equal(0, (await bot.UntilAsync("paid")).GetProperty("gross").GetInt64());
        await bot.EnterAsync(Map.Lots.Single(l => l.Kind == "city_hall")); await bot.SendAsync(new { t = "w", a = "start" }); shift = await bot.UntilAsync("shift");
        for (var k = 0; k < 2; k++)
        {
            var s = bot.Room!.Stations[shift.GetProperty("station").GetInt32()]; await bot.ToAsync(s.X, s.Z); await bot.SendAsync(new { t = "u" });
            var task = await bot.UntilAsync("task"); if (k == 0) { await bot.SendAsync(new { t = "answer", picks = Answer(task).Reverse() }); Assert.False((await bot.UntilAsync("answer")).GetProperty("done").GetBoolean()); }
            await bot.SendAsync(new { t = "answer", picks = Answer(task) }); Assert.True((await bot.UntilAsync("answer")).GetProperty("done").GetBoolean());
            Assert.Equal(1, (await bot.UntilAsync("act")).GetProperty("seconds").GetDouble()); if (k == 0) shift = await bot.UntilAsync("shift");
        }
        var paid = await bot.UntilAsync("paid"); Assert.Equal(1, paid.GetProperty("good").GetInt32()); Assert.Equal(7040, paid.GetProperty("gross").GetInt64()); Assert.Equal(704, paid.GetProperty("tax").GetInt64());   // one of two right the first time: 10% more
        Assert.Equal(before + 6336, await CashAsync(c)); Assert.Equal(86, await StatAsync(c, "energy")); Assert.Equal(10, await StatAsync(c, "career_xp"));
        Assert.Equal(1, await RealmFixture.ScalarAsync<long>("SELECT count(*) FROM salaries s JOIN employment e ON e.id = s.employment_id WHERE e.character_id = $1", c));
    }

    private static HttpRequestMessage Basket(Guid c, string code, int quantity, long total, string key) { var m = new HttpRequestMessage(HttpMethod.Post, $"/api/v1/characters/{c}/bag") { Content = JsonContent.Create(new { items = new[] { new { code, quantity } }, expectedTotal = total }) }; m.Headers.Add("Idempotency-Key", key); return m; }

    [Fact]
    public async Task Food_is_brought_to_the_player_for_a_fee()
    {
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); var before = await CashAsync(c); var key = Guid.NewGuid().ToString();
        HttpRequestMessage Order(string code, int quantity, long total, string k) { var m = new HttpRequestMessage(HttpMethod.Post, $"/api/v1/characters/{c}/bag") { Content = JsonContent.Create(new { items = new[] { new { code, quantity } }, expectedTotal = total, deliver = true }) }; m.Headers.Add("Idempotency-Key", k); return m; }
        var price = (await p.Http.GetAsync($"/api/v1/characters/{c}/bag").DataAsync(200)).EnumerateArray().Single(g => g.GetProperty("code").GetString() == "nuoc_suoi").GetProperty("price").GetInt64();
        Assert.Equal(System.Net.HttpStatusCode.Conflict, (await p.Http.SendAsync(Order("nuoc_suoi", 2, price * 2, key))).StatusCode); Assert.Equal(before, await CashAsync(c));   // the fee is missing
        foreach (var r in await Task.WhenAll(Enumerable.Range(0, 4).Select(_ => p.Http.SendAsync(Order("nuoc_suoi", 2, price * 2 + 500, key))))) r.EnsureSuccessStatusCode();
        Assert.Equal(before - price * 2 - 500, await CashAsync(c)); Assert.Equal(2, (await p.Http.GetAsync($"/api/v1/characters/{c}/bag").DataAsync(200)).EnumerateArray().Single(g => g.GetProperty("code").GetString() == "nuoc_suoi").GetProperty("quantity").GetInt32());
    }

    [Fact]
    public async Task Food_is_bought_at_the_counter_carried_and_used_up()
    {
        var lot = Map.Lots.First(l => l.Kind == "shop" && l.Building is not null); var (bot, p, c) = await ArriveAsync(lot); using var _b = bot; var before = await CashAsync(c); var key = Guid.NewGuid().ToString();
        Assert.Equal(System.Net.HttpStatusCode.Conflict, (await p.Http.SendAsync(Basket(c, "nuoc_suoi", 2, 500, key))).StatusCode);   // on the pavement
        await bot.EnterAsync(lot); Assert.Equal(System.Net.HttpStatusCode.Conflict, (await p.Http.SendAsync(Basket(c, "ca_phe", 1, 700, key))).StatusCode);   // sold in cafés only
        Assert.Equal(System.Net.HttpStatusCode.Conflict, (await p.Http.SendAsync(Basket(c, "nuoc_suoi", 2, 1, key))).StatusCode); Assert.Equal(before, await CashAsync(c));
        foreach (var r in await Task.WhenAll(Enumerable.Range(0, 5).Select(_ => p.Http.SendAsync(Basket(c, "nuoc_suoi", 2, 500, key))))) r.EnsureSuccessStatusCode();
        Assert.Equal(before - 500, await CashAsync(c)); var bag = await p.Http.GetAsync($"/api/v1/characters/{c}/bag").DataAsync(200); Assert.Equal(2, bag.EnumerateArray().Single(g => g.GetProperty("code").GetString() == "nuoc_suoi").GetProperty("quantity").GetInt32());
        Assert.Equal(System.Net.HttpStatusCode.Conflict, (await p.Http.SendAsync(Basket(c, "nuoc_suoi", 19, 4750, Guid.NewGuid().ToString()))).StatusCode); Assert.Equal(before - 500, await CashAsync(c));   // the bag is full: nothing is paid
        var other = await realm.RegisterAsync(); Assert.NotEqual(System.Net.HttpStatusCode.OK, (await other.Http.GetAsync($"/api/v1/characters/{c}/bag")).StatusCode);
        await bot.SendAsync(new { t = "take", code = "nuoc_suoi" }); var needs = await bot.UntilAsync("needs", m => m.GetProperty("v")[1].GetDouble() > 90); Assert.InRange(needs.GetProperty("v")[0].GetDouble(), 70, 81);
        await bot.SendAsync(new { t = "take", code = "com_hop" }); await bot.UntilAsync("act"); Assert.Contains("hết", (await bot.UntilAsync("notice")).GetProperty("text").GetString());
        await bot.CloseAsync(); await Task.Delay(400); Assert.InRange(await StatAsync(c, "hydration"), 90, 100);
    }

    [Fact]
    public async Task A_courier_brings_parcels_to_the_right_door_and_is_paid()
    {
        await SqlAsync("UPDATE job_types SET tasks = 1, task_seconds = 1 WHERE code = 'courier'"); var shop = Map.Lots.First(l => l.Kind == "shop" && l.Building is not null); var (bot, p, c) = await ArriveAsync(shop); using var _b = bot; var before = await CashAsync(c);
        await bot.EnterAsync(shop); await bot.SendAsync(new { t = "w", a = "courier" }); var shift = await bot.UntilAsync("shift"); Assert.Equal(-1, shift.GetProperty("station").GetInt32()); Assert.True(shift.GetProperty("seconds").GetDouble() > 25);
        await bot.SendAsync(new { t = "u" }); Assert.Equal(JsonValueKind.Null, (await bot.UntilAsync("room")).GetProperty("room").ValueKind);   // the way out does not end this shift
        var target = shift.GetProperty("target"); StandAt(c, target.GetProperty("x").GetDouble(), target.GetProperty("z").GetDouble());
        await bot.SendAsync(new { t = "u" }); var paid = await bot.UntilAsync("paid"); Assert.Equal(1, paid.GetProperty("good").GetInt32()); Assert.Equal(7440, paid.GetProperty("gross").GetInt64()); Assert.Equal(before + 7440 - 744, await CashAsync(c)); _ = p;
    }

    /// <summary>Saves a test the walk across town.</summary>
    private void StandAt(Guid character, double x, double z)
    {
        var clients = (System.Collections.Concurrent.ConcurrentDictionary<Guid, Realm.Api.Realtime.Client>)typeof(Realm.Api.Realtime.WorldServer).GetField("clients", System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Instance)!.GetValue(realm.App.Services.GetRequiredService<Realm.Api.Realtime.WorldServer>())!;
        var a = clients.Values.Single(k => k.CharacterId == character).Actor; (a.X, a.Z) = (x, z);
    }

    [Fact]
    public async Task Some_trades_ask_for_experience()
    {
        var c = await RealmFixture.CreateCharacterAsync(await realm.RegisterAsync()); var jobs = realm.App.Services.GetRequiredService<JobService>();
        Assert.Contains("bậc nghề 4", (await Assert.ThrowsAnyAsync<Exception>(() => jobs.StartAsync(c, "nurse_aide"))).Message); await SqlAsync($"UPDATE character_stats SET value = 150 WHERE stat_key = 'career_xp' AND character_id = '{c}'"); Assert.Equal(4, (await jobs.StartAsync(c, "nurse_aide")).Level);
    }

    [Fact]
    public async Task Leaving_the_game_pays_finished_tasks_once_and_the_daily_limit_holds()
    {
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); var userId = await RealmFixture.ScalarAsync<Guid>("SELECT user_id FROM characters WHERE id = $1", c);
        var jobs = realm.App.Services.GetRequiredService<JobService>(); var before = await CashAsync(c); var shift = await jobs.StartAsync(c, "office"); shift.Done = 3;
        await Task.WhenAll(Enumerable.Range(0, 6).Select(_ => jobs.PayAsync(userId, c, shift, 100))); Assert.Equal(before + 3150, await CashAsync(c));
        for (var i = 0; i < 11; i++) { shift = await jobs.StartAsync(c, "office"); shift.Done = 1; await jobs.PayAsync(userId, c, shift, 100); }
        Assert.Contains("12 ca", (await Assert.ThrowsAnyAsync<Exception>(() => jobs.StartAsync(c, "office"))).Message);
    }

    [Fact]
    public async Task Changing_jobs_ends_the_old_contract_and_simultaneous_starts_leave_one()
    {
        var c = await RealmFixture.CreateCharacterAsync(await realm.RegisterAsync()); var jobs = realm.App.Services.GetRequiredService<JobService>();
        await Task.WhenAll(new[] { "office", "barista", "office", "packer", "barista" }.Select(j => jobs.StartAsync(c, j)));
        Assert.Equal(1, await RealmFixture.ScalarAsync<long>("SELECT count(*) FROM employment WHERE character_id = $1 AND ended_at IS NULL", c));
    }

    [Fact]
    public async Task A_meal_costs_money_restores_energy_and_needs_enough_cash()
    {
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); var userId = await RealmFixture.ScalarAsync<Guid>("SELECT user_id FROM characters WHERE id = $1", c); var jobs = realm.App.Services.GetRequiredService<JobService>();
        await SqlAsync($"UPDATE character_stats SET value = 10 WHERE stat_key = 'energy' AND character_id = '{c}'"); var before = await CashAsync(c);
        Assert.Equal(45, await jobs.EatAsync(userId, c, Guid.NewGuid())); Assert.Equal(before - 1500, await CashAsync(c));
        var poor = await RealmFixture.CreateCharacterAsync(p);   // only the first character of an account gets starting money
        Assert.Contains("không đủ tiền", (await Assert.ThrowsAnyAsync<Exception>(() => jobs.EatAsync(userId, poor, Guid.NewGuid()))).Message); Assert.Equal(100, await StatAsync(poor, "energy"));
    }

    [Fact]
    public async Task A_private_home_opens_for_its_owner_only()
    {
        var parcel = await RealmFixture.ScalarAsync<Guid>("SELECT pl.parcel_id FROM property_listings pl JOIN land_parcels p ON p.id = pl.parcel_id JOIN locations l ON l.id = p.location_id WHERE l.kind <> 'plot' AND pl.status = 'active' AND pl.price <= 500000 AND p.zoning_code = 'R1' ORDER BY p.parcel_code DESC LIMIT 1");
        var lot = Map.Lots.Single(l => l.ParcelId == parcel); var (owner, p, c) = await ArriveAsync(lot); using var _o = owner;
        var listing = await RealmFixture.ScalarAsync<Guid>("SELECT id FROM property_listings WHERE parcel_id = $1 AND status = 'active'", parcel); var price = await RealmFixture.ScalarAsync<long>("SELECT price FROM property_listings WHERE id = $1", listing);
        var buy = new HttpRequestMessage(HttpMethod.Post, $"/api/v1/listings/{listing}/purchase") { Content = JsonContent.Create(new { characterId = c, expectedPrice = price }) }; buy.Headers.Add("Idempotency-Key", Guid.NewGuid().ToString()); (await p.Http.SendAsync(buy)).EnsureSuccessStatusCode();
        await owner.SendAsync(new { t = "u" }); Assert.True((await owner.UntilAsync("room")).GetProperty("mine").GetBoolean());
        var (guest, _, _) = await ArriveAsync(lot); using var _g = guest; await guest.SendAsync(new { t = "u" }); Assert.Contains("nhà riêng", (await guest.UntilAsync("notice")).GetProperty("text").GetString());
        // Closing the connection indoors keeps the place in front of the door, not a point inside the walls.
        await owner.CloseAsync(); await Task.Delay(300); var z = await RealmFixture.ScalarAsync<double>("SELECT last_z FROM characters WHERE id = $1", c); Assert.False(z > lot.Building!.Footprint.Z0 && z < lot.Building.Footprint.Z1);
    }

    [Fact]
    public async Task The_owner_walks_through_the_open_door_and_a_stranger_meets_a_shut_one()
    {
        var p = await realm.RegisterAsync(); var h = await RealmFixture.CreateCharacterAsync(p); var home = (await p.Http.GetAsync($"/api/v1/characters/{h}/home").DataAsync(200)).GetProperty("parcelId").GetGuid(); var lot = Map.Lots.Single(l => l.ParcelId == home);
        var f = lot.Building!.Footprint; double door = (f.X0 + f.X1) / 2, line = lot.Building.Facing > 0 ? f.Z1 : f.Z0; double At(double u) => line + lot.Building.Facing * u;
        var (owner, _, _) = await ArriveAsync(lot, p, h); using var _o = owner; var opened = await owner.UntilAsync("door"); Assert.Equal(Map.IndexOf(home), opened.GetProperty("lot").GetInt32()); Assert.True(opened.GetProperty("mine").GetBoolean());
        // Nothing but steps is sent, and no step is longer than a step.
        await owner.ToAsync(door, At(1)); Assert.Equal(1, Math.Abs(owner.Z - line), 1); await owner.PushAsync(0, -lot.Building.Facing, 30); var room = await owner.UntilAsync("room"); Assert.True(room.GetProperty("walk").GetBoolean()); Assert.True(room.GetProperty("mine").GetBoolean()); Assert.InRange((room.GetProperty("z").GetDouble() - line) * lot.Building.Facing, -0.7, -0.3);
        await owner.UntilAsync("s"); await Task.Delay(700); await owner.PushAsync(0, lot.Building.Facing, 60); var street = await owner.UntilAsync("room"); Assert.Equal(JsonValueKind.Null, street.GetProperty("room").ValueKind); Assert.InRange((street.GetProperty("z").GetDouble() - line) * lot.Building.Facing, 0, 0.3);
        // Beside the door there is a wall, and for others the door is one too.
        var (guest, _, _) = await ArriveAsync(lot); using var _g = guest; await guest.ToAsync(door, At(1)); await guest.PushAsync(0, -lot.Building.Facing, 30); await Task.Delay(2500); var stop = await guest.UntilAsync("s", m => m.GetProperty("q").GetInt32() >= guest.Last); Assert.InRange((stop.GetProperty("z").GetDouble() - line) * lot.Building.Facing, 0.34, 0.36);
    }

    [Fact]
    public async Task A_friend_comes_in_when_invited_and_blocked_people_are_not_heard()
    {
        var (hostPlayer, guestPlayer) = (await realm.RegisterAsync(), await realm.RegisterAsync()); var (h, g) = (await RealmFixture.CreateCharacterAsync(hostPlayer), await RealmFixture.CreateCharacterAsync(guestPlayer));
        var home = (await hostPlayer.Http.GetAsync($"/api/v1/characters/{h}/home").DataAsync(200)).GetProperty("parcelId").GetGuid(); var lot = Map.Lots.Single(l => l.ParcelId == home);
        var (host, _, _) = await ArriveAsync(lot, hostPlayer, h); using var _h = host; var (guest, _, _) = await ArriveAsync(lot, guestPlayer, g); using var _g = guest;
        Task<HttpResponseMessage> Post(Player p, Guid me, string what, Guid other) => p.Http.PostAsJsonAsync($"/api/v1/characters/{me}/{what}", new { characterId = other });
        Assert.Equal(System.Net.HttpStatusCode.Conflict, (await Post(hostPlayer, h, "invitations", g)).StatusCode);   // not friends yet
        (await Post(guestPlayer, g, "friends", h)).EnsureSuccessStatusCode(); Assert.Equal("request", (await host.UntilAsync("social")).GetProperty("kind").GetString()); (await Post(hostPlayer, h, "friends", g)).EnsureSuccessStatusCode();
        await guest.SendAsync(new { t = "u" }); Assert.Contains("mời bạn trước", (await guest.UntilAsync("notice")).GetProperty("text").GetString());
        (await Post(hostPlayer, h, "invitations", g)).EnsureSuccessStatusCode(); Assert.Equal(lot.Building!.Facing > 0, (await guest.UntilAsync("social", m => m.GetProperty("kind").GetString() == "invite")).GetProperty("more").GetProperty("z").GetDouble() > lot.Building.Footprint.Z1);
        await guest.SendAsync(new { t = "u" }); Assert.False((await guest.UntilAsync("room")).GetProperty("mine").GetBoolean()); await host.SendAsync(new { t = "u" }); Assert.True((await host.UntilAsync("room")).GetProperty("mine").GetBoolean());
        await guest.SendAsync(new { t = "c", text = "nhà đẹp quá" }); Assert.Equal("nhà đẹp quá", (await host.UntilAsync("chat")).GetProperty("text").GetString());
        (await Post(hostPlayer, h, "blocks", g)).EnsureSuccessStatusCode(); Assert.Equal(JsonValueKind.Null, (await guest.UntilAsync("room")).GetProperty("room").ValueKind);   // blocked: shown the door
        await host.SendAsync(new { t = "u" }); await host.UntilAsync("room"); await guest.SendAsync(new { t = "c", text = "mở cửa" }); await guest.UntilAsync("chat"); await host.SendAsync(new { t = "c", text = "một mình" }); Assert.Equal("một mình", (await host.UntilAsync("chat")).GetProperty("text").GetString());
        await guest.SendAsync(new { t = "u" }); Assert.Contains("nhà riêng", (await guest.UntilAsync("notice", m => m.GetProperty("text").GetString()!.Contains("riêng"))).GetProperty("text").GetString());
    }

    [Fact]
    public async Task Walls_separate_people_and_chat()
    {
        var lot = Map.Lots.Single(l => l.Kind == "bank"); var (inside, _, _) = await ArriveAsync(lot); var (outside, _, _) = await ArriveAsync(lot); using var _i = inside; using var _o = outside; await inside.EnterAsync(lot);
        await inside.SendAsync(new { t = "c", text = "bên trong" }); await inside.UntilAsync("chat"); await outside.SendAsync(new { t = "c", text = "bên ngoài" });
        Assert.Equal("bên ngoài", (await outside.UntilAsync("chat")).GetProperty("text").GetString());
    }
}
