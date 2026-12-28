using Realm.Domain.Football;

namespace Realm.Domain.Farming;

/// <summary>A piece of land that is bought and sold as a whole, divided into squares of <see cref="FarmGround.Cell"/> metres. Kind says what it costs. Estate: the farmstead it belongs to, or -1 for the open fields that anybody may buy.</summary>
public sealed record FarmPlot(int Id, int Estate, string Kind, string Zone, Patch Area)
{
    public int Columns { get; } = (int)Math.Round((Area.X1 - Area.X0) / FarmGround.Cell);
    public int Rows { get; } = (int)Math.Round((Area.Z1 - Area.Z0) / FarmGround.Cell);
    public int Cells => Columns * Rows;
    public double Size => Math.Round((Area.X1 - Area.X0) * (Area.Z1 - Area.Z0));
    public bool Holds(double x, double z) => x >= Area.X0 && x < Area.X1 && z >= Area.Z0 && z < Area.Z1;
    /// <summary>The square a place lies in, counted along x, then along z.</summary>
    public int? At(double x, double z) => Holds(x, z) ? (int)((z - Area.Z0) / FarmGround.Cell) * Columns + (int)((x - Area.X0) / FarmGround.Cell) : null;
    public (double X, double Z) Middle(int cell) => (Area.X0 + (cell % Columns + 0.5) * FarmGround.Cell, Area.Z0 + (cell / Columns + 0.5) * FarmGround.Cell);
    /// <summary>The squares of a rectangle whose first corner is this square; null when it does not fit.</summary>
    public int[]? Block(int cell, int wide, int deep)
    {
        int c = cell % Columns, r = cell / Columns; if (cell < 0 || cell >= Cells || c + wide > Columns || r + deep > Rows) return null;
        return [.. Enumerable.Range(0, deep).SelectMany(j => Enumerable.Range(0, wide).Select(i => (r + j) * Columns + c + i))];
    }
    /// <summary>A square brush of so many squares a side around one square, kept inside the plot, the square itself first.</summary>
    public int[] Around(int cell, int side)
    {
        int c = cell % Columns, r = cell / Columns, x0 = Math.Clamp(c - (side - 1) / 2, 0, Math.Max(0, Columns - side)), z0 = Math.Clamp(r - (side - 1) / 2, 0, Math.Max(0, Rows - side)); var found = new List<int> { cell };
        for (var j = z0; j < Math.Min(Rows, z0 + side); j++) for (var i = x0; i < Math.Min(Columns, x0 + side); i++) if (j * Columns + i != cell) found.Add(j * Columns + i); return [.. found];
    }
}
/// <summary>A farmstead of one player: the ground inside one fence, with its gate and its sign. Front: 1 when the lane runs along the high-Z side, otherwise -1.</summary>
public sealed record FarmEstate(int Number, Patch Area, int Front)
{
    public double Line => Front > 0 ? Area.Z1 : Area.Z0;
    /// <summary>The middle of the opening in the fence.</summary>
    public double GateX => Area.X0 + 12.5;
    /// <summary>Where the sign with the name of the farm stands, outside the fence.</summary>
    public (double X, double Z) Sign => (GateX + 5.2, Line + Front * 0.9);
}

/// <summary>The farm land west of the village: a road from Bến Đò through a gate, a yard with a market, farmsteads along four lanes, and open fields in the north. The browser gets all of it from the server, so there is one set of numbers.</summary>
public static class FarmGround
{
    public const string Name = "Nông trại Nam Sông";
    public const double Cell = 2.5;
    public static readonly Patch Bounds = new(-582, 1100, -36, 1556);
    /// <summary>The opening in the fence towards the village, on the street Bến Đò.</summary>
    public const double Gate0 = 1212, Gate1 = 1238;
    public const double BoulevardZ = 1225, BoulevardHalf = 7, LaneHalf = 4, AvenueX = -164, WestX = -574;

