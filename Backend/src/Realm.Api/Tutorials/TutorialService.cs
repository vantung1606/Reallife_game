using System.Collections.Concurrent;
using Dapper;
using Npgsql;
using Realm.Api.Common;
using Realm.Api.Homes;
using Realm.Api.Jobs;
using Realm.Api.Realtime;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.Tutorials;

/// <summary>One connected player's guide. Locked while it changes, because facts arrive from the simulation, the socket and the HTTP API.</summary>
public sealed class Guide(TutorialProgress progress, Lot? home)
{
    public TutorialProgress Progress { get; } = progress;
    public Lot? Home { get; } = home;
    public SemaphoreSlim Saving { get; } = new(1, 1);
    public int Shown = -1;
}

/// <summary>Follows new players through their first days: hears what they really did, saves it and tells them what comes next.</summary>
public sealed class TutorialService(NpgsqlDataSource source, WorldMap map, HomeService homes, ILogger<TutorialService> logger)
{
    private sealed record Row { public int Mission { get; init; } public int Step { get; init; } public int Done { get; init; } public string Status { get; init; } = ""; }
    private readonly ConcurrentDictionary<Guid, Client> online = new();

    public async Task OpenAsync(Client c)
    {
        await using var db = await source.OpenConnectionAsync();
        var row = await db.QuerySingleAsync<Row>("""
            INSERT INTO tutorial_progress(character_id) VALUES (@CharacterId) ON CONFLICT (character_id) DO NOTHING;
            SELECT mission::int, step::int, done, status FROM tutorial_progress WHERE character_id = @CharacterId
            """, new { c.CharacterId });
        // Missions may become shorter in a later version of the game.
        var mission = Math.Clamp(row.Mission, 1, Tutorial.Missions.Length);
        c.Guide = new(new(mission, row.Step < Tutorial.Missions[mission - 1].Steps.Length ? row.Step : 0, row.Done, row.Status), await homes.LotAsync(c.UserId));
        online[c.CharacterId] = c; lock (c.Guide) { Settle(c, null); Show(c, null); }
    }

    /// <summary>Waits for the last save, so that a quick reconnect continues from the right step.</summary>
    public async Task CloseAsync(Client c)
    {
        online.TryRemove(new(c.CharacterId, c)); if (c.Guide is not { } g) return;
        await g.Saving.WaitAsync(); g.Saving.Release();
    }

    /// <summary>For facts established outside the simulation, such as a bank deposit.</summary>
    public void Happened(Guid characterId, string fact) { if (online.TryGetValue(characterId, out var c)) Note(c, fact); }

    /// <summary>Cheap when nothing listens for this fact: the simulation calls it on every step a player takes.</summary>
    public void Note(Client c, string fact, double amount = 1)
    {
        if (c.Guide is not { } g || g.Progress.Status != "active") return;
        lock (g)
        {
            var finished = new List<TutorialMission>(); var moved = g.Progress.Note(fact, amount, out var m); if (m is not null) finished.Add(m);
            moved |= Settle(c, finished);
            if (moved) { Save(c, finished); Show(c, finished.LastOrDefault()); }
            else if (g.Progress.Current is { Count: > 1 } s && s.Fact == fact && (int)g.Progress.Amount != g.Shown) { g.Shown = (int)g.Progress.Amount; c.Send(new { t = "step", amount = g.Shown }); }
        }
    }

    public void Choose(Client c, string action, int mission)
    {
        if (c.Guide is not { } g) return;
        lock (g)
        {
            switch (action) { case "skip": g.Progress.SkipMission(); break; case "stop": g.Progress.SkipAll(); break; case "start" when g.Progress.Start(mission): break; default: return; }
            var finished = new List<TutorialMission>(); Settle(c, finished); Save(c, finished); Show(c, finished.LastOrDefault());
        }
    }

