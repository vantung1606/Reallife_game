using Dapper;
using Npgsql;
using Realm.Api.Characters;
using Realm.Api.Common;
using Realm.Api.Homes;
using Realm.Api.Realtime;

namespace Realm.Api.Social;

/// <summary>Someone the character knows. State: friend, incoming, outgoing or blocked.</summary>
public sealed record Contact { public Guid Id { get; init; } public string Name { get; init; } = ""; public string State { get; init; } = ""; public bool Online { get; init; } public string? LastText { get; init; } public DateTime? LastAt { get; init; } public bool LastMine { get; init; } public int Unread { get; init; } }
public sealed record Letter { public long Id { get; init; } public bool Mine { get; init; } public string Text { get; init; } = ""; public DateTime At { get; init; } }

/// <summary>Friends, private messages, blocking, reports and visits. Every change is told to the other person at once when they play.</summary>
public sealed class SocialService(NpgsqlDataSource source, WorldServer world, HomeService homes, Guests guests, RateLimiter limiter)
{
    public const int MaxFriends = 200, MaxWaiting = 30, Page = 40;
    public static readonly string[] Categories = ["insult", "spam", "cheating", "name", "other"];
    private sealed record Bond { public Guid A { get; init; } public Guid B { get; init; } public Guid RequestedBy { get; init; } public string Status { get; init; } = ""; }
    private static (Guid A, Guid B) Pair(Guid x, Guid y) => string.CompareOrdinal(x.ToString(), y.ToString()) < 0 ? (x, y) : (y, x);
    private static string Channel(Guid x, Guid y) { var (a, b) = Pair(x, y); return $"dm:{a}:{b}"; }
    private void Tell(Guid to, string kind, Guid from, string name, object? more = null) => world.Tell(to, new { t = "social", kind, from, name, more });

