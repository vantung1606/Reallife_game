using Realm.Api.Badminton;
using Realm.Api.Common;
using Realm.Api.World;
using Realm.Domain;
using Realm.Domain.Badminton;

namespace Realm.Api.Realtime;

/// <summary>What a player wants at the badminton courts. What: open, join, leave, again, pause, go, invite or hit. N: the court or the stroke. Text: how to play, or whom to invite.</summary>
public sealed record RacketMove(string What, int N = 0, string Text = "", double X = 0, double Z = 0);
/// <summary>Somebody on a court. Who is null for the computer.</summary>
public sealed class Opponent(Guid? who, string name, Actor? actor, Racket? racket) { public Guid? Who { get; } = who; public string Name { get; } = name; public Actor? Actor = actor; public Racket? Racket { get; } = racket; public double Missing; public bool Again; }
/// <summary>One court as it is now. The host plays in the south.</summary>
public sealed class RallyCourt(int id, double x, double z)
{
    public int Id { get; } = id; public double X { get; } = x; public double Z { get; } = z; public readonly Opponent?[] Sides = new Opponent?[2]; public Realm.Domain.Badminton.Match? Match; public int Level = -1, To = 11, Best = 1; public bool Open = true, Recorded, GivenUp, Told; public Guid? PausedBy; public readonly int[] Pauses = [0, 0]; public HashSet<Guid> Invited { get; } = []; public double Waits, OverFor; internal string State = "";
    internal readonly HashSet<Guid> Known = [];
    public bool Playing => Match is { Phase: not Phase.Over };
    public int SideOf(Guid who) => Sides[0]?.Who == who ? 0 : Sides[1]?.Who == who ? 1 : -1;
    /// <summary>Keeps somebody on their own ground. Whoever stands outside it walks there, at most a step at a time. The browser follows the same rule (badminton/session.ts).</summary>
    public (double X, double Z) Hold(int side, double x, double z, double fromX, double fromZ)
    {
        if (Match is not { Phase: not Phase.Over } m) return (x, z); var g = m.Ground(side); double cx = Math.Clamp(x, X + g.X0, X + g.X1), cz = Math.Clamp(z, Z + g.Z0, Z + g.Z1), dx = cx - fromX, dz = cz - fromZ, d = Math.Sqrt(dx * dx + dz * dz); return d <= Stride ? (cx, cz) : (fromX + dx / d * Stride, fromZ + dz / d * Stride);
    }
    public const double Stride = 0.5;
}

/// <summary>The badminton courts of the park as they live: who plays whom, the shuttle, and everybody who watches. Players stay people of the open city and walk as always; only their ground is limited. Runs on the simulation loop.</summary>
public sealed class Rallies(BadmintonService badminton, WorldMap map, ILogger<Rallies> logger)
{
    private const double Sight = 75, Gone = 20, After = 45, Lonely = 300; private static readonly string[] Names = ["Cô Hạnh", "Anh Khải", "Chị Vân", "Bác Lộc", "Bé Na", "Thầy Phúc"], Levels = ["dễ", "vừa", "khó"];
    private readonly RallyCourt[] courts = [.. (map.Park?.Courts ?? []).Select((c, i) => new RallyCourt(i, c.X, c.Z))]; private bool changed; private IReadOnlyCollection<Client> around = [];
    public IReadOnlyList<RallyCourt> Courts => courts;
    /// <summary>The computer's players, who are seen like everybody else.</summary>
    public IEnumerable<Actor> Performers => courts.Where(c => c.Level >= 0).Select(c => c.Sides[0]?.Actor).OfType<Actor>();
    public Task LoadAsync() => badminton.GiveBackAsync();
    private static void Notice(Client c, string text) => c.Send(new { t = "notice", text });
    private RallyCourt? Of(Guid who) => courts.FirstOrDefault(c => c.SideOf(who) >= 0);

