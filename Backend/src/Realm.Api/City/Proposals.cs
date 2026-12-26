using System.Text.Json;
using Dapper;
using Npgsql;
using Realm.Api.Common;
using Realm.Api.Jobs;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.City;

/// <summary>What somebody wants to change: a zone, a public building, or a network of a ward.</summary>
public sealed record ProposalRequest(Guid CharacterId, string? Kind, Guid? ParcelId, string? Zone, BuildRequest? Building, int? Ward, string? Service, string? Reason);
public sealed record VoteRequest(bool InFavour);
public sealed record SignRequest(Guid CharacterId);
/// <summary>How much of the city a player may shape. Rights grow with what somebody has really built.</summary>
public sealed record Standing(string Rank, int Plots, int Built, long Invested) { public bool IsManager => Rank == "manager"; /// <summary>May propose for public land too.</summary>
    public bool IsFree => Rank is "developer" or "architect" or "manager"; }

/// <summary>Proposals and votes. Nobody changes the city for everybody alone: residents are asked, players vote, and only then something happens.</summary>
public sealed class Proposals(NpgsqlDataSource source, WorldMap map, CityState city, Developments developments, IConfiguration settings, ILogger<Proposals> logger)
{
    public const long Fee = 5000, DeveloperInvests = 500_000;
    private const int MaxOpen = 2, ArchitectMaxOpen = 4;
    private sealed record Plan(string? Zone, string? From, BuildRequest? Building, string? Service);
    private sealed record Row { public Guid Id { get; init; } public string Kind { get; init; } = ""; public Guid WardId { get; init; } public Guid? ParcelId { get; init; } public string Plan { get; init; } = "{}"; public string Title { get; init; } = ""; public long Cost { get; init; } public int ResidentsYes { get; init; } public int Yes { get; init; } public int No { get; init; } }

    public static async Task<Standing> StandingAsync(NpgsqlConnection db, Guid userId, Guid characterId)
    {
        var (plots, built, invested, manager, architect) = await db.QuerySingleAsync<(int, int, long, bool, bool)>("""
            SELECT (SELECT count(*) FROM parcel_ownership o WHERE o.character_id = @characterId AND o.released_at IS NULL AND NOT EXISTS (SELECT 1 FROM starter_grants g WHERE g.parcel_id = o.parcel_id))::int,
              (SELECT count(*) FROM developments WHERE character_id = @characterId AND finished_at IS NOT NULL)::int, (SELECT coalesce(sum(price), 0) FROM developments WHERE character_id = @characterId)::bigint,
              EXISTS (SELECT 1 FROM user_roles WHERE user_id = @userId AND role_code IN ('moderator', 'admin')), EXISTS (SELECT 1 FROM path_steps WHERE character_id = @characterId AND code = @Architect)
            """, new { userId, characterId, Journey.Architect });
        return new(manager ? "manager" : architect ? "architect" : built >= 2 && invested >= DeveloperInvests ? "developer" : plots > 0 ? "investor" : "resident", plots, built, invested);
    }

