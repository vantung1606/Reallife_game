using Dapper;
using Npgsql;
using Realm.Api.Characters;
using Realm.Api.Common;
using Realm.Api.Jobs;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.City;

public static class CityEndpoints
{
    public const int RentDays = 10;
    private sealed record LotRow { public Guid Id { get; init; } public string OwnerType { get; init; } = ""; public bool Mine { get; init; } public long Reference { get; init; } public string FoundedAs { get; init; } = ""; public long? Price { get; init; } }
    private sealed record ProposalRow
    {
        public Guid Id { get; init; } public string Kind { get; init; } = ""; public string Title { get; init; } = ""; public string Reason { get; init; } = ""; public long Cost { get; init; } public Guid WardId { get; init; } public Guid? ParcelId { get; init; } public string? Proposer { get; init; } public bool Mine { get; init; } public bool Office { get; init; }
        public string Status { get; init; } = ""; public string Outcome { get; init; } = ""; public DateTime ClosesAt { get; init; } public int ResidentsYes { get; init; } public int Yes { get; init; } public int No { get; init; } public bool? Vote { get; init; }
    }
    private sealed record EstateRow { public long Reference { get; init; } public string FoundedAs { get; init; } = ""; public Guid? Owner { get; init; } public bool Mine { get; init; } public bool Starter { get; init; } public DateTime Since { get; init; } public string? Reason { get; init; } public string? Shop { get; init; } public bool OwnShop { get; init; } }

    /// <summary>The day as people in Viet Nam count it.</summary>
    private static string Today(TimeProvider time) => Realm.Domain.Journey.Day(time.GetUtcNow()).Key;