    public void Greet(Client c) { foreach (var q in courts) q.Known.Remove(c.CharacterId); c.Send(Overview()); if (Of(c.CharacterId) is not { } court) return; var side = court.SideOf(c.CharacterId); court.Sides[side]!.Actor = c.Actor; court.Sides[side]!.Missing = 0; if (court.Playing) Seat(c, court, side); else c.Send(new { t = "bplay", court = court.Id, side }); }
    private object Overview() => new { t = "bcourts", courts = courts.Select(q => new { q.Id, state = q.Playing ? "play" : q.Match is not null ? "over" : q.Sides.Any(s => s is not null) ? "wait" : "free", names = q.Sides.Select(s => s?.Name), q.Level, q.To, q.Best, q.Open, games = q.Match?.Score.Games, points = q.Match?.Score.Points }) };

    public void Tick(IReadOnlyCollection<Client> clients, double dt, Func<string, string, string[]?, Actor> cast)
    {
        if (courts.Length == 0) return; around = clients;
        foreach (var c in clients) while (c.RacketMoves.TryDequeue(out var m)) if (!c.Gone) Handle(c, m, cast);
        foreach (var q in courts) { Keep(q, dt); if (q.Match is not null) Play(q, dt); var state = $"{q.Playing}{q.Match is null}{q.Sides[0]?.Name}{q.Sides[1]?.Name}{q.Open}{q.Match?.Score.Points[0]}{q.Match?.Score.Points[1]}"; if (state != q.State) { q.State = state; changed = true; } }
        if (changed) { changed = false; var all = Overview(); foreach (var c in clients) c.Send(all); }
    }

