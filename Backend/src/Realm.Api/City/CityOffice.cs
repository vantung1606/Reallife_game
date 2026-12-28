using Dapper;
using Npgsql;
using Realm.Api.Common;
using Realm.Api.Realtime;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.City;

/// <summary>The city's own work: buildings are finished, votes are counted, days pass, and the city grows where people need it.</summary>
public sealed class CityOffice(NpgsqlDataSource source, WorldMap map, CityState city, Developments developments, Proposals proposals, WorldServer world, IConfiguration settings, ILogger<CityOffice> logger) : BackgroundService
{
    private const double Full = 0.92, Missing = 0.35; private const int MaxSites = 4, Pace = 2, SmallWard = 250;
    /// <summary>Building sites the city keeps going while people play, and seconds between two decisions about them.</summary>
    private const int Busy = 1, Rest = 60;
    /// <summary>Narrower plots are left to players, who start with little. No site of the city grows higher than this, so that work comes to an end while people watch.</summary>
    private const double ForPlayers = 26; private const int KeepFree = 10;   // empty plots the city leaves alone, so that there is always land to buy
    private const int Tallest = 14;
    private readonly TaskCompletionSource ready = new(TaskCreationOptions.RunContinuationsAsynchronously);
    /// <summary>Completes when the numbers of the city are loaded.</summary>
    public Task Ready => ready.Task;

    protected override async Task ExecuteAsync(CancellationToken stop)
    {
        try { await city.LoadAsync(); await developments.ResumeAsync(); ready.SetResult(); } catch (Exception e) { ready.TrySetException(e); throw; }
        var length = city.DaySeconds; double spent = 0, rested = 0; var busy = settings.GetValue<int?>("Realm:CitySites") ?? Busy; using var timer = new PeriodicTimer(TimeSpan.FromSeconds(1));
        while (await timer.WaitForNextTickAsync(stop))
            try
            {
                await developments.FinishDueAsync(); if (await proposals.DecideDueAsync()) world.Tell(new { t = "city" });
                // The city waits for its people: nothing grows while nobody plays.
                if (world.Online > 0) { spent++; if (++rested >= Rest) { rested = 0; await BuildOnAsync(busy); } } if (spent < length) continue; spent = 0; await PassDayAsync();
            }
            catch (Exception e) when (e is not OperationCanceledException) { logger.LogError(e, "The city office could not finish its round"); }
    }

    public async Task PassDayAsync()
    {
        await using var db = await source.OpenConnectionAsync(); var reports = await city.PassDayAsync(db); await PriceAsync(db, reports); await GrowAsync(db, reports); world.Tell(new { t = "city" });
        logger.LogInformation("City day {Day}: {People} people, quality {Quality:0.00}", city.Day, city.Population, CityState.Quality(reports));
    }

    /// <summary>The city asks today's price for its own land.</summary>
    private async Task PriceAsync(NpgsqlConnection db, WardReport[] reports)
    {
        var offers = await db.QueryAsync<(Guid Listing, Guid Parcel, long Reference, string Founded)>("SELECT pl.id, p.id, p.reference_price, p.founded_as FROM property_listings pl JOIN parcel_ownership o ON o.id = pl.ownership_id AND o.owner_type = 'government' JOIN land_parcels p ON p.id = pl.parcel_id WHERE pl.status = 'active'");
        var next = offers.Where(o => map.Find(o.Parcel) is not null).Select(o => { var lot = map.Lots[map.IndexOf(o.Parcel)]; return (o.Listing, Price: Math.Max(100, city.LandValue(o.Reference, lot, o.Founded, reports[lot.Ward]) / 100 * 100)); }).ToArray();
        await db.ExecuteAsync("UPDATE property_listings l SET price = n.price FROM unnest(@ids, @prices) AS n(id, price) WHERE l.id = n.id AND l.status = 'active' AND l.price <> n.price", new { ids = next.Select(n => n.Listing).ToArray(), prices = next.Select(n => n.Price).ToArray() });
    }

