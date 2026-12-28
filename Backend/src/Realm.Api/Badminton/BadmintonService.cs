using System.Text.Json;
using Dapper;
using Npgsql;
using Realm.Api.Characters;
using Realm.Api.Common;
using Realm.Api.Jobs;
using Realm.Api.Realtime;
using Realm.Api.World;
using Realm.Domain.Badminton;

namespace Realm.Api.Badminton;

public sealed record Racket { public string Code { get; init; } = ""; public string Name { get; init; } = ""; public string About { get; init; } = ""; public long? Price { get; init; } public long? Rent { get; init; } public int? RentMinutes { get; init; } public double Power { get; init; } public double Control { get; init; } public int Color { get; init; } }
public sealed record CourtBooking { public Guid Id { get; init; } public int Court { get; init; } public Guid CharacterId { get; init; } public string Name { get; init; } = ""; public DateTime StartsAt { get; init; } public DateTime EndsAt { get; init; } }
public sealed record RacketRequest(string? How);
public sealed record CourtRequest(int Court, int Minutes);
/// <summary>A finished match. A is the host, who plays on side 1; B, on side 0, is null when it was the computer.</summary>
public sealed record BadmintonResult(int Court, Guid A, Guid? B, string NameA, string NameB, int? Level, Match Match, bool GivenUp);

/// <summary>Money and memory of the badminton courts. What a racket costs, who has a court and what a match was worth is decided here and in the simulation, never by a browser.</summary>
public sealed class BadmintonService(NpgsqlDataSource source, TimeProvider time)
{
    public const int XpPerLevel = 100, MaxLevel = 20; private IReadOnlyList<Racket>? rackets; private volatile IReadOnlyList<CourtBooking> bookings = [];
    public static int Level(double xp) => Math.Clamp((int)(xp / XpPerLevel) + 1, 1, MaxLevel);
    public async Task<IReadOnlyList<Racket>> RacketsAsync() { if (rackets is { } known) return known; await using var db = await source.OpenConnectionAsync(); return rackets = [.. await db.QueryAsync<Racket>("SELECT code, name, about, price, rent, rent_minutes::int, power::float8, control::float8, color FROM badminton_rackets ORDER BY sort_order")]; }
    public async Task RefreshAsync() { await using var db = await source.OpenConnectionAsync(); bookings = [.. await db.QueryAsync<CourtBooking>("SELECT b.id, b.court::int, b.character_id, c.name::text, b.starts_at, b.ends_at FROM badminton_bookings b JOIN characters c ON c.id = b.character_id WHERE b.ends_at > now() ORDER BY b.starts_at")]; }
    public CourtBooking? Now(int court) { var now = time.GetUtcNow().UtcDateTime; return bookings.FirstOrDefault(b => b.Court == court && b.StartsAt <= now && b.EndsAt > now); }

    private sealed record Mine { public string RacketCode { get; init; } = ""; public bool Owned { get; init; } public DateTime? RentedUntil { get; init; } public bool InUse { get; init; } }
    private static async Task<Dictionary<string, Mine>> MineAsync(NpgsqlConnection db, Guid id) => (await db.QueryAsync<Mine>("SELECT racket_code, owned, CASE WHEN rented_until > now() THEN rented_until END AS rented_until, in_use FROM character_rackets WHERE character_id = @id AND (owned OR rented_until > now())", new { id })).ToDictionary(m => m.RacketCode);
    /// <summary>The racket somebody plays with: the one they chose, or any they have. Null when they have none.</summary>
    public async Task<Racket?> RacketAsync(Guid id) { var all = await RacketsAsync(); await using var db = await source.OpenConnectionAsync(); var mine = await MineAsync(db, id); return all.FirstOrDefault(r => mine.GetValueOrDefault(r.Code)?.InUse == true) ?? all.LastOrDefault(r => mine.ContainsKey(r.Code)); }

