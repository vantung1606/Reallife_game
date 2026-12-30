using System.Text.Json;
using Dapper;
using Npgsql;
using Realm.Api.Characters;

namespace Realm.Api.Common;

/// <summary>Extracts persistable player notices from real-time messages and serves the player's notification inbox.</summary>
public static class NoticeStore
{
    public const int MaxLength = 300, PageSize = 40;
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public sealed record Entry(string Text, string? App);

    /// <summary>Returns a compact inbox entry for meaningful player events, or null for transient/state messages.</summary>
    public static Entry? Extract(object message)
    {
        if (message is byte[]) return null;
        try
        {
            var e = JsonSerializer.SerializeToElement(message, Json);
            if (e.ValueKind != JsonValueKind.Object || !e.TryGetProperty("t", out var tProp)) return null;
            var t = tProp.GetString();
            return t switch
            {
                "notice" => Str(e, "text") is { Length: > 0 } text ? new(Clip(text), GuessApp(text)) : null,
                "feat" => Str(e, "name") is { Length: > 0 } name ? new(Clip($"Thành tựu mới: {name}."), "feats") : null,
                "reward" => ExtractReward(e),
                "social" => ExtractSocial(e),
                _ => null
            };
        }
        catch { return null; }
    }

    private static Entry? ExtractReward(JsonElement e)
    {
        if (!e.TryGetProperty("amount", out var amt) || !amt.TryGetInt64(out var cents)) return null;
        var title = Str(e, "title") ?? "";
        var from = (Str(e, "from") ?? "quà của khu phố").ToLowerInvariant();
        return new(Clip($"+{cents / 100m:0.##} RC, {from}: {title}."), "quests");
    }

    private static Entry? ExtractSocial(JsonElement e)
    {
        var kind = Str(e, "kind");
        var name = Str(e, "name") ?? "Ai đó";
        return kind switch
        {
            "request" => new(Clip($"{name} muốn kết bạn với bạn."), "friends"),
            "accepted" => new(Clip($"{name} đã đồng ý kết bạn."), "friends"),
            "invite" => new(Clip($"{name} mời bạn tới nhà chơi."), "friends"),
            "message" => new(Clip($"{name}: {(e.TryGetProperty("more", out var more) && more.ValueKind == JsonValueKind.Object ? Str(more, "text") ?? "" : "")}"), "messages"),
            _ => null
        };
    }

    private static string? GuessApp(string text)
    {
        if (text.Contains("Xem ở Chợ", StringComparison.OrdinalIgnoreCase) || text.StartsWith("Đã bán ", StringComparison.OrdinalIgnoreCase) || text.Contains("tặng bạn ", StringComparison.OrdinalIgnoreCase)) return "market";
        if (text.Contains("hạng ", StringComparison.OrdinalIgnoreCase) && text.Contains("tuần trước", StringComparison.OrdinalIgnoreCase)) return "city";
        if (text.Contains("cửa hàng", StringComparison.OrdinalIgnoreCase) || text.Contains("Nhân viên của ", StringComparison.OrdinalIgnoreCase) || text.Contains("đóng cửa vì không đủ", StringComparison.OrdinalIgnoreCase)) return "business";
        return null;
    }

    private static string? Str(JsonElement e, string name) => e.TryGetProperty(name, out var p) && p.ValueKind == JsonValueKind.String ? p.GetString() : null;
    private static string Clip(string text) => text.Length <= MaxLength ? text : text[..(MaxLength - 1)] + "…";

    public static async Task SaveAsync(NpgsqlDataSource source, Guid characterId, Entry entry)
    {
        await using var db = await source.OpenConnectionAsync();
        await db.ExecuteAsync("INSERT INTO notifications(character_id, text, app) VALUES (@characterId, @Text, @App)", new { characterId, entry.Text, entry.App });
    }

    public static void MapNotices(this RouteGroupBuilder api)
    {
        var me = api.MapGroup("/characters/{id:guid}/notices");
        me.MapGet("", async (Guid id, NpgsqlDataSource source, HttpContext h) =>
        {
            await using var db = await source.OpenConnectionAsync();
            await CharacterService.EnsureOwnedAsync(db, h.User.UserId(), id);
            var items = await db.QueryAsync("SELECT id, text, app, read_at IS NOT NULL AS read, created_at AS \"createdAt\" FROM notifications WHERE character_id = @id ORDER BY id DESC LIMIT @PageSize", new { id, PageSize });
            var unread = await db.ExecuteScalarAsync<int>("SELECT count(*)::int FROM notifications WHERE character_id = @id AND read_at IS NULL", new { id });
            return Reply.Ok(new { items, unread });
        });
        me.MapPost("/read", async (Guid id, NpgsqlDataSource source, HttpContext h) =>
        {
            await using var db = await source.OpenConnectionAsync();
            await CharacterService.EnsureOwnedAsync(db, h.User.UserId(), id);
            await db.ExecuteAsync("UPDATE notifications SET read_at = now() WHERE character_id = @id AND read_at IS NULL", new { id });
            return Reply.Ok(null);
        });
    }
}
