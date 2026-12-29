using Dapper;
using Npgsql;
using Realm.Api.Characters;
using Realm.Api.Common;

namespace Realm.Api.Tutorials;

public sealed record GuideState(string? Status, int Step);

/// <summary>Remembers which guides of the handbook a character has followed, left or skipped. The guides themselves are part of the screens they explain (ui/coach.tsx).</summary>
public sealed class GuideBook(NpgsqlDataSource source)
{
    /// <summary>The guides there are; the same names as GUIDES in ui/guides.ts.</summary>
    public static readonly string[] Codes = ["build", "style", "floor", "speed", "vip", "park", "badminton", "petrol", "bus", "flat", "hotel", "casino", "club", "market", "garden", "billiards"];
    private static readonly string[] states = ["active", "done", "skipped"];
    private sealed record Row { public string Guide { get; init; } = ""; public string Status { get; init; } = ""; public int Step { get; init; } }

    public async Task<object> GetAsync(Guid userId, Guid id)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id);
        var rows = (await db.QueryAsync<Row>("SELECT guide, status, step::int FROM guide_progress WHERE character_id = @id", new { id })).ToDictionary(r => r.Guide);
        return Codes.Select(c => rows.TryGetValue(c, out var r) ? new { code = c, status = r.Status, step = r.Step } : new { code = c, status = "new", step = 0 });
    }
    public async Task SetAsync(Guid userId, Guid id, string code, GuideState s)
    {
        if (!Codes.Contains(code)) throw AppException.NotFound("Guide"); if (!states.Contains(s.Status) || s.Step is < 0 or > 30) throw AppException.Invalid("The state of the guide is not valid.");
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id);
        // Whoever looks at a finished guide once more has still finished it.
        await db.ExecuteAsync("INSERT INTO guide_progress(character_id, guide, status, step) VALUES (@id, @code, @Status, @Step) ON CONFLICT (character_id, guide) DO UPDATE SET status = EXCLUDED.status, step = EXCLUDED.step, updated_at = now() WHERE guide_progress.status <> 'done'", new { id, code, s.Status, s.Step });
    }
}

public static class GuideEndpoints
{
    public static void MapGuides(this RouteGroupBuilder api)
    {
        var me = api.MapGroup("/characters/{id:guid}/guides");
        me.MapGet("/", async (Guid id, GuideBook b, HttpContext h) => Reply.Ok(await b.GetAsync(h.User.UserId(), id)));
        me.MapPut("/{code}", async (Guid id, string code, GuideState s, GuideBook b, HttpContext h) => { await b.SetAsync(h.User.UserId(), id, code, s); return Reply.Ok(null); });
    }
}