    private void Handle(Client c, RacketMove m, Func<string, string, string[]?, Actor> cast)
    {
        var court = Of(c.CharacterId); var side = court?.SideOf(c.CharacterId) ?? -1;
        switch (m.What)
        {
            case "hit": if (court?.Match is { } match && m.N is >= 0 and <= 2) { c.Actor.Yaw = side == 0 ? 0 : Math.PI; match.Swing(side, (Stroke)m.N, m.X, m.Z); } break;
            case "jump": if (side >= 0) court?.Match?.Jump(side); break;
            // How long a stroke is under way, waiting for the next step included: the browser shows the shuttle that much ahead.
            case "ping": if (court is not null) c.Send(new { t = "bping", n = m.N }); break;
            case "open": Open(c, m, cast); break;
            case "join": Join(c, m.N); break;
            case "leave": Leave(c); break;
            case "pause": if (court?.Match is { } p && court.Sides.All(s => s is not null)) { if (court.Pauses[side] >= 3) Notice(c, "Bạn đã dùng hết 3 lần tạm nghỉ."); else if (p.Pause(true)) { court.Pauses[side]++; court.PausedBy = c.CharacterId; Tell(court); } else Notice(c, "Chỉ tạm nghỉ được giữa hai lượt cầu."); } break;
            case "go": if (court?.Match is { Phase: Phase.Paused } w && court.PausedBy == c.CharacterId) { w.Pause(false); court.PausedBy = null; Tell(court); } break;
            case "again": if (court is { Playing: false, Match: not null } && side >= 0 && court.Sides[side] is { } me) { me.Again = true; if (court.Level >= 0 || court.Sides.All(s => s is { Again: true })) Start(court); else { foreach (var o in Players(court)) if (o != c) Notice(o, $"{c.Actor.Name} muốn chơi thêm trận nữa."); Tell(court); } } break;
            case "invite" when court is not null && Guid.TryParse(m.Text, out var who): if (who == c.CharacterId || court.Invited.Count >= 16) return; if (around.FirstOrDefault(o => o.CharacterId == who) is not { } guest) { Notice(c, "Người này không có trong thành phố."); return; } if (guest.Muted.Contains(c.CharacterId) || !court.Invited.Add(who)) return; guest.Send(new { t = "binvite", court = court.Id, from = c.Actor.Name }); Notice(c, $"Đã mời {guest.Actor.Name}."); break;
        }
    }
    private bool Ready(Client c)
    {
        if (map.Park is not { } park || c.Actor.Space != 0 || !park.Holds(c.Actor.X, c.Actor.Z)) { Notice(c, "Hãy tới sân cầu lông trong công viên trước đã."); return false; }
        if (c.Car is not null || c.Bike is not null || c.Pitch is not null || c.Race is not null || c.Cuffed || c.Shift is not null) { Notice(c, "Bạn đang bận việc khác."); return false; } if (Of(c.CharacterId) is not null) { Notice(c, "Bạn đang ở trên sân rồi."); return false; } return true;
    }
    /// <summary>Text: level:points:games:open, where level -1 waits for a person.</summary>
    private void Open(Client c, RacketMove m, Func<string, string, string[]?, Actor> cast)
    {
        var how = m.Text.Split(':').Select(s => int.TryParse(s, out var n) ? n : 99).ToArray(); if (m.N >= courts.Length || how.Length != 4 || how[0] is < -1 or > 2 || how[1] is not (11 or 21) || how[2] is not (1 or 3) || !Ready(c)) return;
        // Any court that is free will do; the one that was asked for comes first.
        var court = courts.Where(q => q.Sides.All(s => s is null)).OrderBy(q => q.Id == m.N ? 0 : 1).FirstOrDefault(); if (court is null) { Notice(c, "Các sân đang có người đánh. Bạn chờ trận xong hoặc vào chơi cùng người đang đợi nhé."); return; }
        WithRacket(c, r => { if (court.Sides.Any(s => s is not null) || !Ready(c)) return; Reset(court); (court.Level, court.To, court.Best, court.Open) = (how[0], how[1], how[2], how[3] != 0); court.Sides[1] = new(c.CharacterId, c.Actor.Name, c.Actor, r); if (how[0] < 0) { c.Send(new { t = "bplay", court = court.Id, side = 1 }); Tell(court); return; }
            var n = Random.Shared.Next(Names.Length); court.Sides[0] = new(null, $"{Names[n]} ({Levels[how[0]]})", cast(Names[n], n % 2 == 0 || n == 2 ? "female" : "male", null), null); Start(court); });
    }
    private void Join(Client c, int n)
    {
        if (n < 0 || n >= courts.Length || !Ready(c)) return; var court = courts[n]; bool Free() => court.Sides[1] is not null && court.Sides[0] is null; if (!Free()) { Notice(c, "Sân này không còn chờ người nữa."); return; } if (!court.Open && !court.Invited.Contains(c.CharacterId)) { Notice(c, "Sân này chỉ dành cho người được mời."); return; }
        WithRacket(c, r => { if (!Free() || !Ready(c)) return; court.Sides[0] = new(c.CharacterId, c.Actor.Name, c.Actor, r); Start(court); });
    }
    private void WithRacket(Client c, Action<Racket> then) => c.Run(logger, async () => { var r = await badminton.RacketAsync(c.CharacterId); return () => { if (c.Gone) return; if (r is null) { Notice(c, "Bạn chưa có vợt. Thuê ở quầy cầu lông, 15 RC cho 30 phút."); c.Send(new { t = "open", panel = "badminton", tab = "gear", pitch = 0 }); return; } then(r); }; });
    private static void Reset(RallyCourt q) { q.Sides[0] = q.Sides[1] = null; q.Match = null; q.Level = -1; q.Recorded = q.GivenUp = false; q.PausedBy = null; q.Pauses[0] = q.Pauses[1] = 0; q.Invited.Clear(); q.Waits = q.OverFor = 0; }
    private IEnumerable<Client> Players(RallyCourt q) => around.Where(c => q.SideOf(c.CharacterId) >= 0);

    private void Start(RallyCourt q)
    {
        Player Of(int side) => new(side, q.Sides[side]!.Who is null ? q.Level : -1) { Power = q.Sides[side]!.Racket?.Power ?? 1, Control = q.Sides[side]!.Racket?.Control ?? 1 }; q.Match = new(Of(0), Of(1), new(q.To, q.Best), Random.Shared); q.Recorded = q.GivenUp = false; q.OverFor = 0; q.PausedBy = null; q.Pauses[0] = q.Pauses[1] = 0; q.Known.Clear(); foreach (var s in q.Sides) s!.Again = false;
        for (var side = 0; side < 2; side++) { var a = q.Sides[side]!.Actor!; var at = q.Match.Stand(side); (a.X, a.Z, a.Yaw, a.Motion) = (q.X + at.X, q.Z + at.Z, side == 0 ? 0 : Math.PI, "idle"); q.Match.Place(side, a.X - q.X, a.Z - q.Z); if (around.FirstOrDefault(c => c.CharacterId == q.Sides[side]!.Who) is { } c) Seat(c, q, side); } Tell(q);
    }
    private static void Seat(Client c, RallyCourt q, int side) { c.Rally = (q, side); c.Activity = null; c.Rise = null; c.Emote = null; c.Inputs.Clear(); c.Send(new { t = "bplay", court = q.Id, side }); c.Send(new { t = "room", x = c.Actor.X, z = c.Actor.Z, yaw = c.Actor.Yaw, room = (object?)null }); }