    /// <summary>Homes are added where nearly all are taken, workplaces when work is short, public places where most people miss them. One decision a day.</summary>
    private async Task GrowAsync(NpgsqlConnection db, WardReport[] reports)
    {
        if (developments.Open >= MaxSites) return; var employment = city.Employment(reports);
        // Networks first: without them nothing else may be built. The office proposes, people decide.
        for (var w = 0; w < reports.Length; w++) foreach (var s in WardModel.Services) if (reports[w].Coverage[s] < 0.97)
        {
            if (await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM city_proposals WHERE ward_id = @id AND kind = 'service' AND plan ->> 'service' = @s AND (status = 'open' OR decided_at > now() - interval '1 day' AND status <> 'accepted'))", new { id = city.WardId(w), s })) continue;
            await proposals.WriteAsync(db, null, "service", null, null, null, w, s, $"Mạng lưới chỉ đáp ứng {Percent(reports[w].Coverage[s])} nhu cầu của phường."); return;
        }
        if (await ProposePublicAsync(db, reports) || city.Day % Pace != 0) return;
        foreach (var w in Enumerable.Range(0, reports.Length).Where(w => reports[w].Stock.Housing > 0).OrderByDescending(w => reports[w].Occupancy))
        {
            var r = reports[w]; var homes = r.Occupancy >= Full; if (!homes && employment >= 0.95) break;
            foreach (var code in homes ? new[] { "apartments", "house" } : ["office", "factory"]) if (await InfillAsync(db, w, BuildingType.Of(code)!, homes ? $"{Percent(r.Occupancy)} nhà ở của phường đã có người, nên thành phố xây thêm." : $"Cả thành phố chỉ đủ việc cho {Percent(employment)} người đi làm.")) return;
        }
    }
    private static string Percent(double part) => $"{part * 100:0}%";
    /// <summary>A park or a school for the largest ward that has next to none, on the city's own land. People vote on it; a no is respected for a while.</summary>
    private async Task<bool> ProposePublicAsync(NpgsqlConnection db, WardReport[] reports)
    {
        foreach (var w in Enumerable.Range(0, reports.Length).Where(w => reports[w].Population >= SmallWard).OrderByDescending(w => reports[w].Population))
            foreach (var (code, what) in new[] { ("park", "mảng xanh"), ("school", "chỗ học") })
            {
                if (reports[w].Coverage[code] >= Missing || await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM city_proposals WHERE ward_id = @id AND kind = 'public' AND (status = 'open' OR decided_at > now() - interval '1 day'))", new { id = city.WardId(w) })) continue;
                var type = BuildingType.Of(code)!; var own = await OwnAsync(db, type);
                foreach (var lot in map.Lots.Where(l => l.Ward == w && own.Contains(l.ParcelId) && !Developments.Protected(l) && l.Site is null && l.Grounds is null).OrderBy(l => Floor(l.Building)).Take(4))
                {
                    var plot = developments.PlotOf(lot); var b = plot.Bounds; var plan = code == "park" ? (new Ground(b.X0 + 3, b.Z0 + 3, b.X1 - 3, b.Z1 - 3), 0) : Best(plot, await Developments.ZoneAsync(db, lot.ParcelId), type); if (plan is not { } fit) continue;
                    try { await proposals.WriteAsync(db, null, "public", lot.ParcelId, null, new(code, fit.Item2, fit.Item1.X0, fit.Item1.Z0, fit.Item1.X1, fit.Item1.Z1, 0), null, null, $"Phường mới có {Percent(reports[w].Coverage[code])} {what} cần thiết."); return true; }
                    catch (AppException e) { logger.LogInformation("No {Type} on {Code}: {Why}", code, lot.Code, e.Message); }
                }
            }
        return false;
    }
    private static async Task<HashSet<Guid>> OwnAsync(NpgsqlConnection db, BuildingType type) => (await db.QueryAsync<Guid>("SELECT o.parcel_id FROM parcel_ownership o JOIN land_parcels p ON p.id = o.parcel_id WHERE o.owner_type = 'government' AND o.released_at IS NULL AND p.zoning_code = ANY(@Zones) AND NOT EXISTS (SELECT 1 FROM starter_plots s WHERE s.parcel_id = p.id)", new { type.Zones })).ToHashSet();
    /// <summary>Replaces one of the city's own small buildings by the largest one the rules allow. False when there is no place for it.</summary>
    private async Task<bool> InfillAsync(NpgsqlConnection db, int ward, BuildingType type, string reason)
    {
        var own = await OwnAsync(db, type);
        foreach (var lot in map.Lots.Where(l => l.Ward == ward && own.Contains(l.ParcelId) && !Developments.Protected(l) && l.Site is null && l.Grounds is null).OrderBy(l => Floor(l.Building)).Take(6))
        {
            var zone = await Developments.ZoneAsync(db, lot.ParcelId); if (Best(developments.PlotOf(lot), zone, type) is not { } best || LandRules.Floor(best.Ground, best.Floors) < Floor(lot.Building) * 1.25 || city.Shortage(lot, type, best.Ground, best.Floors) is not null) continue;
            if (await OpenSiteAsync(db, lot, type, best.Ground, best.Floors, reason, $"city-growth:{city.Day}") is { } done) return done;
        }
        return false;
    }
    /// <summary>Pays for a building of the city and puts the fence up. Null when the rules do not allow it here, false when the money is short.</summary>
    private async Task<bool?> OpenSiteAsync(NpgsqlConnection db, Lot lot, BuildingType type, Ground ground, int floors, string reason, string key)
    {
        await using var tx = await db.BeginTransactionAsync(); long price;
        try { price = await developments.StartAsync(db, lot.ParcelId, null, type, ground, floors, reason, city.Shortage); } catch (AppException e) { logger.LogInformation("Nothing is built on {Code}: {Why}", lot.Code, e.Message); return null; }
        if (!await CityLedger.MoveAsync(db, -price, "construction", key, $"Xây {type.Name.ToLowerInvariant()} tại {lot.Number} {lot.Street}")) return false;
        await developments.TellAsync(db, lot, $"Khởi công {type.Name.ToLowerInvariant()} {floors} tầng tại {lot.Number} {lot.Street}. {reason}"); await tx.CommitAsync(); await developments.OpenAsync(lot.ParcelId); return true;
    }

