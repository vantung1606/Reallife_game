using Realm.Api.Common;
using Realm.Api.Racing;
using Realm.Domain;
using Realm.Domain.Football;
using Realm.Domain.Racing;

namespace Realm.Api.Realtime;

/// <summary>What a driver sends: the number of the step, wheel, pedals and buttons. Never a place, a speed or a result.</summary>
public sealed record DriveInput(int Seq, RaceInput Input);
/// <summary>What a player wants at Racing World. What: open, join, car, ready, set, invite, out, start, leave or reset.</summary>
public sealed record RaceMove(string What, int A = 0, string Text = "");
public sealed record RaceSeat(Guid Who, Guid User, string Name, Entry Car, bool Ready);

/// <summary>People who are going to race together, and the race itself once it has begun.</summary>
public sealed class RaceRoom(int id, RaceTrack track, Guid host, string mode)
{
    public int Id { get; } = id; /// <summary>Lets somebody in who was not invited.</summary>
    public string Code = ""; public RaceTrack Track = track; public Guid Host = host; public string Mode = mode; public int Laps = track.Laps, Level = 1, Rivals = mode == "race" ? 3 : 0; public bool Open = true, Cup, Starting;
    public Dictionary<Guid, RaceSeat> Seats { get; } = []; public HashSet<Guid> Invited { get; } = []; /// <summary>When somebody was asked last: they may be asked again, but not all the time.</summary>
    public Dictionary<Guid, DateTimeOffset> Asked { get; } = [];
    public Race? Race; public Guid Number; public DateTimeOffset Started; public int Tick; public double OverFor, Lonely; public bool Recorded; public Entry[] Looks = [];
    /// <summary>Only for those who watch from the terraces.</summary>
    public bool Show; internal HashSet<Guid> Known { get; } = [];
    public bool Playing => Race is { Phase: not RacePhase.Over };
}

/// <summary>Racing World as it lives: rooms, races, drivers and everybody who watches. Runs on the simulation loop; only database work happens elsewhere.</summary>
public sealed class Races(RacingService racing, IConfiguration settings, ILogger<Races> logger)
{
    public const int Space = -40; /// <summary>What the computer's drivers come with, from the easiest level to the hardest.</summary>
    private static readonly string[][] Rivals = [["kite", "bubble", "bao68"], ["bao68", "kite", "dune"], ["vela", "saobang", "dune"], ["apex0", "gt9", "saobang"]];
    private const int MostRooms = 16, InputsAhead = 6; private const double After = 30, Alone = 60, Sight = 150;
    private static readonly string[] Modes = ["race", "drift", "time", "free"];
    private readonly Dictionary<int, RaceRoom> rooms = []; private readonly RoomCodes codes = new(); private int numbers, shows; private double frames, idle; private bool changed; private IReadOnlyCollection<Client> around = []; private Func<string, string, string[]?, Actor>? cast;
    /// <summary>Tests drive one lap only.</summary>
    private readonly bool brief = settings.GetValue("Realm:ShortRaces", false);
    public IReadOnlyCollection<RaceRoom> Rooms => rooms.Values;
    /// <summary>1 on dry asphalt; rain takes some of the grip.</summary>
    public double Wet { get; set; } = 1;
    private static void Notice(Client c, string text) => c.Send(new { t = "notice", text });
    private RaceRoom? RoomOf(Guid who) => rooms.Values.FirstOrDefault(r => r.Seats.ContainsKey(who));

    // ---- The ground ---------------------------------------------------------------------------------------------------

