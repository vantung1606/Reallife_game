using System.Text.Json;
using Realm.Domain;

namespace Realm.UnitTests;

/// <summary>The browser judges a drawing while it is being made; both sides must come to the same answer.</summary>
public class HomePlanParityTests
{
    private sealed record Case(int Level, int Floor, double[][] Walls, double[][] Doors, Item[] Items, string? Problem);
    private sealed record Item(string Kind, double X, double Z, int Turn);

    [Fact]
    public void Server_and_browser_judge_every_drawing_alike()
    {
        var file = Path.Combine(AppContext.BaseDirectory, "../../../../../../WebClient/tests/plan.json");
        var cases = JsonSerializer.Deserialize<Case[]>(File.ReadAllText(file), new JsonSerializerOptions(JsonSerializerDefaults.Web))!; Assert.True(cases.Length > 200);
        foreach (var c in cases)
        {
            var problem = HomePlan.Problem(c.Level, c.Floor, new RoomPlan(c.Walls, c.Doors), c.Items.Select(i => new PlacedItem(i.Kind, i.X, i.Z, i.Turn, c.Floor)).ToArray());
            Assert.True(problem == c.Problem, $"Browser: {c.Problem ?? "fine"}; server: {problem ?? "fine"}; {JsonSerializer.Serialize(c)}");
        }
    }
}
