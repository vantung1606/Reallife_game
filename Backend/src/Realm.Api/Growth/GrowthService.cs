using Dapper;
using Npgsql;
using Realm.Api.Characters;
using Realm.Api.Common;
using Realm.Api.Realtime;
using Realm.Domain;

namespace Realm.Api.Growth;

public sealed record TitleRequest(string? Code);

/// <summary>Finds out what players have achieved by looking at what the city has recorded about them; nobody can claim anything.</summary>
public sealed class GrowthService(NpgsqlDataSource source, WorldServer world, ILogger<GrowthService> logger) : BackgroundService
{
    private static readonly TimeSpan Every = TimeSpan.FromSeconds(8);
    private const string Courier = "courier";
    private sealed record Earned { public string Code { get; init; } = ""; public DateTime EarnedAt { get; init; } }
    private sealed record Life(Dictionary<string, long> Figures, Earned[] Earned, int Missions, decimal Career, decimal Fishing)
    {
        public int Xp => LifeLevel.Xp(Earned.Select(e => e.Code), Missions, Career, Fishing);
    }

    protected override async Task ExecuteAsync(CancellationToken stop)
    {
        using var timer = new PeriodicTimer(Every);
        while (await timer.WaitForNextTickAsync(stop))
            foreach (var c in world.Players)
            {
                try { await CheckAsync(c.CharacterId); }
                catch (Exception e) when (!stop.IsCancellationRequested) { logger.LogError(e, "Achievements of {Character} could not be checked", c.CharacterId); }
            }
    }

    /// <summary>Records what is new and hands over the rewards. Safe to run twice at once: the key of the table lets only one through.</summary>
    public async Task CheckAsync(Guid id)
    {
        await using var db = await source.OpenConnectionAsync();
        var life = await LookAsync(db, id); var had = life.Earned.Select(e => e.Code).ToHashSet(); var fresh = new List<Feat>();
        foreach (var f in Feats.Reached(life.Figures, had).ToArray()) if (await AwardAsync(db, id, f)) fresh.Add(f);
        if (fresh.Count > 0) life = await LookAsync(db, id);
        foreach (var f in fresh) world.Tell(id, new { t = "feat", f.Name, f.About, f.Xp, f.Title, gifts = await GiftsAsync(db, id, f) });
        world.Grew(id, life.Xp, LifeLevel.Level(life.Xp));
    }

    private static async Task<bool> AwardAsync(NpgsqlConnection db, Guid id, Feat f)
    {
        await using var tx = await db.BeginTransactionAsync();
        // The row is taken first, so a second check at the same moment waits here and then finds nothing left to give.
        await db.ExecuteAsync("SELECT 1 FROM characters WHERE id = @id FOR NO KEY UPDATE", new { id });
        if (await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM character_achievements WHERE character_id = @id AND code = @Code)", new { id, f.Code })) return false;
        Guid? gift = f.Piece is null ? null : await db.ExecuteScalarAsync<Guid>("INSERT INTO character_furniture(character_id, item_code) VALUES (@id, @Piece) RETURNING id", new { id, f.Piece });
        await db.ExecuteAsync("INSERT INTO character_achievements(character_id, code, gift_id) VALUES (@id, @Code, @gift)", new { id, f.Code, gift });
        if (f.Clothes is { } clothes) await db.ExecuteAsync("INSERT INTO character_clothing(character_id, item_code) SELECT @id, unnest(@clothes) ON CONFLICT DO NOTHING", new { id, clothes });
        await tx.CommitAsync(); return true;
    }

    private static async Task<string[]> GiftsAsync(NpgsqlConnection db, Guid id, Feat f)
    {
        if (f.Clothes is null && f.Piece is null) return [];
        return (await db.QueryAsync<string>("SELECT name FROM clothing_items WHERE code = ANY(@clothes) UNION ALL SELECT name FROM household_items WHERE code = @Piece", new { clothes = f.Clothes ?? [], f.Piece })).ToArray();
    }