    /// <summary>The action key at the counters and on the terraces. False when nothing of Racing World is near.</summary>
    public bool Use(Client c)
    {
        var a = c.Actor; if (a.Space != 0 || !RacingGround.Holds(a.X, a.Z)) return false; if (RacingGround.StationAt(a.X, a.Z) is { } s) { c.Send(new { t = "open", panel = "racing", tab = s.Action }); return true; }
        if (c.Rise is not null || RacingGround.Seats.Where(q => Math.Abs(q.FromX - a.X) < 1.6 && Math.Abs(q.FromZ - a.Z) < 1.1).MinBy(q => Math.Abs(q.FromX - a.X)) is not { } seat) return false; if (around.Any(o => o != c && o.Actor.Space == 0 && Math.Abs(o.Actor.X - seat.X) < 0.3 && Math.Abs(o.Actor.Z - seat.Z) < 0.3)) { Notice(c, "Chỗ này có người ngồi rồi."); return true; }
        (a.X, a.Z, a.Yaw) = (seat.X, seat.Z, seat.Yaw); c.Rise = (seat.FromX, seat.FromZ); c.Emote = "sit"; c.Inputs.Clear(); c.Send(new { t = "seat", x = seat.X, z = seat.Z, yaw = seat.Yaw, rise = new[] { seat.FromX, seat.FromZ } }); return true;
    }
    /// <summary>Somebody has come into the city: which rooms there are, and back into the race that lost them.</summary>
    public void Greet(Client c)
    {
        foreach (var r in rooms.Values) r.Known.Remove(c.CharacterId); c.Send(Overview()); if (RoomOf(c.CharacterId) is not { } room) return; c.Send(View(room)); if (room.Race?.Cars.FirstOrDefault(q => q.Owner == c.CharacterId && !q.Out) is { } mine && room.Playing) Sit(c, room, mine);
    }
    public void Tick(IReadOnlyCollection<Client> clients, double dt, Func<string, string, string[]?, Actor> actors)
    {
        around = clients; cast = actors; foreach (var c in clients) { if (c.Gone) continue; while (c.RaceMoves.TryDequeue(out var m)) Handle(c, m); }
        frames += dt; var tell = frames >= 0.095; if (tell) frames = 0; Shows(dt); foreach (var r in rooms.Values.ToArray()) { Keep(r, dt); if (r.Race is not null) Play(r, dt, tell); }
        if (changed) { changed = false; var all = Overview(); foreach (var c in clients) c.Send(all); }
    }
    private object Overview() => new { t = "races", rooms = rooms.Values.Where(r => !r.Show).Select(r => new { r.Id, track = r.Track.Code, r.Mode, host = r.Seats.GetValueOrDefault(r.Host)?.Name, code = r.Open ? r.Code : null, r.Open, r.Playing, players = r.Seats.Count, most = r.Track.Most, r.Cup }) };
    private static object View(RaceRoom r) => new { t = "rroom", room = new { r.Id, r.Code, track = r.Track.Code, r.Mode, host = r.Host, r.Laps, r.Level, r.Rivals, r.Open, r.Cup, r.Playing, seats = r.Seats.Values.Select(s => new { s.Who, s.Name, car = s.Car.Car.Code, s.Car.Color, s.Ready }) } };
    private void Tell(RaceRoom r) { changed = true; var view = View(r); foreach (var c in around) if (r.Seats.ContainsKey(c.CharacterId)) c.Send(view); }
    private Client? Find(Guid who) => around.FirstOrDefault(o => o.CharacterId == who && !o.Gone);

    // ---- Rooms --------------------------------------------------------------------------------------------------------

