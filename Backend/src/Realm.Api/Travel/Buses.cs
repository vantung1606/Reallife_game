using Dapper;
using Npgsql;
using Realm.Api.Characters;
using Realm.Api.Common;
using Realm.Api.Jobs;
using Realm.Api.Realtime;
using Realm.Api.Vehicles;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.Travel;

public sealed record BoardRequest(string? Line);

/// <summary>City buses. Somebody says which bus they wait for; the fare is paid only when it leaves with them. Waiting lives in memory, so nothing is lost when the server stops.</summary>
public sealed class Buses(NpgsqlDataSource source, Garage garage, ILogger<Buses> logger)
{
    private sealed record Waiting(int Line, bool Back, DateTimeOffset Leaves);
    /// <summary>Touched only on the simulation loop.</summary>
    private readonly Dictionary<Client, Waiting> waiting = [];
    private IReadOnlyCollection<Client> around = [];
    private static double Unix(DateTimeOffset at) => at.ToUnixTimeMilliseconds() / 1000.0;

    /// <summary>The action key at the counter, at a bay or at a far stop.</summary>
    public bool Use(Client c)
    {
        var a = c.Actor; var far = BusGround.StopAt(a.X, a.Z, 2.4); if (far == -1) return false; var s = far == -2 ? BusGround.StationAt(a.X, a.Z) : null; if (far == -2 && s is null) return false;
        c.Send(new { t = "open", panel = "bus", pitch = s?.Item ?? far }); return true;
    }

