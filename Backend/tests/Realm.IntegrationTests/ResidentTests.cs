using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using Realm.Api.Realtime;
using Realm.Api.Residents;
using Realm.Api.World;
using Realm.Domain;
using Xunit.Abstractions;

namespace Realm.IntegrationTests;

/// <summary>The people of the city: a day of their lives, without waiting a day for it.</summary>
[Collection("realm")]
public sealed class ResidentTests(RealmFixture realm, ITestOutputHelper output)
{
    [Fact]
    public async Task A_thousand_residents_are_all_different_people()
    {
        Assert.Equal(1000L, await RealmFixture.ScalarAsync<long>("SELECT count(*) FROM npc_profiles WHERE arrival BETWEEN 0 AND 999"));
        Assert.Equal(1000L, await RealmFixture.ScalarAsync<long>("SELECT count(DISTINCT appearance) FROM npc_profiles WHERE arrival IS NOT NULL")); Assert.True(await RealmFixture.ScalarAsync<long>("SELECT count(DISTINCT name) FROM npc_profiles WHERE arrival IS NOT NULL") > 780);
        Assert.Equal(0L, await RealmFixture.ScalarAsync<long>("SELECT count(*) FROM npc_profiles n CROSS JOIN unnest(n.clothing) AS c(code) WHERE NOT EXISTS (SELECT FROM clothing_items i WHERE i.code = c.code)"));
        Assert.Equal(0L, await RealmFixture.ScalarAsync<long>("SELECT count(*) FROM npc_profiles n CROSS JOIN jsonb_each_text(n.appearance) AS a(key, value) LEFT JOIN appearance_parameters p USING (key) WHERE n.arrival IS NOT NULL AND (p.key IS NULL OR a.value::numeric NOT BETWEEN p.min_value AND p.max_value)"));
    }

    [Fact]
    public void Every_day_leads_to_work_and_home_again()
    {
        var map = realm.App.Services.GetRequiredService<WorldMap>(); var people = new Population(map); var jobs = 0; var officers = 0;
        for (var n = 0; n < 1000; n++)
        {
            var life = people.Plan(n, null); Assert.NotNull(map.Lots[life.Home].Building); Assert.False(map.Lots[life.Home].Starter); Assert.All(life.Day, e => Assert.InRange(e.From, 0, 1439)); Assert.Contains(life.Day, e => e.What == "home");
            if (life.Day.Any(e => e.What == "patrol")) { officers++; foreach (var t in new[] { 5, 240, 470 }) Assert.Equal("patrol", life.At((life.Hours.Start + t) % 1440).What); }
            if (life.Work < 0) continue; jobs++; var travel = people.Minutes(life.Home, life.Work); Assert.True(travel < 520, $"{n} walks {travel:0} min");
            foreach (var t in new[] { 5, 100, 235, 400, 470 }) Assert.True(life.At((life.Hours.Start + t) % 1440).What is "work" or "eat", $"{n} {life.Hours} at +{t}: {string.Join(", ", life.Day)}");
        }
        Assert.InRange(jobs, 600, 850); Assert.InRange(officers, 30, 50);
        // Day and night somebody is on the beat.
        for (var hour = 0; hour < 24; hour++) Assert.InRange(Enumerable.Range(0, 1000).Count(n => people.Plan(n, null).At(hour * 60 + 30).What == "patrol"), 8, 20);
    }

    [Fact]
    public void Every_counter_and_chair_can_be_reached_on_foot()
    {
        var map = realm.App.Services.GetRequiredService<WorldMap>(); var missing = new List<string>(); var seats = 0;
        foreach (var lot in map.Lots.Where(l => l.Building is { Style: not ("cottage" or "house" or "apartment" or "hotel" or "casino") }))
        {
            var room = InteriorPlan.For(lot); var list = RoomWays.For(room); seats += list.Count; if (list.All(p => p.Use != "staff")) missing.Add($"{lot.Code} {lot.Kind} {room.Style} {room.Bounds.Width:0.0}x{room.Bounds.Depth:0.0}");
            foreach (var p in list) for (var i = 1; i < p.Way.Count - 1; i++) { var (a, b) = (p.Way[i - 1], p.Way[i]); for (var t = 0d; t <= 1; t += 0.05) { double x = a.X + (b.X - a.X) * t, z = a.Z + (b.Z - a.Z) * t; var (rx, rz) = room.Resolve(x, z, 0.2); Assert.True(Math.Abs(rx - x) + Math.Abs(rz - z) < 0.02, $"{lot.Code} {p.Use}"); } }
        }
        output.WriteLine($"{seats} places"); Assert.True(missing.Count == 0, $"{missing.Count}: " + string.Join("; ", missing.Take(12)));
    }

