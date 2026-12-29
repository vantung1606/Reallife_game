using Realm.Domain;
using Realm.Api.World;

namespace Realm.Api.Realtime;

/// <summary>What players do in the city park: exercise, freshen up, and run round it. Runs on the simulation loop; everything here is decided from where the player really is.</summary>
public sealed class ParkLife(WorldMap map)
{
    /// <summary>Metres beside the track that still count, and how long somebody may leave it before the lap is off.</summary>
    private const double Beside = 2.6, Pause = 6;
    private sealed class Run { public int From, Next, Done; public double Seconds, Off; public bool Begun; }
    private readonly Dictionary<Client, Run> running = []; private readonly Dictionary<Guid, double> best = [];

    /// <summary>The action key at a machine, a board, a counter or the tap. False when nothing of the park is near.</summary>
    public bool Use(Client c, Action<ParkStation, double, string, Action> begin)
    {
        if (map.Park is not { } park || !park.Holds(c.Actor.X, c.Actor.Z) || park.StationAt(c.Actor.X, c.Actor.Z) is not { } s) return false;
        switch (s.Action)
        {
            case "move":
                var e = ParkGround.Exercises[s.Item]; if (c.Needs.Hydration < 12) { c.Send(new { t = "notice", text = "Bạn khát quá rồi, uống nước rồi hãy tập tiếp." }); return true; }
                (c.Actor.X, c.Actor.Z) = (s.X, s.Z); begin(s, e.Seconds, e.Motion, () => { Activities.Feel(c, c.Needs.Plus(mood: e.Mood, hydration: -e.Thirst, hygiene: -1)); if (c.Health >= Health.Fair) c.Health = Math.Min(100, c.Health + e.Health); c.Send(new { t = "notice", text = e.Health > 0 ? $"{s.Label} xong, thấy khỏe người hơn." : "Chơi một lúc, thấy vui hẳn lên." }); }); return true;
            case "wash": begin(s, 5, "idle", () => Activities.Feel(c, c.Needs.Plus(hygiene: 45, mood: 1))); return true;
            case "drink": begin(s, 2.5, "eat", () => Activities.Feel(c, c.Needs.Plus(hydration: 18))); return true;
            case "map": c.Send(new { t = "open", panel = "park", tab = "map" }); return true;
            default: c.Send(new { t = "open", panel = "badminton", tab = s.Action == "gear" ? "gear" : "play", pitch = Math.Max(0, s.Item) }); return true;
        }
    }

    /// <summary>Follows whoever runs on the track through its four sides in turn. A lap counts when all of them were passed in one direction.</summary>
    public void Tick(IReadOnlyCollection<Client> clients, double dt)
    {
        if (map.Park is not { } park) return; foreach (var gone in running.Keys.Where(c => c.Gone).ToArray()) running.Remove(gone);
        foreach (var c in clients)
        {
            var on = c.Actor.Space == 0 && c.Car is null && c.Bike is null && c.Pitch is null && park.Holds(c.Actor.X, c.Actor.Z); var (side, away) = on ? park.OnTrack(c.Actor.X, c.Actor.Z) : (0, 99);
            if (!running.TryGetValue(c, out var r)) { if (away < Beside && c.Actor.Motion is "jog" or "sprint") running[c] = new() { From = side, Next = -1 }; continue; }
            if (away > Beside || c.Actor.Motion is not ("jog" or "sprint" or "walk")) { if ((r.Off += dt) > Pause) { running.Remove(c); if (r.Begun) c.Send(new { t = "lap", s = (object?)null }); } if (r.Begun) r.Seconds += dt; continue; }
            r.Off = 0; if (r.Begun) r.Seconds += dt; if (side == r.From) continue;
            // The first corner starts the clock, and decides which way round.
            if (!r.Begun) { r.Begun = true; r.Seconds = 0; r.Done = 0; r.Next = (side - r.From + 4) % 4 == 1 ? 1 : -1; r.From = side; c.Send(new { t = "lap", s = 0.0, done = 0 }); continue; }
            if (side != (r.From + r.Next + 4) % 4) { running.Remove(c); c.Send(new { t = "lap", s = (object?)null }); continue; }
            r.From = side; if (++r.Done < 4) { c.Send(new { t = "lap", s = Math.Round(r.Seconds, 1), done = r.Done }); continue; }
            // Nobody gets round faster than a sprint.
            var time = r.Seconds; r.Done = 0; r.Seconds = 0; if (time < park.TrackLength * 0.8 / WorldServer.TopSpeed) continue; var had = best.GetValueOrDefault(c.CharacterId, double.MaxValue); if (time < had) best[c.CharacterId] = time;
            Activities.Feel(c, c.Needs.Plus(mood: 5, hydration: -4)); if (c.Health >= Health.Fair) c.Health = Math.Min(100, c.Health + 1); c.Send(new { t = "lap", s = 0.0, done = 0, time = Math.Round(time, 1), best = Math.Round(best[c.CharacterId], 1), record = time < had && had < double.MaxValue });
        }
    }
}
