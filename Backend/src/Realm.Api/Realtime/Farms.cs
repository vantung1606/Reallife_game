using System.Collections.Concurrent;
using System.Collections.Immutable;
using Realm.Api.Common;
using Realm.Api.Farming;
using Realm.Api.World;
using Realm.Domain;
using Realm.Domain.Farming;

namespace Realm.Api.Realtime;

/// <summary>What a player does in the field in front of them. What: auto, clear, till, sow, water, feed, weed, cure, pick or uproot.</summary>
public sealed record FarmMove(string What, string Crop = "");

/// <summary>The farms as they live: who owns which land, what grows and what is built there. Plants grow with the clock alone, so only work and weather change what is kept here. Players are told the squares of a plot only when they come near it.</summary>
public sealed class Farms(WorldMap map, FarmService service, ILogger<Farms> logger)
{
    /// <summary>Metres to a plot from which its plants are told, beyond which they are forgotten, seconds between two looks, and how many plots are told at a time so that a slow line does not lose any.</summary>
    private const double Sight = 105, Out = 150, LookEvery = 0.5, RainEvery = 240; private const int PlotsAtOnce = 4, WallKey = 1000;
    private static readonly Dictionary<string, (double Seconds, string Motion, string Label)> Works = new()
    {
        ["clear"] = (0.4, "pick", "Dọn cỏ"), ["till"] = (0.5, "hoe", "Cuốc đất"), ["sow"] = (0.4, "sow", "Gieo hạt"), ["water"] = (0.5, "water", "Tưới nước"), ["feed"] = (0.4, "sow", "Bón phân"), ["weed"] = (0.4, "pick", "Làm cỏ"), ["cure"] = (0.4, "water", "Trừ sâu"), ["pick"] = (0.5, "pick", "Thu hoạch"), ["uproot"] = (0.5, "pick", "Nhổ bỏ")
    };
    private sealed class Farm(FarmRow row) { public FarmRow Row = row; public ImmutableHashSet<int> Plots = []; public WorkRow[] Built = []; }
    private readonly ConcurrentDictionary<Guid, Farm> farms = new(); private readonly ConcurrentDictionary<Guid, Guid> byCharacter = new(); private readonly ConcurrentDictionary<int, Guid> owners = new(); private readonly ConcurrentDictionary<(int Plot, int Cell), CellRow> cells = new();
    private IReadOnlyDictionary<string, FarmCrop> crops = new Dictionary<string, FarmCrop>(); private IReadOnlyDictionary<string, LandPrice> land = new Dictionary<string, LandPrice>();
    /// <summary>One change after the other, so that what is kept here is what was written last.</summary>
    private readonly SemaphoreSlim turn = new(1, 1); private DateTimeOffset rained = DateTimeOffset.MinValue; private double looked; private readonly ConcurrentQueue<Action> news = new(); private volatile string weather = "clear";
    /// <summary>Asks the simulation to tell the whole city, or one player.</summary>
    public event Action<object>? Changed; public event Action<Guid, object>? Told;

    public async Task LoadAsync()
    {
        crops = await service.CropsAsync(); land = await service.LandAsync(); var (rows, plots, squares, works) = await service.LoadAsync(); foreach (var f in rows) { farms[f.Id] = new(f); byCharacter[f.CharacterId] = f.Id; }
        foreach (var (plot, farm) in plots) if (farms.TryGetValue(farm, out var f)) { owners[plot] = farm; f.Plots = f.Plots.Add(plot); } foreach (var c in squares) cells[(c.Plot, c.Cell)] = c; foreach (var g in works.GroupBy(w => w.Farm)) if (farms.TryGetValue(g.Key, out var f)) { f.Built = [.. g]; Raise(f); }
    }
    /// <summary>Prices were changed by a manager.</summary>
    public async Task ReloadAsync() { await turn.WaitAsync(); try { service.Forget(); crops = await service.CropsAsync(); land = await service.LandAsync(); } finally { turn.Release(); } Changed?.Invoke(new { t = "farmcrops", crops = Catalogue, land = Prices }); }

