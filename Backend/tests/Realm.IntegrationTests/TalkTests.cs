using System.Text.Json;

namespace Realm.IntegrationTests;

public sealed partial class WorkTests
{
    private static Task TalkAsync(Bot bot, int id, string topic) => bot.SendAsync(new { t = "t", id, topic });

    [Fact]
    public async Task A_resident_answers_with_real_jobs_and_land_and_remembers_the_player()
    {
        var bank = Map.Lots.Single(l => l.Kind == "bank"); var (bot, _, c) = await ArriveAsync(bank); using var _b = bot; await bot.EnterAsync(bank);
        var clerk = await bot.UntilAsync("actor", m => m.GetProperty("npc").GetBoolean()); var id = clerk.GetProperty("id").GetInt32(); var snap = await bot.UntilAsync("s", m => m.GetProperty("a").EnumerateArray().Any(a => a[0].GetInt32() == id));
        // Others may be seen too: people at the desks, or passers-by behind the window. Take the one at the counter.
        var post = bot.Room!.Staff!.Value; var staff = snap.GetProperty("a").EnumerateArray().MinBy(a => Math.Abs(a[1].GetDouble() - post.X) + Math.Abs(a[2].GetDouble() - post.Z)); Assert.InRange(Math.Abs(staff[1].GetDouble() - post.X) + Math.Abs(staff[2].GetDouble() - post.Z), 0, 0.1); id = staff[0].GetInt32();
        await TalkAsync(bot, id, "hello");   // too far away: no answer
        await bot.ToAsync(staff[1].GetDouble(), staff[2].GetDouble(), 2.6);
        await TalkAsync(bot, id, "hello"); var hello = await bot.UntilAsync("talk"); Assert.Contains("chưa gặp nhau", hello.GetProperty("text").GetString()); Assert.True(hello.GetProperty("topics").GetArrayLength() >= 5);
        Assert.Equal(1, await RealmFixture.ScalarAsync<int>("SELECT meetings FROM npc_acquaintances WHERE character_id = $1", c));

        await TalkAsync(bot, id, "work"); var work = await bot.UntilAsync("talk"); Assert.Contains("RC một ca", work.GetProperty("text").GetString());
        await TalkAsync(bot, id, "food"); var place = (await bot.UntilAsync("talk")).GetProperty("goto");
        var kitchen = Map.Lots.Single(l => l.Building is { } k && Math.Abs((k.Footprint.X0 + k.Footprint.X1) / 2 - place.GetProperty("x").GetDouble()) < 0.1 && Math.Abs((k.Facing > 0 ? k.Footprint.Z1 + 2 : k.Footprint.Z0 - 2) - place.GetProperty("z").GetDouble()) < 0.1); Assert.Contains(Realm.Api.World.InteriorPlan.For(kitchen).Stations, s => s.Action == "eat");

        await TalkAsync(bot, id, "land"); var land = await bot.UntilAsync("talk"); var text = land.GetProperty("text").GetString()!; Assert.Contains("rao", text); Assert.True(land.GetProperty("goto").ValueKind == JsonValueKind.Object);
        await TalkAsync(bot, id, "<script>"); await TalkAsync(bot, 999_999, "hello"); await TalkAsync(bot, id, "who"); Assert.Contains(bank.Name!, (await bot.UntilAsync("talk")).GetProperty("text").GetString());

        await SqlAsync($"UPDATE npc_acquaintances SET last_met_at = now() - interval '1 hour' WHERE character_id = '{c}'"); await TalkAsync(bot, id, "hello"); Assert.Contains("Lại gặp bạn", (await bot.UntilAsync("talk")).GetProperty("text").GetString());
    }

    [Fact]
    public async Task Traffic_moves_and_is_sent_to_players()
    {
        var (bot, _, _) = await ArriveAsync(Map.Lots.Single(l => l.Kind == "hospital")); using var _b = bot; var first = new Dictionary<int, double>(); var moved = false;
        for (var i = 0; i < 80 && !moved; i++) foreach (var v in (await bot.UntilAsync("s")).GetProperty("v").EnumerateArray()) { var at = v[1].GetDouble() + v[2].GetDouble(); if (first.TryGetValue(v[0].GetInt32(), out var was)) moved |= Math.Abs(was - at) > 1; else first[v[0].GetInt32()] = at; }
        Assert.True(moved);
    }
}
