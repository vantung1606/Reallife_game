using System.Collections.Concurrent;
using Dapper;
using Npgsql;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.Homes;

/// <summary>What is known about one flat or hotel room that somebody has to do with. User: an account, whose characters share a household.</summary>
public sealed record SuiteState
{
    public int Style { get; init; } public int Quality { get; init; } = 1; public bool Locked { get; init; } = true; public bool Lights { get; init; } = true;
    public Guid? OwnerUser { get; init; } public Guid? Owner { get; init; } public string OwnerName { get; init; } = ""; public long? SalePrice { get; init; } public long? RentPrice { get; init; }
    public Guid? TenantUser { get; init; } public Guid? Tenant { get; init; } public string TenantName { get; init; } = ""; public DateTimeOffset LeaseEnds { get; init; } public IReadOnlyList<Guid> Keys { get; init; } = [];
    /// <summary>Furniture as the owner arranged it; null as long as nobody has.</summary>
    public IReadOnlyList<PlacedItem>? Items { get; init; }
    public bool Let(DateTimeOffset now) => TenantUser is not null && LeaseEnds > now;
    /// <summary>Who lives here now: the tenant while the contract runs, otherwise the owner.</summary>
    public Guid? Occupant(DateTimeOffset now) => Let(now) ? TenantUser : OwnerUser;
}

/// <summary>All flats and hotel rooms with an owner, a tenant or a look of their own, kept in memory so that doors open without asking the database. The database is the source.</summary>
public sealed class SuiteBook(NpgsqlDataSource source, WorldMap map, TimeProvider time)
{
    private readonly ConcurrentDictionary<(int Lot, int Code), SuiteState> states = new(); private readonly ConcurrentDictionary<(Guid Guest, int Lot, int Code), DateTimeOffset> visits = new();
    /// <summary>Something about a door, its rooms or who may be there has changed. Raised away from the simulation loop.</summary>
    public event Action<int, int>? Changed;
    private sealed record Row { public Guid ParcelId { get; init; } public int Code { get; init; } public int Style { get; init; } public int Quality { get; init; } public bool Locked { get; init; } public bool LightsOn { get; init; } public string? Items { get; init; } public Guid? Owner { get; init; } public Guid? OwnerUser { get; init; } public string? OwnerName { get; init; } public long? SalePrice { get; init; } public long? RentPrice { get; init; } public Guid? Tenant { get; init; } public Guid? TenantUser { get; init; } public string? TenantName { get; init; } public DateTime? EndsAt { get; init; } public Guid[] Keys { get; init; } = []; }
    private const string Everything = """
        SELECT s.parcel_id, s.code, s.style::int, s.quality::int, s.locked, s.lights_on, s.items::text AS items, o.character_id AS owner, oc.user_id AS owner_user, oc.name::text AS owner_name, o.sale_price, o.rent_price, l.character_id AS tenant, lc.user_id AS tenant_user, lc.name::text AS tenant_name, l.ends_at,
          ARRAY(SELECT k.character_id FROM suite_keys k WHERE k.parcel_id = s.parcel_id AND k.code = s.code) AS keys
        FROM suites s LEFT JOIN suite_ownership o ON o.parcel_id = s.parcel_id AND o.code = s.code AND o.released_at IS NULL LEFT JOIN characters oc ON oc.id = o.character_id
          LEFT JOIN suite_leases l ON l.parcel_id = s.parcel_id AND l.code = s.code AND l.ended_at IS NULL LEFT JOIN characters lc ON lc.id = l.character_id
        """;
    private void Keep(Row r)
    {
        if (map.Find(r.ParcelId) is not { } lot) return; states[(lot, r.Code)] = new() { Style = r.Style, Quality = r.Quality, Locked = r.Locked, Lights = r.LightsOn, Items = r.Items is null ? null : [.. SuiteService.Pieces(r.Items).Select(p => new PlacedItem(p.Kind, p.X, p.Z, p.Turn))], Owner = r.Owner, OwnerUser = r.OwnerUser, OwnerName = r.OwnerName ?? "", SalePrice = r.SalePrice, RentPrice = r.RentPrice, Tenant = r.Tenant, TenantUser = r.TenantUser, TenantName = r.TenantName ?? "", LeaseEnds = r.EndsAt is { } e ? new(DateTime.SpecifyKind(e, DateTimeKind.Utc)) : default, Keys = r.Keys };
    }
    public async Task LoadAsync() { await using var db = await source.OpenConnectionAsync(); foreach (var r in await db.QueryAsync<Row>(Everything)) Keep(r); }
    /// <summary>Reads one again after a change was committed, and tells whoever stands in it.</summary>
    public async Task RefreshAsync(Guid parcel, int code) { await using var db = await source.OpenConnectionAsync(); if (await db.QuerySingleOrDefaultAsync<Row>(Everything + " WHERE s.parcel_id = @parcel AND s.code = @code", new { parcel, code }) is { } r) Keep(r); if (map.Find(parcel) is { } lot) Changed?.Invoke(lot, code); }

    private static readonly SuiteState empty = new();
    public SuiteState Of(int lot, int code) => states.GetValueOrDefault((lot, code), empty);
    public IEnumerable<(int Lot, int Code, SuiteState State)> All => states.Select(s => (s.Key.Lot, s.Key.Code, s.Value));
    public bool Lives(Guid user, int lot, int code) => Of(lot, code).Occupant(time.GetUtcNow()) == user;
    /// <summary>Whether a door lets somebody in: those who live there, those who have a key or were asked in, and everybody while it stands open. A flat nobody has yet stays shut, but may be looked at.</summary>
    public bool Admits(Guid user, Guid character, int lot, int code)
    {
        var s = Of(lot, code); var lives = s.Occupant(time.GetUtcNow()); if (lives == user) return true; if (lives is null) return false; if (!s.Locked || s.Keys.Contains(character)) return true; return visits.TryGetValue((character, lot, code), out var until) && until > time.GetUtcNow();
    }
    /// <summary>For a while only: a guest who rang, or somebody who looks at a flat before renting it.</summary>
    public void Visit(Guid character, int lot, int code, TimeSpan lasts) => visits[(character, lot, code)] = time.GetUtcNow() + lasts;
    public bool Visiting(Guid character, int lot, int code) => visits.TryGetValue((character, lot, code), out var until) && until > time.GetUtcNow();
    public bool Used(int lot) => states.Any(s => s.Key.Lot == lot && s.Value.Occupant(time.GetUtcNow()) is not null);

    /// <summary>What the building at a place has behind its doors; null for buildings without flats.</summary>
    public (bool Hotel, int Floors)? House(int lot) => map.Lots[lot] is { Building: { } b, Site: null } l && InteriorPlan.HasSuites(l) ? (l.Kind == "hotel", InteriorPlan.FloorsOf(l)) : null;
    /// <summary>The kind behind one door, or null where there is no such door.</summary>
    public SuiteKind? KindOf(int lot, int code)
    {
        if (House(lot) is not { } h) return null; var (floor, door) = Suites.Split(code); if (floor < 1 || floor >= h.Floors || !InteriorPlan.HasDoors(map.Lots[lot], floor)) return null; var on = Suites.On(h.Hotel, floor, h.Floors); return door >= 1 && door <= on.Length ? Suites.Kind(on[door - 1]) : null;
    }
}
