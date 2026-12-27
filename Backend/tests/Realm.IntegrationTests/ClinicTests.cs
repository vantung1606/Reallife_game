using System.Net.Http.Json;
using System.Text.Json;
using Realm.Domain;

namespace Realm.IntegrationTests;

/// <summary>Health and the checkup in three stops.</summary>
public sealed partial class WorkTests
{
    [Fact]
    public async Task A_checkup_goes_from_the_desk_to_the_nurse_to_the_doctor()
    {
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); var hospital = Map.Lots.First(l => l.Kind == "hospital"); var f = hospital.Building!.Footprint;
        await RealmFixture.ExecuteAsync(RealmFixture.OwnerConnection + ";Search Path=realm,public", $"UPDATE character_stats SET value = 30 WHERE character_id = '{c}' AND stat_key = 'health'; UPDATE characters SET last_x = {FormattableString.Invariant($"{(f.X0 + f.X1) / 2}")}, last_z = {FormattableString.Invariant($"{(hospital.Building.Facing > 0 ? f.Z1 + 1.5 : f.Z0 - 1.5)}")} WHERE id = '{c}'");
        async Task<JsonElement> Page() => await p.Http.GetAsync($"/api/v1/characters/{c}/health").DataAsync(200);
        using var me = await ConnectAsync(p, c); Assert.Equal(30, (await me.UntilAsync("hello")).GetProperty("health").GetDouble()); var page = await Page(); Assert.Equal("Đang ốm", page.GetProperty("state").GetString()); Assert.True(page.GetProperty("free").GetBoolean());
        await me.EnterAsync(hospital); Assert.Equal(0, (await me.UntilAsync("clinic")).GetProperty("step").GetInt32());
        async Task Go(string action) { var s = me.Room!.Stations.First(q => q.Action == action); await me.ToAsync(s.X, s.Z, 0.4); await me.SendAsync(new { t = "u" }); }
        await Go("doctor"); Assert.Equal(0, (await me.UntilAsync("clinic")).GetProperty("step").GetInt32());
        async Task<JsonElement> Examine(bool free)
        {
            await Go("register"); Assert.Equal(free, (await me.UntilAsync("clinic", m => m.GetProperty("step").GetInt32() == 1)).GetProperty("periodic").GetBoolean());
            await Go("measure"); await me.UntilAsync("clinic", m => m.GetProperty("step").GetInt32() == 2, 15); await Go("doctor"); return (await me.UntilAsync("clinic", m => m.GetProperty("step").GetInt32() == 3, 15)).GetProperty("result");
        }
        var first = await Examine(true); Assert.Equal(75, first.GetProperty("after").GetDouble(), 1.0); Assert.Equal(0, first.GetProperty("paid").GetInt64());
        var before = await RealmFixture.ScalarAsync<long>($"SELECT a.balance FROM wallets w JOIN ledger_accounts a ON a.id = w.ledger_account_id WHERE w.character_id = '{c}'");
        var second = await Examine(false); Assert.Equal(100, second.GetProperty("after").GetDouble()); Assert.Equal(before - Health.Price, await RealmFixture.ScalarAsync<long>($"SELECT a.balance FROM wallets w JOIN ledger_accounts a ON a.id = w.ledger_account_id WHERE w.character_id = '{c}'"));
        page = await Page(); Assert.Equal(2, page.GetProperty("past").GetArrayLength()); Assert.False(page.GetProperty("free").GetBoolean()); Assert.Equal(404, (int)(await (await realm.RegisterAsync()).Http.GetAsync($"/api/v1/characters/{c}/health")).StatusCode);
    }
    [Fact]
    public async Task A_bench_in_the_street_is_only_for_those_who_stand_beside_it()
    {
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); using var me = await ConnectAsync(p, c); await me.UntilAsync("hello"); double x = me.X, z = me.Z;
        await me.SendAsync(new { t = "bench", x = x + 30, z, yaw = 0 }); await me.SendAsync(new { t = "bench", x = x + 0.6, z, yaw = 1 }); var seat = await me.UntilAsync("seat"); Assert.Equal(x + 0.6, seat.GetProperty("x").GetDouble(), 3); Assert.Equal(x, seat.GetProperty("rise")[0].GetDouble(), 3);
    }
}
