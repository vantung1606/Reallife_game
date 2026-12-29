using Dapper;
using Npgsql;
using Realm.Api.Characters;
using Realm.Api.Common;
using Realm.Api.Realtime;

namespace Realm.Api.Community;

public sealed record ClubMove(string Do, string? Name = null, string? Motto = null, int Emblem = 0, bool Open = true, Guid? Who = null, string? Role = null, long Amount = 0);

/// <summary>Clubs and the two rooms where many people talk: the whole city, and one's own club.</summary>
public sealed class ClubService(NpgsqlDataSource source, WorldServer world, RateLimiter limiter)
{
    public const long Price = 50_000; public const int Most = 40, Page = 40;
    private sealed record Seat { public Guid Club { get; init; } public string Name { get; init; } = ""; public string Role { get; init; } = ""; }
    private static Task<Seat?> SeatAsync(NpgsqlConnection db, Guid me) => db.QuerySingleOrDefaultAsync<Seat?>("SELECT o.id AS club, o.name::text AS name, m.role FROM organization_members m JOIN organizations o ON o.id = m.organization_id WHERE m.character_id = @me", new { me });
    private static AppException No(string text) => new(403, "not_allowed", text);

    // ---- Talking ----
    private static async Task<string> ChannelAsync(NpgsqlConnection db, Guid me, string room) => room switch { "city" => "city", "club" => $"club:{(await SeatAsync(db, me) ?? throw AppException.Conflict("no_club", "Bạn chưa vào hội nào.")).Club}", _ => throw AppException.NotFound("Room") };
    public async Task<object> ReadAsync(Guid user, Guid me, string room, long? before)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, user, me); var channel = await ChannelAsync(db, me, room);
        // Whom one has blocked is not heard here either.
        var page = (await db.QueryAsync<(long Id, Guid Who, string Name, string Text, DateTime At)>("SELECT m.id, c.id, c.name::text, m.body, m.created_at FROM chat_messages m JOIN characters c ON c.id = m.sender_character_id WHERE m.channel = @channel AND m.moderated_at IS NULL AND (@before::bigint IS NULL OR m.id < @before) AND NOT EXISTS (SELECT 1 FROM friendships f WHERE f.status = 'blocked' AND f.character_a = least(c.id, @me) AND f.character_b = greatest(c.id, @me)) ORDER BY m.id DESC LIMIT @Page", new { channel, before, me, Page })).Reverse().Select(m => new { id = m.Id, who = m.Who, name = m.Name, text = m.Text, at = m.At, mine = m.Who == me }).ToArray();
        if (before is null && page.Length > 0) await db.ExecuteAsync("INSERT INTO room_reads VALUES (@me, @channel, @last) ON CONFLICT (character_id, channel) DO UPDATE SET last_read = greatest(room_reads.last_read, excluded.last_read)", new { me, channel, last = page[^1].id }); return page;
    }
    public async Task<object> WriteAsync(Guid user, Guid me, string room, string? text)
    {
        text = Words.Clean(text?.Trim() ?? ""); if (text.Length is 0 or > 200 || text.Any(char.IsControl)) throw AppException.Invalid("Tin nhắn dài từ 1 đến 200 chữ."); await limiter.EnsureAsync("room-" + room, user.ToString(), room == "city" ? 8 : 30); await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, user, me); var channel = await ChannelAsync(db, me, room);
        if (await db.ExecuteScalarAsync<bool>("SELECT count(*) >= 2 FROM chat_messages WHERE channel = @channel AND sender_character_id = @me AND body = @text AND created_at > now() - interval '1 minute'", new { channel, me, text })) throw AppException.Conflict("repeated", "Bạn vừa gửi đúng câu này rồi.");
        var (id, at, name) = await db.QuerySingleAsync<(long, DateTime, string)>("WITH m AS (INSERT INTO chat_messages(channel, sender_character_id, body) VALUES (@channel, @me, @text) RETURNING id, created_at) SELECT m.id, m.created_at, c.name::text FROM m, characters c WHERE c.id = @me", new { channel, me, text }); var news = new { t = "said", room, id, who = me, name, text, at };
        if (room == "city") world.TellAll(me, news); else foreach (var other in await MembersAsync(db, Guid.Parse(channel[5..]))) if (other != me) world.Tell(other, news); return new { id, who = me, name, text, at, mine = true };
    }
    private static async Task<Guid[]> MembersAsync(NpgsqlConnection db, Guid club) => (await db.QueryAsync<Guid>("SELECT character_id FROM organization_members WHERE organization_id = @club", new { club })).ToArray();

    // ---- Clubs ----
    private const string Week = "date_trunc('week', now() AT TIME ZONE 'Asia/Ho_Chi_Minh')";
    /// <summary>What everybody did together since Monday, counted from the day each of them joined: shifts and matches two points, fish and trips one.</summary>
    private static async Task<(int Points, int Need, long Amount, bool Paid)> GoalAsync(NpgsqlConnection db, Guid club)
    {
        var (points, people, paid) = await db.QuerySingleAsync<(int, int, bool)>($"""
            WITH m AS (SELECT character_id AS who, greatest(joined_at, {Week} AT TIME ZONE 'Asia/Ho_Chi_Minh') AS since FROM organization_members WHERE organization_id = @club)
            SELECT (coalesce((SELECT 2 * count(*) FROM m JOIN employment e ON e.character_id = m.who JOIN salaries s ON s.employment_id = e.id WHERE s.period_end >= m.since), 0)
              + coalesce((SELECT count(*) FROM m JOIN trips t ON t.character_id = m.who WHERE t.done_at >= m.since), 0) + coalesce((SELECT count(*) FROM m JOIN fish_catches f ON f.caught_by = m.who WHERE f.caught_at >= m.since), 0)
              + coalesce((SELECT 2 * count(*) FROM m JOIN football_match_players p ON p.character_id = m.who JOIN football_matches g ON g.id = p.match_id WHERE g.ended_at >= m.since), 0)
              + coalesce((SELECT 2 * count(*) FROM m JOIN badminton_matches b ON m.who IN (b.character_a, b.character_b) WHERE NOT b.given_up AND b.ended_at >= m.since), 0))::int,
              (SELECT count(*)::int FROM m), EXISTS (SELECT 1 FROM club_goals WHERE organization_id = @club AND week = {Week}::date)
            """, new { club });
        var need = Math.Clamp(people * 20, 30, 240); return (points, need, need * 500L, paid);
    }
    public async Task<object> LookAsync(Guid user, Guid me, string? find)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, user, me); var seat = await SeatAsync(db, me); object? mine = null;
        if (seat is not null)
        {
            var (motto, emblem, open, fund, at) = await db.QuerySingleAsync<(string, int, bool, long, DateTime)>("SELECT o.purpose, o.emblem::int, o.is_open, a.balance, o.created_at FROM organizations o JOIN ledger_accounts a ON a.organization_id = o.id WHERE o.id = @Club", seat);
            var people = (await db.QueryAsync<(Guid Id, string Name, string Role, long Gave)>("SELECT c.id, c.name::text, m.role, coalesce((SELECT sum(-e.amount) FROM ledger_entries e JOIN ledger_transactions t ON t.id = e.transaction_id JOIN wallets w ON w.ledger_account_id = e.account_id WHERE w.character_id = c.id AND t.idempotency_scope = 'club:' || @Club), 0)::bigint FROM organization_members m JOIN characters c ON c.id = m.character_id WHERE m.organization_id = @Club ORDER BY m.role = 'leader' DESC, m.role = 'officer' DESC, c.name", seat)).Select(p => new { id = p.Id, name = p.Name, role = p.Role, gave = Math.Max(0, p.Gave), online = world.IsPlaying(p.Id), me = p.Id == me });
            var waiting = seat.Role == "member" ? [] : (await db.QueryAsync<(Guid Id, string Name)>("SELECT c.id, c.name::text FROM club_waiting w JOIN characters c ON c.id = w.character_id WHERE w.organization_id = @Club ORDER BY w.asked_at LIMIT 40", seat)).Select(p => new { id = p.Id, name = p.Name }).ToArray(); var goal = await GoalAsync(db, seat.Club); mine = new { goal = new { points = goal.Points, need = goal.Need, amount = goal.Amount, paid = goal.Paid }, id = seat.Club, name = seat.Name, role = seat.Role, motto, emblem, open, fund, since = at, people, waiting };
        }
        find = find?.Trim(); var all = (await db.QueryAsync<(Guid Id, string Name, string Motto, int Emblem, bool Open, int People, bool Asked)>("SELECT o.id, o.name::text, o.purpose, o.emblem::int, o.is_open, (SELECT count(*)::int FROM organization_members m WHERE m.organization_id = o.id) AS people, EXISTS (SELECT 1 FROM club_waiting w WHERE w.organization_id = o.id AND w.character_id = @me) FROM organizations o WHERE o.dissolved_at IS NULL AND (@find::text IS NULL OR o.name ILIKE '%' || @find || '%') ORDER BY people DESC, o.name LIMIT 40", new { me, find = string.IsNullOrEmpty(find) ? null : find.Replace("\\", "").Replace("%", "").Replace("_", "") })).Select(c => new { id = c.Id, name = c.Name, motto = c.Motto, emblem = c.Emblem, open = c.Open, people = c.People, asked = c.Asked }).ToArray(); return new { mine, clubs = all, price = Price, most = Most };
    }
    public async Task FoundAsync(Guid user, Guid me, ClubMove m, string key)
    {
        Purse.Key(key); var name = (m.Name ?? "").Trim().Normalize(); var motto = (m.Motto ?? "").Trim(); Check(name, motto, m.Emblem); await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, user, me); await using var tx = await db.BeginTransactionAsync(); await LockAsync(db, me); if (await SeatAsync(db, me) is not null) throw AppException.Conflict("in_club", "Bạn đang ở trong một hội rồi.");
        Guid club; try { club = await db.ExecuteScalarAsync<Guid>("INSERT INTO organizations(name, purpose, founder_character_id, emblem, is_open) VALUES (@name, @motto, @me, @Emblem, @Open) RETURNING id", new { name, motto, me, m.Emblem, m.Open }); } catch (PostgresException e) when (e.SqlState == PostgresErrorCodes.UniqueViolation) { throw AppException.Conflict("name_taken", "Đã có hội mang tên này."); }
        await db.ExecuteAsync("INSERT INTO ledger_accounts(kind, organization_id) VALUES ('club', @club); INSERT INTO organization_members(organization_id, character_id, role) VALUES (@club, @me, 'leader'); DELETE FROM club_waiting WHERE character_id = @me", new { club, me }); if (await Purse.MoveAsync(db, user, $"user:{user}", key, "purchase", $"Lập hội {name}", (await Purse.WalletAsync(db, me), -Price), (await Purse.CityAsync(db), Price)) is null) throw AppException.Conflict("repeated", "Yêu cầu này đã được xử lý."); await tx.CommitAsync();
    }
    private static void Check(string name, string motto, int emblem) { if (name.Length is < 3 or > 28 || name.Any(char.IsControl) || motto.Length > 160 || motto.Any(char.IsControl) || emblem is < 0 or > 11) throw AppException.Invalid("Tên hội dài 3 đến 28 chữ, lời giới thiệu tối đa 160 chữ."); if (!Words.Fits(name) || !Words.Fits(motto)) throw AppException.Invalid("Tên hoặc lời giới thiệu có từ không phù hợp."); }
    private static Task LockAsync(NpgsqlConnection db, Guid id) => db.ExecuteAsync("SELECT pg_advisory_xact_lock(hashtextextended(@id, 11))", new { id = id.ToString() });
    /// <summary>Everything one can do with a club that exists.</summary>
    public async Task ActAsync(Guid user, Guid me, Guid club, ClubMove m, string key)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, user, me); List<(Guid To, string Text)> tell = []; await using var tx = await db.BeginTransactionAsync(); await LockAsync(db, club); var name = await db.ExecuteScalarAsync<string?>("SELECT name::text FROM organizations WHERE id = @club AND dissolved_at IS NULL", new { club }) ?? throw AppException.NotFound("Club"); var seat = await SeatAsync(db, me); var inside = seat?.Club == club; var role = inside ? seat!.Role : ""; var myName = await db.ExecuteScalarAsync<string>("SELECT name::text FROM characters WHERE id = @me", new { me });
        async Task EnterAsync(Guid who) { if (await db.ExecuteScalarAsync<int>("SELECT count(*)::int FROM organization_members WHERE organization_id = @club", new { club }) >= Most) throw AppException.Conflict("full", $"Hội đã đủ {Most} người."); if (await db.ExecuteAsync("INSERT INTO organization_members(organization_id, character_id) VALUES (@club, @who) ON CONFLICT DO NOTHING", new { club, who }) == 0) throw AppException.Conflict("in_club", "Người này đang ở trong một hội rồi."); await db.ExecuteAsync("DELETE FROM club_waiting WHERE character_id = @who", new { who }); }
        async Task<string> OtherAsync() => m.Who is { } w && w != me ? await db.ExecuteScalarAsync<string?>("SELECT role FROM organization_members WHERE organization_id = @club AND character_id = @w", new { club, w }) ?? throw AppException.NotFound("Member") : throw AppException.Invalid("Chọn một người khác trong hội.");
        switch (m.Do)
        {
            case "join": if (seat is not null) throw AppException.Conflict("in_club", "Bạn đang ở trong một hội rồi."); if (await db.ExecuteScalarAsync<bool>("SELECT is_open FROM organizations WHERE id = @club", new { club })) await EnterAsync(me); else { if (await db.ExecuteScalarAsync<int>("SELECT count(*)::int FROM club_waiting WHERE character_id = @me", new { me }) >= 5) throw AppException.Conflict("too_many", "Bạn đang chờ quá nhiều hội."); await db.ExecuteAsync("INSERT INTO club_waiting(organization_id, character_id) VALUES (@club, @me) ON CONFLICT DO NOTHING", new { club, me }); foreach (var o in await db.QueryAsync<Guid>("SELECT character_id FROM organization_members WHERE organization_id = @club AND role <> 'member'", new { club })) tell.Add((o, $"{myName} muốn vào hội {name}.")); } break;
            case "accept" or "refuse": if (role is not ("leader" or "officer")) throw No("Chỉ trưởng hội và phó hội duyệt người vào."); if (await db.ExecuteAsync("DELETE FROM club_waiting WHERE organization_id = @club AND character_id = @Who", new { club, m.Who }) == 0) throw AppException.NotFound("Request"); if (m.Do == "accept") { await EnterAsync(m.Who!.Value); tell.Add((m.Who.Value, $"Bạn đã vào hội {name}.")); } break;
            case "leave":
                if (!inside) throw No("Bạn không ở trong hội này."); var left = await db.ExecuteScalarAsync<int>("SELECT count(*)::int FROM organization_members WHERE organization_id = @club", new { club }); if (role == "leader" && left > 1) throw AppException.Conflict("leader", "Hãy trao chức trưởng hội cho người khác trước.");
                if (left == 1) { var fund = await db.QuerySingleAsync<(Guid Id, long Balance)>("SELECT id, balance FROM ledger_accounts WHERE organization_id = @club", new { club }); if (fund.Balance > 0) await Purse.MoveAsync(db, user, $"club:{club}", $"close:{club}", "transfer", $"Quỹ hội {name} khi giải tán", (fund.Id, -fund.Balance), (await Purse.WalletAsync(db, me), fund.Balance)); await db.ExecuteAsync("UPDATE organizations SET dissolved_at = now(), name = left(name::text, 18) || ' ' || left(id::text, 8) WHERE id = @club; DELETE FROM club_waiting WHERE organization_id = @club", new { club }); }
                await db.ExecuteAsync("DELETE FROM organization_members WHERE character_id = @me", new { me }); break;
            case "kick": { var his = await OtherAsync(); if (role != "leader" && !(role == "officer" && his == "member")) throw No("Bạn không mời người này ra được."); await db.ExecuteAsync("DELETE FROM organization_members WHERE character_id = @Who", new { m.Who }); tell.Add((m.Who!.Value, $"Bạn không còn ở trong hội {name}.")); break; }
            case "role": { await OtherAsync(); if (role != "leader") throw No("Chỉ trưởng hội giao chức vụ."); if (m.Role is not ("leader" or "officer" or "member")) throw AppException.Invalid("Unknown role."); if (m.Role == "leader") await db.ExecuteAsync("UPDATE organization_members SET role = 'officer' WHERE character_id = @me", new { me }); await db.ExecuteAsync("UPDATE organization_members SET role = @Role WHERE character_id = @Who", new { m.Role, m.Who }); tell.Add((m.Who!.Value, $"Bạn là {(m.Role == "leader" ? "trưởng hội" : m.Role == "officer" ? "phó hội" : "hội viên")} của {name}.")); break; }
            case "goal":
                if (!inside) throw No("Bạn không ở trong hội này."); var goal = await GoalAsync(db, club); if (goal.Points < goal.Need) throw AppException.Conflict("not_yet", "Hội chưa đủ điểm tuần này.");
                if (goal.Paid || await db.ExecuteAsync($"INSERT INTO club_goals(organization_id, week, points, amount) VALUES (@club, {Week}::date, @Points, @Amount) ON CONFLICT DO NOTHING", new { club, goal.Points, goal.Amount }) == 0) throw AppException.Conflict("paid", "Tuần này hội đã nhận thưởng.");
                await Purse.MoveAsync(db, user, $"goal:{club}", await db.ExecuteScalarAsync<string>($"SELECT {Week}::date::text") ?? "", "reward", $"Hội {name} đạt mục tiêu tuần", (await Purse.BankAsync(db), -goal.Amount), (await db.ExecuteScalarAsync<Guid>("SELECT id FROM ledger_accounts WHERE organization_id = @club", new { club }), goal.Amount)); foreach (var o in await MembersAsync(db, club)) if (o != me) tell.Add((o, $"Hội {name} đạt mục tiêu tuần, quỹ thêm {goal.Amount / 100} RC.")); break;
            case "edit": if (role != "leader") throw No("Chỉ trưởng hội sửa được."); Check(name, m.Motto?.Trim() ?? "", m.Emblem); await db.ExecuteAsync("UPDATE organizations SET purpose = @motto, emblem = @Emblem, is_open = @Open WHERE id = @club", new { motto = m.Motto?.Trim() ?? "", m.Emblem, m.Open, club }); break;
            case "give": if (!inside) throw No("Bạn không ở trong hội này."); Purse.Key(key); if (m.Amount is < 100 or > 100_000_000) throw AppException.Invalid("Góp từ 1 RC trở lên."); await Purse.MoveAsync(db, user, $"club:{club}", key, "transfer", $"{myName} góp quỹ hội {name}", (await Purse.WalletAsync(db, me), -m.Amount), (await db.ExecuteScalarAsync<Guid>("SELECT id FROM ledger_accounts WHERE organization_id = @club", new { club }), m.Amount)); break;
            case "award": { await OtherAsync(); if (role != "leader") throw No("Chỉ trưởng hội chi quỹ."); Purse.Key(key); if (m.Amount is < 100 or > 100_000_000) throw AppException.Invalid("Chi từ 1 RC trở lên."); if (await Purse.MoveAsync(db, user, $"award:{club}", key, "transfer", $"Quỹ hội {name} thưởng", (await db.ExecuteScalarAsync<Guid>("SELECT id FROM ledger_accounts WHERE organization_id = @club", new { club }), -m.Amount), (await Purse.WalletAsync(db, m.Who!.Value), m.Amount)) is not null) tell.Add((m.Who.Value, $"Hội {name} thưởng bạn {m.Amount / 100m:0.##} RC.")); break; }
            default: throw AppException.Invalid("Unknown move.");
        }
        await tx.CommitAsync(); foreach (var (to, text) in tell) world.Tell(to, new { t = "notice", text });
    }
}
