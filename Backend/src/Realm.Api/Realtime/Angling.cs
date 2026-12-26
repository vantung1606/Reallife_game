using Realm.Api.Fishing;
using Realm.Api.Vehicles;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.Realtime;

/// <summary>What the player does with the rod. What: cast, strike, reel or stop.</summary>
public sealed record AnglerMove(string What, double Power = 0, double Yaw = 0, string Rod = "", string Bait = "", bool On = false);

/// <summary>A line in the water. Everybody close by sees where its float is and what happens to it; only the server knows what bites.</summary>
public sealed class Line(Rod rod, string bait, string water, double x, double z, double fromX, double fromZ)
{
    public Rod Rod { get; } = rod; public string Bait { get; } = bait; public string Water { get; } = water;
    /// <summary>cast, wait, bite, fight, land or show.</summary>
    public string Phase = "cast";
    public double Left = Angling.Flight; public int Nibbles; public Bite? Bite; public Fight? Fight; internal double Told, Shown;
    private readonly double length = Math.Sqrt((x - fromX) * (x - fromX) + (z - fromZ) * (z - fromZ));
    public double Length => length;
    /// <summary>Where the float is now: a hooked fish is drawn towards the angler and swims away again.</summary>
    public (double X, double Z) Float { get { var part = Fight is { } f ? f.Distance / Math.Max(length, Angling.Shortest) : 1; return (fromX + (x - fromX) * part, fromZ + (z - fromZ) * part); } }
    public object View(int id, string? phase = null) => new { t = "line", id, p = phase ?? Phase, x = Math.Round(Float.X, 2), z = Math.Round(Float.Z, 2), rod = Rod.Code, fish = Phase == "show" ? Bite?.Kind.Code : null, cm = Phase == "show" && Bite is { } b ? Math.Round(b.Cm, 1) : (double?)null };
}

/// <summary>Fishing as it happens: throwing, waiting, the bite, the fight. Runs on the simulation loop; only database work happens elsewhere.</summary>
public sealed class Angling(WorldMap map, FishingService fishing, Garage garage, IConfiguration settings, ILogger<Angling> logger)
{
    /// <summary>Seconds the float flies.</summary>
    public const double Flight = 1.0;
    /// <summary>Metres of line a fight begins with at least.</summary>
    internal const double Shortest = 5;
    private const double Grace = 0.25, ShowSeconds = 6, PullEvery = 0.1, SeenEvery = 0.4, LeastPower = 0.35;
    /// <summary>Tests do not want to wait for fish.</summary>
    private readonly double patience = settings.GetValue("Realm:FishWait", 1.0);
    private IReadOnlyList<FishKind> kinds = [];
    /// <summary>Asks the simulation to tell the player and everybody who sees the player.</summary>
    public event Action<Actor, object>? Seen;

    public async Task LoadAsync() => kinds = await fishing.KindsAsync();
    /// <summary>Whether somebody standing here could throw a line into water.</summary>
    public bool ByWater(Actor a) => a.Space == 0 && map.CastAt(a.X, a.Z, a.Yaw, 6) is not null;

    public void Tick(Client c, double dt)
    {
        while (c.Angler.TryDequeue(out var move)) Handle(c, move);
        if (c.Actor.Line is not { } line) return;
        switch (line.Phase)
        {
            case "cast": if ((line.Left -= dt) <= 0) { Wait(line); line.Phase = "wait"; c.Emote = "fishing"; See(c, line); } break;
            case "wait": if ((line.Left -= dt) <= 0) Nibble(c, line); break;
            case "bite": if ((line.Left -= dt) <= 0) Lose(c, line, "missed"); break;
            case "fight": Pull(c, line, dt); break;
            case "show": if ((line.Left -= dt) <= 0) Stop(c); break;
        }
    }

    private void Handle(Client c, AnglerMove m)
    {
        var line = c.Actor.Line;
        switch (m.What)
        {
            case "cast" when line is null or { Phase: "show" }: Cast(c, m); break;
            case "stop" when line is not null && line.Phase != "land": Stop(c); break;
            case "strike" when line is { Phase: "bite", Bite: { } bite }:
                line.Fight = new(Math.Max(line.Length, Shortest), Domain.Fishing.Strain(bite.Kind, bite.Cm, line.Rod), line.Rod.Reel, Random.Shared); line.Phase = "fight"; c.Emote = "reel"; See(c, line); break;
            // Whoever pulls too early frightens the fish, and it takes a while until one comes again.
            case "strike" when line is { Phase: "wait" }: Wait(line); See(c, line, "early"); break;
            case "reel" when line?.Fight is { } fight: fight.Reeling = m.On; break;
        }
    }

