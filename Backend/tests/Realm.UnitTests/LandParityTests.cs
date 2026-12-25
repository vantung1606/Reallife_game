using System.Text.Json;
using Realm.Domain;

namespace Realm.UnitTests;

/// <summary>The browser shows the building rules while a player plans; both sides must give the same answers for the cases in WebClient/tests/land.json.</summary>
public sealed class LandParityTests
{
    private static readonly JsonElement File = JsonDocument.Parse(System.IO.File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "../../../../../../WebClient/tests/land.json"))).RootElement;
    private static double[] Numbers(JsonElement e, string name) => [.. e.GetProperty(name).EnumerateArray().Select(v => v.GetDouble())];

    [Fact]
    public void Both_sides_know_the_same_types()
    {
        var types = File.GetProperty("types").EnumerateArray().Select(t => (t.GetProperty("code").GetString(), t.GetProperty("style").GetString(), string.Join(' ', t.GetProperty("zones").EnumerateArray().Select(z => z.GetString())), t.GetProperty("minFloors").GetInt32(), t.GetProperty("maxFloors").GetInt32(), t.GetProperty("minWidth").GetDouble(), t.GetProperty("minDepth").GetDouble(), (t.GetProperty("cost").GetInt64(), t.GetProperty("people").GetInt32(), t.GetProperty("jobs").GetInt32())));
        Assert.Equal(types, BuildingType.All.Select(t => ((string?)t.Code, (string?)t.Style, string.Join(' ', t.Zones), t.MinFloors, t.MaxFloors, t.MinWidth, t.MinDepth, (t.Cost, t.People, t.Jobs))));
    }

    [Fact]
    public void Both_sides_judge_and_price_a_plan_alike()
    {
        foreach (var c in File.GetProperty("cases").EnumerateArray())
        {
            var b = Numbers(c, "bounds"); var f = Numbers(c, "at"); var g = new Ground(f[0], f[1], f[2], f[3]); var z = c.GetProperty("zone"); var type = BuildingType.Of(c.GetProperty("type").GetString()!)!; var floors = c.GetProperty("floors").GetInt32();
            var problem = LandRules.Problem(new(new(b[0], b[1], b[2], b[3]), c.GetProperty("facing").GetInt32(), c.GetProperty("street").GetDouble()), new(z[0].GetString()!, z[1].GetInt32(), z[2].GetInt32()), type, g, floors);
            Assert.True(problem == c.GetProperty("problem").GetString(), $"{c}: {problem}");
            Assert.Equal((c.GetProperty("cost").GetInt64(), c.GetProperty("minutes").GetInt32(), c.GetProperty("people").GetInt32(), c.GetProperty("jobs").GetInt32()), (LandRules.Cost(type, g, floors), LandRules.Minutes(g, floors), LandRules.People(type, g, floors), LandRules.Jobs(type, g, floors)));
        }
    }
}
