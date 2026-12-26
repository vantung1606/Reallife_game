using Dapper;
using Npgsql;
using Realm.Api.Common;

namespace Realm.Api.Characters;

public static class CharacterEndpoints
{
    private sealed record Parameter { public string Key { get; init; } = ""; public string Category { get; init; } = ""; public string Unit { get; init; } = ""; public decimal Min { get; init; } public decimal Max { get; init; } public decimal Default { get; init; } public decimal Step { get; init; } }

    public static void MapCharacters(this RouteGroupBuilder api)
    {
        api.MapGet("/character-creator/parameters", async (NpgsqlDataSource source) =>
        {
            await using var db = await source.OpenConnectionAsync();
            return Reply.Ok(await db.QueryAsync<Parameter>("SELECT key, category, unit, min_value AS min, max_value AS max, default_value AS default, step FROM appearance_parameters ORDER BY category, key"));
        }).AllowAnonymous();
        var looks = api.MapGroup("/character-creator/looks");
        looks.MapGet("/", async (SavedLooks s, HttpContext h) => Reply.Ok(await s.ListAsync(h.User.UserId())));
        looks.MapPut("/{place:int}", async (int place, SavedLookRequest r, SavedLooks s, HttpContext h) => { await s.SaveAsync(h.User.UserId(), place, r); return Reply.Ok(await s.ListAsync(h.User.UserId())); });
        looks.MapDelete("/{place:int}", async (int place, SavedLooks s, HttpContext h) => { await s.DropAsync(h.User.UserId(), place); return Reply.Ok(await s.ListAsync(h.User.UserId())); });
        var group = api.MapGroup("/characters");
        group.MapGet("/", async (CharacterService s, HttpContext h) => Reply.Ok(await s.ListAsync(h.User.UserId())));
        group.MapPost("/", async (CreateCharacterRequest r, CharacterService s, HttpContext h) => Reply.Created(await s.CreateAsync(h.User.UserId(), r, h.Ip())));
        group.MapGet("/{id:guid}", async (Guid id, CharacterService s, HttpContext h) => Reply.Ok(await s.GetAsync(h.User.UserId(), id)));
        group.MapPut("/{id:guid}/look", async (Guid id, LookRequest r, CharacterService s, HttpContext h) => Reply.Ok(await s.ChangeLookAsync(h.User.UserId(), id, r)));
        group.MapGet("/{id:guid}/wardrobe", async (Guid id, CharacterService s, HttpContext h) => Reply.Ok(await s.GetWardrobeAsync(h.User.UserId(), id)));
    }
}