    // --- what is told
    public object Catalogue => crops.Values.Select(c => new { c.Code, c.Name, c.Family, c.Seconds, c.Moist, c.Harvests, c.Again, c.Bugs, c.MinLevel, c.Least, c.Most });
    public object Prices => land.Values.Select(l => new { l.Kind, l.Name, l.Price, l.MinLevel });
    public object All => farms.Values.Select(View);
    private static object View(Farm f) => new { f.Row.Id, key = f.Row.CharacterId, f.Row.Owner, f.Row.Name, f.Row.Estate, level = FarmRules.Level(f.Row.Xp), plots = f.Plots.Order(), works = f.Built.Select(w => new { w.Id, w.Kind, w.Level, w.Plot, w.Cell, ready = w.ReadyAt.ToUnixTimeMilliseconds() }) };
    /// <summary>A square as numbers: its number, the soil, and when something grows there: the crop, seconds grown, health, that moment, until when it is moist and fed, what was done, how often it was picked, what will befall it, and how fast it grows.</summary>
    private static object[] View(CellRow c) => c.Plant is { } p ? [c.Cell, (int)c.Soil, p.Crop, Math.Round(p.Grown, 2), Math.Round(p.Health, 2), p.Since.ToUnixTimeMilliseconds(), p.WetUntil.ToUnixTimeMilliseconds(), p.FedUntil.ToUnixTimeMilliseconds(), (int)p.Care, p.Harvest, p.Seed, Math.Round(p.Pace, 4)] : [c.Cell, (int)c.Soil];
    private object Plot(int id) => new { t = "plot", id, all = true, cells = Enumerable.Range(0, FarmGround.Plot(id)!.Cells).Where(k => cells.ContainsKey((id, k))).Select(k => View(cells[(id, k)])) };
    private void Tell(Farm f) => Changed?.Invoke(new { t = "farms", farms = new[] { View(f) } });
    private void Later(Action a) => news.Enqueue(a);

    /// <summary>Called by the simulation loop: hands out news, and shows plots to those who come near them.</summary>
    public void Tick(IReadOnlyCollection<Client> clients, double dt, string kind)
    {
        weather = kind; around = clients; while (news.TryDequeue(out var a)) a(); foreach (var c in clients) while (c.FarmMoves.TryDequeue(out var m)) if (!c.Busy && c.Activity is null && c.Car is null && c.Bike is null && c.Rise is null && c.Actor.Line is null && c.Room is null) Do(c, m);
        if ((looked += dt) < LookEvery) return; looked = 0;
        foreach (var c in clients)
        {
            var (x, z) = (c.Actor.X, c.Actor.Z); if (!FarmGround.Holds(x, z, Sight)) { c.FarmPlots.Clear(); continue; } if (c.Actor.Space == 0 && !c.FarmMet && FarmGround.Holds(x, z)) { c.FarmMet = true; Meet(c); }
            c.FarmPlots.RemoveWhere(p => !owners.ContainsKey(p) || Away(p, x, z) > Out); foreach (var p in owners.Keys.Where(p => !c.FarmPlots.Contains(p)).Select(p => (p, away: Away(p, x, z))).Where(q => q.away < Sight).OrderBy(q => q.away).Take(PlotsAtOnce)) { c.FarmPlots.Add(p.p); c.Send(Plot(p.p)); }
        }
    }
    private IReadOnlyCollection<Client> around = [];
    private static double Away(int plot, double x, double z) { var a = FarmGround.Plot(plot)!.Area; return Math.Sqrt(Math.Pow(Math.Max(Math.Max(a.X0 - x, 0), x - a.X1), 2) + Math.Pow(Math.Max(Math.Max(a.Z0 - z, 0), z - a.Z1), 2)); }
    /// <summary>Whoever comes for the first time is given their land.</summary>
    private void Meet(Client c) => _ = Task.Run(async () => { try { if (!byCharacter.ContainsKey(c.CharacterId)) await OfAsync(c.CharacterId); } catch (AppException e) { c.Send(new { t = "notice", text = e.Message }); } catch (Exception e) { logger.LogError(e, "No farm for {Character}", c.CharacterId); } });