    private void Handle(Client c, RaceMove m)
    {
        if (m.What == "reset") { if (c.Race is { } at && at.Room.Race is { } race && at.Racer.Finished is null) race.Back(at.Racer); return; }
        var room = RoomOf(c.CharacterId); switch (m.What) { case "open": Open(c, m.Text); return; case "join": Join(c, m.A, m.Text); return; case "code": if (m.Text.Split(':') is not [var asked, var with]) return; if (codes.Find(c.CharacterId, asked, rooms.Values.Where(q => !q.Show), q => q.Code, out var none) is { } found) { found.Invited.Add(c.CharacterId); Join(c, found.Id, with); } else Notice(c, none); return; case "leave": Leave(c); return; }
        if (room is null) return; var seat = room.Seats[c.CharacterId]; var host = room.Host == c.CharacterId; switch (m.What)
        {
            case "car" when !room.Playing && !room.Starting: var code = m.Text; c.Run(logger, async () => { var car = await racing.EntryAsync(c.CharacterId, code); return () => { if (room.Seats.TryGetValue(c.CharacterId, out var s) && !room.Playing) { room.Seats[c.CharacterId] = s with { Car = car }; Tell(room); } }; }); return;
            case "ready": room.Seats[c.CharacterId] = seat with { Ready = m.A == 1 }; break;
            case "set" when host && !room.Playing && !room.Starting: Set(c, room, m); return;
            case "out" when host && !room.Playing && Guid.TryParse(m.Text, out var other) && other != room.Host && room.Seats.ContainsKey(other): if (Find(other) is { } gone) { Notice(gone, "Chủ phòng đã mời bạn rời phòng."); Leave(gone); } else room.Seats.Remove(other); break;
            case "invite" when Guid.TryParse(m.Text, out var who): if (Find(who) is not { } guest) { Notice(c, "Người này không có trong thành phố."); return; } if (guest.Muted.Contains(c.CharacterId)) return; var time = DateTimeOffset.UtcNow; if (room.Asked.TryGetValue(who, out var last) && time - last < TimeSpan.FromSeconds(5)) return; room.Asked[who] = time; room.Invited.Add(who); guest.Send(new { t = "rinvite", room = room.Id, from = c.Actor.Name, track = room.Track.Code }); Notice(c, $"Đã mời {guest.Actor.Name}."); return;
            case "start" when host: Start(c, room); return;
            default: return;
        }
        Tell(room);
    }
    private static bool Here(Client c) { if (c.Race is not null || c.Car is null && c.Bike is null && c.Pitch is null && c.Actor.Space == 0 && RacingGround.Holds(c.Actor.X, c.Actor.Z, 4)) return true; Notice(c, "Hãy đi bộ tới Racing World ở phía tây thành phố trước đã."); return false; }
    /// <summary>text: track, mode and car, with colons between them.</summary>
    private void Open(Client c, string text)
    {
        if (text.Split(':') is not [var code, var mode, var model] || RaceTrack.Of(code) is not { } track || !Modes.Contains(mode) || (mode == "drift") != (code == "arena") && mode is "drift" or "race" && code == "arena" || !Here(c)) return; if (RoomOf(c.CharacterId) is not null) { Notice(c, "Bạn đang ở trong một phòng đua rồi."); return; } if (rooms.Values.Count(r => !r.Show) >= MostRooms) { Notice(c, "Các đường đua đang kín, hãy thử lại sau ít phút."); return; }
        c.Run(logger, async () => { var car = await racing.EntryAsync(c.CharacterId, model); return () => { if (c.Gone || RoomOf(c.CharacterId) is not null) return; var r = rooms[++numbers] = new(numbers, track, c.CharacterId, mode) { Code = RoomCodes.New(rooms.Values.Select(q => q.Code)) }; if (mode == "drift") r.Rivals = 3; if (mode is "time" or "free") r.Open = mode == "free"; r.Seats[c.CharacterId] = new(c.CharacterId, c.UserId, c.Actor.Name, car, true); Tell(r); }; });
    }
    private void Join(Client c, int number, string model)
    {
        if (!Here(c)) return; if (RoomOf(c.CharacterId) is not null) { Notice(c, "Bạn đang ở trong một phòng đua rồi."); return; } if (!rooms.TryGetValue(number, out var room) || room.Show) { Notice(c, "Phòng này không còn nữa."); return; } if (!room.Open && !room.Invited.Contains(c.CharacterId)) { Notice(c, "Phòng này đang khóa. Nhập mã phòng để vào."); return; }
        c.Run(logger, async () => { var car = await racing.EntryAsync(c.CharacterId, model.Length > 0 ? model : RaceCar.Loan); return () => { if (c.Gone || rooms.GetValueOrDefault(number) != room || RoomOf(c.CharacterId) is not null) return; if (room.Playing || room.Starting) { Notice(c, "Cuộc đua đã bắt đầu, hãy chờ lượt sau."); return; } if (room.Seats.Count >= room.Track.Most) { Notice(c, "Phòng đã đủ người."); return; } room.Seats[c.CharacterId] = new(c.CharacterId, c.UserId, c.Actor.Name, car, true); /* whoever comes in wants to race; they can still say that they need a moment */ foreach (var o in around) if (o != c && room.Seats.ContainsKey(o.CharacterId)) Notice(o, $"{c.Actor.Name} đã vào phòng đua."); Tell(room); }; });
    }
    private void Set(Client c, RaceRoom r, RaceMove m)
    {
        switch (m.Text)
        {
            case "laps" when m.A is >= 1 and <= 10: r.Laps = m.A; break; case "level" when m.A is >= 0 and <= 3: r.Level = m.A; break; case "rivals" when m.A is >= 0 and < 8 && r.Mode is "race" or "drift": r.Rivals = m.A; break; case "open": r.Open = m.A == 1; break; case "cup" when r.Mode is "race" or "drift": r.Cup = m.A == 1; break;
            default: if (!m.Text.StartsWith("track:") || RaceTrack.Of(m.Text[6..]) is not { } t || t.Code == "arena" && r.Mode == "race" || t.Code != "arena" && r.Mode == "drift" || r.Seats.Count > t.Most) return; r.Track = t; r.Laps = t.Laps; break;
        }
        Tell(r);
    }
    /// <summary>Out of the car and out of the room.</summary>
    public void Leave(Client c)
    {
        var room = RoomOf(c.CharacterId); if (c.Race is { } at) { at.Racer.Out = true; StepOut(c); } if (room is null) return; if (room.Race?.Cars.FirstOrDefault(q => q.Owner == c.CharacterId) is { } mine) mine.Out = mine.Finished is null; room.Seats.Remove(c.CharacterId); c.Send(new { t = "rroom", room = (object?)null }); if (room.Seats.Count == 0) { Close(room); return; } if (room.Host == c.CharacterId) room.Host = room.Seats.Keys.OrderBy(k => Find(k) is null).First(); Tell(room);
    }
    private void Close(RaceRoom r) { foreach (var c in around) if (r.Known.Contains(c.CharacterId)) c.Send(new { t = "rl", id = r.Id, cars = (object?)null }); rooms.Remove(r.Id); changed = true; }