    public async Task<IReadOnlyList<Contact>> ContactsAsync(Guid userId, Guid me)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, me);
        // A person who was blocked learns nothing about it.
        var all = await db.QueryAsync<Contact>("""
            SELECT o.id, o.name::text AS name, CASE f.status WHEN 'accepted' THEN 'friend' WHEN 'blocked' THEN 'blocked' ELSE CASE WHEN f.requested_by = @me THEN 'outgoing' ELSE 'incoming' END END AS state,
              m.body AS last_text, m.created_at AS last_at, coalesce(m.sender_character_id = @me, false) AS last_mine,
              CASE WHEN f.status = 'accepted' THEN (SELECT count(*)::int FROM (SELECT 1 FROM chat_messages u WHERE u.channel = c.channel AND u.sender_character_id = o.id AND u.id > coalesce(r.last_read, 0) LIMIT 100) q) ELSE 0 END AS unread
            FROM friendships f JOIN characters o ON o.id = CASE WHEN f.character_a = @me THEN f.character_b ELSE f.character_a END AND o.deleted_at IS NULL
            CROSS JOIN LATERAL (SELECT 'dm:' || f.character_a || ':' || f.character_b AS channel) c
            LEFT JOIN message_reads r ON r.character_id = @me AND r.other_id = o.id
            LEFT JOIN LATERAL (SELECT body, created_at, sender_character_id FROM chat_messages x WHERE x.channel = c.channel AND x.moderated_at IS NULL ORDER BY x.id DESC LIMIT 1) m ON f.status = 'accepted'
            WHERE @me IN (f.character_a, f.character_b) AND (f.status <> 'blocked' OR f.requested_by = @me) ORDER BY m.created_at DESC NULLS LAST, o.name
            """, new { me });
        return [.. all.Select(c => c.State == "friend" ? c with { Online = world.IsPlaying(c.Id) } : c)];
    }

    /// <summary>People are found by their whole name only, so nobody can page through the city.</summary>
    public async Task<IReadOnlyList<(Guid Id, string Name)>> FindAsync(Guid userId, Guid me, string name)
    {
        await limiter.EnsureAsync("find-person", userId.ToString(), 20); await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, me);
        return [.. await db.QueryAsync<(Guid, string)>("""
            SELECT c.id, c.name::text FROM characters c WHERE lower(c.name::text COLLATE "und-x-icu") = lower(@name COLLATE "und-x-icu") AND c.deleted_at IS NULL AND c.user_id <> @userId
              AND NOT EXISTS (SELECT 1 FROM friendships f WHERE f.status = 'blocked' AND f.character_a = least(c.id, @me) AND f.character_b = greatest(c.id, @me)) LIMIT 5
            """, new { name = name.Trim().Normalize(), userId, me })];
    }

    /// <summary>Asks somebody to be friends, or agrees when that person asked first.</summary>
    public async Task<string> BefriendAsync(Guid userId, Guid me, Guid other)
    {
        await limiter.EnsureAsync("befriend", userId.ToString(), 15); await using var db = await source.OpenConnectionAsync(); var (mine, theirs) = await NamesAsync(db, userId, me, other); await using var tx = await db.BeginTransactionAsync();
        await LockAsync(db, me, other); var bond = await BondAsync(db, me, other);
        if (bond is { Status: "blocked" }) { if (bond.RequestedBy == me) throw AppException.Conflict("blocked", "Bạn đang chặn người này. Hãy bỏ chặn trước."); return "outgoing"; }   // the other one is not told
        if (bond is { Status: "accepted" }) return "friend"; if (bond is not null && bond.RequestedBy == me) return "outgoing";
        var (a, b) = Pair(me, other);
        if (await db.ExecuteScalarAsync<int>("SELECT max(n)::int FROM (SELECT count(*) n FROM friendships WHERE status = 'accepted' AND @me IN (character_a, character_b) UNION ALL SELECT count(*) FROM friendships WHERE status = 'accepted' AND @other IN (character_a, character_b)) q", new { me, other }) >= MaxFriends) throw AppException.Conflict("too_many", $"Mỗi người có nhiều nhất {MaxFriends} bạn.");
        if (bond is not null) { await db.ExecuteAsync("UPDATE friendships SET status = 'accepted' WHERE character_a = @a AND character_b = @b", new { a, b }); await tx.CommitAsync(); Tell(other, "accepted", me, mine); return "friend"; }
        if (await db.ExecuteScalarAsync<int>("SELECT count(*)::int FROM friendships WHERE status = 'pending' AND requested_by = @me", new { me }) >= MaxWaiting) throw AppException.Conflict("too_many", "Bạn có quá nhiều lời mời đang chờ trả lời.");
        await db.ExecuteAsync("INSERT INTO friendships(character_a, character_b, requested_by) VALUES (@a, @b, @me)", new { a, b, me }); await tx.CommitAsync(); Tell(other, "request", me, mine); _ = theirs; return "outgoing";
    }
    /// <summary>Ends a friendship, takes back a request or turns one down.</summary>
    public async Task PartAsync(Guid userId, Guid me, Guid other)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, me); var (a, b) = Pair(me, other);
        if (await db.ExecuteAsync("DELETE FROM friendships WHERE character_a = @a AND character_b = @b AND status <> 'blocked'", new { a, b }) > 0) { world.Tell(other, new { t = "social", kind = "changed" }); await ShutOutAsync(userId, other); }
    }
    public async Task BlockAsync(Guid userId, Guid me, Guid other)
    {
        await using var db = await source.OpenConnectionAsync(); await NamesAsync(db, userId, me, other); await using var tx = await db.BeginTransactionAsync(); await LockAsync(db, me, other); var (a, b) = Pair(me, other);
        // Whoever blocked first stays the one who can lift it; for both of them it means the same.
        await db.ExecuteAsync("INSERT INTO friendships(character_a, character_b, requested_by, status) VALUES (@a, @b, @me, 'blocked') ON CONFLICT (character_a, character_b) DO UPDATE SET status = 'blocked', requested_by = @me WHERE friendships.status <> 'blocked'", new { a, b, me });
        await tx.CommitAsync(); world.Mute(me, other, true); world.Tell(other, new { t = "social", kind = "changed" }); await ShutOutAsync(userId, other);
    }
    public async Task UnblockAsync(Guid userId, Guid me, Guid other)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, me); var (a, b) = Pair(me, other);
        if (await db.ExecuteAsync("DELETE FROM friendships WHERE character_a = @a AND character_b = @b AND status = 'blocked' AND requested_by = @me", new { a, b, me }) > 0) world.Mute(me, other, false);
    }

    public async Task<IReadOnlyList<Letter>> LettersAsync(Guid userId, Guid me, Guid other, long? before)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, me); await FriendAsync(db, me, other); var channel = Channel(me, other);
        var page = (await db.QueryAsync<Letter>("SELECT id, sender_character_id = @me AS mine, body AS text, created_at AS at FROM chat_messages WHERE channel = @channel AND moderated_at IS NULL AND (@before::bigint IS NULL OR id < @before) ORDER BY id DESC LIMIT @Page", new { me, channel, before, Page })).Reverse().ToArray();
        if (before is null && page.Length > 0) await db.ExecuteAsync("INSERT INTO message_reads(character_id, other_id, last_read) VALUES (@me, @other, @last) ON CONFLICT (character_id, other_id) DO UPDATE SET last_read = greatest(message_reads.last_read, excluded.last_read)", new { me, other, last = page[^1].Id });
        return page;
    }
    public async Task<Letter> WriteAsync(Guid userId, Guid me, Guid other, string? text)
    {
        text = text?.Trim() ?? ""; if (text.Length is 0 or > 300 || text.Any(c => char.IsControl(c) && c != '\n')) throw AppException.Invalid("A message has 1-300 characters."); text = Community.Words.Clean(text); await limiter.EnsureAsync("message", userId.ToString(), 30);
        await using var db = await source.OpenConnectionAsync(); var (mine, _) = await NamesAsync(db, userId, me, other); await FriendAsync(db, me, other);
        var letter = await db.QuerySingleAsync<Letter>("INSERT INTO chat_messages(channel, sender_character_id, body) VALUES (@channel, @me, @text) RETURNING id, true AS mine, body AS text, created_at AS at", new { channel = Channel(me, other), me, text });
        Tell(other, "message", me, mine, new { letter.Id, letter.Text, letter.At }); return letter;
    }

    public async Task ReportAsync(Guid userId, Guid me, Guid other, string? category, string? reason, string? ip)
    {
        reason = reason?.Trim() ?? ""; if (!Categories.Contains(category) || reason.Length > 500) throw AppException.Invalid("The report is not valid."); await limiter.EnsureAsync("report", userId.ToString(), 5);
        await using var db = await source.OpenConnectionAsync(); await NamesAsync(db, userId, me, other); var about = await db.ExecuteScalarAsync<Guid>("SELECT user_id FROM characters WHERE id = @other", new { other });
        if (await db.ExecuteAsync("INSERT INTO player_reports(reporter_user_id, reported_user_id, category, reason) VALUES (@userId, @about, @category, @reason) ON CONFLICT DO NOTHING", new { userId, about, category, reason }) == 0) throw AppException.Conflict("already_reported", "Bạn đã báo cáo người này, quản lý đang xem.");
        await Audit.WriteAsync(db, userId, "player.report", "character", other.ToString(), ip, new { category });
    }
    private static async Task EnsureOfficerAsync(NpgsqlConnection db, Guid userId) { if (!await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM user_roles WHERE user_id = @userId AND role_code IN ('moderator', 'admin'))", new { userId })) throw AppException.NotFound("Page"); }
    public async Task<object> ReportsAsync(Guid userId)
    {
        await using var db = await source.OpenConnectionAsync(); await EnsureOfficerAsync(db, userId);
        return await db.QueryAsync("SELECT r.id, r.category, r.reason, r.created_at AS at, a.username::text AS reporter, b.username::text AS reported, (SELECT count(*)::int FROM player_reports x WHERE x.reported_user_id = r.reported_user_id) AS total FROM player_reports r JOIN users a ON a.id = r.reporter_user_id JOIN users b ON b.id = r.reported_user_id WHERE r.status = 'open' ORDER BY r.created_at LIMIT 100");
    }
    public async Task CloseReportAsync(Guid userId, Guid report, bool justified, string? ip)
    {
        await using var db = await source.OpenConnectionAsync(); await EnsureOfficerAsync(db, userId); if (await db.ExecuteAsync("UPDATE player_reports SET status = @status WHERE id = @report AND status = 'open'", new { report, status = justified ? "actioned" : "dismissed" }) == 0) throw AppException.NotFound("Report");
        await Audit.WriteAsync(db, userId, "player.report.close", "report", report.ToString(), ip, new { justified });
    }

    /// <summary>Opens one's own front door to a friend for half an hour.</summary>
    public async Task InviteAsync(Guid userId, Guid me, Guid other)
    {
        await limiter.EnsureAsync("invite", userId.ToString(), 15); await using var db = await source.OpenConnectionAsync(); var (mine, theirs) = await NamesAsync(db, userId, me, other); await FriendAsync(db, me, other);
        var lot = await homes.LotAsync(userId) ?? throw AppException.Conflict("no_home", "Bạn chưa có nhà để mời khách."); if (!world.IsPlaying(other)) throw AppException.Conflict("offline", $"{theirs} đang không chơi.");
        guests.Invite(other, lot.ParcelId); var (x, z) = HomeService.Gate(lot); Tell(other, "invite", me, mine, new { x, z, label = $"Nhà của {mine}", minutes = (int)Guests.Lasts.TotalMinutes });
    }
    public async Task ShutOutAsync(Guid userId, Guid? guest = null) { if (await homes.LotAsync(userId) is not { } lot) return; guests.Withdraw(lot.ParcelId, guest); world.SendHome(lot.ParcelId, guest); }

    /// <summary>Everybody a character does not hear, because either of the two wanted it so.</summary>
    public async Task<HashSet<Guid>> MutedAsync(Guid me) { await using var db = await source.OpenConnectionAsync(); return [.. await db.QueryAsync<Guid>("SELECT CASE WHEN character_a = @me THEN character_b ELSE character_a END FROM friendships WHERE status = 'blocked' AND @me IN (character_a, character_b)", new { me })]; }

    private static async Task<(string Mine, string Theirs)> NamesAsync(NpgsqlConnection db, Guid userId, Guid me, Guid other)
    {
        await CharacterService.EnsureOwnedAsync(db, userId, me); var people = (await db.QueryAsync<(Guid Id, string Name, Guid User)>("SELECT id, name::text, user_id FROM characters WHERE id = ANY(@ids) AND deleted_at IS NULL", new { ids = new[] { me, other } })).ToDictionary(p => p.Id);
        if (!people.TryGetValue(other, out var o)) throw AppException.NotFound("Character"); if (o.User == userId) throw AppException.Conflict("yourself", "Đây là nhân vật của chính bạn."); return (people[me].Name, o.Name);
    }
    private static Task LockAsync(NpgsqlConnection db, Guid me, Guid other) => db.ExecuteAsync("SELECT 1 FROM characters WHERE id IN (@me, @other) ORDER BY id FOR NO KEY UPDATE", new { me, other });
    private static async Task<Bond?> BondAsync(NpgsqlConnection db, Guid me, Guid other) { var (a, b) = Pair(me, other); return await db.QuerySingleOrDefaultAsync<Bond>("SELECT character_a AS a, character_b AS b, requested_by, status FROM friendships WHERE character_a = @a AND character_b = @b", new { a, b }); }
    private static async Task FriendAsync(NpgsqlConnection db, Guid me, Guid other) { if (await BondAsync(db, me, other) is not { Status: "accepted" }) throw AppException.Conflict("not_friends", "Hai bạn cần kết bạn trước."); }
}