    // --- the farm of somebody
    /// <summary>The farm of a character, given to them when they have none.</summary>
    public async Task<FarmRow> OfAsync(Guid character)
    {
        if (byCharacter.TryGetValue(character, out var id)) return farms[id].Row; await turn.WaitAsync();
        try
        {
            if (byCharacter.TryGetValue(character, out id)) return farms[id].Row; var (row, _) = await service.EnsureAsync(character); var f = new Farm(row); var plot = FarmGround.Starter(row.Estate); f.Plots = f.Plots.Add(plot.Id); farms[row.Id] = f; owners[plot.Id] = row.Id; byCharacter[character] = row.Id;
            Later(() => { Tell(f); var e = FarmGround.Estates[row.Estate]; Told?.Invoke(character, new { t = "farmgift", name = row.Name, size = plot.Size, x = e.GateX, z = e.Line + e.Front * 2.5 }); }); return row;
        }
        finally { turn.Release(); }
    }
    public int Planted(int plot) => cells.Values.Count(c => c.Plot == plot && c.Plant is not null);
    private Farm Mine(Guid character) => byCharacter.TryGetValue(character, out var id) ? farms[id] : throw AppException.Conflict("no_farm", "Bạn chưa có nông trại.");
    private async Task<T> Turn<T>(Func<Task<T>> work) { await turn.WaitAsync(); try { return await work(); } finally { turn.Release(); } }
    private void Learn(Farm f, Grown? g) { if (g is null) return; var level = FarmRules.Level(f.Row.Xp); f.Row = f.Row with { Xp = g.Total }; if (g.Up > 0) Later(() => Told?.Invoke(f.Row.CharacterId, new { t = "farmlevel", g.Level, title = FarmRules.Title(g.Level), g.Money, crops = crops.Values.Where(c => c.MinLevel > level && c.MinLevel <= g.Level).Select(c => c.Code) })); if (g.Money > 0) Later(() => Told?.Invoke(f.Row.CharacterId, new { t = "money" })); }

    // --- land and buildings, asked for by the pages
    public Task<string> RenameAsync(Guid character, string? name) => Turn(async () => { var f = Mine(character); var now = await service.RenameAsync(f.Row.Id, name); f.Row = f.Row with { Name = now }; Later(() => Tell(f)); return now; });
    public Task<bool> BuyLandAsync(Guid character, int plot, string key, string? ip) => Turn(async () =>
    {
        var f = Mine(character); var land = FarmGround.Plot(plot) ?? throw AppException.NotFound("Plot"); if (await service.BuyLandAsync(f.Row.Id, land, key, ip) is not { } grown) return false;
        owners[plot] = f.Row.Id; f.Plots = f.Plots.Add(plot); Learn(f, grown); Later(() => Tell(f)); return true;
    });
    public Task<long> SellLandAsync(Guid character, int plot, bool confirm, string key, string? ip) => Turn(async () =>
    {
        var f = Mine(character); var land = FarmGround.Plot(plot) ?? throw AppException.NotFound("Plot"); var (paid, gone) = await service.SellLandAsync(f.Row.Id, land, confirm, key, ip); if (paid == 0 && gone.Length == 0) return 0;
        owners.TryRemove(plot, out _); f.Plots = f.Plots.Remove(plot); foreach (var k in cells.Keys.Where(k => k.Plot == plot)) cells.TryRemove(k, out _); f.Built = [.. f.Built.Where(w => !gone.Contains(w.Id))]; Raise(f); Later(() => Tell(f)); return paid;
    });
    public Task<Grown> BuildAsync(Guid character, FarmBuild r, string key, string? ip) => Turn(async () =>
    {
        var f = Mine(character); var work = FarmWork.Of(r.Kind ?? "") ?? throw AppException.NotFound("Building"); int[] ground = []; int? plot = null, cell = null;
        if (work.Wide > 0)
        {
            if (r.Plot is not { } p || r.Cell is not { } c || FarmGround.Plot(p) is not { } land) throw AppException.Invalid("Hãy chọn chỗ xây."); if (owners.GetValueOrDefault(p) != f.Row.Id) throw AppException.Conflict("not_yours", "Chỉ xây được trên đất của mình.");
            ground = land.Block(c, work.Wide, work.Deep) ?? throw AppException.Conflict("no_room", "Công trình không nằm gọn trong khu đất."); if (f.Built.Any(w => Ground(w).Intersect(ground).Any() && w.Plot == p)) throw AppException.Conflict("not_free", "Chỗ này đã có công trình khác."); (plot, cell) = (p, c);
        }
        var (row, grown) = await service.BuildAsync(f.Row.Id, work, plot, cell, ground, key, ip); f.Built = [.. f.Built, row]; if (work.Kind != "nha_kinh") foreach (var k in ground) cells.TryRemove((plot!.Value, k), out _); Learn(f, grown); Raise(f); Later(() => { Tell(f); if (plot is { } q && ground.Length > 0) Show(q); }); return grown;
    });
    public Task<Grown> UpgradeAsync(Guid character, Guid id, string key, string? ip) => Turn(async () => { var f = Mine(character); var (row, grown) = await service.UpgradeAsync(f.Row.Id, id, key, ip); f.Built = [.. f.Built.Select(w => w.Id == id ? row : w)]; Learn(f, grown); Later(() => Tell(f)); return grown; });
    public Task<long> ScrapAsync(Guid character, Guid id, string key, string? ip) => Turn(async () => { var f = Mine(character); var back = await service.ScrapAsync(f.Row.Id, id, key, ip); f.Built = [.. f.Built.Where(w => w.Id != id)]; Raise(f); Later(() => Tell(f)); return back; });
    public Task<(long Paid, Grown Grown)> SellAsync(Guid character, FarmSale r, string key, string? ip) => Turn(async () => { var f = Mine(character); var sold = await service.SellAsync(f.Row.Id, r, key, ip); if (sold.Grown.Xp > 0) { Learn(f, sold.Grown); Later(() => Tell(f)); } return sold; });
    public Task<Grown> ClaimAsync(Guid character, string code) => Turn(async () => { var f = Mine(character); var grown = await service.ClaimAsync(f.Row.Id, code); Learn(f, grown); Later(() => Tell(f)); return grown; });
    /// <summary>Whether a character is at the market or, with a stand of their own, on their farm.</summary>
    public bool MaySell(Guid character, double x, double z) => FarmGround.Stations.Any(s => s.Action == "sell" && Math.Abs(s.X - x) < 14 && Math.Abs(s.Z - z) < 12) || byCharacter.TryGetValue(character, out var id) && farms[id] is var f && Level(f, "quay_ban") > 0 && At(f, x, z);
    private static bool At(Farm f, double x, double z) => FarmGround.Estates[f.Row.Estate].Area is var a && x > a.X0 && x < a.X1 && z > a.Z0 && z < a.Z1 || FarmGround.PlotAt(x, z) is { } p && f.Plots.Contains(p.Id);