    /// <summary>Farmsteads. More columns can be added in the west without changing the number of any farm: the numbers go down the lanes, column by column.</summary>
    public const int EstateColumns = 7, EstateRows = 8, PlotsPerEstate = 5; private const double EstateWide = 52, EstateDeep = 38, ColumnStep = 56, FirstColumn = -174;
    private static readonly (double Lane, double Half)[] LaneRows = [(BoulevardZ, BoulevardHalf), (1320, LaneHalf), (1412, LaneHalf), (1504, LaneHalf)];
    /// <summary>The lanes from the avenue to the west: where their middle is and how wide they are.</summary>
    public static readonly IReadOnlyList<Patch> Lanes = [new(WestX, BoulevardZ - BoulevardHalf, -36, BoulevardZ + BoulevardHalf), .. LaneRows.Skip(1).Select(l => new Patch(WestX, l.Lane - l.Half, AvenueX, l.Lane + l.Half)), new(WestX, FieldLane - 3, AvenueX, FieldLane + 3), new(AvenueX - LaneHalf, FieldLane - 3, AvenueX + LaneHalf, 1508), new(WestX - LaneHalf, FieldLane - 3, WestX + LaneHalf, 1508)];
    public static IReadOnlyList<FarmEstate> Estates { get; } = [.. Enumerable.Range(0, EstateColumns * EstateRows).Select(Estate)];
    private static FarmEstate Estate(int n)
    {
        int column = n / EstateRows, row = n % EstateRows; var (lane, half) = LaneRows[row / 2]; var x1 = FirstColumn - column * ColumnStep; var north = row % 2 == 0;
        return new(n, north ? new(x1 - EstateWide, lane - half - 2 - EstateDeep, x1, lane - half - 2) : new(x1 - EstateWide, lane + half + 2, x1, lane + half + 2 + EstateDeep), north ? 1 : -1);
    }

    /// <summary>Open fields: they belong to no farmstead, and whoever comes first may have them. What fits the field grows faster there.</summary>
    public const int FirstField = 10_000, FieldColumns = 16; private const double FieldLane = 1133;
    public static readonly IReadOnlyList<(string Zone, string Name)> Zones = [("rau", "Khu trồng rau"), ("qua", "Khu cây ăn quả"), ("congnghiep", "Khu cây công nghiệp"), ("quy", "Khu cây cao cấp")];
    /// <summary>What a farmstead consists of, seen from the lane: kind, place along the fence, distance from the lane, width and depth.</summary>
    private static readonly (string Kind, double U, double V, double Wide, double Deep)[] Pieces = [("khoi_dau", 1.5, 4, 10, 10), ("mo_rong_1", 14.5, 4, 15, 10), ("mo_rong_2", 31, 4, 20, 10), ("mo_rong_3", 1.5, 16, 20, 15), ("cao_cap", 24.5, 16, 25, 20)];
    public static IReadOnlyList<FarmPlot> Plots { get; } = [.. Estates.SelectMany(Divide), .. Enumerable.Range(0, FieldColumns * 2).Select(Field)];
    private static IEnumerable<FarmPlot> Divide(FarmEstate e)
    {
        for (var k = 0; k < Pieces.Length; k++) { var (kind, u, v, wide, deep) = Pieces[k]; double x = e.Area.X0 + u, z = e.Front > 0 ? e.Area.Z1 - v - deep : e.Area.Z0 + v; yield return new(e.Number * PlotsPerEstate + k, e.Number, kind, "", new(x, z, x + wide, z + deep)); }
    }
    private static FarmPlot Field(int n) { int column = n / 2; var x1 = -176.0 - column * 24; var z = n % 2 == 0 ? 1104 : 1137; return new(FirstField + n, -1, "canh_dong", Zones[column / 4].Zone, new(x1 - 20, z, x1, z + 25)); }
    private static readonly Dictionary<int, FarmPlot> ById = Plots.ToDictionary(p => p.Id);
    public static FarmPlot? Plot(int id) => ById.GetValueOrDefault(id);
    public static FarmPlot Starter(int estate) => ById[estate * PlotsPerEstate];
    /// <summary>Plots by squares of the map, because the simulation asks for the ground under somebody again and again.</summary>
    private const double Tile = 32; private static readonly ILookup<(int, int), FarmPlot> Near = Plots.SelectMany(p => Tiles(p.Area).Select(t => (t, p))).ToLookup(q => q.t, q => q.p);
    private static IEnumerable<(int, int)> Tiles(Patch a) { for (var x = (int)Math.Floor(a.X0 / Tile); x <= (int)Math.Floor(a.X1 / Tile); x++) for (var z = (int)Math.Floor(a.Z0 / Tile); z <= (int)Math.Floor(a.Z1 / Tile); z++) yield return (x, z); }
    public static FarmPlot? PlotAt(double x, double z) => Near[((int)Math.Floor(x / Tile), (int)Math.Floor(z / Tile))].FirstOrDefault(p => p.Holds(x, z));
    /// <summary>How far in front of the feet somebody works.</summary>
    public const double Reach = 1.1;
    /// <summary>The square somebody looks at, or else the one they stand on.</summary>
    public static (FarmPlot Plot, int Cell)? Before(double x, double z, double yaw)
    {
        double ax = x + Math.Sin(yaw) * Reach, az = z + Math.Cos(yaw) * Reach; if (PlotAt(ax, az) is { } p) return (p, p.At(ax, az)!.Value); return PlotAt(x, z) is { } q ? (q, q.At(x, z)!.Value) : null;
    }

