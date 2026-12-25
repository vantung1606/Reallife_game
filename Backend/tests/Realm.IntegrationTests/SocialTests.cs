using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace Realm.IntegrationTests;

[Collection("realm")]
public sealed class SocialTests(RealmFixture realm)
{
    private async Task<(Player Player, Guid Id, string Name)> SomebodyAsync() { var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); return (p, c, await RealmFixture.ScalarAsync<string>("SELECT name::text FROM characters WHERE id = $1", c)); }
    private static async Task<string> BefriendAsync((Player Player, Guid Id, string Name) who, Guid other) => (await who.Player.Http.PostAsJsonAsync($"/api/v1/characters/{who.Id}/friends", new { characterId = other }).DataAsync(200)).GetProperty("state").GetString()!;
    private static async Task<JsonElement[]> ContactsAsync((Player Player, Guid Id, string Name) who) => [.. (await who.Player.Http.GetAsync($"/api/v1/characters/{who.Id}/contacts").DataAsync(200)).EnumerateArray()];
    private static Task<HttpResponseMessage> WriteAsync((Player Player, Guid Id, string Name) who, Guid other, string text) => who.Player.Http.PostAsJsonAsync($"/api/v1/characters/{who.Id}/messages/{other}", new { text });

    [Fact]
    public async Task Friends_agree_write_and_see_what_is_new()
    {
        var (a, b) = (await SomebodyAsync(), await SomebodyAsync());
        var found = await a.Player.Http.GetAsync($"/api/v1/characters/{a.Id}/people?name={Uri.EscapeDataString(b.Name.ToUpperInvariant())}").DataAsync(200); Assert.Equal(b.Id, found[0].GetProperty("id").GetGuid());
        Assert.Equal(0, (await a.Player.Http.GetAsync($"/api/v1/characters/{a.Id}/people?name={Uri.EscapeDataString(b.Name[..^2])}").DataAsync(200)).GetArrayLength());   // part of a name finds nobody
        Assert.Equal(HttpStatusCode.Conflict, (await WriteAsync(a, b.Id, "chào")).StatusCode); Assert.Equal("outgoing", await BefriendAsync(a, b.Id)); Assert.Equal("outgoing", await BefriendAsync(a, b.Id));
        Assert.Equal("incoming", Assert.Single(await ContactsAsync(b)).GetProperty("state").GetString()); Assert.Equal(HttpStatusCode.Conflict, (await WriteAsync(a, b.Id, "chào")).StatusCode);
        Assert.Equal("friend", await BefriendAsync(b, a.Id)); (await WriteAsync(a, b.Id, "Chào bạn")).EnsureSuccessStatusCode(); (await WriteAsync(a, b.Id, "Đi cà phê không?")).EnsureSuccessStatusCode(); Assert.Equal(HttpStatusCode.BadRequest, (await WriteAsync(a, b.Id, "  ")).StatusCode);
        var contact = Assert.Single(await ContactsAsync(b)); Assert.Equal(2, contact.GetProperty("unread").GetInt32()); Assert.Equal("Đi cà phê không?", contact.GetProperty("lastText").GetString()); Assert.Equal(0, Assert.Single(await ContactsAsync(a)).GetProperty("unread").GetInt32());
        var letters = await b.Player.Http.GetAsync($"/api/v1/characters/{b.Id}/messages/{a.Id}").DataAsync(200); Assert.Equal(["Chào bạn", "Đi cà phê không?"], letters.EnumerateArray().Select(l => l.GetProperty("text").GetString())); Assert.Equal(0, Assert.Single(await ContactsAsync(b)).GetProperty("unread").GetInt32());
        // Nobody else reads or writes in their name.
        var c = await SomebodyAsync(); Assert.NotEqual(HttpStatusCode.OK, (await c.Player.Http.GetAsync($"/api/v1/characters/{a.Id}/messages/{b.Id}")).StatusCode); Assert.NotEqual(HttpStatusCode.OK, (await c.Player.Http.GetAsync($"/api/v1/characters/{a.Id}/contacts")).StatusCode); Assert.Equal(HttpStatusCode.Conflict, (await c.Player.Http.GetAsync($"/api/v1/characters/{c.Id}/messages/{b.Id}")).StatusCode);
        (await a.Player.Http.DeleteAsync($"/api/v1/characters/{a.Id}/friends/{b.Id}")).EnsureSuccessStatusCode(); Assert.Empty(await ContactsAsync(b)); Assert.Equal(HttpStatusCode.Conflict, (await WriteAsync(b, a.Id, "ơ")).StatusCode);
    }

    [Fact]
    public async Task Two_requests_at_once_make_one_friendship()
    {
        var (a, b) = (await SomebodyAsync(), await SomebodyAsync()); var states = await Task.WhenAll(BefriendAsync(a, b.Id), BefriendAsync(b, a.Id)); Assert.Contains("friend", states); Assert.Equal("friend", Assert.Single(await ContactsAsync(a)).GetProperty("state").GetString());
        Assert.Equal(HttpStatusCode.Conflict, (await a.Player.Http.PostAsJsonAsync($"/api/v1/characters/{a.Id}/friends", new { characterId = a.Id })).StatusCode);
    }

    [Fact]
    public async Task Blocking_ends_everything_and_only_the_blocker_can_lift_it()
    {
        var (a, b) = (await SomebodyAsync(), await SomebodyAsync()); await BefriendAsync(a, b.Id); await BefriendAsync(b, a.Id); (await a.Player.Http.PostAsJsonAsync($"/api/v1/characters/{a.Id}/blocks", new { characterId = b.Id })).EnsureSuccessStatusCode();
        Assert.Equal("blocked", Assert.Single(await ContactsAsync(a)).GetProperty("state").GetString()); Assert.Empty(await ContactsAsync(b)); Assert.Equal(HttpStatusCode.Conflict, (await WriteAsync(b, a.Id, "này")).StatusCode);
        Assert.Equal("outgoing", await BefriendAsync(b, a.Id)); Assert.Equal("blocked", Assert.Single(await ContactsAsync(a)).GetProperty("state").GetString());   // looks like any unanswered request, reaches nobody
        (await b.Player.Http.DeleteAsync($"/api/v1/characters/{b.Id}/blocks/{a.Id}")).EnsureSuccessStatusCode(); (await b.Player.Http.DeleteAsync($"/api/v1/characters/{b.Id}/friends/{a.Id}")).EnsureSuccessStatusCode(); Assert.Single(await ContactsAsync(a));
        (await a.Player.Http.DeleteAsync($"/api/v1/characters/{a.Id}/blocks/{b.Id}")).EnsureSuccessStatusCode(); Assert.Empty(await ContactsAsync(a)); Assert.Equal("outgoing", await BefriendAsync(b, a.Id)); Assert.Equal("incoming", Assert.Single(await ContactsAsync(a)).GetProperty("state").GetString());
    }

    [Fact]
    public async Task Reports_reach_the_office_once_and_nobody_else_reads_them()
    {
        var (a, b) = (await SomebodyAsync(), await SomebodyAsync()); Task<HttpResponseMessage> Report(string category) => a.Player.Http.PostAsJsonAsync($"/api/v1/characters/{a.Id}/reports", new { characterId = b.Id, category, reason = "nói bậy" });
        Assert.Equal(HttpStatusCode.BadRequest, (await Report("whatever")).StatusCode); (await Report("insult")).EnsureSuccessStatusCode(); Assert.Equal(HttpStatusCode.Conflict, (await Report("spam")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await b.Player.Http.GetAsync("/api/v1/moderation/reports")).StatusCode);
        await RealmFixture.ExecuteAsync(RealmFixture.OwnerConnection + ";Search Path=realm,public", $"INSERT INTO user_roles(user_id, role_code) SELECT user_id, 'moderator' FROM characters WHERE id = '{a.Id}'");
        var open = (await a.Player.Http.GetAsync("/api/v1/moderation/reports").DataAsync(200)).EnumerateArray().Single(r => r.GetProperty("reason").GetString() == "nói bậy"); (await a.Player.Http.PostAsJsonAsync($"/api/v1/moderation/reports/{open.GetProperty("id").GetGuid()}", new { justified = true })).EnsureSuccessStatusCode();
        Assert.DoesNotContain((await a.Player.Http.GetAsync("/api/v1/moderation/reports").DataAsync(200)).EnumerateArray(), r => r.GetProperty("id").GetGuid() == open.GetProperty("id").GetGuid());
    }
}