    // ---- The race -----------------------------------------------------------------------------------------------------

    private void Start(Client c, RaceRoom room)
    {
        if (room.Playing || room.Starting) return; if (room.Seats.Values.FirstOrDefault(s => !s.Ready && s.Who != room.Host) is { } waits) { Notice(c, $"{waits.Name} chưa sẵn sàng."); return; } foreach (var s in room.Seats.Values.ToArray()) if (Find(s.Who) is not { } o) room.Seats.Remove(s.Who); else if (!(o.Race is not null || o.Actor.Space == 0 && o.Car is null && o.Bike is null && RacingGround.Holds(o.Actor.X, o.Actor.Z, 4))) { Notice(c, $"{s.Name} chưa có mặt ở Racing World."); return; }
        if (room.Cup && room.Seats.Count + room.Rivals < 4) { Notice(c, "Giải đua cần ít nhất 4 xe. Hãy mời thêm người hoặc thêm máy."); return; } var number = Guid.NewGuid(); room.Starting = true; var seats = room.Seats.Values.ToArray(); var cup = room.Cup;
        c.Run(logger, async () =>
        {
            // The cars are read again: somebody may have repaired or tuned them since. Who cannot pay stays out.
            var ready = new Dictionary<Guid, Entry>(); var failed = new List<(Guid Who, string Why)>(); foreach (var s in seats) try { var car = await racing.EntryAsync(s.Who, s.Car.Car.Code); if (cup) await racing.FeeAsync(s.User, s.Who, number); ready[s.Who] = car; } catch (AppException e) { failed.Add((s.Who, e.Message)); } catch (Exception e) { logger.LogError(e, "A driver could not be let in"); failed.Add((s.Who, "Có lỗi, hãy thử lại.")); }
            return () => { room.Starting = false; foreach (var (who, why) in failed) if (Find(who) is { } o) Notice(o, why); if (ready.Count > 0 && rooms.ContainsKey(room.Id)) Line(room, number, ready); };
        });
    }
    private static readonly string[] Names = ["Lan Anh", "Hoàng", "Minh Tú", "Bảo", "Khánh", "Vân", "Trung", "Yến", "Phúc", "Diệp", "Nam", "Thư", "Quang", "Hạnh", "Tâm", "Việt"];
    private static int RivalTier(string code) => code switch { "bubble" or "kite" => 0, "bao68" or "dune" => 1, "vela" or "saobang" => 2, "gt9" or "apex0" => 3, _ => 1 };
    private void Line(RaceRoom room, Guid number, IReadOnlyDictionary<Guid, Entry> cars)
    {
        var race = new Race(room.Track, brief ? 1 : room.Laps, room.Mode, room.Track.Kind == "earth" ? 1 - (1 - Wet) * 0.4 : Wet); var looks = new List<Entry>(); var rivals = room.Mode is "race" or "drift" ? Math.Min(room.Rivals, room.Track.Most - cars.Count) : 0;
        // The computer's drivers take cars matching the tier of the players' cars (clamped to Rivals.Length).
        var level = cars.Count > 0 ? Math.Clamp((int)Math.Round(cars.Values.Average(e => RivalTier(e.Car.Code))), 0, Rivals.Length - 1) : 1 + shows % Rivals.Length; for (var k = 0; k < rivals; k++)
        {
            var model = RaceCar.Of(Rivals[level][(k + number.GetHashCode() & 0xff) % Rivals[level].Length])!; if (room.Track.Kind == "earth" && k % 2 == 0) model = RaceCar.Of("dune")!; var look = new Entry(model.With(new(Wing: k % 3)), Math.Abs(number.GetHashCode() / 7 + k * 5) % RaceCar.Colors, k % RaceCar.Rims, k % 3, [0, 0, 0, 0], false, (k * 2 + number.GetHashCode() & 0xff) % RaceCar.Decals, (k + 1) % 3 == 0 ? k % RaceCar.Charms : 0); looks.Add(look); var r = race.Add(Names[Math.Abs(number.GetHashCode() + k * 3) % Names.Length], look.Car, null, Math.Clamp(room.Level + (k % 3 == 2 ? -1 : 0), 0, 3), number.GetHashCode() / 3 + k * 11 & 0xffff); r.Color = look.Color;
        }
        foreach (var (who, car) in cars) { looks.Add(car); var r = race.Add(room.Seats.GetValueOrDefault(who)?.Name ?? "?", car.Car, who); car.Damage.CopyTo(r.Body.Damage, 0); if (room.Seats.TryGetValue(who, out var s)) room.Seats[who] = s with { Car = car }; }
        room.Race = race; room.Number = number; room.Looks = [.. looks]; room.Started = DateTimeOffset.UtcNow; room.Recorded = room.Show; room.OverFor = room.Lonely = 0; room.Known.Clear(); race.Begin(); foreach (var r in race.Cars) if (r.Owner is { } who && Find(who) is { } o) Sit(o, room, r); if (!room.Show) Tell(room);
    }
    private static void Sit(Client c, RaceRoom room, Racer r)
    {
        if (c.Race is null) { var at = RacingGround.Exit(r.Index); (c.DoorX, c.DoorZ) = (at.X, at.Z); } c.Race = (room, r); c.Activity = null; c.Rise = null; c.Emote = null; c.Inputs.Clear(); c.Drives.Clear(); c.Budget = 2; c.LastSeq = 0; c.Actor.Space = Space; c.Actor.Motion = "drive"; c.Send(new { t = "rin", id = room.Id, i = r.Index, spec = r.Body.Car.View() });
    }
    /// <summary>Back on foot beside the counters.</summary>
    public static void StepOut(Client c)
    {
        if (c.Race is not { } at) return; c.Race = null; c.Drives.Clear(); c.Inputs.Clear(); var (x, z, yaw) = RacingGround.Exit(at.Racer.Index); (c.Actor.X, c.Actor.Z, c.Actor.Yaw, c.Actor.Space, c.Actor.Motion) = (x, z, yaw, 0, "idle"); c.LastSeq = 0; c.Send(new { t = "rin", id = 0, i = -1, spec = (object?)null }); c.Send(new { t = "room", x, z, yaw, room = (object?)null });
    }
    /// <summary>The steps a driver has sent, paid for with real time: whoever sends more of them does not get further.</summary>
    public static void Drive(Client c, double elapsed)
    {
        if (c.Race is not { } at || at.Room.Race is not { } race) return; var b = at.Racer.Body; while (c.Drives.Count > InputsAhead * 2) c.Drives.TryDequeue(out _);
        if (c.Drives.IsEmpty) { if ((c.Quiet += elapsed) > 0.35) race.Drive(at.Racer, new(0, 0, 0.3, 0)); } else { c.Quiet = 0; for (var k = 0; k < 3 && c.Budget >= 1 && c.Drives.TryDequeue(out var i); k++) { c.Budget--; if (i.Seq <= c.LastSeq) continue; c.LastSeq = i.Seq; race.Drive(at.Racer, i.Input); } }
        (c.Actor.X, c.Actor.Z, c.Actor.Yaw) = (b.X, b.Z, b.Yaw);
    }
    private void Keep(RaceRoom r, double dt)
    {
        if (r.Show) return; if (!r.Playing && !r.Starting) foreach (var s in r.Seats.Keys.ToArray()) if (Find(s) is null) { r.Seats.Remove(s); changed = true; } if (r.Seats.Count == 0) { Close(r); return; } if (!r.Seats.ContainsKey(r.Host)) { r.Host = r.Seats.Keys.First(); Tell(r); } if (r.Race is not { } race || race.Phase == RacePhase.Over) return;
        r.Lonely = around.Any(c => c.Race?.Room == r) ? 0 : r.Lonely + dt; if (r.Lonely > Alone) Close(r); foreach (var q in race.Cars) if (q.Owner is { } who && !q.Out && Find(who) is null && r.Lonely > Alone / 2) q.Out = true;
    }
    /// <summary>When nobody races, a few of the neighbours drive for those who watch.</summary>
    private void Shows(double dt)
    {
        var watched = around.Any(c => c.Actor.Space == 0 && RacingGround.Holds(c.Actor.X, c.Actor.Z)); var show = rooms.Values.FirstOrDefault(r => r.Show); if (!watched) { if (show is not null && (idle += dt) > 15) Close(show); return; } idle = 0; if (show is not null) { if (rooms.Values.Any(r => r != show && r.Playing && r.Track == show.Track) || show.Race is { Phase: RacePhase.Over } && show.OverFor > 12) Close(show); return; }
        var free = RaceTrack.All.Where(t => t.Kind is "asphalt" or "arena" && rooms.Values.All(r => r.Track != t || !r.Playing)).ToArray(); if (free.Length == 0) return; var track = free[shows % free.Length]; var room = rooms[++numbers] = new(numbers, track, Guid.Empty, track.Code == "arena" ? "drift" : "race") { Show = true, Rivals = 5, Level = 2, Laps = 3 }; shows++; Line(room, Guid.NewGuid(), new Dictionary<Guid, Entry>());
    }
    private bool Watches(Client c, RaceRoom r)
    {
        if (c.Race is { } at) return at.Room == r; if (c.Actor.Space != 0 || !RacingGround.Holds(c.Actor.X, c.Actor.Z, 40)) return false; var area = RacingGround.Tracks[r.Track.Code switch { "arena" => 1, "street" => 2, "dune" => 3, _ => 0 }]; double x = Math.Max(Math.Max(area.X0 - c.Actor.X, 0), c.Actor.X - area.X1), z = Math.Max(Math.Max(area.Z0 - c.Actor.Z, 0), c.Actor.Z - area.Z1); return x * x + z * z < Sight * Sight && rooms.Values.First(q => q.Track == r.Track && q.Race is not null) == r;
    }

