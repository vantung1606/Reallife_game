using System.IO.Compression;
using System.Text.Json;
using Dapper;
using Npgsql;
using Realm.Api.Common;
using Realm.Domain;
using Realm.Domain.Football;

namespace Realm.Api.World;

public static class WorldEndpoints
{
    private const int MaxPageSize = 50;
    private sealed record AddressRow
    {
        public Guid ParcelId { get; init; } public string ParcelCode { get; init; } = ""; public string? PlaceName { get; init; } public string Kind { get; init; } = "";
        public string Address { get; init; } = ""; public double X { get; init; } public double Z { get; init; } public decimal AreaM2 { get; init; } public string ZoningCode { get; init; } = "";
        public long ReferencePrice { get; init; } public string OwnerType { get; init; } = ""; public string? OwnerName { get; init; } public bool Mine { get; init; } public Guid? ListingId { get; init; } public long? ListingPrice { get; init; } public int Total { get; init; }
    }
    private sealed record HistoryRow { public DateTime AcquiredAt { get; init; } public DateTime? ReleasedAt { get; init; } public string OwnerType { get; init; } = ""; public string? OwnerName { get; init; } public string CertificateNumber { get; init; } = ""; public long? Price { get; init; } }

    // A character's name is exposed only when that player opted in to public ownership.
    private const string OwnerName = "CASE o.owner_type WHEN 'business' THEN b.name::text WHEN 'character' THEN CASE WHEN ch.public_ownership THEN ch.name::text END ELSE 'NOVA CITY' END";
    private const string Select = $"""
        SELECT p.id AS parcel_id, p.parcel_code, l.place_name, l.kind, concat_ws(', ', l.house_number || ' ' || s.name, w.name, d.name, c.name) AS address,
          l.position[0] AS x, l.position[1] AS z, p.area_m2, p.zoning_code, p.reference_price, o.owner_type, {OwnerName} AS owner_name, coalesce(ch.user_id = @viewer, false) AS mine,
          pl.id AS listing_id, pl.price AS listing_price, count(*) OVER ()::int AS total
        FROM land_parcels p JOIN locations l ON l.id = p.location_id JOIN streets s ON s.id = l.street_id JOIN wards w ON w.id = s.ward_id
        JOIN districts d ON d.id = w.district_id JOIN cities c ON c.id = d.city_id
        JOIN parcel_ownership o ON o.parcel_id = p.id AND o.released_at IS NULL
        LEFT JOIN characters ch ON ch.id = o.character_id LEFT JOIN businesses b ON b.id = o.business_id
        LEFT JOIN property_listings pl ON pl.parcel_id = p.id AND pl.status = 'active'
        """;

