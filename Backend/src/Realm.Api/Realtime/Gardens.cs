using System.Collections.Concurrent;
using Realm.Api.Gardening;
using Realm.Api.Homes;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.Realtime;

/// <summary>The gardens behind the houses of players, as everybody sees them. Plants grow with the clock alone, so only sowing, water, rain and picking change what is kept here.</summary>
public sealed class Gardens(WorldMap map, HomeRegistry homes, GardenService garden, ILogger<Gardens> logger)
{
    private const double SowSeconds = 1.8, WaterSeconds = 2.2, PickSeconds = 2.0, RainEvery = 240;
    private readonly ConcurrentDictionary<(int Lot, int Bed), Plant> plants = new(); private IReadOnlyDictionary<string, Crop> crops = new Dictionary<string, Crop>();
    /// <summary>One change after the other, so that what is kept here is what was written last.</summary>
    private readonly SemaphoreSlim turn = new(1, 1); private DateTimeOffset rained = DateTimeOffset.MinValue;
    /// <summary>Asks the simulation to tell the whole city, or one player.</summary>
    public event Action<object>? Changed; public event Action<Guid, object>? Told;

    public async Task LoadAsync() { crops = await garden.CropsAsync(); foreach (var row in await garden.PlantedAsync()) if (map.Find(row.Parcel) is not null) Keep(row); }
    private object Keep(BedRow row)
    {
        var at = (map.IndexOf(row.Parcel), row.Bed); if (row.Plant is { } p) plants[at] = p; else plants.TryRemove(at, out _); return View(at.Item1, row.Bed, row.Plant);
    }
    /// <summary>Plot, bed, what grows there, seconds grown at a moment, that moment and until when the soil is moist.</summary>
    private static object[] View(int lot, int bed, Plant? p) => [lot, bed, p?.Crop!, Math.Round(p?.Grown ?? 0, 1), p?.Since.ToUnixTimeMilliseconds() ?? 0, p?.WetUntil.ToUnixTimeMilliseconds() ?? 0];
    public object All => plants.Select(p => View(p.Key.Lot, p.Key.Bed, p.Value));
    public object Crops => crops.Values.Select(c => new { c.Code, c.Name, c.Seconds, c.Moist });

    private bool Mine(Guid userId, Guid character, int lot) => homes.All.Any(h => h.Lot == lot && (h.Holder == character || (h.UserId != Guid.Empty && h.UserId == userId)));
    /// <summary>Whether a place is on the plot of the home of this account's household.</summary>
    public bool Home(Guid userId, Guid character, double x, double z) => homes.All.Any(h => (h.Holder == character || (h.UserId != Guid.Empty && h.UserId == userId)) && map.Lots[h.Lot].Bounds is var b && x >= b.X0 && x <= b.X1 && z >= b.Z0 && z <= b.Z1);
    /// <summary>The bed of a player's garden somebody stands in front of.</summary>
    private (int Lot, int Bed)? At(Actor a)
    {
        if (a.Space != 0) return null; foreach (var h in homes.All) if (map.Lots[h.Lot] is { } lot && a.X > lot.Bounds.X0 && a.X < lot.Bounds.X1 && a.Z > lot.Bounds.Z0 && a.Z < lot.Bounds.Z1) return WorldMap.BedAt(lot, a.X, a.Z) is { } bed ? (h.Lot, bed) : null;
        return null;
    }
    private double Facing(int lot) => map.Lots[lot].Building!.Facing > 0 ? Math.PI : 0;