    public async Task<object> GetAsync(Guid userId, Guid id)
    {
        var all = await RacketsAsync(); await RefreshAsync(); await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id); var mine = await MineAsync(db, id); var held = await RacketAsync(id);
        var xp = (int)await db.ExecuteScalarAsync<decimal>("SELECT coalesce((SELECT value FROM character_stats WHERE character_id = @id AND stat_key = 'badminton_xp'), 0)", new { id }); var level = Level(xp);
        var rates = await db.QueryAsync("SELECT minutes::int, price FROM badminton_rates ORDER BY minutes"); var log = await db.QueryAsync("SELECT id, character_a = @id AS first, name_a, name_b, level::int, score::text AS score, winner::int, given_up, longest_rally::int, seconds, ended_at FROM badminton_matches WHERE character_a = @id OR character_b = @id ORDER BY ended_at DESC LIMIT 20", new { id });
        var sum = await db.QuerySingleAsync("SELECT count(*)::int AS played, coalesce(sum((CASE WHEN character_a = @id THEN 0 ELSE 1 END = winner)::int), 0)::int AS won FROM badminton_matches WHERE character_a = @id OR character_b = @id", new { id });
        return new
        {
            xp, level, from = (level - 1) * XpPerLevel, next = level < MaxLevel ? level * XpPerLevel : (int?)null, sum.played, sum.won, racket = held?.Code, rackets = all.Select(r => new { r.Code, r.Name, r.About, r.Price, r.Rent, r.RentMinutes, r.Power, r.Control, r.Color, owned = mine.GetValueOrDefault(r.Code)?.Owned ?? false, until = mine.GetValueOrDefault(r.Code)?.RentedUntil }),
            rates = rates.Select(r => new { r.minutes, r.price }), bookings = bookings.Select(b => new { b.Court, b.Name, until = b.EndsAt, mine = b.CharacterId == id }),
            log = log.Select(m => new { m.id, other = m.first ? m.name_b : m.name_a, m.level, score = ((int[][])JsonSerializer.Deserialize<int[][]>((string)m.score)!).Select(g => (bool)m.first ? g : [g[1], g[0]]), won = (m.winner == 0) == (bool)m.first, givenUp = m.given_up, longest = m.longest_rally, m.seconds, at = m.ended_at })
        };
    }
    private static void Check(string key) { if (key.Length is < 8 or > 100) throw AppException.Invalid("Header 'Idempotency-Key' must have 8-100 characters."); }
    private static Task LockAsync(NpgsqlConnection db, Guid id) => db.ExecuteAsync("SELECT 1 FROM characters WHERE id = @id FOR UPDATE", new { id });
    private static Task<bool> UsedAsync(NpgsqlConnection db, Guid userId, string key) => db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM ledger_transactions WHERE idempotency_scope = @scope AND idempotency_key = @key)", new { scope = $"user:{userId}", key });

    /// <summary>Buys a racket, borrows it for a while, or takes one that is there already in hand. how: buy, rent or use.</summary>
    public async Task TakeAsync(Guid userId, Guid id, string code, string? how, string key, string? ip)
    {
        var r = (await RacketsAsync()).FirstOrDefault(q => q.Code == code) ?? throw AppException.NotFound("Racket"); await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id); await using var tx = await db.BeginTransactionAsync(); await LockAsync(db, id);
        if (how is "buy" or "rent")
        {
            Check(key); if (await UsedAsync(db, userId, key)) return; var rent = how == "rent"; var price = (rent ? r.Rent : r.Price) ?? throw AppException.Conflict("not_offered", rent ? $"{r.Name} chỉ bán, không cho thuê." : $"{r.Name} chỉ cho thuê, không bán.");
            if ((await MineAsync(db, id)).GetValueOrDefault(code)?.Owned == true) throw AppException.Conflict("owned", $"Bạn đã có {r.Name} rồi."); if (await JobService.TransferAsync(db, userId, id, -price, rent ? "rent" : "purchase", key, $"{(rent ? "Thuê" : "Mua")} {r.Name}") is null) return;
            await db.ExecuteAsync("""
                INSERT INTO character_rackets AS c (character_id, racket_code, owned, rented_until) VALUES (@id, @code, NOT @rent, CASE WHEN @rent THEN now() + make_interval(mins => @minutes) END)
                ON CONFLICT (character_id, racket_code) DO UPDATE SET owned = c.owned OR excluded.owned, rented_until = CASE WHEN @rent THEN greatest(now(), c.rented_until) + make_interval(mins => @minutes) ELSE c.rented_until END
                """, new { id, code, rent, minutes = r.RentMinutes ?? 0 }); await Audit.WriteAsync(db, userId, $"badminton.{how}", "character", id.ToString(), ip, new { code, price });
        }
        else if (how != "use") throw AppException.Invalid("Hãy chọn mua, thuê hoặc dùng."); else if (!(await MineAsync(db, id)).ContainsKey(code)) throw AppException.Conflict("not_yours", $"Bạn chưa có {r.Name}.");
        await db.ExecuteAsync("UPDATE character_rackets SET in_use = (racket_code = @code) WHERE character_id = @id AND in_use <> (racket_code = @code)", new { id, code }); await tx.CommitAsync();
    }

    /// <summary>Rents a court from now on. The table itself refuses two bookings at one time.</summary>
    public async Task BookAsync(Guid userId, Guid id, CourtRequest r, string key, string? ip)
    {
        Check(key); if (r.Court is < 0 or > 1) throw AppException.Invalid("Không có sân này."); await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id); await using var tx = await db.BeginTransactionAsync(); await LockAsync(db, id); if (await UsedAsync(db, userId, key)) return;
        var price = await db.ExecuteScalarAsync<long?>("SELECT price FROM badminton_rates WHERE minutes = @Minutes", new { r.Minutes }) ?? throw AppException.Invalid("Hãy chọn 15, 30 hoặc 60 phút."); var taken = AppException.Conflict("taken", "Sân này vừa có người thuê. Hãy chọn sân khác.");
        // Whoever has the court already keeps it longer.
        var own = await db.QuerySingleOrDefaultAsync<(Guid Who, DateTime Ends)?>("SELECT character_id, ends_at FROM badminton_bookings WHERE court = @Court AND ends_at > now() ORDER BY ends_at DESC LIMIT 1", new { r.Court }); if (own is { } o && o.Who != id) throw taken;
        if (own is null && await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM badminton_bookings WHERE character_id = @id AND ends_at > now())", new { id })) throw AppException.Conflict("too_many", "Bạn đang thuê một sân rồi."); var from = own?.Ends ?? time.GetUtcNow().UtcDateTime; if (from > time.GetUtcNow().UtcDateTime.AddHours(2)) throw AppException.Conflict("too_long", "Mỗi lần giữ sân tối đa khoảng 2 giờ.");
        if (await JobService.TransferAsync(db, userId, id, -price, "rent", key, $"Thuê sân cầu lông {r.Court + 1}, {r.Minutes} phút") is not { } ledger) return;
        try { await db.ExecuteAsync("INSERT INTO badminton_bookings(court, character_id, starts_at, ends_at, price, ledger_transaction_id) VALUES (@Court, @id, @from, @from + make_interval(mins => @Minutes), @price, @ledger)", new { r.Court, id, from, r.Minutes, price, ledger }); }
        catch (PostgresException e) when (e.SqlState == PostgresErrorCodes.ExclusionViolation) { throw taken; }   // somebody else was quicker; the payment is rolled back with it
        await Audit.WriteAsync(db, userId, "badminton.book", "character", id.ToString(), ip, new { r.Court, r.Minutes, price }); await tx.CommitAsync(); await RefreshAsync();
    }

    /// <summary>Points for a match: for every rally won, more against better players, most for winning. Nothing for whoever gave up.</summary>
    public static int Xp(BadmintonResult r, int side) { var m = r.Match; var won = m.Score.Winner == side; if (r.GivenUp && !won) return 0; var rallies = Math.Min(40, m.Players[side].Won); var hard = r.Level is { } l ? 0.6 + l * 0.3 : 1.2; return (int)Math.Round((rallies * 0.7 + (won ? 12 : 4)) * hard * (r.GivenUp ? 0.4 : 1)); }
    public async Task<int[]> RecordAsync(BadmintonResult r)
    {
        await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync(); var m = r.Match;
        await db.ExecuteAsync("INSERT INTO badminton_matches(court, character_a, character_b, name_a, name_b, level, points_to, best_of, score, winner, given_up, longest_rally, seconds) VALUES (@Court, @A, @B, @NameA, @NameB, @Level, @to, @best, @score::jsonb, @winner, @GivenUp, @longest, @seconds)", new { r.Court, r.A, r.B, r.NameA, r.NameB, r.Level, to = m.Score.To, best = m.Score.Best, score = JsonSerializer.Serialize(m.Score.Past.Select(g => new[] { g[1], g[0] })), winner = 1 - m.Score.Winner, r.GivenUp, longest = Math.Min(m.Longest, 9999), seconds = (int)m.Played });
        // The host, A, plays on side 1.
        int[] xp = [Xp(r, 1), r.B is null ? 0 : Xp(r, 0)]; if (xp[0] > 0) await JobService.ChangeStatAsync(db, r.A, "badminton_xp", xp[0]); if (r.B is { } b && xp[1] > 0) await JobService.ChangeStatAsync(db, b, "badminton_xp", xp[1]); await tx.CommitAsync(); return xp;
    }
}