    /// <summary>Off the court. Whoever leaves in the middle of a match has lost it.</summary>
    public void Leave(Client c)
    {
        if (Of(c.CharacterId) is not { } q) return; var side = q.SideOf(c.CharacterId); if (q.Playing) { q.GivenUp = true; q.Match!.GiveUp(side); Play(q, 0); }
        c.Rally = null; c.Send(new { t = "bplay", court = -1, side = -1 }); q.Sides[side] = null; if (q.Match is null || q.Sides.All(s => s?.Who is null)) { foreach (var o in Players(q)) { o.Rally = null; o.Send(new { t = "bplay", court = -1, side = -1 }); } Close(q); } else { foreach (var o in Players(q)) Notice(o, $"{c.Actor.Name} đã rời sân."); Tell(q); }
    }
    private void Close(RallyCourt q) { Reset(q); q.Known.Clear(); foreach (var c in around) if (Watches(c, q)) c.Send(new { t = "bm", c = q.Id, phase = (string?)null }); }
    private static bool Watches(Client c, RallyCourt q) => c.Actor.Space == 0 && Math.Abs(c.Actor.X - q.X) < Sight && Math.Abs(c.Actor.Z - q.Z) < Sight;

    /// <summary>People who are gone, courts nobody comes to, and the hour of somebody who has paid.</summary>
    private void Keep(RallyCourt q, double dt)
    {
        if (q.Sides.All(s => s is null)) return; for (var side = 0; side < 2; side++) if (q.Sides[side] is { Who: { } who } s) { if (around.FirstOrDefault(c => c.CharacterId == who) is { } here) { s.Missing = 0; s.Actor = here.Actor; if (q.Playing && here.Rally is null) Seat(here, q, side); continue; } if ((s.Missing += dt) < Gone && q.Playing) continue; if (q.Playing) { q.GivenUp = true; q.Match!.GiveUp(side); Play(q, 0); } q.Sides[side] = null; }
        if (q.Sides.All(s => s?.Who is null)) { Close(q); return; }
        if (q.Match is null && (q.Waits += dt) > Lonely) { foreach (var c in Players(q).ToArray()) { Notice(c, "Chưa có ai vào chơi cùng. Bạn thử đấu với máy nhé."); Leave(c); } return; } if (q.Match is { Phase: Phase.Over } && (q.OverFor += dt) > After) foreach (var c in Players(q).ToArray()) Leave(c);
    }