    [Fact]
    public void A_day_of_three_hundred_residents()
    {
        const double dt = 0.1; var map = realm.App.Services.GetRequiredService<WorldMap>(); var roads = map.Roads.Select(r => new TrafficRoad(r.X0, r.Z0, r.X1, r.Z1, r.Width)).ToList(); var rooms = new Dictionary<int, Interior>();
        Interior Room(int lot) => rooms.TryGetValue(lot, out var r) ? r : rooms[lot] = InteriorPlan.For(map.Lots[lot]);
        var people = new Neighbours(map, Room, new Traffic(roads, 0, 1)); var look = new Look("female", JsonDocument.Parse("{}").RootElement, []); for (var n = 0; n < 300; n++) people.Add(n, Guid.NewGuid(), new(n + 1, "", look, true), null);
        var posts = people.Population.Posts; Assert.True(posts.Count >= 20); var empty = new Dictionary<int, double>(); var hours = new int[24]; var (met, merged) = (0, 0); var (inPark, inCafe, atWork, walked) = (0, 0, 0, new double[300]); var was = new (double X, double Z, int Space)[300];
        for (var tick = 0; tick < 1440 / CityClock.Rate / dt; tick++)
        {
            var minute = (300 + tick * dt * CityClock.Rate) % 1440; people.Tick(dt, minute, []);
            for (var i = 0; i < 300; i++)
            {
                var a = people.All[i].Actor; var step = Math.Abs(a.X - was[i].X) + Math.Abs(a.Z - was[i].Z);
                if (tick > 0 && a.Space == was[i].Space && a.Space != Neighbours.Away && step < 1.2) walked[i] += step; if (tick > 0 && a.Space == 0 && was[i].Space == 0) Assert.True(step < 1.3, $"{people.All[i].Errand} jumps {step:0.0} m at {minute:0}");
                was[i] = (a.X, a.Z, a.Space);
            }
            if (tick % 20 == 0)
            {
                foreach (var a in people.Outdoors.Where(a => !Realm.Domain.ParkGround.Exercises.Any(e => e.Motion == a.Motion))) {   // who trains is on the machine
                    var (x, z) = map.Resolve(a.X, a.Z, 0.2); Assert.True(Math.Abs(x - a.X) + Math.Abs(z - a.Z) < 0.01, $"{people.Find(a.Id)!.Errand} walks through a wall at {a.X:0.0},{a.Z:0.0}"); }
                foreach (var post in posts) { empty[post] = people.All.Any(r => r.Post?.ParcelId == map.Lots[post].ParcelId) ? 0 : empty.GetValueOrDefault(post) + dt * 20; Assert.True(empty[post] < 12, $"nobody at {map.Lots[post].Name} at {minute:0}: " + string.Join("; ", people.All.Where(r => r.Life.Work == post).Select(r => $"{r.Number} {r.Life.Hours} wants {r.Errand.What} since {r.Errand.From}, there {r.AtPlace}, {r.Actor.Motion} in {r.Actor.Space} at {r.Actor.X:0},{r.Actor.Z:0}"))); }
                // Two people never share a chair, a counter or a bench.
                var still = people.All.Where(r => r.Actor.Space != Neighbours.Away && r.Actor.Motion is not "walk" && r.Errand.What != "yard" && r.AtPlace).Select(r => (r.Actor.Space, Math.Round(r.Actor.X, 1), Math.Round(r.Actor.Z, 1))).ToArray(); Assert.Equal(still.Length, still.Distinct().Count());
                inPark += people.All.Count(r => r.Errand.What == "park" && r.AtPlace); inCafe += people.All.Count(r => r.Errand.What == "eat" && r.Actor.Space > 0); atWork += people.All.Count(r => r.Errand.What == "work" && r.AtPlace);
            }
            if (tick % 50 == 0) { var out_ = people.All.Where(r => r.Actor.Space == 0 && !r.AtPlace).Select(r => r.Actor).OrderBy(a => a.X).ToArray(); met += out_.Length; for (var i = 0; i < out_.Length; i++) for (var k = i + 1; k < out_.Length && out_[k].X - out_[i].X < 0.3; k++) if (Math.Pow(out_[k].X - out_[i].X, 2) + Math.Pow(out_[k].Z - out_[i].Z, 2) < 0.09) merged++; }
            if (tick % 1200 == 600) hours[(int)(minute / 60)] = people.Outdoors.Count();
        }
        output.WriteLine($"outdoors by hour from midnight: {string.Join(" ", hours)}; walked {walked.Average():0} m each, {walked.Count(w => w > 100)} went out; closer than 0.3 m: {merged} of {met}"); Assert.True(merged < met * 0.01, $"{merged} of {met}");
        Assert.True(hours[17] > 2.2 * hours[2], string.Join(" ", hours)); Assert.True(hours[7..21].Min() >= 25, string.Join(" ", hours)); Assert.True(inPark > 0 && inCafe > 0 && atWork > 0); Assert.True(walked.Count(w => w > 100) > 270);
    }
}