public static class BadmintonEndpoints
{
    public static void MapBadminton(this RouteGroupBuilder api)
    {
        var me = api.MapGroup("/characters/{id:guid}/badminton"); static string Key(HttpContext h) => h.Request.Headers["Idempotency-Key"].ToString();
        static void Here(WorldServer world, WorldMap map, Guid id) { if (map.Park is not { } park || world.WhereIs(id) is not { } at || !park.Holds(at.X, at.Z)) throw AppException.Conflict("not_here", "Hãy tới quầy cầu lông trong công viên trước đã."); }
        me.MapGet("", async (Guid id, BadmintonService badminton, HttpContext h) => Reply.Ok(await badminton.GetAsync(h.User.UserId(), id)));
        me.MapPost("/rackets/{code}", async (Guid id, string code, RacketRequest r, BadmintonService badminton, WorldServer world, WorldMap map, HttpContext h) => { if (r.How != "use") Here(world, map, id); await badminton.TakeAsync(h.User.UserId(), id, code, r.How, Key(h), h.Ip()); return Reply.Ok(await badminton.GetAsync(h.User.UserId(), id)); });
        me.MapPost("/courts", async (Guid id, CourtRequest r, BadmintonService badminton, WorldServer world, WorldMap map, HttpContext h) => { Here(world, map, id); await badminton.BookAsync(h.User.UserId(), id, r, Key(h), h.Ip()); return Reply.Ok(await badminton.GetAsync(h.User.UserId(), id)); });
    }
}
