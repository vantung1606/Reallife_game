using System.Text.Json;
using Dapper;
using Npgsql;
using Realm.Api.Common;

namespace Realm.Api.Characters;

public sealed record SavedLookRequest(string? Gender, Dictionary<string, decimal>? Appearance, string[]? Items);

/// <summary>Looks an account keeps for later, for any of its characters. Keeping one gives nobody the clothes in it.</summary>
public sealed class SavedLooks(NpgsqlDataSource source)
{
    public const int Places = 6;
    private const int MostItems = 10;
    private sealed record Row { public int Place { get; init; } public string Gender { get; init; } = ""; public string Parameters { get; init; } = "{}"; public string[] Items { get; init; } = []; }

    public async Task<object> ListAsync(Guid userId)
    {
        await using var db = await source.OpenConnectionAsync();
        return (await db.QueryAsync<Row>("SELECT place::int, gender, parameters::text, items FROM saved_looks WHERE user_id = @userId ORDER BY place", new { userId }))
            .Select(r => new { r.Place, r.Gender, appearance = JsonSerializer.Deserialize<Dictionary<string, decimal>>(r.Parameters), r.Items });
    }

    public async Task SaveAsync(Guid userId, int place, SavedLookRequest request)
    {
        EnsurePlace(place); CharacterService.EnsureGender(request.Gender);
        var items = request.Items?.Distinct().ToArray() ?? []; if (items.Length > MostItems) throw AppException.Invalid($"At most {MostItems} things can be worn.");
        await using var db = await source.OpenConnectionAsync();
        var parameters = await CharacterService.ResolveAppearanceAsync(db, request.Appearance);
        if (await db.ExecuteScalarAsync<int>("SELECT count(*) FROM clothing_items WHERE code = ANY(@items) AND asset_status = 'final'", new { items }) != items.Length) throw AppException.Invalid("Unknown clothes.");
        await db.ExecuteAsync("""
            INSERT INTO saved_looks(user_id, place, gender, parameters, items) VALUES (@userId, @place, @Gender, @parameters::jsonb, @items)
            ON CONFLICT (user_id, place) DO UPDATE SET gender = excluded.gender, parameters = excluded.parameters, items = excluded.items, saved_at = now()
            """, new { userId, place, request.Gender, parameters, items });
    }

    public async Task DropAsync(Guid userId, int place)
    {
        EnsurePlace(place); await using var db = await source.OpenConnectionAsync();
        await db.ExecuteAsync("DELETE FROM saved_looks WHERE user_id = @userId AND place = @place", new { userId, place });
    }

    private static void EnsurePlace(int place) { if (place is < 1 or > Places) throw AppException.NotFound("Place"); }
}
