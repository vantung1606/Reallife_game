using System.Text.Json;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Realm.Api.City;
using Realm.Api.World;

namespace Realm.IntegrationTests;

/// <summary>The river, its bridges, the village and the fields south of it, and the city that builds by itself.</summary>
public sealed partial class WorldTests
{
    private T Get<T>() where T : notnull => realm.App.Services.GetRequiredService<T>();
    /// <summary>Walks straight on with the pace of a runner, as the server lets people move.</summary>
    private static (double X, double Z) Walk(WorldMap world, double x, double z, double dx, double dz, int steps) { for (var k = 0; k < steps; k++) (x, z) = world.Resolve(x + dx * 0.4, z + dz * 0.4); return (x, z); }

    [Fact]
    public void The_river_is_crossed_on_its_bridges_and_nowhere_else()
    {
        var world = Get<WorldMap>(); var river = world.Waters[0]; Assert.Equal(["Cầu Tây Nova", "Cầu Bến Thuyền", "Cầu Rồng Nova", "Cầu Cảng Khô", "Cầu Đông Nova"], world.Bridges.Where(b => !b.EastWest).Select(b => b.Name)); Assert.Single(world.Bridges, b => b.Dragon);
        for (var x = -30.0; x < 2390; x += 3.1)
        {
            var bridged = world.Bridges.Any(b => !b.EastWest && x > b.Deck.X0 + 0.4 && x < b.Deck.X1 - 0.4); if (!bridged && world.Bridges.Any(b => !b.EastWest && x > b.Deck.X0 - 2 && x < b.Deck.X1 + 2)) continue;
            var (_, z) = Walk(world, x, 1002, 0, 1, 260); if (bridged) Assert.True(z > 1095, $"stuck on the bridge at {x}: {z}"); else Assert.True(z < river.Middle(x), $"through the water at {x}: {z}");
        }
    }

    [Fact]
    public void Streets_cross_the_stream_and_the_fields_do_not()
    {
        var world = Get<WorldMap>(); var stream = world.Waters[1]; foreach (var street in new[] { 1225.0, 1455 }) foreach (var walk in new[] { -10.0, 0, 10 }) Assert.True(Walk(world, 850, street + walk, 1, 0, 160).X > 900, $"{street} {walk}");
        Assert.True(Walk(world, 850, 1340, 1, 0, 160).X > 900, "the footbridge"); foreach (var z in new[] { 1130.0, 1180, 1290, 1330, 1350, 1400, 1500, 1560 }) Assert.True(Walk(world, 850, z, 1, 0, 160).X < stream.Middle(z), $"{z}");
        // Nothing was laid out in the water.
        Assert.All(world.Lots, l => { for (var x = l.Bounds.X0; x <= l.Bounds.X1; x += 2) for (var z = l.Bounds.Z0; z <= l.Bounds.Z1; z += l.Bounds.Depth) { Assert.True(Math.Abs(z - world.Waters[0].Middle(x)) > world.Waters[0].Half, l.Code); Assert.True(z < 1040 || Math.Abs(x - stream.Middle(z)) > stream.Half, l.Code); } });
    }