    public async Task<Guid> OpenAsync(Guid userId, ProposalRequest r, string key, string? ip)
    {
        if (key.Length is < 8 or > 100) throw AppException.Invalid("Header 'Idempotency-Key' must have 8-100 characters."); var reason = (r.Reason ?? "").Trim(); if (reason.Length > 300 || reason.Any(char.IsControl)) throw AppException.Invalid("The reason is too long.");
        await using var db = await source.OpenConnectionAsync(); await Characters.CharacterService.EnsureOwnedAsync(db, userId, r.CharacterId); await using var tx = await db.BeginTransactionAsync();
        await db.ExecuteAsync("SELECT 1 FROM characters WHERE id = @CharacterId FOR UPDATE", new { r.CharacterId });
        if (await db.ExecuteScalarAsync<Guid?>("SELECT p.id FROM city_proposals p JOIN ledger_transactions l ON l.idempotency_key = @key AND l.idempotency_scope = @scope WHERE p.character_id = @CharacterId ORDER BY p.opened_at DESC LIMIT 1", new { key, scope = $"user:{userId}", r.CharacterId }) is { } before) return before;
        var standing = await StandingAsync(db, userId, r.CharacterId); var free = standing.IsFree; var most = standing.Rank == "architect" ? ArchitectMaxOpen : MaxOpen;
        if (standing.Rank == "resident") throw new AppException(403, "rank", "Cần có đất riêng trong thành phố mới được đề xuất. Ai cũng được bỏ phiếu.");
        if (await db.ExecuteScalarAsync<int>("SELECT count(*)::int FROM city_proposals WHERE character_id = @CharacterId AND status = 'open'", new { r.CharacterId }) >= most) throw AppException.Conflict("too_many", $"Bạn chỉ có tối đa {most} đề xuất đang chờ.");
        if (r.Kind != "service" && r.ParcelId is not null && !free && !await OwnsAsync(db, r.CharacterId, r.ParcelId.Value)) throw new AppException(403, "rank", "Chủ đầu tư chỉ đề xuất được cho đất của mình. Nhà phát triển đô thị mới được đề xuất cho đất công.");
        var id = await WriteAsync(db, r.CharacterId, r.Kind ?? "", r.ParcelId, r.Zone, r.Building, r.Ward, r.Service, reason);
        await JobService.TransferAsync(db, userId, r.CharacterId, -Fee, "tax", key, "Lệ phí hồ sơ quy hoạch"); await Audit.WriteAsync(db, userId, "city.propose", "proposal", id.ToString(), ip, new { r.Kind }); await tx.CommitAsync(); return id;
    }
    private static Task<bool> OwnsAsync(NpgsqlConnection db, Guid characterId, Guid parcelId) => db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM parcel_ownership WHERE parcel_id = @parcelId AND character_id = @characterId AND released_at IS NULL)", new { parcelId, characterId });

    /// <summary>Checks a proposal as strictly as if it were carried out now, asks the residents, and opens the vote. Used by players and by the planning office.</summary>
    public async Task<Guid> WriteAsync(NpgsqlConnection db, Guid? characterId, string kind, Guid? parcelId, string? zone, BuildRequest? building, int? ward, string? service, string reason)
    {
        var reports = city.Reports(); int w; Plan plan; string title; long cost = 0; double need;
        if (kind == "service")
        {
            if (ward is not { } n || n < 0 || n >= map.Wards.Count || !WardModel.Services.Contains(service)) throw AppException.Invalid("Unknown ward or service."); w = n; parcelId = null; var level = city.Levels(w)[service!]; if (level >= WardModel.MaxLevel) throw AppException.Conflict("top_level", "Mạng lưới này đã ở mức cao nhất.");
            plan = new(null, null, null, service); cost = WardModel.LevelCost; title = $"Nâng cấp {CityState.Name(service!)} cho {map.Wards[w].Name}"; var load = WardModel.Users(reports[w].Population, reports[w].Stock.Jobs) / (level * WardModel.UsersPerLevel); need = Math.Clamp((load - 0.7) / 0.3, 0, 1);
        }
        else if (kind == "lane")
        {
            if (parcelId is not { } id || !await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM land_parcels WHERE id = @id)", new { id })) throw AppException.NotFound("Parcel"); var (lane, problem) = await LaneAsync(db, map.Lots[map.IndexOf(id)]);
            if (lane is null) throw AppException.Conflict("land_rule", problem!); w = lane.North.Ward; parcelId = lane.North.ParcelId; plan = new(null, null, null, null); cost = lane.Cost; title = $"Mở đường nối {lane.North.Street} với {lane.South.Street}, qua số {lane.North.Number}";
            // The longer the way around, the more people want it.
            var ways = map.Roads.Where(r => r.X0 == r.X1).Select(r => r.X0).Concat(map.Passages().Where(p => p.Z0 == lane.Z0).Select(p => p.X)); need = Math.Clamp((ways.Min(o => Math.Abs(o - lane.X)) - 40) / 200, 0, 1);
        }
        else if (kind is "rezone" or "public")
        {
            if (parcelId is not { } id || !await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM land_parcels WHERE id = @id)", new { id })) throw AppException.NotFound("Parcel"); var lot = map.Lots[map.IndexOf(id)]; w = lot.Ward; var r = reports[w]; var at = $"{lot.Number} {lot.Street}";
            if (Developments.Protected(lot)) throw AppException.Conflict("protected", "Lô đất này không được quy hoạch lại.");
            if (kind == "rezone")
            {
                var target = await db.QuerySingleOrDefaultAsync<(string Name, bool Open)>("SELECT name, is_tradable FROM zoning_rules WHERE code = @zone", new { zone }); if (target.Name is null) throw AppException.Invalid("Unknown zone."); if (zone == lot.Zone) throw AppException.Conflict("same_zone", "Lô đất đã thuộc phân khu này rồi.");
                if (!target.Open && !await CityOwnsAsync(db, id)) throw AppException.Conflict("private_land", "Không thể biến đất riêng thành đất công."); if (lot.Site is not null) throw AppException.Conflict("already_building", "Lô đất này đang được xây rồi.");
                plan = new(zone, lot.Zone, null, null); title = $"Chuyển {at} sang {target.Name.ToLowerInvariant()}"; need = Wants(zone!, r, reports);
            }
            else
            {
                if (!await CityOwnsAsync(db, id)) throw AppException.Conflict("private_land", "Công trình công cộng chỉ xây trên đất của thành phố."); var b = building ?? throw AppException.Invalid("A building plan is required."); var type = BuildingType.Of(b.Type ?? "") ?? throw AppException.Invalid("Unknown building type.");
                if (!type.Public) throw AppException.Conflict("private_only", "Thành phố chỉ xây công viên, trường học và bệnh viện."); var rule = await Developments.ZoneAsync(db, id); if (LandRules.Problem(developments.PlotOf(lot), rule, type, b.Ground, b.Floors) is { } problem) throw AppException.Conflict("land_rule", Developments.Explain(problem, rule));
                if (lot.Site is not null) throw AppException.Conflict("already_building", "Lô đất này đang được xây rồi."); plan = new(null, null, b with { ExpectedPrice = 0 }, null); cost = LandRules.Cost(type, b.Ground, b.Floors); title = $"Xây {type.Name.ToLowerInvariant()} tại {at}"; need = 1 - r.Coverage[type.Code == "clinic" ? "hospital" : type.Code];
            }
        }
        else throw AppException.Invalid("Unknown kind of proposal.");
        var seconds = settings.GetValue<double?>("Realm:VoteSeconds") ?? 1200;
        try
        {
            return await db.ExecuteScalarAsync<Guid>("INSERT INTO city_proposals(kind, character_id, ward_id, parcel_id, plan, title, reason, cost, residents_yes, closes_at) VALUES (@kind, @characterId, @ward, @parcelId, @plan::jsonb, @title, @reason, @cost, @yes, now() + make_interval(secs => @seconds)) RETURNING id",
                new { kind, characterId, ward = city.WardId(w), parcelId, plan = JsonSerializer.Serialize(plan, JsonSerializerOptions.Web), title, reason, cost, yes = WardModel.Survey(need), seconds });
        }
        catch (PostgresException e) when (e.SqlState == PostgresErrorCodes.UniqueViolation) { throw AppException.Conflict("already_open", "Đã có một đề xuất đang chờ cho nơi này."); }
    }
    /// <summary>The lane through a plot, if the city owns both plots it needs and nothing on them is protected.</summary>
    public static async Task<(LanePlan? Lane, string? Problem)> LaneAsync(NpgsqlConnection db, WorldMap map, Lot lot)
    {
        var (lane, problem) = Lanes.Find(map, lot); if (lane is null) return (null, problem);
        foreach (var l in new[] { lane.North, lane.South })
        {
            if (Developments.Protected(l)) return (null, "Đường phải đi qua một lô đất được bảo vệ."); if (l.Site is not null) return (null, "Một trong hai lô đất đang được xây.");
            if (!await CityOwnsAsync(db, l.ParcelId)) return (null, "Đường phải đi qua đất tư nhân. Thành phố không lấy đất của dân.");
        }
        return (lane, null);
    }
    private Task<(LanePlan? Lane, string? Problem)> LaneAsync(NpgsqlConnection db, Lot lot) => LaneAsync(db, map, lot);
    private static Task<bool> CityOwnsAsync(NpgsqlConnection db, Guid id) => db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM parcel_ownership WHERE parcel_id = @id AND owner_type = 'government' AND released_at IS NULL) AND NOT EXISTS (SELECT 1 FROM starter_plots WHERE parcel_id = @id)", new { id });
    /// <summary>How much the ward misses what the zone would bring.</summary>
    private double Wants(string zone, WardReport r, WardReport[] all) => zone switch { "R1" or "RM" or "R2" => Math.Clamp((r.Occupancy - 0.7) / 0.25, 0, 1), "G1" or "P1" => 1 - r.Coverage["park"], "I1" => 0.6 * (1 - city.Employment(all)), _ => 0.25 + 0.75 * (1 - city.Employment(all)) };

    public async Task VoteAsync(Guid userId, Guid id, bool inFavour)
    {
        await using var db = await source.OpenConnectionAsync(); if (!await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM characters WHERE user_id = @userId AND deleted_at IS NULL)", new { userId })) throw new AppException(403, "no_character", "Cần có nhân vật để bỏ phiếu.");
        if (await db.ExecuteScalarAsync<bool?>("SELECT status = 'open' AND closes_at > now() FROM city_proposals WHERE id = @id", new { id }) is not { } open) throw AppException.NotFound("Proposal"); if (!open) throw AppException.Conflict("vote_closed", "Đã hết hạn bỏ phiếu.");
        if (await db.ExecuteAsync("INSERT INTO proposal_votes(proposal_id, user_id, in_favour) VALUES (@id, @userId, @inFavour) ON CONFLICT DO NOTHING", new { id, userId, inFavour }) == 0) throw AppException.Conflict("already_voted", "Bạn đã bỏ phiếu cho đề xuất này rồi.");
    }
    /// <summary>City management stops a proposal that breaks the rules of the community.</summary>
    public async Task VetoAsync(Guid userId, Guid id, string? ip)
    {
        await using var db = await source.OpenConnectionAsync(); if (!await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM user_roles WHERE user_id = @userId AND role_code IN ('moderator', 'admin'))", new { userId })) throw new AppException(403, "rank", "Chỉ quản lý thành phố mới được bác đề xuất.");
        if (await db.ExecuteAsync("UPDATE city_proposals SET status = 'vetoed', outcome = 'Quản lý thành phố đã bác.', decided_at = now() WHERE id = @id AND status = 'open'", new { id }) == 0) throw AppException.Conflict("vote_closed", "Đề xuất này đã kết thúc."); await Audit.WriteAsync(db, userId, "city.veto", "proposal", id.ToString(), ip);
    }

    /// <summary>The chief architect signs a proposal: it is carried out now, whatever the votes say. One a day, and only what the rules and the budget of the city allow.</summary>
    public async Task SignAsync(Guid userId, Guid characterId, Guid id, string day, string? ip)
    {
        await using var db = await source.OpenConnectionAsync(); await Characters.CharacterService.EnsureOwnedAsync(db, userId, characterId);
        if ((await StandingAsync(db, userId, characterId)).Rank != "architect") throw new AppException(403, "rank", "Chỉ kiến trúc sư trưởng mới được ký duyệt.");
        if (await SignedAsync(db, characterId, day)) throw AppException.Conflict("signed_today", "Hôm nay bạn đã ký duyệt một đề xuất rồi.");
        if (await db.ExecuteScalarAsync<bool?>("SELECT status = 'open' FROM city_proposals WHERE id = @id", new { id }) is not { } open) throw AppException.NotFound("Proposal"); if (!open) throw AppException.Conflict("vote_closed", "Đề xuất này đã kết thúc.");
        await DecideAsync(db, id, new(characterId, day)); await Audit.WriteAsync(db, userId, "city.sign", "proposal", id.ToString(), ip);
    }
    public static Task<bool> SignedAsync(NpgsqlConnection db, Guid characterId, string day) => db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM plan_signatures WHERE character_id = @characterId AND day = @day::date)", new { characterId, day });
    private sealed record Signature(Guid CharacterId, string Day);

    /// <summary>Counts the votes that are due and carries out what was accepted. True when something was decided.</summary>
    public async Task<bool> DecideDueAsync()
    {
        await using var db = await source.OpenConnectionAsync(); var due = (await db.QueryAsync<Guid>("SELECT id FROM city_proposals WHERE status = 'open' AND closes_at <= now() ORDER BY closes_at LIMIT 10")).ToArray(); foreach (var id in due) await DecideAsync(db, id); return due.Length > 0;
    }
    private async Task DecideAsync(NpgsqlConnection db, Guid id, Signature? signed = null)
    {
        Row? p; Plan plan; LanePlan? laid = null; var (status, outcome) = ("accepted", "Đã được thông qua.");
        await using (var tx = await db.BeginTransactionAsync())
        {
            p = await db.QuerySingleOrDefaultAsync<Row>("SELECT id, kind, ward_id, parcel_id, plan::text, title, cost, residents_yes::int, (SELECT count(*) FROM proposal_votes v WHERE v.proposal_id = p.id AND in_favour)::int AS yes, (SELECT count(*) FROM proposal_votes v WHERE v.proposal_id = p.id AND NOT in_favour)::int AS no FROM city_proposals p WHERE id = @id AND status = 'open' FOR UPDATE", new { id });
            if (p is null) { if (signed is null) return; throw AppException.Conflict("vote_closed", "Đề xuất này đã kết thúc."); } if (signed is not null) outcome = "Kiến trúc sư trưởng đã ký duyệt.";
            plan = JsonSerializer.Deserialize<Plan>(p.Plan, JsonSerializerOptions.Web)!; await db.ExecuteAsync("SAVEPOINT work");
            if (signed is null && p.ResidentsYes + p.Yes <= WardModel.Asked - p.ResidentsYes + p.No) (status, outcome) = ("rejected", "Không đủ phiếu thuận.");
            else
                try
                {
                    if (p.Kind == "lane")
                    {
                        var (lane, problem) = await LaneAsync(db, map.Lots[map.IndexOf(p.ParcelId!.Value)]); if (lane is null) throw AppException.Conflict("land_rule", problem!); await developments.StartLaneAsync(db, lane, p.Title); laid = lane;
                    }
                    if (p.Kind == "rezone") await db.ExecuteAsync("UPDATE land_parcels SET zoning_code = @Zone WHERE id = @ParcelId", new { plan.Zone, p.ParcelId });
                    else
                    {
                        // Everything but a new zone costs the city money.
                        if (p.Kind == "public") await developments.StartAsync(db, p.ParcelId!.Value, null, BuildingType.Of(plan.Building!.Type!)!, plan.Building.Ground, plan.Building.Floors, p.Title, (_, _, _, _) => null);
                        if (!await CityLedger.MoveAsync(db, -p.Cost, "construction", $"proposal:{id}", p.Title)) throw AppException.Conflict("budget", "Ngân sách thành phố không đủ.");
                    }
                }
                catch (AppException e) when (signed is null) { await db.ExecuteAsync("ROLLBACK TO SAVEPOINT work"); (status, outcome) = ("failed", e.Message); }
            if (signed is not null)
                try { await db.ExecuteAsync("INSERT INTO plan_signatures(proposal_id, character_id, day) VALUES (@id, @CharacterId, @Day::date)", new { id, signed.CharacterId, signed.Day }); }
                catch (PostgresException e) when (e.SqlState == PostgresErrorCodes.UniqueViolation) { throw AppException.Conflict("signed_today", "Hôm nay bạn đã ký duyệt một đề xuất rồi."); }
            await db.ExecuteAsync("UPDATE city_proposals SET status = @status, outcome = @outcome, decided_at = now() WHERE id = @id", new { id, status, outcome });
            await db.ExecuteAsync("INSERT INTO city_news(body, parcel_id) VALUES (@body, @ParcelId)", new { body = signed is not null ? $"{p.Title}: kiến trúc sư trưởng đã ký duyệt." : $"{p.Title}: {(status == "accepted" ? "được thông qua" : status == "rejected" ? "bị bác" : "không thực hiện được")} với {p.ResidentsYes + p.Yes} phiếu thuận, {WardModel.Asked - p.ResidentsYes + p.No} phiếu chống.", p.ParcelId });
            if (status == "accepted" && p.Kind == "service") await city.RaiseServiceAsync(db, city.WardOf(p.WardId), plan.Service!);
            await tx.CommitAsync();
        }
        logger.LogInformation("Proposal {Title}: {Status}", p.Title, status); if (status != "accepted") return;
        if (laid is not null) foreach (var half in new[] { laid.North, laid.South }) await developments.OpenAsync(half.ParcelId);
        if (p.Kind == "rezone") await developments.RezoneAsync(p.ParcelId!.Value, plan.Zone!); if (p.Kind == "public") await developments.OpenAsync(p.ParcelId!.Value);
    }
}