    public static void MapWorld(this RouteGroupBuilder api)
    {
        // The founded city never changes, so it is packed once. What was rebuilt since comes with the greeting of the socket.
        var packed = new Lazy<byte[]>(() => Pack(((IEndpointRouteBuilder)api).ServiceProvider.GetRequiredService<WorldMap>()));
        api.MapGet("/world/map", (HttpContext http) =>
        {
            http.Response.Headers.CacheControl = "public, max-age=300"; http.Response.Headers.Vary = "Accept-Encoding";
            if (!http.Request.Headers.AcceptEncoding.ToString().Contains("gzip")) return Results.Stream(new GZipStream(new MemoryStream(packed.Value), CompressionMode.Decompress), "application/json");
            http.Response.Headers.ContentEncoding = "gzip"; return Results.Bytes(packed.Value, "application/json");
        }).AllowAnonymous();
        static object Sports() => new { name = SportsGround.Name, bounds = SportsGround.Bounds, pitches = SportsGround.Pitches.Select(p => new[] { p.X, p.Y }), units = SportsGround.Units.Select(u => new { u.Kind, u.X0, u.X1 }), back = SportsGround.HallBack, counter = SportsGround.Counter, front = SportsGround.HallFront, SportsGround.Stands, stepHigh = SportsGround.StepHigh, stepDeep = SportsGround.StepDeep, masts = SportsGround.Masts.Select(p => new[] { p.X, p.Y }), parking = SportsGround.Parking, west = new[] { SportsGround.WestGate0, SportsGround.WestGate1 }, south = new[] { SportsGround.SouthGate0, SportsGround.SouthGate1 }, statue = new[] { SportsGround.Statue.X, SportsGround.Statue.Y }, trees = SportsGround.Trees.Select(t => new[] { t.X, t.Z }), tables = SportsGround.Tables.Select(t => new[] { t.X, t.Z }), benches = SportsGround.BenchPlaces.Select(b => new[] { b.X, b.Z, b.Yaw }), parked = SportsGround.Parked.Select(p => new[] { p.X, p.Z, p.Yaw, p.Kind, p.Paint }), lamps = SportsGround.Lamps.Select(l => new[] { l.X, l.Z, l.Yaw }), machines = SportsGround.Machines.Select(m => new[] { m.X, m.Z, m.Yaw }), SportsGround.Stations, SportsGround.Seats };
        static byte[] Pack(WorldMap map)
        {
            var data = new Envelope(true, new { map.Wards, map.Roads, lots = map.Founded, map.Lakes, map.TaxiStands, map.Walls, map.Shores, map.Rails, map.Waters, map.Bridges, map.Stacks, map.Sea, park = map.Park?.View(), petrol = PetrolGround.View(), bus = BusGround.View(), sports = Sports(), racing = Realm.Domain.Racing.RacingGround.View(), farm = Realm.Domain.Farming.FarmGround.View(), piers = map.Piers.Select(p => new { p.Name, p.Kind, p.Decks, p.Boat, p.X, p.Z, p.Yaw }), town = map.Limits with { Z1 = WorldMap.TownZ }, limits = map.Limits, spawn = new { x = WorldMap.SpawnX, z = WorldMap.SpawnZ } }, null);
            using var bytes = new MemoryStream(); using (var gzip = new GZipStream(bytes, CompressionLevel.SmallestSize, true)) JsonSerializer.Serialize(gzip, data, JsonSerializerOptions.Web); return bytes.ToArray();
        }
        // Doors, gates and the stops of taxis: the way finder of the client reads the same places as the taxis.
        (int Version, byte[] Data) kept = (-1, []);
        api.MapGet("/world/places", (PlaceRegistry registry, HttpContext http) =>
        {
            var (version, all) = registry.All(); var held = kept; static double[] At(Stop s) => [Math.Round(s.X, 2), Math.Round(s.Z, 2)];
            if (held.Version != version) kept = held = (version, JsonSerializer.SerializeToUtf8Bytes(new Envelope(true, all.Select(p => new { p.Id, p.Kind, center = At(p.Center), entrance = At(p.Entrance), facing = Math.Round(p.Facing, 3), p.Entry, drop = At(p.Drop), spare = p.Spare.Select(At), p.Access, others = p.Others.Select(At) }), null), JsonSerializerOptions.Web));
            var tag = $"\"{version}-{all.Count}\""; http.Response.Headers.ETag = tag; http.Response.Headers.CacheControl = "no-cache"; return http.Request.Headers.IfNoneMatch == tag ? Results.StatusCode(304) : Results.Bytes(held.Data, "application/json");
        }).AllowAnonymous();
        api.MapGet("/addresses/search", async (string? q, string? owner, int? page, int? limit, NpgsqlDataSource source, HttpContext http) =>
        {
            var size = Math.Clamp(limit ?? 20, 1, MaxPageSize);
            var number = Math.Clamp(page ?? 1, 1, 10_000);
            if ((q?.Trim().Length ?? 0) < 1 && (owner?.Trim().Length ?? 0) < 2) throw AppException.Invalid("Provide 'q' or 'owner'.");
            if (q?.Length > 100 || owner?.Length > 100) throw AppException.Invalid("Search text is too long.");
            await using var db = await source.OpenConnectionAsync();
            var rows = (await db.QueryAsync<AddressRow>($"""
                {Select}
                WHERE s.is_open AND (@code = '' OR p.parcel_code = upper(@code) OR (cardinality(@tokens) > 0 AND l.search_text LIKE ALL(ARRAY(SELECT '%' || normalize_text(t) || '%' FROM unnest(@tokens) t))))
                  AND (@owner = '' OR normalize_text({OwnerName}) = normalize_text(@owner))
                ORDER BY (p.parcel_code = upper(@code)) DESC, (l.place_name IS NOT NULL) DESC, p.parcel_code LIMIT @size OFFSET @offset
                """, new { code = q?.Trim() ?? "", tokens = AddressQuery.ToTokens(q ?? ""), owner = owner?.Trim() ?? "", size, offset = (number - 1) * size, viewer = http.User.UserId() })).ToArray();
            return Reply.Ok(rows.Select(View), new { total = rows.FirstOrDefault()?.Total ?? 0, page = number, limit = size });
        });
        api.MapGet("/characters/{id:guid}/parcels", async (Guid id, NpgsqlDataSource source, HttpContext http) =>
        {
            await using var db = await source.OpenConnectionAsync();
            return Reply.Ok((await db.QueryAsync<AddressRow>($"{Select} WHERE o.character_id = @id AND ch.user_id = @viewer ORDER BY p.parcel_code LIMIT 500", new { id, viewer = http.User.UserId() })).Select(View));
        });
        api.MapGet("/parcels/{id:guid}", async (Guid id, NpgsqlDataSource source, HttpContext http) =>
        {
            await using var db = await source.OpenConnectionAsync();
            return Reply.Ok(View(await db.QuerySingleOrDefaultAsync<AddressRow>($"{Select} WHERE p.id = @id", new { id, viewer = http.User.UserId() }) ?? throw AppException.NotFound("Parcel")));
        });
        api.MapGet("/parcels/{id:guid}/history", async (Guid id, NpgsqlDataSource source) =>
        {
            await using var db = await source.OpenConnectionAsync();
            var rows = (await db.QueryAsync<HistoryRow>($"""
                SELECT o.acquired_at, o.released_at, o.owner_type, {OwnerName} AS owner_name, pc.certificate_number, t.price
                FROM parcel_ownership o JOIN property_certificates pc ON pc.ownership_id = o.id
                LEFT JOIN characters ch ON ch.id = o.character_id LEFT JOIN businesses b ON b.id = o.business_id
                LEFT JOIN property_transactions t ON t.to_ownership_id = o.id WHERE o.parcel_id = @id ORDER BY o.acquired_at DESC LIMIT 100
                """, new { id })).ToArray();
            return rows.Length > 0 ? Reply.Ok(rows) : throw AppException.NotFound("Parcel");
        });
    }

    private static object View(AddressRow r) => new
    {
        r.ParcelId, r.ParcelCode, r.PlaceName, r.Kind, r.Address, position = new { r.X, r.Z }, r.AreaM2, r.ZoningCode, r.ReferencePrice,
        owner = new { type = r.OwnerType, name = r.OwnerName, r.Mine }, listing = r.ListingId is null ? null : new { id = r.ListingId, price = r.ListingPrice }
    };
}
