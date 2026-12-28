namespace Realm.Domain;

/// <summary>One condition for building higher. Text says how things are, Fix what to do about it; Fix is null when the condition is met.</summary>
public sealed record BuildCheck(string Code, string Name, bool Ok, string Text, string? Fix = null);
/// <summary>What the builders bring along; it is part of the price.</summary>
public sealed record Material(string Name, double Amount, string Unit);
/// <summary>The facts about a plot and its owner that decide whether the next level can be built.</summary>
/// <param name="Walls">Metres of inner wall on every floor there is now.</param>
/// <param name="Stored">Pieces of furniture that have to make room for the new stairs.</param>
/// <param name="Moved">Floors, counted from 0, on which inner walls have to make room for the new stairs.</param>
public sealed record BuildFacts(int Level, double Area, int ZoneFloors, int Coverage, IReadOnlyList<double> Walls, int LifeLevel, long Cash, int Stored, IReadOnlyList<int> Moved);

/// <summary>When a house may grow, and what goes into it.</summary>
public static class HomeRules
{
    /// <summary>A plot of this size may carry one storey more than its zone allows.</summary>
    public const double WidePlot = 700;
    /// <summary>Metres of inner wall every floor needs before a fourth or fifth storey rests on it.</summary>
    public const double Bearing = 10;
    private const int Tall = 4;
    /// <summary>Written out here, because the server runs without the data of any country.</summary>
    private static readonly System.Globalization.NumberFormatInfo Numbers = new() { NumberDecimalSeparator = ",", NumberGroupSeparator = "." };

    public static int MaxFloors(double area, int zoneFloors) => zoneFloors + (area >= WidePlot ? 1 : 0);
    public static double Footprint(int level) => (2 * HomePlan.Side + 0.6) * (2 * HomePlan.Front + 0.6 + HomePlan.Back(level));

    public static BuildCheck[] Checks(int target, BuildFacts f, int lifeLevel, long price)
    {
        List<BuildCheck> list = []; int floors = HomePlan.Floors(target), most = MaxFloors(f.Area, f.ZoneFloors); string N(double v) => v.ToString("#,0.#", Numbers);
        list.Add(floors <= most ? new("floors", "Số tầng", true, $"Nhà cao {floors} tầng, lô đất này cho phép {most} tầng.")
            : new("floors", "Số tầng", false, $"Lô đất {N(f.Area)} m² này chỉ cho xây {most} tầng.", f.Area < WidePlot ? $"Lô từ {WidePlot} m² được xây thêm một tầng so với quy hoạch khu." : "Quy hoạch khu này chưa cho nhà cao hơn. Quản lý thành phố có thể nâng giới hạn số tầng."));
        double covers = Footprint(target), room = f.Area * f.Coverage / 100; var fits = covers <= room;
        list.Add(new("land", "Diện tích đất", fits, $"Nhà chiếm {N(covers)} m², lô đất cho xây tới {N(Math.Floor(room))} m².", fits ? null : "Lô đất quá nhỏ cho cấp nhà này."));
        if (floors >= Tall)
        {
            var weak = Enumerable.Range(0, f.Walls.Count).Where(k => f.Walls[k] < Bearing).ToArray();
            list.Add(weak.Length == 0 ? new("structure", "Kết cấu", true, $"Mọi tầng đều có ít nhất {Bearing} m tường trong để đỡ tầng mới.")
                : new("structure", "Kết cấu", false, string.Join(", ", weak.Select(k => $"{Floor(k)} mới có {N(f.Walls[k])} m tường trong")) + ".", $"Mỗi tầng cần {Bearing} m. Mở mục Tường, cửa để xây thêm tường."));
        }
        if (lifeLevel > 1) list.Add(new("life", "Cấp độ của bạn", f.LifeLevel >= lifeLevel, $"Bạn đang ở cấp {f.LifeLevel}, cần cấp {lifeLevel}.", f.LifeLevel >= lifeLevel ? null : "Đi làm, làm nhiệm vụ và đạt thành tựu để lên cấp."));
        list.Add(new("money", "Tiền mặt", f.Cash >= price, $"Bạn có {N(Math.Floor(f.Cash / 100.0))} RC, cần {N(price / 100.0)} RC.", f.Cash >= price ? null : "Làm thêm vài ca, hoặc rút tiền từ ngân hàng."));
        // Never in the way, but the owner has to know before agreeing.
        var changes = new List<string>(); if (f.Moved.Count > 0) changes.Add($"tường chắn cầu thang ở {string.Join(", ", f.Moved.Select(k => Floor(k).ToLowerInvariant()))} được tháo"); if (f.Stored > 0) changes.Add($"{f.Stored} món đồ chắn cầu thang được cất vào kho đồ của bạn");
        list.Add(new("keep", "Nhà hiện tại", true, changes.Count == 0 ? "Tường, đồ đạc, màu sơn và kiểu nhà giữ nguyên." : "Khi xong, " + string.Join("; ", changes) + ". Mọi thứ khác giữ nguyên."));
        return [.. list];
    }
    private static string Floor(int k) => k == 0 ? "Tầng trệt" : $"Tầng {k + 1}";

    /// <summary>Quantities follow from the floor space that is added.</summary>
    public static Material[] Materials(int target)
    {
        double Space(int level) => Footprint(level) * HomePlan.Floors(level); var added = Space(target) - Space(target - 1); if (added < 1) added = Footprint(target) * 0.5;
        double Round(double v, double step) => Math.Ceiling(v / step) * step;
        return [new("Xi măng", Round(added * 1.4, 5), "bao"), new("Gạch xây", Round(added * 95, 100), "viên"), new("Thép", Round(added * 24, 10), "kg"), new("Cát", Round(added * 0.32, 1), "m³"), new("Gạch lát, sàn gỗ", Round(added * 1.05, 1), "m²"), new("Cửa sổ, cửa đi", Math.Max(4, Round(added / 9, 1)), "bộ")];
    }
    /// <summary>Another style is paid and built storey by storey.</summary>
    public static (long Price, int Minutes) Restyle(long price, int minutes, int level) => (price * HomePlan.Floors(level), minutes * HomePlan.Floors(level));
}
