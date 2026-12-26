using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Realm.Domain;

namespace Realm.IntegrationTests;

/// <summary>Trouble in the streets, the numbers 113, 114 and 115, and what people know.</summary>
public sealed partial class WorkTests
{
    private static Task<HttpResponseMessage> CallAsync(Player p, Guid c, string service) => p.Http.PostAsJsonAsync($"/api/v1/characters/{c}/emergency", new { service });
    /// <summary>The line is busy for three seconds of the simulation, which are longer than three seconds on a busy computer.</summary>
    private static async Task<string?> CallAgainAsync(Player p, Guid c, string service)
    {
        for (var i = 0; ; i++) { await Task.Delay(500); var answer = (await CallAsync(p, c, service).DataAsync()).GetProperty("outcome").GetString(); if (answer != "wait" || i > 30) return answer; }
    }

    [Fact]
    public async Task Who_calls_the_right_number_is_thanked_once_help_has_come()
    {
        var settings = realm.App.Services.GetRequiredService<IConfiguration>(); var (bot, p, c) = await ArriveAsync(Map.Lots.Single(l => l.Kind == "bank")); using var _b = bot; var cash = await CashAsync(c); var respect = await StatAsync(c, "reputation");
        await bot.SendAsync(new { t = "quest", a = "stop" }); settings["Realm:IncidentKind"] = "quarrel"; settings["Realm:IncidentSeconds"] = "1"; JsonElement began; try { began = await bot.UntilAsync("incident", m => m.GetProperty("state").GetString() == "open"); } finally { settings["Realm:IncidentSeconds"] = "0"; }
        Assert.Equal("police", began.GetProperty("service").GetString()); Assert.InRange(Math.Sqrt(Math.Pow(began.GetProperty("x").GetDouble() - bot.X, 2) + Math.Pow(began.GetProperty("z").GetDouble() - bot.Z, 2)), 15, 60);
        var wrong = await CallAsync(p, c, "ambulance").DataAsync(); Assert.Equal("wait", wrong.GetProperty("outcome").GetString()); Assert.Contains("113", wrong.GetProperty("text").GetString()); Assert.Equal("wait", (await CallAsync(p, c, "police").DataAsync()).GetProperty("outcome").GetString());   // the line is busy for a moment
        Assert.Equal("coming", await CallAgainAsync(p, c, "police")); await bot.UntilAsync("incident", m => m.GetProperty("state").GetString() == "coming");
        await bot.UntilAsync("actor", m => m.GetProperty("name").GetString() == "Công an phường" && m.GetProperty("look").GetProperty("items")[0].GetString() == "canh_sat-1", 30); await bot.UntilAsync("incident", m => m.GetProperty("state").GetString() == "helping", 60);
        var over = await bot.UntilAsync("incident", m => m.GetProperty("state").GetString() == "over", 20); Assert.Contains("hòa giải", over.GetProperty("text").GetString()); Assert.Equal(Trouble.Thanks, (await bot.UntilAsync("reward")).GetProperty("amount").GetInt64());
        Assert.Equal(cash + Trouble.Thanks, await CashAsync(c)); Assert.Equal(respect + 1, await StatAsync(c, "reputation")); Assert.Equal("closed", await RealmFixture.ScalarAsync<string>("SELECT status FROM emergency_calls WHERE caller_character_id = $1", c));
        var view = await p.Http.GetAsync($"/api/v1/characters/{c}/emergency").DataAsync(); Assert.Equal(1, view.GetProperty("helped").GetInt32()); var mine = view.GetProperty("recent").EnumerateArray().First(r => r.GetProperty("mine").GetBoolean()); Assert.Equal("resolved", mine.GetProperty("status").GetString());
    }

    [Fact]
    public async Task A_false_call_is_a_warning_first_and_then_a_fine()
    {
        var (bot, p, c) = await ArriveAsync(Map.Lots.Single(l => l.Kind == "police")); using var _b = bot; var cash = await CashAsync(c); var respect = await StatAsync(c, "reputation");
        Assert.Equal("warning", (await CallAsync(p, c, "fire").DataAsync()).GetProperty("outcome").GetString()); Assert.Equal(cash, await CashAsync(c));
        Assert.Equal("fined", await CallAgainAsync(p, c, "fire")); Assert.Equal(cash - Trouble.FalseCall, await CashAsync(c)); Assert.Equal(respect - 1, await StatAsync(c, "reputation"));
        Assert.Equal("paid", await RealmFixture.ScalarAsync<string>("SELECT f.status FROM fines f JOIN violations v ON v.id = f.violation_id WHERE f.character_id = $1 AND v.law_code = 'ORD-01'", c));
        await CallAsync(p, c, "pizza").FailsAsync(400, "invalid_request"); var stranger = await realm.RegisterAsync(); await CallAsync(stranger, c, "police").FailsAsync(404, "not_found"); await stranger.Http.GetAsync($"/api/v1/characters/{c}/emergency").FailsAsync(404, "not_found");
        var away = await RealmFixture.CreateCharacterAsync(stranger); await CallAsync(stranger, away, "police").FailsAsync(409, "not_playing");
    }

    [Theory]
    [InlineData("police", "Công an trực ban", "safe")]
    [InlineData("hospital", "Điều dưỡng", "checkup")]
    [InlineData("city_hall", "Cán bộ tiếp dân", "votes")]
    public async Task People_at_different_counters_say_different_things(string kind, string role, string own)
    {
        var lot = Map.Lots.First(l => l.Kind == kind && l.Building is not null); var (bot, _, _) = await ArriveAsync(lot); using var _b = bot; await bot.EnterAsync(lot); var post = bot.Room!.Staff!.Value;
        int? found = null; for (var i = 0; i < 60 && found is null; i++) found = (await bot.UntilAsync("s")).GetProperty("a").EnumerateArray().Where(a => Math.Abs(a[1].GetDouble() - post.X) + Math.Abs(a[2].GetDouble() - post.Z) < 0.1).Select(a => (int?)a[0].GetInt32()).FirstOrDefault(); var id = Assert.NotNull(found);
        await bot.ToAsync(post.X, post.Z, 2.6); await TalkAsync(bot, id, "hello"); var hello = await bot.UntilAsync("talk"); Assert.Equal(role, hello.GetProperty("role").GetString()); Assert.Contains(own, hello.GetProperty("topics").EnumerateArray().Select(t => t.GetProperty("id").GetString()));
        // Nobody is ever at a loss for an answer.
        var said = new HashSet<string>();
        foreach (var topic in TalkRoles.Questions.Keys.Where(q => q != TalkRoles.Bye)) { await TalkAsync(bot, id, topic); var answer = await bot.UntilAsync("talk"); var text = answer.GetProperty("text").GetString()!; Assert.True(text.Length > 12, topic + ": " + text); said.Add(text); Assert.DoesNotContain("  ", text); }
        Assert.True(said.Count > TalkRoles.Questions.Count - 4);
    }
}