    /// <summary>Waits for the next bus of a line, or no longer when line is empty.</summary>
    public async Task BoardAsync(Guid userId, Guid characterId, string? code, Func<Guid, string?> kept, Func<Guid, bool> working)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, characterId);
        if (string.IsNullOrEmpty(code)) { await garage.Ask(() => { if (Here(characterId) is { } c && waiting.Remove(c)) c.Send(new { t = "bus", state = "off" }); return true; }); return; }
        var line = BusGround.Lines.ToList().FindIndex(l => l.Code == code); if (line < 0) throw AppException.NotFound("Bus line");
        if (kept(characterId) is { } why) throw AppException.Conflict("held", why); if (working(characterId)) throw AppException.Conflict("on_shift", "Bạn đang trong ca làm. Làm xong hoặc nghỉ ca rồi hãy đi.");
        var cash = await db.ExecuteScalarAsync<long>("SELECT a.balance FROM wallets w JOIN ledger_accounts a ON a.id = w.ledger_account_id WHERE w.character_id = @characterId", new { characterId }); if (cash < BusGround.Lines[line].Fare) throw AppException.Conflict("insufficient_funds", $"Vé {BusGround.Lines[line].Fare / 100m:0.##} RC, bạn chưa đủ tiền.");
        await garage.Ask(() =>
        {
            if (Here(characterId) is not { } c || c.Actor.Space != 0) throw AppException.Conflict("not_playing", "Bạn cần đứng ở bến hoặc trạm xe buýt."); if (c.Car is not null || c.Bike is not null) throw AppException.Conflict("on_wheels", "Xuống xe của bạn rồi mới lên xe buýt được.");
            var at = BusGround.StopAt(c.Actor.X, c.Actor.Z, BusGround.Near); if (at != -2 && at != line) throw AppException.Conflict("not_here", "Hãy ra bến xe hoặc trạm xe buýt trước đã.");
            var now = DateTimeOffset.UtcNow; var wait = BusGround.Wait(line, Unix(now)); if (wait < 3) wait += BusGround.Every; waiting[c] = new(line, at != -2, now.AddSeconds(wait)); Tell(c, waiting[c], wait); return true;
        });
    }
    private Client? Here(Guid characterId) => around.FirstOrDefault(c => c.CharacterId == characterId && !c.Gone);
    private static string Goal(Waiting w) => w.Back ? BusGround.Name : BusGround.Lines[w.Line].Name;
    private static void Tell(Client c, Waiting w, double left) => c.Send(new { t = "bus", state = "wait", line = BusGround.Lines[w.Line].Code, to = Goal(w), left = Math.Round(left, 1) });

    public void Tick(IReadOnlyCollection<Client> clients, Func<Guid, IReadOnlyList<Stop>, Func<Stop, double>, Task<Stop?>> bring, Func<Guid, bool> free)
    {
        around = clients; if (waiting.Count == 0) return; var now = DateTimeOffset.UtcNow;
        foreach (var (c, w) in waiting.ToArray())
        {
            if (c.Gone) { waiting.Remove(c); continue; } if (now < w.Leaves) continue; waiting.Remove(c); var at = c.Actor.Space == 0 && c.Car is null && c.Bike is null ? BusGround.StopAt(c.Actor.X, c.Actor.Z, BusGround.Near) : -1;
            if (at != (w.Back ? w.Line : -2) || !free(c.CharacterId)) { c.Send(new { t = "bus", state = "missed" }); c.Send(new { t = "notice", text = $"Xe đi {Goal(w)} vừa chạy mà bạn không ở bến. Bạn chưa mất tiền vé." }); continue; }
            _ = RideAsync(c, w, bring);
        }
    }
    private async Task RideAsync(Client c, Waiting w, Func<Guid, IReadOnlyList<Stop>, Func<Stop, double>, Task<Stop?>> bring)
    {
        var line = BusGround.Lines[w.Line]; var key = $"bus:{c.CharacterId:N}:{line.Code}:{w.Leaves.ToUnixTimeSeconds()}";
        try
        {
            await using var db = await source.OpenConnectionAsync(); await using (var tx = await db.BeginTransactionAsync()) { if (await JobService.TransferAsync(db, c.UserId, c.CharacterId, -line.Fare, "purchase", key, $"Vé xe buýt tới {Goal(w)}") is null) return; await tx.CommitAsync(); }
            c.Send(new { t = "money" }); c.Send(new { t = "bus", state = "ride", to = Goal(w) }); await Task.Delay(TimeSpan.FromSeconds(BusGround.Ride));
            var stops = w.Back ? Enumerable.Range(0, 5).Select(i => new Stop(BusGround.Bay(w.Line) + (i - 2) * 0.9, 154.6)).ToArray() : new[] { (1.3, 0d), (-1.3, 0d), (0, 1.4), (0, -1.4), (0.9, 2.2) }.Select(d => new Stop(line.X + d.Item1, line.Z + d.Item2)).ToArray();
            var there = await bring(c.CharacterId, stops, _ => w.Back ? Math.PI : 0);
            // Taken away in between, or the pavement is full: no ride, no fare.
            if (there is null)
            {
                await using var tx = await db.BeginTransactionAsync();
                await JobService.TransferAsync(db, c.UserId, c.CharacterId, line.Fare, "transfer", key + ":back", "Hoàn tiền vé xe buýt");
                await tx.CommitAsync();
                c.Send(new { t = "money" });
                c.Send(new { t = "bus", state = "off" });
                c.Send(new { t = "notice", text = $"Không xuống xe tại {Goal(w)} được, tiền vé đã được hoàn lại." });
                return;
            }
            c.Send(new { t = "bus", state = "there", to = Goal(w) });
        }
        catch (AppException e) { c.Send(new { t = "bus", state = "off" }); c.Send(new { t = "notice", text = e.Message }); }
        catch (Exception e) { logger.LogError(e, "A bus ride failed"); c.Send(new { t = "bus", state = "off" }); }
    }
}

public static class BusEndpoints
{
    public static void MapBuses(this RouteGroupBuilder api)
    {
        api.MapGet("/travel/bus", () => { var now = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() / 1000.0; return Reply.Ok(new { every = BusGround.Every, lines = BusGround.Lines.Select((l, i) => new { l.Code, l.Name, l.About, l.Fare, wait = Math.Round(BusGround.Wait(i, now), 1) }) }); });
        api.MapPost("/characters/{id:guid}/travel/bus", async (Guid id, BoardRequest r, Buses s, WorldServer world, HttpContext h) => { await s.BoardAsync(h.User.UserId(), id, r.Line, world.Kept, world.Working); return Reply.Ok(null); });
    }
}