    private static async Task<Life> LookAsync(NpgsqlConnection db, Guid id)
    {
        var earned = (await db.QueryAsync<Earned>("SELECT code, earned_at FROM character_achievements WHERE character_id = @id ORDER BY earned_at", new { id })).ToArray();
        var row = (IDictionary<string, object?>)await db.QuerySingleAsync("""
            WITH pay AS (SELECT count(*) AS shifts, count(DISTINCT e.job_title) AS trades, count(*) FILTER (WHERE j.code = @Courier) AS deliveries, coalesce(sum(s.gross - s.tax), 0) AS earned
                         FROM employment e JOIN salaries s ON s.employment_id = e.id LEFT JOIN job_types j ON j.title = e.job_title WHERE e.character_id = @id),
                 things AS (SELECT count(*) FILTER (WHERE f.acquired_at > c.created_at AND NOT EXISTS (SELECT 1 FROM character_achievements a WHERE a.gift_id = f.id)) AS pieces,
                              count(DISTINCT f.item_code) AS kinds, coalesce(sum(i.reference_price), 0) AS worth
                            FROM character_furniture f JOIN characters c ON c.id = f.character_id JOIN household_items i ON i.code = f.item_code WHERE f.character_id = @id),
                 land AS (SELECT count(*) AS lots, coalesce(sum(p.reference_price), 0) AS worth, coalesce(max(h.level), 0) AS home
                          FROM parcel_ownership o JOIN land_parcels p ON p.id = o.parcel_id LEFT JOIN homes h ON h.parcel_id = p.id WHERE o.character_id = @id AND o.released_at IS NULL),
                 money AS (SELECT coalesce((SELECT a.balance FROM wallets w JOIN ledger_accounts a ON a.id = w.ledger_account_id WHERE w.character_id = @id), 0) AS cash,
                             coalesce((SELECT sum(a.balance) FROM bank_accounts b JOIN ledger_accounts a ON a.id = b.ledger_account_id WHERE b.character_id = @id), 0) AS bank)
            SELECT pay.*, things.pieces, things.kinds, land.lots, land.home, money.bank, money.cash + money.bank + things.worth + land.worth AS wealth,
              coalesce((SELECT bit_count(done::bit(32)) FROM tutorial_progress WHERE character_id = @id), 0) AS missions,
              coalesce((SELECT value FROM character_stats WHERE character_id = @id AND stat_key = 'career_xp'), 0) AS career_xp,
              coalesce((SELECT value FROM character_stats WHERE character_id = @id AND stat_key = 'fishing_xp'), 0) AS fishing_xp,
              (SELECT coalesce(sum(caught), 0) FROM fish_book WHERE character_id = @id) AS fish, (SELECT count(*) FROM fish_book WHERE character_id = @id) AS fish_kinds,
              (SELECT count(*) FROM fish_book b JOIN fish_species s ON s.code = b.species_code WHERE b.character_id = @id AND s.rarity = 5) AS fish_legends,
              (SELECT count(*) FROM vehicles WHERE character_id = @id) AS cars,
              (SELECT count(*) FROM developments WHERE character_id = @id AND finished_at IS NOT NULL) AS built,
              (SELECT count(*) FROM businesses WHERE founder_character_id = @id) AS shops,
              (SELECT coalesce(sum(d.revenue), 0) FROM business_days d JOIN businesses b ON b.id = d.business_id WHERE b.founder_character_id = @id) AS sales,
              (SELECT count(*) FROM friendships WHERE status = 'accepted' AND (character_a = @id OR character_b = @id)) AS friends,
              (SELECT count(*) FROM npc_acquaintances WHERE character_id = @id) AS neighbours,
              (SELECT count(*) FROM proposal_votes v JOIN characters c ON c.user_id = v.user_id WHERE c.id = @id AND v.cast_at >= c.created_at) AS votes,
              (SELECT count(*) FROM city_proposals WHERE character_id = @id) AS proposals,
              (SELECT count(*) FROM city_proposals WHERE character_id = @id AND status = 'accepted') AS passed,
              (SELECT coalesce(sum(price), 0) FROM developments WHERE character_id = @id) AS invested,
              (SELECT count(*) FROM path_steps WHERE character_id = @id) AS chapters,
              (SELECT count(*) FROM event_visits WHERE character_id = @id) AS events,
              (SELECT count(*) FROM race_results WHERE character_id = @id) AS races,
              (SELECT count(*) FROM football_match_players WHERE character_id = @id) AS football,
              (SELECT count(*) FROM badminton_matches WHERE character_a = @id OR character_b = @id) AS badminton,
              (SELECT count(*) FROM pool_matches WHERE character_a = @id OR character_b = @id) AS pool,
              (SELECT count(*) FROM pets WHERE character_id = @id) AS pets,
              (SELECT count(*) FROM garden_harvests WHERE character_id = @id) AS harvests
            FROM pay, things, land, money
            """, new { id, Courier });
        var career = Convert.ToDecimal(row["career_xp"]); var figures = row.Where(p => p.Key is not ("career_xp" or "fishing_xp")).ToDictionary(p => p.Key, p => Convert.ToInt64(p.Value));
        figures["career"] = ShiftPay.Level(career); return new(figures, earned, (int)figures["missions"], career, Convert.ToDecimal(row["fishing_xp"]));
    }