    /// <summary>Passes steps that ask for something already true, for example entering a shop the player is standing in.</summary>
    private static bool Settle(Client c, List<TutorialMission>? finished)
    {
        var moved = false; var p = c.Guide!.Progress;
        while (p.Current is { } s && Holds(c, s.Fact) && p.Note(s.Fact, s.Count, out var m)) { moved = true; if (m is not null) finished?.Add(m); }
        return moved;
    }
    private static bool Holds(Client c, string fact) => fact switch
    {
        "out" => c.Room is null, "in:home" => c.OwnsRoom, "in:shop" => c.Room?.Style == "mall", "in:job" => c.Room?.Job is not null, "shift" => c.Shift is not null,
        "in:food" => c.Room?.Stations.Any(s => s.Action == "eat") ?? false, _ => false
    };

    private void Show(Client c, TutorialMission? finished)
    {
        var g = c.Guide!; var p = g.Progress; g.Shown = -1; var m = p.CurrentMission; var s = p.Current;
        c.Send(new
        {
            t = "quest", status = p.Status, guide = Tutorial.Guide, role = Tutorial.GuideRole, praise = finished?.Praise,
            mission = m?.Id, title = m?.Title, say = p.Step == 0 ? m?.Say : null, step = p.Step, steps = m?.Steps.Length, text = s?.Text, hint = s?.Hint, touch = s?.Touch ?? s?.Hint, amount = (int)p.Amount, count = s?.Count, station = s?.Station, target = Target(c, s?.Target),
            missions = Tutorial.Missions.Select(q => new { id = q.Id, title = q.Title, steps = q.Steps.Select(x => x.Text), reward = q.Reward, done = p.IsDone(q.Id) })
        });
    }

    private object? Target(Client c, string? kind)
    {
        if (kind is null) return null;
        var a = c.Actor; double Away(Lot l) => Math.Pow((l.Bounds.X0 + l.Bounds.X1) / 2 - a.X, 2) + Math.Pow((l.Bounds.Z0 + l.Bounds.Z1) / 2 - a.Z, 2);
        var lot = kind == "home" ? c.Guide!.Home : map.Lots.Where(l => l.Building is not null && (kind switch { "shop" => l.Kind is "shop" or "mall", "food" => l.Kind is "cafe" or "shop" or "mall", _ => l.Kind is "cafe" or "shop" })).MinBy(Away);
        if (lot is null) return null;
        var f = lot.Building!.Footprint; return new { x = (f.X0 + f.X1) / 2, z = lot.Building.Facing > 0 ? f.Z1 + 1.2 : f.Z0 - 1.2, label = kind == "home" ? "Nhà của bạn" : lot.Name ?? $"{lot.Number} {lot.Street}" };
    }

    private void Save(Client c, IReadOnlyList<TutorialMission> finished)
    {
        var g = c.Guide!; var turn = g.Saving.WaitAsync();   // taken here, inside the lock, so saves keep their order
        _ = Task.Run(async () =>
        {
            await turn;
            try
            {
                Row now; lock (g) now = new() { Mission = g.Progress.Mission, Step = g.Progress.Step, Done = g.Progress.Done, Status = g.Progress.Status };
                await using var db = await source.OpenConnectionAsync();
                await db.ExecuteAsync("UPDATE tutorial_progress SET mission = @Mission, step = @Step, done = @Done, status = @Status, updated_at = now() WHERE character_id = @CharacterId", new { now.Mission, now.Step, now.Done, now.Status, c.CharacterId });
                foreach (var m in finished.Where(m => m.Reward > 0)) await RewardAsync(db, c, m);
            }
            catch (Exception e) { logger.LogError(e, "Tutorial progress of {Character} could not be saved", c.CharacterId); }
            finally { g.Saving.Release(); }
        });
    }
    private async Task RewardAsync(NpgsqlConnection db, Client c, TutorialMission m)
    {
        try
        {
            await using var tx = await db.BeginTransactionAsync();
            if (await JobService.TransferAsync(db, c.UserId, c.CharacterId, m.Reward, "reward", $"tutorial:{m.Id}", $"Quà của khu phố: {m.Title.ToLowerInvariant()}") is null) return;
            await tx.CommitAsync(); c.Send(new { t = "reward", amount = m.Reward, title = m.Title });
        }
        catch (AppException e) { logger.LogWarning("Tutorial reward {Mission} was not paid: {Reason}", m.Id, e.Code); }
    }
}