    public delegate void Begin(double seconds, string motion, string label, double yaw, Action finish);
    /// <summary>The action key in front of a bed: picks what is ripe, waters what is dry, and otherwise shows the garden. False when nobody stands at a bed.</summary>
    public bool Use(Client c, Begin begin)
    {
        if (At(c.Actor) is not { } at) return false; var now = DateTimeOffset.UtcNow; var mine = Mine(c.UserId, c.CharacterId, at.Lot); var parcel = map.Lots[at.Lot].ParcelId;
        if (!plants.TryGetValue(at, out var plant)) { if (mine) c.Send(new { t = "open", panel = "garden" }); return mine; }
        var crop = crops[plant.Crop];
        if (Domain.Gardening.Thirsty(crop, plant, now)) begin(WaterSeconds, "water", "Tưới nước", Facing(at.Lot), () => Do(c, async () =>
        {
            var (row, energy) = await garden.WaterAsync(c.CharacterId, parcel, at.Bed); var view = Keep(row);
            return () => { Activities.SetEnergy(c, energy); Activities.Feel(c, c.Needs.Plus(mood: mine ? 1 : 3)); Changed?.Invoke(new { t = "beds", beds = new[] { view } }); if (!mine) Thank(c, at.Lot); };
        }));
        else if (!mine) return false;
        else if (Domain.Gardening.Ripe(crop, plant, now)) begin(PickSeconds, "pick", "Thu hoạch", Facing(at.Lot), () => Do(c, async () =>
        {
            var got = await garden.PickAsync(c.UserId, c.CharacterId, parcel, at.Bed); var view = Keep(got.Row);
            return () => { Activities.SetEnergy(c, got.Energy); Activities.Feel(c, c.Needs.Plus(mood: 4)); Changed?.Invoke(new { t = "beds", beds = new[] { view } }); c.Send(new { t = "picked", code = got.Crop.Code, name = got.Crop.Name, quantity = got.Quantity, xp = got.Xp, total = got.Total, level = got.Level, up = got.Up }); c.Send(new { t = "bag" }); };
        }));
        else c.Send(new { t = "open", panel = "garden" });
        return true;
    }
    private void Thank(Client helper, int lot) { if (homes.All.FirstOrDefault(h => h.Lot == lot)?.Holder is { } owner) Told?.Invoke(owner, new { t = "notice", text = $"{helper.Actor.Name} vừa tưới vườn giúp bạn." }); }

    /// <summary>Sows what the player has chosen in the bed in front of them.</summary>
    public void Sow(Client c, string code, Begin begin)
    {
        if (At(c.Actor) is not { } at || !Mine(c.UserId, c.CharacterId, at.Lot)) { c.Send(new { t = "notice", text = "Hãy đứng trước một luống trong vườn nhà bạn." }); return; }
        if (plants.ContainsKey(at)) { c.Send(new { t = "notice", text = "Luống này đang có cây." }); return; }
        if (!crops.TryGetValue(code, out var crop)) return; var key = Guid.NewGuid(); var parcel = map.Lots[at.Lot].ParcelId;
        begin(SowSeconds, "sow", $"Gieo {crop.Name.ToLowerInvariant()}", Facing(at.Lot), () => Do(c, async () =>
        {
            var (row, _, energy) = await garden.SowAsync(c.UserId, c.CharacterId, parcel, at.Bed, code, key); var view = Keep(row);
            return () => { Activities.SetEnergy(c, energy); Changed?.Invoke(new { t = "beds", beds = new[] { view } }); c.Send(new { t = "money" }); };
        }));
    }
    private void Do(Client c, Func<Task<Action>> work) => c.Run(logger, async () => { await turn.WaitAsync(); try { return await work(); } finally { turn.Release(); } });

    /// <summary>Called again and again while it rains; the gardens drink every few minutes.</summary>
    public void Rain(DateTimeOffset now)
    {
        if ((now - rained).TotalSeconds < RainEvery || plants.IsEmpty) return; rained = now;
        _ = Task.Run(async () =>
        {
            try { await turn.WaitAsync(); object[] views; try { views = [.. (await garden.RainAsync()).Select(Keep)]; } finally { turn.Release(); } if (views.Length > 0) Changed?.Invoke(new { t = "beds", beds = views }); }
            catch (Exception e) { logger.LogError(e, "The gardens got no rain"); }
        });
    }
}