    private static int[] Ground(WorkRow w) => w.Plot is { } p && FarmWork.Of(w.Kind) is { Wide: > 0 } k ? FarmGround.Plot(p)!.Block(w.Cell!.Value, k.Wide, k.Deep) ?? [] : [];
    /// <summary>The level of a building that counts now: work that is going on does not yet.</summary>
    private static int Level(Farm f, string kind) => f.Built.Where(w => w.Kind == kind).Select(w => w.ReadyAt > DateTimeOffset.UtcNow ? w.Level - 1 : w.Level).DefaultIfEmpty(0).Max();
    /// <summary>What nobody can walk through: houses, and of a greenhouse its sides. The same rule as solids in farm/works.ts.</summary>
    public static IEnumerable<Rect> Walls(WorkRow w)
    {
        if (w.Plot is not { } p || FarmWork.Of(w.Kind) is not { Wide: > 0, Decor: false } k) yield break; var land = FarmGround.Plot(p)!; var c = w.Cell!.Value; double x0 = land.Area.X0 + c % land.Columns * FarmGround.Cell, z0 = land.Area.Z0 + c / land.Columns * FarmGround.Cell, x1 = x0 + k.Wide * FarmGround.Cell, z1 = z0 + k.Deep * FarmGround.Cell;
        if (k.Solid) { yield return new(x0 + 0.2, z0 + 0.2, x1 - 0.2, z1 - 0.2); yield break; } const double t = 0.12, door = 1.3; var middle = (x0 + x1) / 2; yield return new(x0, z0, x0 + t, z1); yield return new(x1 - t, z0, x1, z1); foreach (var z in (double[])[z0, z1 - t]) { yield return new(x0, z, middle - door, z + t); yield return new(middle + door, z, x1, z + t); }
    }
    private void Raise(Farm f) => map.Fill(WallKey + f.Row.Estate, f.Built.SelectMany(Walls));