    private void Cast(Client c, AnglerMove m)
    {
        var a = c.Actor; if (c.Busy || a.Space != 0 || c.Car is not null || c.Activity is not null) return; if (a.Line is not null) Stop(c);
        c.Run(logger, async () =>
        {
            var rod = await fishing.PrepareAsync(c.CharacterId, m.Rod, m.Bait);
            return () =>
            {
                if (c.Gone || a.Space != 0 || c.Car is not null || a.Line is not null) return;
                if (map.CastAt(a.X, a.Z, m.Yaw, rod.Reach * (LeastPower + (1 - LeastPower) * m.Power)) is not { } at) { c.Send(new { t = "notice", text = "Đứng sát mép nước hơn rồi hãy quăng câu." }); return; }
                a.Yaw = at.Yaw; c.Rise = null; c.Emote = "cast"; c.Inputs.Clear(); a.Line = new(rod, m.Bait, at.Kind, at.X, at.Z, a.X, a.Z); See(c, a.Line);
            };
        });
    }
    private void Wait(Line line) { line.Left = Domain.Fishing.Wait(Random.Shared, garage.Weather.Rains) * patience; line.Nibbles = Random.Shared.Next(3); }
    private void Nibble(Client c, Line line)
    {
        if (line.Nibbles-- > 0) { line.Left = (1.1 + 1.6 * Random.Shared.NextDouble()) * patience; See(c, line, "nibble"); return; }
        var now = DateTimeOffset.UtcNow; line.Bite = Domain.Fishing.Draw(Random.Shared, kinds, new(line.Water, CityClock.Minute(now) / 60, Domain.Fishing.Season(now), garage.Weather.Rains), line.Bait, line.Rod.Luck);
        if (line.Bite is not { } bite) { Wait(line); return; } line.Phase = "bite"; line.Left = Domain.Fishing.Window(bite.Kind) + Grace; See(c, line);
    }
    private void Pull(Client c, Line line, double dt)
    {
        var f = line.Fight!; var end = f.Step(dt); if (end == "landed") { Land(c, line); return; } if (end is not null) { Lose(c, line, end); return; }
        if ((line.Told += dt) >= PullEvery) { line.Told = 0; c.Send(new { t = "pull", d = Math.Round(f.Distance, 2), k = Math.Round(f.Tension, 3), p = Math.Round(f.Pull, 2), of = Math.Round(line.Length, 1) }); }
        if ((line.Shown += dt) >= SeenEvery) { line.Shown = 0; See(c, line); }
    }
    private void Lose(Client c, Line line, string how)
    {
        c.Run(logger, async () => { await fishing.LoseAsync(c.CharacterId, line.Bait); return () => c.Send(new { t = "tackle" }); }); End(c, how);
    }
    private void Land(Client c, Line line)
    {
        // Turns round to the people on land, so that they see the fish; the next throw has a direction of its own.
        line.Phase = "land"; c.Emote = "showfish"; c.Actor.Yaw = Math.IEEERemainder(c.Actor.Yaw + Math.PI, 2 * Math.PI); var bite = line.Bite!;
        c.Run(logger, async () =>
        {
            try
            {
                var got = await fishing.LandAsync(c.CharacterId, line.Bait, line.Water, bite);
                return () =>
                {
                    c.Send(new { t = "catch", id = got.Id, got.Kind.Code, got.Kind.Name, got.Kind.Rarity, mm = (int)Math.Round(got.Cm * 10), g = got.Grams, got.Price, got.First, got.Record, got.Xp, got.Total, got.Level, got.Basket });
                    if (c.Actor.Line == line) { line.Phase = "show"; line.Left = ShowSeconds; See(c, line); }
                };
            }
            catch { c.Results.Enqueue(() => { if (c.Actor.Line == line) End(c, "ran"); }); throw; }
        });
    }
    private void See(Client c, Line line, string? phase = null) => Seen?.Invoke(c.Actor, line.View(c.Actor.Id, phase));
    /// <summary>The line comes in. why: stop, missed, snapped, slipped or ran.</summary>
    private void End(Client c, string why)
    {
        if (c.Actor.Line is not { } line) return; c.Actor.Line = null; if (c.Emote is "cast" or "fishing" or "reel" or "showfish") c.Emote = null; Seen?.Invoke(c.Actor, new { t = "line", id = c.Actor.Id, p = "end", why, rod = line.Rod.Code });
    }
    /// <summary>Puts the rod away. A hooked fish is gone then.</summary>
    public void Stop(Client c)
    {
        if (c.Actor.Line is not { } line) return; if (line.Phase is "bite" or "fight" && !c.Busy) Lose(c, line, "ran"); else End(c, "stop");
    }
}
