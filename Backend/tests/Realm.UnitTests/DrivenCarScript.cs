using System.Text.Json;
using Realm.Domain;

namespace Realm.UnitTests;

/// <summary>The same drive is calculated by the client's test driving.test.ts; both compare with one file.</summary>
public sealed class DrivenCarScript
{
    public static (double X, double Z) Walls(double x, double z, double r) => (Math.Min(x, 30 - r), Math.Clamp(z, -20 + r, 40 - r));
    public static List<double[]> Run()
    {
        var c = new DrivenCar(CarModel.Of("suv")); var path = new List<double[]>();
        for (var i = 0; i < 1200; i++)
        {
            var phase = i / 60 % 6; c.Step(Math.Round(Math.Sin(i * 0.031), 3), phase switch { 0 or 1 => 1, 2 => 0.4, 3 => -1, 4 => -0.6, _ => 0 }, phase == 5 && i % 60 > 40, i % 400 > 380 ? 0.5 : 1000, Walls, i < 600 ? 1 : Weather.Rain.Grip);
            if (i % 50 == 49) path.Add([.. new[] { c.X, c.Z, c.Yaw, c.Speed, c.Steer }.Select(v => Math.Round(v, 6))]);
        }
        return path;
    }

    [Fact]
    public void Client_and_server_calculate_the_same_drive()
    {
        var file = Path.Combine(AppContext.BaseDirectory, "../../../../../../WebClient/tests/drive.json"); var now = JsonSerializer.Serialize(Run());
        if (!File.Exists(file)) File.WriteAllText(file, now);
        Assert.Equal(JsonSerializer.Deserialize<double[][]>(File.ReadAllText(file))!, Run());
    }
}