    private void Play(RallyCourt q, double dt)
    {
        var m = q.Match!; if (dt > 0) for (var side = 0; side < 2; side++) if (q.Sides[side] is { Actor: { } a } s && s.Who is not null)
        {
            // In 2D side-view play the lateral X lane gently auto-aligns with the incoming shuttle inside the court, clamped to legal speed & bounds.
            if (m.Phase != Phase.Over)
            {
                var targetX = m.Phase == Phase.Rally && m.Last != side && m.Flight is { } fl ? Math.Clamp(fl.At(m.Flown).X, -Realm.Domain.Badminton.Court.Single, Realm.Domain.Badminton.Court.Single) : m.Phase == Phase.Serve ? m.Stand(side).X : a.X - q.X;
                var curX = a.X - q.X; var dx = targetX - curX; var maxStep = WorldServer.CourtSpeeds[3] * dt;
                if (Math.Abs(dx) > 0.02) a.X = q.X + curX + Math.Clamp(dx, -maxStep, maxStep);
                (a.X, a.Z) = q.Hold(side, a.X, a.Z, a.X, a.Z);
            }
            m.Place(side, a.X - q.X, a.Z - q.Z); m.Players[side].Speed = a.Motion switch { "walk" => 1.5, "jog" => 3.4, "sprint" => WorldServer.TopSpeed, _ => 0 };
        }
        var before = m.Phase; if (dt > 0) m.Step(WorldServer.Step);
        if (q.Level >= 0 && q.Sides[0]?.Actor is { } bot) { var p = m.Players[0]; double x = q.X + p.X, z = q.Z + p.Z, dx = x - bot.X, dz = z - bot.Z; var fast = p.Speed; bot.Yaw = fast > 1.6 && dx * dx + dz * dz > 1e-5 ? Math.Atan2(dx, dz) : 0; (bot.X, bot.Z) = (x, z); bot.Motion = m.Phase == Phase.Over ? m.Score.Winner == 0 ? "celebrate" : "clap" : fast < 0.3 ? "idle" : fast < 2 ? "walk" : "jog"; }
        var told = false; foreach (var e in m.News)
        {
            object message = e.What switch
            {
                "hit" when m.Flight is { } f => new { t = "bh", c = q.Id, p = new[] { R(f.From.X), R(f.From.Y), R(f.From.Z) }, v = new[] { R(f.Speed.X), R(f.Speed.Y), R(f.Speed.Z) }, s = e.Side, k = (int)e.Stroke, back = e.Back, low = e.Low, serve = e.Why == "serve", id = q.Sides[e.Side]?.Actor?.Id ?? 0, pace = Realm.Domain.Badminton.Match.PaceScale },
                "swing" => new { t = "bs", c = q.Id, s = e.Side, k = (int)e.Stroke, id = q.Sides[e.Side]?.Actor?.Id ?? 0 }, _ => new { t = "be", c = q.Id, e = e.What, s = e.Side, why = e.Why }
            }; foreach (var c in around) if (Watches(c, q)) c.Send(message); if (e.What is not ("hit" or "swing")) told = true;
        }
        m.News.Clear(); if (told || before != m.Phase) Tell(q); else foreach (var c in around) if (!Watches(c, q)) q.Known.Remove(c.CharacterId); else if (q.Known.Add(c.CharacterId)) c.Send(View(q)); if (m.Phase == Phase.Over && !q.Recorded) { q.Recorded = true; Record(q); }
    }
    private static double R(double v) => Math.Round(v, 5);
    private static object View(RallyCourt q)
    {
        var m = q.Match; return new { t = "bm", c = q.Id, phase = m is null ? "wait" : m.Phase.ToString().ToLowerInvariant(), names = q.Sides.Select(s => s?.Name), ids = q.Sides.Select(s => s?.Actor?.Id ?? 0), colors = q.Sides.Select(s => s?.Racket?.Color ?? 0xda6b4a), points = m?.Score.Points, games = m?.Score.Games, past = m?.Score.Past, to = q.To, best = q.Best, level = q.Level, server = m?.Score.Server ?? 0, from = m?.Score.From ?? 1, left = Math.Round(m?.Left ?? 0, 1), won = m?.Score.Winner ?? -1, paused = q.PausedBy, longest = m?.Longest ?? 0, again = q.Sides.Select(s => s?.Again ?? false), givenUp = q.GivenUp };
    }
    private void Tell(RallyCourt q) { var view = WorldServer.Pack(View(q)); foreach (var c in around) if (Watches(c, q)) { q.Known.Add(c.CharacterId); c.Send(view); } }
    private void Record(RallyCourt q)
    {
        var m = q.Match!; if (m.Score.Points.Sum() + m.Score.Games.Sum() == 0 || q.Sides[1]?.Who is not { } host) return; var other = q.Sides[0]; foreach (var c in Players(q)) { var won = q.SideOf(c.CharacterId) == m.Score.Winner; Activities.Feel(c, c.Needs.Plus(mood: won ? 14 : 7, hydration: -6, hygiene: -4)); if (c.Health >= Health.Fair) c.Health = Math.Min(100, c.Health + 1); }
        var result = new BadmintonResult(q.Id, host, other?.Who, q.Sides[1]!.Name, other?.Name ?? "Đối thủ", other?.Who is null ? Math.Max(0, q.Level) : null, m, q.GivenUp);
        _ = Task.Run(async () => { try { var xp = await badminton.RecordAsync(result); foreach (var c in around) if (c.CharacterId == host) c.Send(new { t = "bend", xp = xp[0] }); else if (c.CharacterId == other?.Who) c.Send(new { t = "bend", xp = xp[1] }); } catch (Exception e) { logger.LogError(e, "A badminton match could not be written down"); } });
    }
}