    /// <summary>What may rise on empty building land of a zone.</summary>
    private static readonly Dictionary<string, string[]> Suits = new() { ["R1"] = ["house"], ["RM"] = ["townhouses", "apartments"], ["R2"] = ["apartments"], ["C1"] = ["office", "townhouses", "mall", "hotel"], ["O1"] = ["office"], ["S1"] = ["market", "townhouses"], ["E1"] = ["mall", "townhouses"], ["I1"] = ["factory"] };
    /// <summary>The city grows by itself while people play: whenever fewer sites than wanted are going, work starts on another empty plot; when none is left, a small old building makes way for a larger one. True when work began.</summary>
    public async Task<bool> BuildOnAsync(int wanted)
    {
        await using var db = await source.OpenConnectionAsync(); if (wanted <= 0 || (await db.QueryAsync<Guid>("SELECT parcel_id FROM developments WHERE finished_at IS NULL AND character_id IS NULL")).Count(id => map.Find(id) is not null) >= wanted) return false;
        var own = (await db.QueryAsync<Guid>("SELECT parcel_id FROM parcel_ownership WHERE owner_type = 'government' AND released_at IS NULL")).ToHashSet();
        var room = map.Lots.Count(l => l.Kind == "plot" && l.Site is null && l.Building is null && own.Contains(l.ParcelId)) > KeepFree;
        if (room) foreach (var lot in map.Lots.Where(l => l.Kind == "plot" && l.Site is null && l.Building is null && l.Bounds.Width >= ForPlayers && own.Contains(l.ParcelId)).OrderBy(_ => Random.Shared.Next()).Take(6))
        {
            if (!Suits.TryGetValue(lot.Zone, out var types)) continue; var type = BuildingType.Of(types[Random.Shared.Next(types.Length)])!;
            if (Best(developments.PlotOf(lot), await Developments.ZoneAsync(db, lot.ParcelId), type) is not { } best) continue; var top = Math.Min(best.Floors, Tallest); var floors = top <= type.MinFloors ? best.Floors : Random.Shared.Next(type.MinFloors, top + 1);
            if (await OpenSiteAsync(db, lot, type, best.Ground, floors, $"{map.Wards[lot.Ward].Name} đang lớn lên.", $"city-site:{lot.Code}:{Guid.NewGuid():N}") is { } done) return done;
        }
        foreach (var ward in Enumerable.Range(0, map.Wards.Count).Where(w => map.Wards[w].Look is "city" or "new").OrderBy(_ => Random.Shared.Next()).Take(3)) foreach (var code in new[] { "apartments", "office", "townhouses" })
            foreach (var lot in map.Lots.Where(l => l.Ward == ward && own.Contains(l.ParcelId) && l.Building is not null && l.Site is null && !Developments.Protected(l)).OrderBy(l => Floor(l.Building)).Take(4))
            {
                var type = BuildingType.Of(code)!; var zone = await Developments.ZoneAsync(db, lot.ParcelId); if (Best(developments.PlotOf(lot), zone with { MaxFloors = Math.Min(zone.MaxFloors, Tallest) }, type) is not { } best || LandRules.Floor(best.Ground, best.Floors) < Floor(lot.Building) * 1.25) continue;
                if (await OpenSiteAsync(db, lot, type, best.Ground, best.Floors, "Nhà cũ nhường chỗ cho công trình lớn hơn.", $"city-site:{lot.Code}:{Guid.NewGuid():N}") is { } done) return done;
            }
        return false;
    }
    private static double Floor(Building? b) => b is null ? 0 : b.Footprint.Width * b.Footprint.Depth * b.Floors;
    /// <summary>A roomy building in the middle of the plot, with as many floors as the zone gives.</summary>
    public static (Ground Ground, int Floors)? Best(Plot plot, ZoneRule zone, BuildingType type)
    {
        var b = plot.Bounds; double width = Math.Floor(Math.Min(b.Width - 8, type.Code == "house" ? 24 : 60)), depth = Math.Floor(Math.Min(b.Depth - 12, type.Code == "house" ? 16 : 26)), x = Math.Round((b.X0 + b.X1 - width) / 2, 1);
        var g = plot.Facing > 0 ? new Ground(x, Math.Round(b.Z1 - 6 - depth, 1), x + width, Math.Round(b.Z1 - 6, 1)) : new Ground(x, Math.Round(b.Z0 + 6, 1), x + width, Math.Round(b.Z0 + 6 + depth, 1));
        for (var floors = Math.Min(type.MaxFloors, zone.MaxFloors); floors >= type.MinFloors; floors--) if (LandRules.Problem(plot, zone, type, g, floors) is null) return (g, floors); return null;
    }
}
