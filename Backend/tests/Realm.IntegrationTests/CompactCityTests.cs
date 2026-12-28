using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using Realm.Api.World;

namespace Realm.IntegrationTests;

/// <summary>The city with most of its streets closed: homes and land of players come along, and the map ends where the open streets end.</summary>
[Collection("realm")]
public class CompactCityTests(RealmFixture realm)
{
    private static readonly string Owner = RealmFixture.OwnerConnection + ";Search Path=realm,public";

    [Fact]
    public async Task Homes_move_together_with_everything_in_them()
    {
        var players = await RealmFixture.ScalarAsync<long>("SELECT count(*) FROM starter_grants"); if (players > 85) return;   // then the script leaves the city as it is
        for (var i = 0; i < 3; i++) await RealmFixture.CreateCharacterAsync(await realm.RegisterAsync());
        await using var db = new NpgsqlConnection(Owner); await db.OpenAsync(); await using var tx = await db.BeginTransactionAsync();
        async Task<string> Read(string sql) { await using var c = new NpgsqlCommand(sql, db, tx); return (await c.ExecuteScalarAsync())?.ToString() ?? ""; }
        const string goods = "SELECT string_agg(concat_ws(',', g.user_id, g.parcel_id, p.parcel_code, p.reference_price, h.level, (SELECT count(*) FROM character_furniture f WHERE f.parcel_id = p.id), (SELECT o.character_id FROM parcel_ownership o WHERE o.parcel_id = p.id AND o.released_at IS NULL)), ';' ORDER BY g.user_id) FROM starter_grants g JOIN land_parcels p ON p.id = g.parcel_id JOIN homes h ON h.parcel_id = p.id";
        var before = await Read(goods); var plots = await Read("SELECT count(*) || ' ' || sum(area_m2) FROM land_parcels");
        await Read(await File.ReadAllTextAsync(Path.Combine(RealmFixture.SeedsDir, "0022_compact_city.sql")));
        Assert.Equal(before, await Read(goods)); Assert.Equal(plots, await Read("SELECT count(*) || ' ' || sum(area_m2) FROM land_parcels"));
        Assert.Equal("0", await Read("SELECT count(*) FROM starter_grants g JOIN land_parcels p ON p.id = g.parcel_id JOIN locations l ON l.id = p.location_id JOIN streets s ON s.id = l.street_id WHERE NOT s.is_open"));
        Assert.Equal("0", await Read("SELECT count(*) FROM parcel_ownership o JOIN land_parcels p ON p.id = o.parcel_id JOIN locations l ON l.id = p.location_id JOIN streets s ON s.id = l.street_id WHERE o.released_at IS NULL AND o.owner_type = 'character' AND NOT s.is_open"));
        Assert.Equal("0", await Read("SELECT count(*) FROM developments d JOIN land_parcels p ON p.id = d.parcel_id JOIN locations l ON l.id = p.location_id JOIN streets s ON s.id = l.street_id WHERE d.replaced_at IS NULL AND s.is_open AND NOT p.bounds @> d.footprint AND d.type_code <> 'lane'"));
        Assert.True(int.Parse(await Read("SELECT free_starter_plots()")) >= 30); await tx.RollbackAsync();
    }

    [Fact]
    public async Task The_map_ends_with_the_open_streets_and_every_place_can_be_reached()
    {
        var closed = "UPDATE streets s SET is_open = (w.code IN ('D01-W01','D03-W01','D06-W01') OR s.code IN ('S019','S020')) FROM wards w WHERE w.id = s.ward_id";
        await RealmFixture.ExecuteAsync(Owner, closed); WorldMap small;
        try { small = await WorldMap.LoadAsync(realm.App.Services.GetRequiredService<NpgsqlDataSource>()); } finally { await RealmFixture.ExecuteAsync(Owner, "UPDATE streets SET is_open = true"); }
        var whole = realm.App.Services.GetRequiredService<WorldMap>(); Assert.Equal(4, small.Wards.Count); Assert.True(small.Lots.Count < whole.Lots.Count / 3); Assert.Equal(["pond", "river", "sea"], small.Piers.Select(p => p.Kind).Order());
        Assert.All(small.Lots, l => Assert.True(l.Bounds.X0 > small.Limits.X0 && l.Bounds.X1 < small.Limits.X1 && l.Bounds.Z0 > small.Limits.Z0 && l.Bounds.Z1 < WorldMap.TownZ, l.Code));
        Assert.Null(small.Find(whole.Lots.First(l => l.Code.StartsWith("NVC-D02")).ParcelId)); var corner = small.Resolve(-9999, -9999); Assert.InRange(corner.X, small.Limits.X0, small.Limits.X0 + 0.4); Assert.Equal(small.Limits.Z0, corner.Z);   // the fence of Racing World stands on the western edge
        foreach (var p in small.Piers) { Assert.True(small.Inside(p.X, p.Z), p.Name); var d = p.Decks[p.Boat ? p.Decks.Count - 2 : p.Decks.Count - 1]; Assert.Equal(p.Kind, small.CastAt((d.X0 + d.X1) / 2, (d.Z0 + d.Z1) / 2, 0, 6.5)!.Value.Kind); }
        // Everybody finds a way to work, and the traffic finds a way through.
        var lives = new Realm.Api.Residents.Population(small); for (var n = 0; n < 150; n++) Assert.NotEmpty(lives.Plan(n, null).Day);
    }
}