    // --- work in the field
    private int Greenhouse(Farm f, int plot, int cell) { var now = DateTimeOffset.UtcNow; return f.Built.Where(w => w.Kind == "nha_kinh" && w.Plot == plot && Ground(w).Contains(cell)).Select(w => w.ReadyAt > now ? w.Level - 1 : w.Level).DefaultIfEmpty(0).Max(); }
    private double PaceOf(Farm f, FarmPlot plot, int cell, string? crop) => (1 + 0.15 * Greenhouse(f, plot.Id, cell)) * (plot.Zone != "" && crop is not null && crops.GetValueOrDefault(crop)?.Family == plot.Zone ? FarmRules.ZonePace : 1);
    private CellRow Cell(int plot, int cell) => cells.GetValueOrDefault((plot, cell)) ?? new(plot, cell, FarmSoil.Wild, null);
    /// <summary>What a square needs most now, or null. The browser shows the same in farm/session.ts.</summary>
    public string? Needs(CellRow c, DateTimeOffset now)
    {
        if (c.Plant is not { } was) return c.Soil switch { FarmSoil.Wild or FarmSoil.Stubble => "clear", FarmSoil.Bare => "till", _ => "sow" }; if (!crops.TryGetValue(was.Crop, out var crop)) return null; var p = was.At(crop, now);
        return p.Ripe(crop) ? "pick" : p.Bugs(crop) ? "cure" : p.Weeds(crop) ? "weed" : p.Thirsty(crop, now) ? "water" : null;
    }
    /// <summary>The action key in a field or at a counter. False when there is nothing of the farms here.</summary>
    public bool Use(Client c)
    {
        var a = c.Actor; if (a.Space != 0 || !FarmGround.Holds(a.X, a.Z)) return false; if (FarmGround.StationAt(a.X, a.Z) is { } s) { c.Send(new { t = "open", panel = "farm", tab = s.Action }); return true; } if (FarmGround.Before(a.X, a.Z, a.Yaw) is not { } at) return false;
        if (!owners.TryGetValue(at.Plot.Id, out var owner)) { c.Send(new { t = "open", panel = "farm", tab = "land", plot = at.Plot.Id }); return true; } if (farms[owner].Row.CharacterId != c.CharacterId) return false; Do(c, new("auto", c.FarmSeed)); return true;
    }
    private void Do(Client c, FarmMove m)
    {
        if (m.What == "seed") { c.FarmSeed = m.Crop; return; } var a = c.Actor; if (a.Space != 0 || FarmGround.Before(a.X, a.Z, a.Yaw) is not { } at) { c.Send(new { t = "notice", text = "Hãy đứng trong khu đất của bạn." }); return; } if (!owners.TryGetValue(at.Plot.Id, out var owner) || farms[owner].Row.CharacterId != c.CharacterId) { c.Send(new { t = "notice", text = "Khu đất này không phải của bạn." }); return; }
        var f = farms[owner]; var now = DateTimeOffset.UtcNow; if (f.Built.FirstOrDefault(w => w.Plot == at.Plot.Id && w.Kind != "nha_kinh" && Ground(w).Contains(at.Cell)) is not null) { c.Send(new { t = "open", panel = "farm", tab = "works" }); return; }
        var what = m.What == "auto" ? Needs(Cell(at.Plot.Id, at.Cell), now) : m.What; if (what is null) { c.Send(new { t = "notice", text = "Cây đang lớn, chưa cần chăm." }); return; } if (!Works.TryGetValue(what, out var work)) return;
        if (what == "sow" && !crops.ContainsKey(m.Crop)) { c.Send(new { t = "open", panel = "farm", tab = "sow" }); return; } if (c.Energy < 1.5) { c.Send(new { t = "notice", text = "Bạn mệt rồi. Nghỉ ngơi hoặc ăn chút gì đã nhé." }); return; }
        // The brush covers what needs the same around the square in front; standing in the way of a building does not count.
        var side = what == "uproot" ? 1 : FarmRules.Brush(FarmRules.Level(f.Row.Xp)) + (what == "water" ? Level(f, "be_nuoc") : 0); var taken = f.Built.Where(w => w.Plot == at.Plot.Id && w.Kind != "nha_kinh").SelectMany(Ground).ToHashSet(); var squares = at.Plot.Around(at.Cell, side).Where(k => !taken.Contains(k)).ToArray(); var (mx, mz) = at.Plot.Middle(at.Cell); var yaw = Math.Abs(mx - a.X) + Math.Abs(mz - a.Z) < 0.3 ? a.Yaw : Math.Atan2(mx - a.X, mz - a.Z); var code = m.Crop;
        var label = what == "sow" ? $"Gieo {crops[code].Name.ToLowerInvariant()}" : work.Label; a.Yaw = yaw; c.Emote = work.Motion; c.Activity = new(work.Seconds, () => Finish(c, f, at.Plot, squares, what, code)); c.Send(new { t = "act", seconds = work.Seconds, label, motion = work.Motion, yaw });
    }
    private void Finish(Client c, Farm f, FarmPlot plot, int[] squares, string what, string code) => c.Run(logger, () => Turn<Action>(async () =>
    {
        if (!f.Plots.Contains(plot.Id)) throw AppException.Conflict("not_yours", "Khu đất này không phải của bạn.");
        var done = await service.WorkAsync(f.Row.Id, plot.Id, squares, what, what == "sow" ? code : null, k => PaceOf(f, plot, k, what == "sow" ? code : Cell(plot.Id, k).Plant?.Crop), k => Greenhouse(f, plot.Id, k) > 0, weather);
        var crop = Cell(plot.Id, done.Cells[0].Cell).Plant?.Crop; foreach (var r in done.Cells) if (r.Soil == FarmSoil.Wild && r.Plant is null) cells.TryRemove((r.Plot, r.Cell), out _); else cells[(r.Plot, r.Cell)] = r;
        var level = FarmRules.Level(f.Row.Xp); Learn(f, done.Grown); return () =>
        {
            Activities.SetEnergy(c, done.Energy); Show(plot.Id, done.Cells); if (FarmRules.Level(f.Row.Xp) != level) Tell(f);
            c.Send(new { t = "farmed", what, plot = plot.Id, cells = done.Cells.Select(r => r.Cell), crop = crop ?? done.Cells[0].Plant?.Crop, picked = done.Picked, quality = done.Quality, xp = done.Grown.Xp, total = done.Grown.Total });
        };
    }));
    private void Show(int plot, IReadOnlyList<CellRow>? some = null) { var message = some is null ? Plot(plot) : new { t = "plot", id = plot, all = false, cells = some.Select(View) }; foreach (var c in around) if (c.FarmPlots.Contains(plot)) c.Send(message); }