    /// <summary>The level of a character as a whole.</summary>
    internal static async Task<int> LevelAsync(NpgsqlConnection db, Guid id) => LifeLevel.Level((await LookAsync(db, id)).Xp);

    internal static async Task<Dictionary<string, long>> FiguresAsync(NpgsqlConnection db, Guid id) => (await LookAsync(db, id)).Figures;

    public async Task<object> GetAsync(Guid userId, Guid id)
    {
        await using (var db = await source.OpenConnectionAsync()) await CharacterService.EnsureOwnedAsync(db, userId, id);
        await CheckAsync(id);
        await using var again = await source.OpenConnectionAsync(); var life = await LookAsync(again, id); var level = LifeLevel.Level(life.Xp);
        var title = await again.ExecuteScalarAsync<string?>("SELECT title_code FROM characters WHERE id = @id", new { id });
        var names = (await again.QueryAsync<(string Code, string Name)>("SELECT code, name FROM clothing_items UNION ALL SELECT code, name FROM household_items")).ToLookup(n => n.Code, n => n.Name);
        return new
        {
            level, life.Xp, from = LifeLevel.Start(level), next = level < LifeLevel.Max ? LifeLevel.Start(level + 1) : (int?)null, title,
            feats = Feats.All.Select(f => new { f.Code, f.Group, f.Name, f.About, f.Goal, value = Math.Min(f.Goal, life.Figures.GetValueOrDefault(f.Fact)), f.Xp, f.Title, gifts = (f.Clothes ?? []).Append(f.Piece ?? "").SelectMany(c => names[c].Take(1)), earnedAt = life.Earned.FirstOrDefault(e => e.Code == f.Code)?.EarnedAt })
        };
    }

    /// <summary>Carries a title that was earned, or none.</summary>
    public async Task WearAsync(Guid userId, Guid id, string? code)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id); var feat = code is null ? null : Feats.All.FirstOrDefault(f => f.Code == code && f.Title is not null) ?? throw AppException.NotFound("Title");
        try { await db.ExecuteAsync("UPDATE characters SET title_code = @code WHERE id = @id", new { id, code }); }
        catch (PostgresException e) when (e.SqlState == PostgresErrorCodes.ForeignKeyViolation) { throw AppException.Conflict("not_earned", "Bạn chưa đạt danh hiệu này."); }
        world.Entitle(id, feat?.Title);
    }
}

public static class GrowthEndpoints
{
    public static void MapGrowth(this RouteGroupBuilder api)
    {
        var me = api.MapGroup("/characters/{id:guid}");
        me.MapGet("/growth", async (Guid id, GrowthService growth, HttpContext h) => Reply.Ok(await growth.GetAsync(h.User.UserId(), id)));
        me.MapPost("/title", async (Guid id, TitleRequest r, GrowthService growth, HttpContext h) => { await growth.WearAsync(h.User.UserId(), id, r.Code); return Reply.Ok(null); });
    }
}
