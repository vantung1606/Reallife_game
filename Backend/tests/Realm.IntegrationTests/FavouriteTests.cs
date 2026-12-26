using System.Net;
using System.Text.Json;
using Realm.Api.World;

namespace Realm.IntegrationTests;

public sealed partial class WorkTests
{
    [Fact]
    public async Task Favourite_places_are_private_kept_once_and_limited()
    {
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); var path = $"/api/v1/characters/{c}/favourites"; var lots = Map.Lots.Take(FavouritePlaces.Most + 6).Select(l => l.ParcelId).ToArray();
        async Task<Guid[]> List() => [.. (await p.Http.GetAsync(path).DataAsync()).EnumerateArray().Select(e => e.GetGuid())];
        Assert.Empty(await List()); foreach (var _ in Enumerable.Range(0, 2)) (await p.Http.PutAsync($"{path}/{lots[0]}", null)).EnsureSuccessStatusCode(); Assert.Equal([lots[0]], await List());
        // Many at once: exactly as many as allowed get through.
        var answers = await Task.WhenAll(lots.Skip(1).Select(l => p.Http.PutAsync($"{path}/{l}", null))); Assert.Equal(FavouritePlaces.Most - 1, answers.Count(a => a.IsSuccessStatusCode)); Assert.All(answers.Where(a => !a.IsSuccessStatusCode), a => Assert.Equal(HttpStatusCode.Conflict, a.StatusCode)); Assert.Equal(FavouritePlaces.Most, (await List()).Length);
        (await p.Http.DeleteAsync($"{path}/{lots[0]}")).EnsureSuccessStatusCode(); Assert.DoesNotContain(lots[0], await List()); await p.Http.PutAsync($"{path}/{Guid.NewGuid()}", null).FailsAsync(404, "not_found");
        var stranger = (await realm.RegisterAsync()).Http; await stranger.GetAsync(path).FailsAsync(404, "not_found"); await stranger.PutAsync($"{path}/{lots[0]}", null).FailsAsync(404, "not_found"); await stranger.DeleteAsync($"{path}/{lots[1]}").FailsAsync(404, "not_found");
    }
}