    /// <summary>Called again and again while it rains; the fields drink every few minutes. A storm bends plants a little, never those in a greenhouse and never below a health that still gives a fair harvest.</summary>
    public void Rain(DateTimeOffset now, bool storm)
    {
        if ((now - rained).TotalSeconds < RainEvery || cells.IsEmpty) return; rained = now;
        _ = Task.Run(async () =>
        {
            try
            {
                await Turn(async () =>
                {
                    var wet = new List<CellRow>(); foreach (var c in cells.Values) if (c.Plant is { } was && crops.TryGetValue(was.Crop, out var crop) && owners.TryGetValue(c.Plot, out var owner)) { var p = was.At(crop, now); if (p.Ripe(crop)) continue; var glass = Greenhouse(farms[owner], c.Plot, c.Cell) > 0; if (glass) continue; var until = now.AddSeconds(FarmRules.RainMoist); wet.Add(c with { Plant = p with { WetUntil = until > p.WetUntil ? until : p.WetUntil, Health = storm && p.Health > FarmRules.StormFloor ? Math.Max(FarmRules.StormFloor, p.Health - FarmRules.StormHarm) : p.Health } }); }
                    if (wet.Count == 0) return 0; await service.WeatherAsync(wet); foreach (var c in wet) cells[(c.Plot, c.Cell)] = c; Later(() => { foreach (var g in wet.GroupBy(c => c.Plot)) Show(g.Key, [.. g]); }); return wet.Count;
                });
            }
            catch (Exception e) { logger.LogError(e, "The fields got no rain"); }
        });
    }
}
