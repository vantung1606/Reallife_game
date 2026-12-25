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
        var group = api.MapGroup("/characters");
        group.MapGet("/", async (CharacterService s, HttpContext h) => Reply.Ok(await s.ListAsync(h.User.UserId())));
        group.MapPost("/", async (CreateCharacterRequest r, CharacterService s, HttpContext h) => Reply.Created(await s.CreateAsync(h.User.UserId(), r, h.Ip())));
        group.MapGet("/{id:guid}", async (Guid id, CharacterService s, HttpContext h) => Reply.Ok(await s.GetAsync(h.User.UserId(), id)));
        group.MapPut("/{id:guid}/appearance", async (Guid id, AppearanceRequest r, CharacterService s, HttpContext h) => { await s.UpdateAppearanceAsync(h.User.UserId(), id, r); return Reply.Ok(await s.GetAsync(h.User.UserId(), id)); });
        group.MapGet("/{id:guid}/wardrobe", async (Guid id, CharacterService s, HttpContext h) => Reply.Ok(await s.GetWardrobeAsync(h.User.UserId(), id)));
        group.MapPut("/{id:guid}/outfits", async (Guid id, OutfitRequest r, CharacterService s, HttpContext h) => Reply.Ok(await s.SaveOutfitAsync(h.User.UserId(), id, r)));
    }
}