    public static void MapCity(this RouteGroupBuilder api)
    {
        api.MapGet("/city", async (Guid character, TimeProvider time, CityState city, CityOffice office, WorldMap map, NpgsqlDataSource source, HttpContext h) =>
        {
            await office.Ready; await using var db = await source.OpenConnectionAsync(); var user = h.User.UserId(); await CharacterService.EnsureOwnedAsync(db, user, character); var reports = city.Reports(); var standing = await Proposals.StandingAsync(db, user, character);
            var list = await db.QueryAsync<ProposalRow>("""
                SELECT p.id, p.kind, p.title, p.reason, p.cost, p.ward_id, p.parcel_id, CASE WHEN c.public_ownership THEN c.name::text END AS proposer, coalesce(c.user_id = @user, false) AS mine, p.character_id IS NULL AS office, p.status, p.outcome, p.closes_at, p.residents_yes::int,
                  (SELECT count(*) FROM proposal_votes v WHERE v.proposal_id = p.id AND v.in_favour)::int AS yes, (SELECT count(*) FROM proposal_votes v WHERE v.proposal_id = p.id AND NOT v.in_favour)::int AS no, (SELECT v.in_favour FROM proposal_votes v WHERE v.proposal_id = p.id AND v.user_id = @user) AS vote
                FROM city_proposals p LEFT JOIN characters c ON c.id = p.character_id WHERE p.status = 'open' OR p.decided_at > now() - interval '2 days' ORDER BY (p.status = 'open') DESC, coalesce(p.decided_at, p.closes_at) DESC LIMIT 40
                """, new { user });
            return Reply.Ok(new
            {
                city.Day, city.Population, treasury = await CityLedger.TreasuryAsync(db), quality = Math.Round(CityState.Quality(reports), 3), employment = Math.Round(city.Employment(reports), 3), housing = (int)reports.Sum(r => r.Stock.Housing), jobs = (int)reports.Sum(r => r.Stock.Jobs), asked = WardModel.Asked, fee = Proposals.Fee, levelCost = WardModel.LevelCost,
                wards = reports.Select((r, w) => new { map.Wards[w].Name, map.Wards[w].District, r.Population, housing = (int)r.Stock.Housing, jobs = (int)r.Stock.Jobs, quality = Math.Round(r.Quality, 3), occupancy = Math.Round(r.Occupancy, 3), value = Math.Round(r.Value, 3), coverage = r.Coverage.ToDictionary(c => c.Key, c => Math.Round(c.Value, 3)), levels = city.Levels(w), capacity = WardModel.UsersPerLevel, users = (int)WardModel.Users(r.Population, r.Stock.Jobs) }),
                zones = await db.QueryAsync("SELECT code, name, about, max_floors::int AS \"maxFloors\", max_coverage_pct::int AS coverage, value_pct::int AS \"valuePct\", is_tradable AS open FROM zoning_rules ORDER BY sort_order, code"),
                types = BuildingType.All, me = new { signed = standing.Rank == "architect" && await Proposals.SignedAsync(db, character, Today(time)), standing.Rank, standing.Plots, standing.Built, standing.Invested, needBuilt = 2, needInvested = Proposals.DeveloperInvests },
                proposals = list.Where(p => city.WardOf(p.WardId) >= 0).Select(p => new { p.Id, p.Kind, p.Title, p.Reason, p.Cost, ward = city.WardOf(p.WardId), p.ParcelId, proposer = p.Mine ? "Bạn" : p.Proposer, p.Office, p.Status, p.Outcome, closesIn = Math.Max(0, (int)(p.ClosesAt - DateTime.UtcNow).TotalSeconds), p.ResidentsYes, p.Yes, p.No, p.Vote }),
                days = (await db.QueryAsync("SELECT day, population, housing, jobs, quality::float8 AS quality, treasury FROM city_days ORDER BY day DESC LIMIT 30")).Reverse(), news = await db.QueryAsync("SELECT id, body, parcel_id AS \"parcelId\", created_at AS \"createdAt\" FROM city_news ORDER BY id DESC LIMIT 20")
            });
        });
        // One short row per plot, in the order of the map: owner (0 city, 1 private, 2 mine, 3 kept for newcomers), land value, asking price.
        api.MapGet("/city/lots", async (CityState city, CityOffice office, WorldMap map, NpgsqlDataSource source, HttpContext h) =>
        {
            await office.Ready; await using var db = await source.OpenConnectionAsync(); var reports = city.Reports();
            var rows = (await db.QueryAsync<LotRow>("SELECT p.id, o.owner_type, coalesce(c.user_id = @user, false) AS mine, p.reference_price AS reference, p.founded_as, pl.price FROM land_parcels p JOIN parcel_ownership o ON o.parcel_id = p.id AND o.released_at IS NULL LEFT JOIN characters c ON c.id = o.character_id LEFT JOIN property_listings pl ON pl.parcel_id = p.id AND pl.status = 'active'", new { user = h.User.UserId() })).ToDictionary(r => r.Id);
            return Reply.Ok(map.Lots.Select(l => { var r = rows[l.ParcelId]; return new object?[] { r.Mine ? 2 : r.OwnerType != "government" ? 1 : l.Starter ? 3 : 0, city.LandValue(r.Reference, l, r.FoundedAs, reports[l.Ward]), r.Price }; }));
        });
        // What the simulation measured on every road between two junctions: [x0, z0, x1, z1, vehicles, metres per second].
        api.MapGet("/city/events", async (NpgsqlDataSource source) =>
        {
            await using var db = await source.OpenConnectionAsync();
            var rows = await db.QueryAsync("""
                SELECT id, kind, title, coalesce(config->>'description', '') AS description,
                  starts_at AS "startsAt", ends_at AS "endsAt", (starts_at <= now() AND ends_at > now()) AS live
                FROM city_events
                WHERE ends_at > now()
                ORDER BY (starts_at <= now()) DESC, starts_at ASC
                LIMIT 20
                """);
            return Reply.Ok(rows);
        });
        api.MapGet("/city/traffic", async (Vehicles.Garage garage) => Reply.Ok(await garage.Ask(() => garage.Flow.Report().Select(s => new[] { s.X0, s.Z0, s.X1, s.Z1, Math.Round(s.Vehicles, 2), Math.Round(s.Speed, 2) }).ToArray())));
        api.MapGet("/characters/{id:guid}/estate/{parcel:guid}", async (Guid id, Guid parcel, CityState city, CityOffice office, WorldMap map, NpgsqlDataSource source, HttpContext h) => { await office.Ready; await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, h.User.UserId(), id); return Reply.Ok((await EstateAsync(db, city, map, id, parcel)).View); });
        api.MapPost("/characters/{id:guid}/estate/{parcel:guid}/build", async (Guid id, Guid parcel, BuildRequest r, Developments works, CityState city, CityOffice office, HttpContext h) => { await office.Ready; await works.BuildAsync(h.User.UserId(), id, parcel, r, h.Request.Headers["Idempotency-Key"].ToString(), city.Shortage, h.Ip()); return Reply.Ok(null); });
        api.MapPost("/characters/{id:guid}/estate/{parcel:guid}/rent", async (Guid id, Guid parcel, CityState city, CityOffice office, WorldMap map, NpgsqlDataSource source, HttpContext h) =>
        {
            await office.Ready; var key = h.Request.Headers["Idempotency-Key"].ToString(); if (key.Length is < 8 or > 100) throw AppException.Invalid("Header 'Idempotency-Key' must have 8-100 characters."); var user = h.User.UserId();
            await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, user, id); await using var tx = await db.BeginTransactionAsync(); await db.ExecuteAsync("SELECT 1 FROM parcel_ownership WHERE parcel_id = @parcel AND released_at IS NULL FOR UPDATE", new { parcel });
            var (_, mine, due) = await EstateAsync(db, city, map, id, parcel); if (!mine) throw new AppException(403, "not_owner", "Lô đất này không phải của bạn."); if (due <= 0) throw AppException.Conflict("no_rent", "Chưa có tiền thuê để thu.");
            if (await JobService.TransferAsync(db, user, id, due, "rent", key, "Tiền thuê nhà đất") is not { } ledger) return Reply.Ok(new { amount = 0L });
            await db.ExecuteAsync("INSERT INTO rent_collections(parcel_id, character_id, amount, ledger_transaction_id) VALUES (@parcel, @id, @due, @ledger)", new { parcel, id, due, ledger }); await tx.CommitAsync(); return Reply.Ok(new { amount = due });
        });
        api.MapPost("/city/proposals", async (ProposalRequest r, Proposals p, CityOffice office, HttpContext h) => { await office.Ready; return Reply.Created(new { id = await p.OpenAsync(h.User.UserId(), r, h.Request.Headers["Idempotency-Key"].ToString(), h.Ip()) }); });
        api.MapPost("/city/proposals/{id:guid}/vote", async (Guid id, VoteRequest r, Proposals p, HttpContext h) => { await p.VoteAsync(h.User.UserId(), id, r.InFavour); return Reply.Ok(null); });
        api.MapPost("/city/proposals/{id:guid}/sign", async (Guid id, SignRequest r, TimeProvider time, Proposals p, CityOffice office, HttpContext h) => { await office.Ready; await p.SignAsync(h.User.UserId(), r.CharacterId, id, Today(time), h.Ip()); return Reply.Ok(null); });
        api.MapPost("/city/proposals/{id:guid}/veto", async (Guid id, Proposals p, HttpContext h) => { await p.VetoAsync(h.User.UserId(), id, h.Ip()); return Reply.Ok(null); });
    }

    /// <summary>What a plot is worth and what its building has earned since the owner last collected. At most ten city days are kept.</summary>
    private static async Task<(object View, bool Mine, long Due)> EstateAsync(NpgsqlConnection db, CityState city, WorldMap map, Guid character, Guid parcel)
    {
        var row = await db.QuerySingleOrDefaultAsync<EstateRow>("""
            SELECT p.reference_price AS reference, p.founded_as, o.character_id AS owner, coalesce(o.character_id = @character, false) AS mine, EXISTS (SELECT 1 FROM starter_plots s WHERE s.parcel_id = p.id) AS starter,
              greatest(o.acquired_at, (SELECT max(collected_at) FROM rent_collections r WHERE r.parcel_id = p.id AND r.character_id = @character), (SELECT max(finished_at) FROM developments d WHERE d.parcel_id = p.id)) AS since,
              (SELECT reason FROM developments d WHERE d.parcel_id = p.id AND d.replaced_at IS NULL ORDER BY started_at DESC LIMIT 1) AS reason,
              (SELECT b.name::text FROM businesses b WHERE b.parcel_id = p.id AND b.status = 'active') AS shop, EXISTS (SELECT 1 FROM businesses b WHERE b.parcel_id = p.id AND b.status = 'active' AND NOT b.leased) AS own_shop
            FROM land_parcels p JOIN parcel_ownership o ON o.parcel_id = p.id AND o.released_at IS NULL WHERE p.id = @parcel
            """, new { character, parcel }) ?? throw AppException.NotFound("Parcel");
        var lot = map.Lots[map.IndexOf(parcel)]; var r = city.Reports()[lot.Ward]; var use = CityState.Use(lot.Building, lot.Kind); var land = city.LandValue(row.Reference, lot, row.FoundedAs, r); var rents = !row.Starter && lot.Building is not null && lot.Name is null; var daily = rents ? WardModel.Rent(use.Worth, r) : 0;
        // The owner's own shop uses the ground floor, so only the floors above are let.
        if (row.OwnShop) daily = daily * (lot.Building!.Floors - 1) / Math.Max(1, lot.Building.Floors);
        var days = Math.Clamp((DateTime.UtcNow - row.Since).TotalSeconds / city.DaySeconds, 0, RentDays); var due = row.Mine ? (long)(daily * days) : 0;
        var (lane, noLane) = await Proposals.LaneAsync(db, map, lot);
        return (new { lane = lane is null ? null : new { lane.X, lane.Z0, lane.Z1, lane.Cost, from = lane.North.Street, to = lane.South.Street }, noLane, land, building = use.Worth, people = (int)use.People, jobs = (int)use.Jobs, daily, due, keeps = RentDays, isProtected = Developments.Protected(lot), row.Reason, row.Shop }, row.Mine, due);
    }
}