    [Fact]
    public async Task The_new_district_has_a_village_fields_building_land_and_industry()
    {
        var map = await realm.App.CreateClient().GetAsync("/api/v1/world/map").DataAsync(); Assert.Equal(2, map.GetProperty("waters").GetArrayLength()); Assert.Equal(7, map.GetProperty("bridges").GetArrayLength()); Assert.True(map.GetProperty("stacks").GetArrayLength() > 60);
        var world = Get<WorldMap>(); int Ward(string look) => world.Wards.Select((w, i) => (w, i)).Single(p => p.w.Look == look).i; var south = world.Lots.Where(l => world.Wards[l.Ward].District == "Nam Sông").ToArray();
        Assert.True(south.Count(l => l.Ward == Ward("village") && l.Building?.Style == "cottage") > 40); Assert.True(south.Count(l => l.Ward == Ward("fields") && l.Kind == "farm") > 30); Assert.True(south.Count(l => l.Ward == Ward("new") && l.Kind == "plot") > 30); Assert.True(south.Count(l => l.Ward == Ward("works") && l.Building?.Style == "industrial") > 10);
        // No two plots share ground, and none lies on a road.
        for (var i = 0; i < south.Length; i++) { var a = south[i].Bounds; for (var j = 0; j < i; j++) { var b = south[j].Bounds; Assert.False(a.X0 < b.X1 && a.X1 > b.X0 && a.Z0 < b.Z1 && a.Z1 > b.Z0, $"{south[i].Code} {south[j].Code}"); } foreach (var r in world.Roads) Assert.False(a.X0 < Math.Max(r.X0, r.X1) + (r.X0 == r.X1 ? r.Width / 2 : 0) && a.X1 > Math.Min(r.X0, r.X1) - (r.X0 == r.X1 ? r.Width / 2 : 0) && a.Z0 < Math.Max(r.Z0, r.Z1) + (r.Z0 == r.Z1 ? r.Width / 2 : 0) && a.Z1 > Math.Min(r.Z0, r.Z1) - (r.Z0 == r.Z1 ? r.Width / 2 : 0), $"{south[i].Code} {r.Name}"); }
        // A newcomer can pay the smallest building land, and nobody can buy a rice field.
        Assert.InRange(await RealmFixture.ScalarAsync<long>("SELECT min(l.price) FROM property_listings l JOIN land_parcels p ON p.id = l.parcel_id WHERE l.status = 'active' AND p.parcel_code LIKE 'NVC-D06-W03-%'"), 20_000, 100_000);
        Assert.Equal(0L, await RealmFixture.ScalarAsync<long>("SELECT count(*) FROM property_listings l JOIN land_parcels p ON p.id = l.parcel_id JOIN locations o ON o.id = p.location_id WHERE l.status = 'active' AND o.kind IN ('farm','yard')"));
        // Somebody lives and works on the other bank.
        var residents = Get<Realm.Api.Realtime.WorldServer>().Residents; Assert.Contains(residents.All, r => world.Lots[r.Life.Home].Ward == Ward("village"));
    }

    [Fact]
    public async Task The_city_builds_on_empty_land_by_itself_and_tells_people()
    {
        var office = Get<CityOffice>(); await office.Ready; var world = Get<WorldMap>(); var settings = Get<IConfiguration>(); var was = settings["Realm:BuildSeconds"]; settings["Realm:BuildSeconds"] = "2"; const string open = "SELECT count(*)::int FROM developments WHERE finished_at IS NULL AND character_id IS NULL";
        try
        {
            var before = await RealmFixture.ScalarAsync<int>(open); Assert.True(await office.BuildOnAsync(before + 1)); Assert.False(await office.BuildOnAsync(before + 1)); Assert.False(await office.BuildOnAsync(0));
            var id = await RealmFixture.ScalarAsync<Guid>("SELECT parcel_id FROM developments WHERE character_id IS NULL ORDER BY started_at DESC LIMIT 1"); var index = world.IndexOf(id); var site = world.Lots[index].Site; Assert.NotNull(site); Assert.InRange(site.Plan.Floors, 1, 14); Assert.True(world.Lots[index].Bounds.Width >= 26, "Small plots are for players.");
            Assert.Contains("Khởi công", await RealmFixture.ScalarAsync<string>("SELECT body FROM city_news WHERE parcel_id = $1 ORDER BY id DESC LIMIT 1", id)); for (var i = 0; i < 100 && world.Lots[index].Building is null; i++) await Task.Delay(100);
            Assert.NotNull(world.Lots[index].Building); Assert.Null(world.Lots[index].Site); Assert.Contains("Khánh thành", await RealmFixture.ScalarAsync<string>("SELECT body FROM city_news WHERE parcel_id = $1 ORDER BY id DESC LIMIT 1", id)); Assert.Equal(0m, await RealmFixture.ScalarAsync<decimal>("SELECT sum(balance) FROM ledger_accounts"));
        }
        finally { settings["Realm:BuildSeconds"] = was; }
    }
}