    /// <summary>The yard behind the gate. Front: the side people come to, 1 to the south and -1 to the north. Soon: what stands there opens in a later version.</summary>
    public static readonly IReadOnlyList<(string Kind, string Sign, Patch Area, int Front)> Houses =
    [
        ("kho", "KHO NÔNG TRẠI", new(-152, 1188, -130, 1204), 1), ("cho", "CHỢ NÔNG SẢN", new(-122, 1186, -86, 1204), 1), ("hat_giong", "HẠT GIỐNG - VẬT TƯ", new(-78, 1190, -54, 1204), 1),
        ("che_bien", "NHÀ CHẾ BIẾN - SẮP MỞ", new(-152, 1246, -122, 1264), -1), ("dat_dai", "VĂN PHÒNG ĐẤT ĐAI", new(-114, 1246, -92, 1260), -1), ("nha_kinh", "NHÀ KÍNH MẪU", new(-84, 1246, -56, 1262), -1)
    ];
    /// <summary>Fenced ground that is kept for later.</summary>
    public static readonly IReadOnlyList<(string Kind, string Sign, Patch Area)> Reserves = [("chan_nuoi", "KHU CHĂN NUÔI - SẮP MỞ", new(-150, 1300, -60, 1360)), ("mo_rong", "ĐẤT MỞ RỘNG TRONG TƯƠNG LAI", new(-150, 1376, -60, 1500))];
    public static readonly Patch Parking = new(-112, 1272, -60, 1290);
    public static IReadOnlyList<GroundStation> Stations { get; } =
    [
        new("store", -141, 1205.6, Math.PI, "Xem kho nông trại"), new("sell", -113, 1205.6, Math.PI, "Bán nông sản"), new("sell", -95, 1205.6, Math.PI, "Bán nông sản"), new("seeds", -66, 1205.6, Math.PI, "Mua hạt giống"), new("land", -103, 1244.4, 0, "Xem đất đai"), new("works", -70, 1244.4, 0, "Xem công trình")
    ];
    public static GroundStation? StationAt(double x, double z) => Stations.Where(s => Math.Pow(s.X - x, 2) + Math.Pow(s.Z - z, 2) < 2.2 * 2.2).MinBy(s => Math.Pow(s.X - x, 2) + Math.Pow(s.Z - z, 2));
    public static readonly IReadOnlyList<(double X, double Z)> Trees =
    [
        .. Enumerable.Range(0, 9).SelectMany(i => new[] { (-46.0 - i * 13, 1214.6), (-46.0 - i * 13, 1235.4) }), .. Enumerable.Range(0, 33).Select(i => (-184.0 - i * 11.8, 1170.0 + i % 2 * 3)), .. Enumerable.Range(0, 11).Select(i => (-44.0 - i * 10.6, 1106.0 + i % 3 * 9)), .. Enumerable.Range(0, 9).Select(i => (-50.0 - i * 12, 1140.0 + i % 2 * 17)),
        .. Enumerable.Range(0, 20).Select(i => (-46.0, 1262.0 + i * 13)), .. Enumerable.Range(0, 9).Select(i => (-60.0 - i * 11, 1512.0 + i % 2 * 14)), (-120, 1300 - 7), (-140, 1300 - 7), (-154, 1270)
    ];
    public static readonly IReadOnlyList<(double X, double Z, double Yaw)> Lamps = [.. Enumerable.Range(0, 4).SelectMany(i => new[] { (-54.0 - i * 30, 1216.6, 0.0), (-68.0 - i * 30, 1233.4, Math.PI) })];