    private void Play(RaceRoom r, double dt, bool tell)
    {
        var race = r.Race!; if (r.Show && !around.Any(c => Watches(c, r)))
        {
            // Nobody looks any more: the race stands still, and its cars must not stay behind on the last screens.
            if (r.Known.Count > 0) { foreach (var c in around) if (r.Known.Contains(c.CharacterId)) c.Send(new { t = "rl", id = r.Id, cars = (object?)null }); r.Known.Clear(); } return;
        }
        race.Step(WorldServer.Step); r.Tick++; var events = race.News.Count > 0 ? WorldServer.Pack(new { t = "re", id = r.Id, i = r.Tick, e = race.News.Select(n => new object[] { n.What, n.Who, Math.Round(n.Value, 2) }) }) : null; race.News.Clear(); byte[]? line = null, frame = null;
        foreach (var c in around)
        {
            if (!Watches(c, r)) { if (r.Known.Remove(c.CharacterId)) c.Send(new { t = "rl", id = r.Id, cars = (object?)null }); continue; } if (r.Known.Add(c.CharacterId)) c.Send(line ??= WorldServer.Pack(Lineup(r))); if (events is not null) c.Send(events); var drives = c.Race is not null; if (!drives && !tell) continue; c.Send(frame ??= WorldServer.Pack(Frame(r))); if (!drives) continue;
            var q = c.Race!.Value.Racer; var b = q.Body; c.Send(new { t = "rm", q = c.LastSeq, s = new[] { b.X, b.Z, b.Yaw, b.Vx, b.Vz, b.Spin, b.Steer, b.Y, b.Vy, b.Ax, b.Ay, b.Rpm, b.Shift, b.Boost, b.Gear }.Select(v => Math.Round(v, 5)), d = b.Damage.Select(v => Math.Round(v, 2)), rest = Math.Round(Math.Max(0, q.Rest), 2), lap = q.Lap, at = Math.Round(q.LapStart, 2), best = q.BestLap is { } l ? Math.Round(l, 2) : (double?)null, score = (int)q.Score, chain = (int)q.Chain, wrong = q.Wrong, done = q.Finished is not null });
        }
        if (race.Phase != RacePhase.Over) return; if (!r.Recorded) { r.Recorded = true; Record(r); } if ((r.OverFor += dt) < After || r.Show) return; foreach (var c in around.Where(c => c.Race?.Room == r).ToArray()) StepOut(c); Finish(r);
    }
    private void Finish(RaceRoom r) { foreach (var c in around) if (r.Known.Contains(c.CharacterId)) c.Send(new { t = "rl", id = r.Id, cars = (object?)null }); r.Race = null; r.Known.Clear(); foreach (var s in r.Seats.Values.ToArray()) r.Seats[s.Who] = s with { Ready = s.Who == r.Host }; Tell(r); }
    private object Lineup(RaceRoom r) => new { t = "rl", id = r.Id, track = r.Track.Code, r.Mode, laps = r.Race!.Laps, r.Show, r.Race.Wet, cars = r.Race.Cars.Select((c, i) => new { c.Name, key = c.Owner, model = RaceCar.IndexOf(c.Body.Car.Code), r.Looks[i].Color, r.Looks[i].Rim, r.Looks[i].Wing, r.Looks[i].Decal, r.Looks[i].Charm }) };
    /// <summary>One moment for everybody: twelve whole numbers for each car.</summary>
    private static object Frame(RaceRoom r) => new
    {
        t = "rf", id = r.Id, i = r.Tick, c = Math.Round(r.Race!.Clock, 2), p = (int)r.Race.Phase, n = r.Race.Cars.Select(q => q.Steps), k = r.Race.Cars.SelectMany(q =>
        {
            var b = q.Body; var f = b.Forward; var slip = (int)(Math.Min(1, Math.Max(b.Slip[2], b.Slip[3])) * 9); var flags = (b.Ax < -2.5 && f > 1 ? 1 : 0) + (b.Boosts ? 2 : 0) + (b.Flies ? 4 : 0) + (b.Gear < 0 ? 8 : 0) + (q.Out ? 16 : 0) + (q.Finished is not null ? 32 : 0);
            return new[] { (int)Math.Round(b.X * 100), (int)Math.Round(b.Z * 100), (int)Math.Round(b.Yaw * 1000), (int)Math.Round(b.Y * 100), (int)Math.Round(b.Vx * 20), (int)Math.Round(b.Vz * 20), (int)Math.Round(b.Steer * 100) + 100 + slip * 1000, (int)(b.Rpm / 20), flags, (int)(q.Way * 10), q.Place * 100 + Math.Min(99, q.Lap), (int)b.Damage.Select((d, n) => Math.Min(9, Math.Round(d * 9)) * Math.Pow(10, n)).Sum() };
        })
    };
    private void Record(RaceRoom r)
    {
        if (r.Race is not { Mode: not "free" } race) return; var result = new RaceResult(r.Number, race, r.Cup, r.Level, r.Started); var paper = race.Cars.OrderBy(c => c.Place).Select(c => new { c.Index, c.Name, me = c.Owner, model = c.Body.Car.Code, c.Place, time = c.Finished, best = c.BestLap, score = (int)c.Score, top = (int)(c.Fastest * 3.6), c.Out }).ToArray(); var drivers = around.Where(c => c.Race?.Room == r).Select(c => (c, c.Race!.Value.Racer.Index)).ToArray();
        _ = Task.Run(async () =>
        {
            IReadOnlyDictionary<int, Earned>? earned = null; try { earned = await racing.RecordAsync(result); } catch (Exception e) { logger.LogError(e, "Race {Id} could not be written down", result.Id); }
            foreach (var (c, index) in drivers) { var mine = earned?.GetValueOrDefault(index); c.Send(new { t = "rend", track = race.Track.Code, mode = race.Mode, cup = result.Cup, saved = earned is not null, reward = mine?.Reward ?? 0, xp = mine?.Xp ?? 0, record = mine?.Record ?? false, rows = paper }); if (mine is { Reward: > 0 }) c.Send(new { t = "money" }); }
        });
    }
}