    private const double Rail = 0.16, GateHalf = 2.6;
    /// <summary>The fence of a farmstead: along the lane with an opening, both sides and the back.</summary>
    public static IEnumerable<Patch> Fence(FarmEstate e)
    {
        var a = e.Area; double line = e.Front > 0 ? a.Z1 - Rail : a.Z0, back = e.Front > 0 ? a.Z0 : a.Z1 - Rail; yield return new(a.X0, line, e.GateX - GateHalf, line + Rail); yield return new(e.GateX + GateHalf, line, a.X1, line + Rail);
        yield return new(a.X0, back, a.X1, back + Rail); yield return new(a.X0, a.Z0, a.X0 + Rail, a.Z1); yield return new(a.X1 - Rail, a.Z0, a.X1, a.Z1); var (x, z) = e.Sign; yield return new(x - 1.5, z - 0.12, x + 1.5, z + 0.12);
    }
    public static IEnumerable<Patch> Walls()
    {
        var b = Bounds; const double t = 0.24; yield return new(b.X1 - t, b.Z0, b.X1, Gate0); yield return new(b.X1 - t, Gate1, b.X1, b.Z1); foreach (var z in (double[])[Gate0 + 1, Gate1 - 1]) yield return Round(-40, z, 0.9);
        foreach (var h in Houses) yield return h.Area; foreach (var e in Estates) foreach (var f in Fence(e)) yield return f;
        foreach (var (_, _, a) in Reserves) { yield return new(a.X0, a.Z0, a.X1, a.Z0 + Rail); yield return new(a.X0, a.Z1 - Rail, a.X1, a.Z1); yield return new(a.X0, a.Z0, a.X0 + Rail, a.Z1); yield return new(a.X1 - Rail, a.Z0, a.X1, a.Z1); }
        foreach (var (x, z) in Trees) yield return Round(x, z, 0.35); foreach (var (x, z, _) in Lamps) yield return Round(x, z, 0.18);
    }
    private static Patch Round(double x, double z, double r) => new(x - r, z - r, x + r, z + r);
    public static bool Holds(double x, double z, double spare = 0) => x > Bounds.X0 - spare && x < Bounds.X1 + spare && z > Bounds.Z0 - spare && z < Bounds.Z1 + spare;
    /// <summary>Everything the map tells about it.</summary>
    public static object View() => new { name = Name, bounds = Bounds, gate = new[] { Gate0, Gate1 }, cell = Cell, reach = Reach, lanes = Lanes, houses = Houses.Select(h => new { h.Kind, h.Sign, h.Area, h.Front }), reserves = Reserves.Select(r => new { r.Kind, r.Sign, r.Area }), parking = Parking, stations = Stations, zones = Zones.Select(z => new { code = z.Zone, z.Name }), estates = Estates.Select(e => new { e.Number, e.Area, e.Front, e.GateX, sign = new[] { e.Sign.X, e.Sign.Z } }), plots = Plots.Select(p => new { p.Id, p.Estate, p.Kind, p.Zone, p.Area }), trees = Trees.Select(t => new[] { t.X, t.Z }), lamps = Lamps.Select(l => new[] { l.X, l.Z, l.Yaw }) };
}
