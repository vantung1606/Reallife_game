using System.Numerics;
using System.Text.Json;
using Realm.Api.Common;
using Realm.Api.Football;
using Realm.Domain;
using Realm.Domain.Football;

namespace Realm.Api.Realtime;

/// <summary>What a player wants at the football ground. What: open, join, place, set, ready, start, leave, invite, out, again, switch, auto or a kick (pass, long, shoot, skill).</summary>
public sealed record PitchMove(string What, int A = 0, string Text = "", double Power = 0, double X = 0, double Z = 0, double Curl = 0, int Seq = 0);
/// <summary>Somebody in a room. Place: 0 to 9, five for each team, the keeper first.</summary>
public sealed record Seat(Guid Who, string Name, int Place, bool Ready, Kit Kit);

/// <summary>People who are going to play together, and how.</summary>
public sealed class Room(int pitch, Guid host, string mode, Booking? booking)
{
    public int Pitch { get; } = pitch; public Guid Host = host; public string Mode = mode; public Booking? Booking { get; } = booking; public int Minutes = 3, Level = 1; public string Ball = FootballService.PitchBall; public bool Open = true; public int[] Hues = [0, 1];
    public Dictionary<Guid, Seat> Seats { get; } = []; public HashSet<Guid> Invited { get; } = [];
    /// <summary>Whether goals decide something; otherwise people only kick about.</summary>
    public bool Counts => Mode is "friendly" or "ai" or "pvp";
}
/// <summary>One pitch as it is now.</summary>
public sealed class Court(int id)
{
    public int Id { get; } = id; public Room? Room; public Match? Match; public Kit[] Kits = []; public Look[] Looks = []; public DateTimeOffset Started; public double OverFor, Lonely, Told; public int Tick; public bool Recorded, Show;
    /// <summary>Whether people of a room play; neighbours who kick about for themselves make way at once.</summary>
    public bool Playing => !Show && Match is { Phase: not Phase.Over };
    /// <summary>Who has been told who plays.</summary>
    internal HashSet<Guid> Known { get; } = []; internal string? State;
}

/// <summary>The football ground as it lives: rooms, matches and everybody who watches. Runs on the simulation loop; only database work happens elsewhere.</summary>
public sealed class Matches(FootballService football, IConfiguration settings, ILogger<Matches> logger)
{
    private const double Sight = 78, After = 40, Alone = 60; private const int QuickMinutes = 3, SpaceOf = -10;
    private static readonly int[] Lengths = [3, 5, 8, 10, 15];
    private readonly Court[] courts = [.. SportsGround.Pitches.Select((_, i) => new Court(i))]; private double refresh, frames; private int show; private bool changed;
    /// <summary>Tests do not want to wait: matches of a room last this share of their time.</summary>
    private readonly double pace = settings.GetValue("Realm:MatchPace", 1.0);
    public IReadOnlyList<Court> Courts => courts;
    internal static bool OnPitch(int space) => space <= SpaceOf && space > SpaceOf - SportsGround.Pitches.Count;

    public async Task LoadAsync() { await football.GoodsAsync(); await football.RefreshAsync(); }
    private static Vector2 Middle(int pitch) => SportsGround.Pitches[pitch];
    private static bool Watches(Client c, int pitch) => c.Pitch?.Court.Id == pitch || c.Actor.Space == 0 && Math.Abs(c.Actor.X - Middle(pitch).X) < Sight && Math.Abs(c.Actor.Z - Middle(pitch).Y) < Sight;
    private static void Notice(Client c, string text) => c.Send(new { t = "notice", text });
    private Court? RoomOf(Guid who) => courts.FirstOrDefault(q => q.Room?.Seats.ContainsKey(who) == true);

    // ---- The ground itself --------------------------------------------------------------------------------------------

    /// <summary>The action key at the counters, the gates and the seats. False when nothing of the ground is near.</summary>
    public bool Use(Client c, Action<GroundStation, double, string, Action> begin)
    {
        var a = c.Actor; if (!SportsGround.Holds(a.X, a.Z)) return false;
        if (SportsGround.StationAt(a.X, a.Z) is { } s)
        {
            switch (s.Action)
            {
                case "wash": begin(s, 6, "idle", () => Activities.Feel(c, c.Needs.Plus(hygiene: 60, mood: 3))); break;
                case "drink": begin(s, 2, "eat", () => c.Run(logger, async () => { await football.DrinkAsync(c.UserId, c.CharacterId, Guid.NewGuid()); return () => { Activities.Feel(c, c.Needs.Plus(hydration: 40, mood: 2)); c.Send(new { t = "money" }); }; })); break;
                default: c.Send(new { t = "open", panel = "football", tab = s.Action, pitch = s.Pitch }); break;
            }
            return true;
        }
        if (SportsGround.Seats.Where(q => Math.Abs(q.FromX - a.X) < 0.9 && Math.Abs(q.FromZ - a.Z) < 0.9).OrderBy(q => Math.Pow(q.FromX - a.X, 2) + Math.Pow(q.FromZ - a.Z, 2) - q.Y * 0.2).ToArray() is not { Length: > 0 } seats || c.Rise is not null) return false;
        if (seats.FirstOrDefault(q => !Taken(q)) is not { } seat) { Notice(c, "Chỗ này có người ngồi rồi."); return true; }
        (a.X, a.Z, a.Yaw) = (seat.X, seat.Z, seat.Yaw); c.Rise = (seat.FromX, seat.FromZ); c.Emote = "sit"; c.Inputs.Clear(); c.Send(new { t = "seat", x = seat.X, z = seat.Z, yaw = seat.Yaw, rise = new[] { seat.FromX, seat.FromZ } }); return true;
        bool Taken(GroundSeat q) => around.Any(o => o != c && o.Actor.Space == 0 && Math.Abs(o.Actor.X - q.X) < 0.3 && Math.Abs(o.Actor.Z - q.Z) < 0.3);
    }
    private IReadOnlyCollection<Client> around = [];

    /// <summary>Somebody has come into the city: how the pitches are, and back into the match that lost them.</summary>
    public void Greet(Client c)
    {
        // A new page knows nothing of what the old one was told.
        foreach (var court in courts) court.Known.Remove(c.CharacterId); c.Send(Overview()); foreach (var court in courts) if (court.Match is { } m && m.Phase != Phase.Over && !court.Show && m.Kickers.FirstOrDefault(k => k.Owner == c.CharacterId) is { } mine) { Seat(c, court, mine.Index); break; }
        if (RoomOf(c.CharacterId) is { Room: { } room }) c.Send(View(room));
    }

    public void Tick(IReadOnlyCollection<Client> clients, double dt, Func<string, string, string[]?, Actor> cast)
    {
        around = clients; if ((refresh -= dt) <= 0) { refresh = 20; _ = Task.Run(async () => { try { await football.RefreshAsync(); } catch (Exception e) { logger.LogError(e, "Bookings could not be read"); } }); }
        foreach (var c in clients) { if (c.Gone) continue; 
            // A kick belongs to one step of running and waits for it, so that both sides see the foot at the ball in the same step.
            while (c.Moves.TryPeek(out var move)) { if (c.Pitch is not null && move.Seq > c.LastSeq && move.Seq <= c.LastSeq + 6 && c.Waits++ < 5) break; c.Waits = 0; if (c.Moves.TryDequeue(out move)) Handle(c, move, cast); }
        }
        frames += dt; var tell = frames >= 0.095; if (tell) frames = 0;
        foreach (var court in courts) { Keep(court, clients, dt, cast); if (court.Match is not null) Play(court, clients, dt, tell); if ($"{State(court)}{football.Now(court.Id, DateTimeOffset.UtcNow)?.Id}" is var state && state != court.State) { court.State = state; changed = true; } }
        if (changed) { changed = false; var all = Overview(); foreach (var c in clients) c.Send(all); }
    }
    private static string State(Court q) => $"{q.Room?.Mode}{q.Room?.Host}{q.Room?.Open}{q.Room?.Seats.Count}{q.Show}{q.Match is null}{q.Match?.Phase == Phase.Over}{q.Match?.Score[0]}{q.Match?.Score[1]}";
    private object Overview() => new { t = "courts", courts = courts.Select(q => new { q.Id, state = q.Match is null ? q.Room is null ? "free" : "room" : q.Show ? "show" : q.Match.Phase == Phase.Over ? "over" : "play", mode = q.Room?.Mode, host = q.Room?.Seats.GetValueOrDefault(q.Room.Host)?.Name, open = q.Room?.Open ?? false, players = q.Room?.Seats.Count ?? 0, score = q.Match?.Score, left = q.Match is { } m ? (int)m.Left : 0, rented = football.Now(q.Id, DateTimeOffset.UtcNow) is { } b ? new { key = b.CharacterId, b.Name, until = b.EndsAt } : null }) };

    // ---- Rooms --------------------------------------------------------------------------------------------------------

    private void Handle(Client c, PitchMove m, Func<string, string, string[]?, Actor> cast)
    {
        if (m.What is "pass" or "long" or "shoot" or "skill") { if (c.Pitch is { } p) p.Court.Match?.Command(p.Index, m.What switch { "pass" => Order.Pass, "long" => Order.Long, "shoot" => Order.Shoot, _ => Order.Skill }, (float)m.Power, new((float)m.X, (float)m.Z), (float)m.Curl); return; }
        var mine = RoomOf(c.CharacterId); var room = mine?.Room; var host = room?.Host == c.CharacterId;
        switch (m.What)
        {
            case "switch": Switch(c); return;
            case "auto": c.Follows = m.A == 1; return;
            case "open": Open(c, m.A, m.Text); return;
            case "join": Join(c, m.A); return;
            case "leave": Leave(c); return;
        }
        if (room is null || mine is null) return; var seat = room.Seats[c.CharacterId];
        switch (m.What)
        {
            case "place" when !mine.Playing && m.A is >= 0 and < 10 && Fits(room, m.A) && room.Seats.Values.All(s => s.Place != m.A): room.Seats[c.CharacterId] = seat with { Place = m.A }; break;
            case "ready": room.Seats[c.CharacterId] = seat with { Ready = m.A == 1 }; break;
            case "kit": Dress(c, room); return;
            case "set" when host && !mine.Playing: Set(c, room, m); return;
            case "out" when host && room.Seats.Values.FirstOrDefault(s => s.Place == m.A && s.Who != room.Host) is { } other: if (around.FirstOrDefault(o => o.CharacterId == other.Who) is { } gone) { Notice(gone, "Chủ phòng đã mời bạn rời phòng."); Leave(gone); } else room.Seats.Remove(other.Who); break;
            case "invite" when Guid.TryParse(m.Text, out var who):
                if (around.FirstOrDefault(o => o.CharacterId == who) is not { } guest) { Notice(c, "Người này không có trong thành phố."); return; } if (guest.Muted.Contains(c.CharacterId)) return;
                room.Invited.Add(who); guest.Send(new { t = "finvite", pitch = room.Pitch, from = c.Actor.Name, mode = room.Mode }); Notice(c, $"Đã mời {guest.Actor.Name}."); return;
            case "start" or "again" when host: Start(c, mine, cast); return;
            default: return;
        }
        Tell(room);
    }
    private static bool Fits(Room r, int place) => r.Mode switch { "ai" => place < 5, "training" or "free" => place < 8, _ => true };
    private void Open(Client c, int pitch, string mode)
    {
        if (pitch < 0 || pitch >= courts.Length || !FootballService.Modes.Contains(mode) || !Near(c)) return; if (RoomOf(c.CharacterId) is not null) { Notice(c, "Bạn đang ở trong một phòng rồi."); return; } var court = courts[pitch]; var now = DateTimeOffset.UtcNow; var booked = football.Now(pitch, now);
        if (booked is not null && booked.CharacterId != c.CharacterId) { Notice(c, $"{booked.Name} đang thuê sân này."); return; } if (court.Room is not null) { Notice(c, "Sân này đang có người chơi. Bạn có thể xin vào cùng."); return; }
        // Without a booking there is only time for a short game, and only until somebody who paid comes.
        if (booked is null && football.Next(pitch, now) is { } next && next.StartsAt < now.UtcDateTime.AddMinutes(QuickMinutes + 3)) { Notice(c, "Sân sắp tới giờ người khác đã đặt."); return; }
        c.Run(logger, async () => { var kit = await football.KitAsync(c.CharacterId); return () => { if (c.Gone || court.Room is not null || RoomOf(c.CharacterId) is not null) return; var room = court.Room = new(pitch, c.CharacterId, mode, booked) { Minutes = booked is null ? QuickMinutes : 5 }; room.Seats[c.CharacterId] = new(c.CharacterId, c.Actor.Name, 4, true, kit); Tell(room); }; });
    }
    private static bool Near(Client c) { if (c.Pitch is not null || c.Actor.Space == 0 && SportsGround.Holds(c.Actor.X, c.Actor.Z, 6)) return true; Notice(c, "Hãy tới Sân bóng Mini Nova trước đã."); return false; }
    private void Join(Client c, int pitch)
    {
        if (pitch < 0 || pitch >= courts.Length || !Near(c)) return; if (RoomOf(c.CharacterId) is not null) { Notice(c, "Bạn đang ở trong một phòng rồi."); return; } var court = courts[pitch]; if (court.Room is not { } room) { Notice(c, "Phòng này không còn nữa."); return; }
        if (!room.Open && !room.Invited.Contains(c.CharacterId)) { Notice(c, "Phòng này chỉ dành cho người được mời."); return; }
        c.Run(logger, async () =>
        {
            var kit = await football.KitAsync(c.CharacterId); return () =>
            {
                if (c.Gone || court.Room != room || RoomOf(c.CharacterId) is not null) return; var free = new[] { 4, 9, 2, 7, 3, 8, 1, 6, 0, 5 }.Where(p => Fits(room, p) && room.Seats.Values.All(s => s.Place != p)).ToArray(); if (free.Length == 0) { Notice(c, "Phòng đã đủ người."); return; }
                // In a friendly game newcomers stand with the host first; whoever wants to play against each other changes sides.
                var place = room.Mode == "pvp" ? free.OrderBy(p => p / 5 == 1 ? 0 : 1).First() : free[0]; room.Seats[c.CharacterId] = new(c.CharacterId, c.Actor.Name, place, false, kit);
                if (court.Playing) { var m = court.Match!; if (!room.Counts) Rebuild(court); else if (m.Kickers[place].Owner is null) { var k = m.Kickers[place]; k.Owner = c.CharacterId; k.Name = c.Actor.Name; court.Kits[place] = kit; court.Looks[place] = Dressed(c.Actor.Look, room, place, kit); court.Known.Clear(); Seat(c, court, place); } } Tell(room);
            };
        });
    }
    /// <summary>Somebody has changed clothes in the changing room.</summary>
    private void Dress(Client c, Room room) => c.Run(logger, async () => { var kit = await football.KitAsync(c.CharacterId); return () => { if (room.Seats.TryGetValue(c.CharacterId, out var s)) { room.Seats[c.CharacterId] = s with { Kit = kit }; Tell(room); } }; });
    private void Set(Client c, Room r, PitchMove m)
    {
        switch (m.Text)
        {
            case "minutes" when Lengths.Contains(m.A): if (r.Booking is null && m.A > QuickMinutes) { Notice(c, $"Chưa thuê sân thì đá trận nhanh {QuickMinutes} phút. Thuê sân ở quầy lễ tân để đá lâu hơn."); return; } r.Minutes = m.A; break;
            case "level" when m.A is >= 0 and <= 2: r.Level = m.A; break; case "open": r.Open = m.A == 1; break;
            case "home" or "away" when m.A is >= 0 and < 8: var i = m.Text == "home" ? 0 : 1; if (r.Hues[1 - i] == m.A) { Notice(c, "Hai đội phải khác màu áo."); return; } r.Hues = i == 0 ? [m.A, r.Hues[1]] : [r.Hues[0], m.A]; break;
            case "mode:friendly" or "mode:ai" or "mode:pvp" or "mode:training" or "mode:free": r.Mode = m.Text[5..]; foreach (var s in r.Seats.Values.Where(s => !Fits(r, s.Place)).ToArray()) r.Seats[s.Who] = s with { Place = Enumerable.Range(0, 10).First(p => Fits(r, p) && r.Seats.Values.All(o => o.Place != p)) }; break;
            default: if (!m.Text.StartsWith("ball:")) return; var ball = m.Text[5..]; c.Run(logger, async () => { var has = await football.HasBallAsync(c.CharacterId, ball); return () => { if (!has) { Notice(c, "Bạn chưa có quả bóng này. Mua hoặc thuê ở cửa hàng nhé."); return; } r.Ball = ball; Tell(r); }; }); return;
        }
        Tell(r);
    }
    private object View(Room r) => new { t = "froom", room = new { r.Pitch, r.Mode, host = r.Host, r.Minutes, r.Level, r.Ball, r.Open, r.Hues, booked = r.Booking?.EndsAt, playing = courts[r.Pitch].Playing, seats = r.Seats.Values.Select(s => new { s.Who, s.Name, s.Place, s.Ready, s.Kit.Number }) } };
    private void Tell(Room r) { var view = View(r); foreach (var c in around) if (r.Seats.ContainsKey(c.CharacterId)) c.Send(view); }

    /// <summary>Out of the match and of the room. The computer goes on playing for somebody who leaves.</summary>
    public void Leave(Client c)
    {
        var court = RoomOf(c.CharacterId); if (c.Pitch is not null) StepOut(c); if (court?.Room is not { } room) return; room.Seats.Remove(c.CharacterId); c.Send(new { t = "froom", room = (object?)null });
        if (court.Match is { } m) foreach (var k in m.Kickers) if (k.Owner == c.CharacterId) { k.Owner = null; k.Driver = null; } if (!room.Counts && room.Seats.Count > 0 && court.Playing) Rebuild(court);
        if (room.Seats.Count == 0) { Close(court); return; } if (room.Host == c.CharacterId) room.Host = (room.Seats.Values.FirstOrDefault(s => around.Any(o => o.CharacterId == s.Who)) ?? room.Seats.Values.First()).Who; Tell(room);
    }
    private void Close(Court q) { q.Room = null; Clear(q); }
    private void Clear(Court q) { q.Match = null; q.Show = false; q.Recorded = false; q.OverFor = q.Lonely = 0; q.Known.Clear(); foreach (var c in around) if (Watches(c, q.Id)) c.Send(new { t = "fl", p = q.Id, k = (object?)null }); }

    // ---- The match ----------------------------------------------------------------------------------------------------

    private void Start(Client c, Court q, Func<string, string, string[]?, Actor> cast)
    {
        var room = q.Room!; if (q.Playing) return; if (room.Counts && room.Seats.Values.FirstOrDefault(s => !s.Ready && s.Who != room.Host) is { } waits) { Notice(c, $"{waits.Name} chưa sẵn sàng."); return; }
        if (room.Mode == "pvp" && room.Seats.Values.Select(s => s.Place / 5).Distinct().Count() < 2) { Notice(c, "Đấu người với người cần ít nhất một người ở mỗi đội."); return; } if (room.Seats.Keys.Any(id => around.FirstOrDefault(o => o.CharacterId == id) is { } o && (o.Car is not null || o.Pitch is null && (o.Actor.Space != 0 || !SportsGround.Holds(o.Actor.X, o.Actor.Z, 6))))) { Notice(c, "Có người trong phòng chưa đứng ở khu sân bóng."); return; }
        var now = DateTimeOffset.UtcNow; if (room.Booking is null ? football.Now(q.Id, now) is not null : room.Booking.EndsAt < now.UtcDateTime && football.Now(q.Id, now) is not null) { Notice(c, "Sân đã tới giờ của người khác."); return; } if (room.Booking is null || room.Booking.EndsAt < now.UtcDateTime) room.Minutes = Math.Min(room.Minutes, QuickMinutes);
        if (!room.Counts) { Clear(q); Rebuild(q); Tell(room); return; }
        Clear(q); Line(q, cast, room); q.Started = now; foreach (var s in room.Seats.Values) if (around.FirstOrDefault(o => o.CharacterId == s.Who) is { } o) Seat(o, q, s.Place); Tell(room);
    }
    /// <summary>Two teams of five: people from the room, everybody else from the neighbourhood.</summary>
    private void Line(Court q, Func<string, string, string[]?, Actor> cast, Room? room)
    {
        var people = new Kicker[10]; q.Kits = new Kit[10]; q.Looks = new Look[10]; int[] numbers = [1, 4, 7, 11, 9, 1, 5, 8, 17, 10]; for (var i = 0; i < 10; i++)
        {
            var seat = room?.Seats.Values.FirstOrDefault(s => s.Place == i); var client = seat is null ? null : around.FirstOrDefault(o => o.CharacterId == seat.Who); var stand = client is null ? cast(Names[(i * 7 + show * 3) % Names.Length], (i + show) % 3 == 0 ? "female" : "male", null) : null;
            people[i] = new(i, i / 5, (Role)(i % 5), seat?.Name ?? stand!.Name) { Owner = seat?.Who, Driver = client?.CharacterId }; q.Kits[i] = seat?.Kit ?? new(i % 5 == 0 ? ["ao_thu_mon", "quan_bong_da", "tat_bong_da", "giay_san_co", "gang_thu_mon"] : i % 5 == 1 ? ["ao_bong_da", "quan_bong_da", "tat_bong_da", "giay_san_co", "bang_doi_truong"] : ["ao_bong_da", "quan_bong_da", "tat_bong_da", i % 2 == 0 ? "giay_san_co" : "giay_futsal"], numbers[i]); q.Looks[i] = Dressed(client?.Actor.Look ?? stand!.Look, room, i, q.Kits[i]);
        }
        show++; q.Match = new(people, new(room?.Minutes ?? 5, room?.Level ?? 1, pace >= 1), Random.Shared); if (pace < 1) q.Match.Shorten(pace);
    }
    private static readonly string[] Names = ["Hải", "Bình", "Long", "Quân", "Thảo", "Đức", "Phong", "Vy", "Khôi", "Tuấn", "Ngọc", "Sơn", "Mai", "Hùng", "Lâm", "Trang", "Dũng", "Kiên", "Nhi", "Tùng"];
    /// <summary>Clothes for the pitch. Whoever has none of their own gets a bib and shoes from the ground.</summary>
    private static Look Dressed(Look look, Room? room, int place, Kit kit)
    {
        var team = place / 5; var hue = (room?.Hues ?? [0, 1])[team] + 1; var keeper = place % 5 == 0; var worn = new List<string>(); string? Of(params string[] codes) => kit.Items.FirstOrDefault(codes.Contains);
        worn.Add($"{(keeper ? "ao_thu_mon" : Of("ao_bong_da", "ao_tap") ?? "ao_tap")}-{hue}"); worn.Add($"quan_bong_da-{hue}"); worn.Add($"tat_bong_da-{hue}"); worn.Add($"{Of("giay_san_co", "giay_futsal", "giay_tap") ?? "giay_tap"}-{(place % 3) + 1}");
        if (keeper) worn.Add("gang_thu_mon-1"); if (Of("bang_doi_truong") is not null) worn.Add("bang_doi_truong-1"); if (Of("bang_co_tay") is not null) worn.Add($"bang_co_tay-{hue}"); return look with { Items = [.. worn] };
    }
    /// <summary>A free kick-about begins, or somebody comes or goes: the ball and everybody else stay where they are.</summary>
    private void Rebuild(Court q)
    {
        var room = q.Room!; var old = q.Match; var here = room.Seats.Values.Where(s => around.Any(o => o.CharacterId == s.Who)).OrderBy(s => s.Place).ToArray(); if (here.Length == 0) { Close(q); return; } var people = new List<Kicker>(); var kits = new List<Kit>(); var looks = new List<Look>();
        foreach (var s in here) { var c = around.First(o => o.CharacterId == s.Who); var k = new Kicker(people.Count, 0, Role.Front, s.Name) { Owner = s.Who, Driver = s.Who, At = new(-4 - people.Count * 1.5f, people.Count % 2 * 3 - 1.5f) }; people.Add(k); kits.Add(s.Kit); looks.Add(Dressed(c.Actor.Look, room, 1 + people.Count % 4, s.Kit)); }
        if (room.Mode == "training") { people.Add(new(people.Count, 1, Role.Keeper, "Bác Tư thủ môn")); var kit = new Kit(["ao_thu_mon", "quan_bong_da", "tat_bong_da", "giay_san_co", "gang_thu_mon"], 1); kits.Add(kit); looks.Add(Dressed(old is not null && q.Looks.Length > 0 && old.Kickers[^1].Keeper ? q.Looks[^1] : here.Select(s => around.First(o => o.CharacterId == s.Who).Actor.Look).First() with { }, room, 5, kit)); }
        q.Match = new([.. people], new(60, room.Level, false, true), Random.Shared); q.Kits = [.. kits]; q.Looks = [.. looks]; q.Known.Clear(); if (old is null) q.Started = DateTimeOffset.UtcNow;
        foreach (var k in q.Match.Kickers) { if (old?.Kickers.FirstOrDefault(o => o.Name == k.Name && o.Owner == k.Owner) is { } was) { k.At = was.At; k.Yaw = was.Yaw; k.Tally.Goals = was.Tally.Goals; k.Tally.Shots = was.Tally.Shots; } if (k.Owner is { } owner && around.First(o => o.CharacterId == owner) is var c) Seat(c, q, k.Index); } if (old is not null) { q.Match.Ball.At = old.Ball.At; q.Match.Score[0] = old.Score[0]; q.Match.Score[1] = old.Score[1]; }
    }

    private static void Seat(Client c, Court q, int index)
    {
        if (c.Pitch is null) { var gate = SportsGround.Gate(q.Id); c.DoorX = gate.X; c.DoorZ = gate.Z; } c.Pitch = (q, index); q.Match!.Kickers[index].Driver = c.CharacterId; c.Activity = null; c.Rise = null; c.Emote = null; c.Inputs.Clear(); c.Actor.Space = SpaceOf - q.Id; c.Actor.Motion = "idle"; c.Send(new { t = "fin", p = q.Id, i = index });
    }
    /// <summary>Back to the gate of the pitch.</summary>
    public static void StepOut(Client c)
    {
        if (c.Pitch is not { } p) return; if (p.Court.Match is { } m && p.Index < m.Kickers.Count && m.Kickers[p.Index].Driver == c.CharacterId) m.Kickers[p.Index].Driver = null; c.Pitch = null; c.Inputs.Clear(); var gate = SportsGround.Gate(p.Court.Id); (c.Actor.X, c.Actor.Z, c.Actor.Yaw, c.Actor.Space, c.Actor.Motion) = (gate.X, gate.Z, gate.Yaw, 0, "idle"); c.Send(new { t = "fin", p = -1, i = -1 }); c.Send(new { t = "room", x = gate.X, z = gate.Z, yaw = gate.Yaw, room = (object?)null });
    }
    /// <summary>To the team-mate nearest to the ball whom nobody steers.</summary>
    private static void Switch(Client c, int? to = null)
    {
        if (c.Pitch is not { Court: { Match: { } m } q } p || m.Phase == Phase.Over || m.Setup.Free) return; var mine = m.Kickers[p.Index]; if (to is null && m.Carrier == p.Index && m.Kick?.Who != p.Index) return; var ball = m.Ball.At.Flat();
        var next = to is { } t ? m.Kickers[t] : m.Kickers.Where(k => k.Team == mine.Team && k != mine && k.Driver is null && !k.Keeper).OrderBy(k => Vector2.Distance(k.At, ball)).FirstOrDefault(); if (next is null || next.Driver is not null) return;
        mine.Driver = null; next.Driver = c.CharacterId; c.Pitch = (q, next.Index); c.Inputs.Clear(); c.Send(new { t = "fin", p = q.Id, i = next.Index });
    }
    /// <summary>One tick of somebody who plays: at most one step of input, so that nobody runs faster by sending more.</summary>
    public static void Drive(Client c)
    {
        if (c.Pitch is not { Court.Match: { } m } p) return; var k = m.Kickers[p.Index]; if (c.Inputs.TryDequeue(out var i)) { while (c.Inputs.Count > 3) c.Inputs.TryDequeue(out i); c.Quiet = 0; c.LastSeq = i!.Seq; var d = new Vector2((float)i.Dx, (float)i.Dz); k.Aim = i.Pace == 0 ? default : d.Length() > 1 ? d.Unit() : d; k.Fast = i.Pace == 3; }
        else if ((c.Quiet += WorldServer.Step) > 0.16) { k.Aim = default; k.Fast = false; }
        var at = Middle(p.Court.Id); c.Actor.X = at.X + k.At.X; c.Actor.Z = at.Y + k.At.Y; c.Actor.Yaw = k.Yaw;
    }

    /// <summary>What happens on a pitch besides the game: somebody whose time has come, players who are gone, and neighbours who play when nobody else does.</summary>
    private void Keep(Court q, IReadOnlyCollection<Client> clients, double dt, Func<string, string, string[]?, Actor> cast)
    {
        var now = DateTimeOffset.UtcNow; if (q.Room is { } room)
        {
            foreach (var s in room.Seats.Values.ToArray()) if (clients.All(c => c.CharacterId != s.Who) && !q.Playing) room.Seats.Remove(s.Who);
            if (room.Seats.Count == 0) { Close(q); return; } if (!room.Seats.ContainsKey(room.Host)) { room.Host = room.Seats.Values.First().Who; Tell(room); }
            if (football.Now(q.Id, now) is { } b && b.Id != room.Booking?.Id && b.CharacterId != room.Host)
            {
                foreach (var c in clients) if (room.Seats.ContainsKey(c.CharacterId)) Notice(c, $"Tới giờ {b.Name} đã thuê sân. Cảm ơn bạn đã nhường sân."); if (q.Playing && room.Counts) q.Match!.Finish(); else { foreach (var c in clients.Where(c => room.Seats.ContainsKey(c.CharacterId)).ToArray()) Leave(c); if (q.Room is not null) Close(q); return; }
            }
            if (q.Match is { } match && !q.Show) { foreach (var k in match.Kickers) if (k.Driver is { } d && clients.All(c => c.CharacterId != d)) k.Driver = null; q.Lonely = match.Kickers.Any(k => k.Driver is not null) ? 0 : q.Lonely + dt; if (q.Lonely > Alone) { Close(q); return; } }
            return;
        }
        var watched = clients.Any(c => Watches(c, q.Id)); if (watched && q.Match is null && football.Now(q.Id, now) is null) { q.Known.Clear(); Line(q, cast, null); q.Show = true; q.Recorded = true; } else if (!watched && q.Show && (q.Lonely += dt) > 20) Clear(q); else if (watched) q.Lonely = 0;
    }

    private void Play(Court q, IReadOnlyCollection<Client> clients, double dt, bool tell)
    {
        var m = q.Match!; if (q.Show && !clients.Any(c => Watches(c, q.Id))) return; m.Step((float)WorldServer.Step); q.Tick++;   // always the same length, however unevenly the clock of the machine ticks: the page lays the moments out as evenly
        foreach (var c in clients) if (c.Follows && c.Pitch is { } p && p.Court == q && m.Phase == Phase.Play && m.Carrier >= 0 && m.Carrier != p.Index && m.Kickers[m.Carrier] is { Driver: null, Keeper: false } to && to.Team == m.Kickers[p.Index].Team) Switch(c, m.Carrier);
        var events = m.News.Count + m.Ball.Strikes.Count > 0 ? WorldServer.Pack(new { t = "fe", i = q.Tick, p = q.Id, e = m.News.Select(n => new object[] { n.What, n.Team, n.Who, n.By }), h = m.Ball.Strikes.Select(s => new[] { (int)s.What, Round(s.Force, 1), Round(s.At.X, 2), Round(s.At.Y, 2), Round(s.At.Z, 2) }) }) : null; m.News.Clear(); m.Ball.Strikes.Clear(); byte[]? line = null, frame = null;
        foreach (var c in clients)
        {
            if (!Watches(c, q.Id)) { q.Known.Remove(c.CharacterId); continue; } if (q.Known.Add(c.CharacterId)) c.Send(line ??= WorldServer.Pack(Lineup(q))); if (events is not null) c.Send(events); var plays = c.Pitch is { } p && p.Court == q; if (!plays && !tell) continue; c.Send(frame ??= WorldServer.Pack(Frame(q)));
            if (plays) { var k = m.Kickers[c.Pitch!.Value.Index]; c.Send(new { t = "fm", q = c.LastSeq, s = new[] { Round(k.At.X, 4), Round(k.At.Y, 4), Round(k.Speed.X, 4), Round(k.Speed.Y, 4), Round(k.Yaw, 4), Round(k.Breath, 4) }, a = (int)k.Act, r = Round(k.Rest, 2), free = k.Free && m.Phase != Phase.Goal && !(m.Phase == Phase.Ready && (k.Index == m.Taker || m.Next is Restart.KickOff or Restart.Shootout or Restart.Penalty)), b = Near(m, k) }); }
        }
        if (m.Phase != Phase.Over) return; if (!q.Recorded) { q.Recorded = true; Record(q); } if ((q.OverFor += dt) < (q.Show ? 6 : After)) return; if (q.Show) { Clear(q); return; } foreach (var c in clients.Where(c => c.Pitch?.Court == q).ToArray()) StepOut(c); Clear(q); if (q.Room is { } room) { foreach (var s in room.Seats.Values.ToArray()) room.Seats[s.Who] = s with { Ready = s.Who == room.Host }; Tell(room); }
    }
    /// <summary>The ball as exactly as the own footballer needs it to go on with it before the server answers: place, speed and spin, what the feet are about to do, and a kick that has begun. Null while it is far away or in somebody's hands.</summary>
    private static object? Near(Match m, Kicker k)
    {
        var b = m.Ball; var f = k.Feet; if (m.Phase != Phase.Play || m.Held || Vector2.Distance(b.At.Flat(), k.At) > 7 && !(m.Contact.Who == k.Index && m.SinceKick < 1.2f)) return null; double[] R(params float[] v) => [.. v.Select(n => Round(n, 4))]; var s = m.Kick is { } w && w.Who == k.Index ? w : null;
        return new { b = R(b.At.X, b.At.Y, b.At.Z, b.Speed.X, b.Speed.Y, b.Speed.Z, b.Spin.X, b.Spin.Y, b.Spin.Z), c = m.Carrier == k.Index ? 1 : m.Carrier < 0 ? 0 : -1, f = R(f.Due, f.Since, f.Foot, f.Want.X, f.Want.Y, m.Contact.Who == k.Index ? m.SinceKick : 9), w = s is null ? null : new { k = (int)s.What, p = Round(s.Power, 3), v = R(s.Aim.X, s.Aim.Y, s.Curl, s.In, s.Waited, s.Foot) } };
    }
    private static double Round(float v, int n) => Math.Round(v, n);
    private static object Lineup(Court q) => new { t = "fl", p = q.Id, show = q.Show, mode = q.Room?.Mode ?? "show", free = q.Match!.Setup.Free, level = q.Match.Setup.Level, minutes = q.Match.Setup.Minutes, ball = q.Room?.Ball ?? FootballService.PitchBall, hues = q.Room?.Hues ?? [0, 1], k = q.Match.Kickers.Select(k => new { team = k.Team, role = (int)k.Role, name = k.Name, key = k.Owner, number = q.Kits[k.Index].Number, look = q.Looks[k.Index], bench = q.Kits[k.Index].Items.Where(i => i is "binh_nuoc" or "tui_the_thao") }) };
    /// <summary>Everybody and the ball, in centimetres and hundredths, as small as it can be while still readable.</summary>
    private static object Frame(Court q)
    {
        var m = q.Match!; var k = new int[m.Kickers.Count * 5]; for (var i = 0; i < m.Kickers.Count; i++) { var p = m.Kickers[i]; k[i * 5] = (int)MathF.Round(p.At.X * 100); k[i * 5 + 1] = (int)MathF.Round(p.At.Y * 100); k[i * 5 + 2] = (int)MathF.Round(MathF.IEEERemainder(p.Yaw, MathF.Tau) * 100); k[i * 5 + 3] = (int)p.Act * 2 + (p.DiveSide > 0 ? 1 : 0); k[i * 5 + 4] = p.Driver is null ? 0 : 1; }
        int C(float v) => (int)MathF.Round(v * 100); var b = m.Ball; return new { t = "f", i = q.Tick, p = q.Id, k, b = new[] { C(b.At.X), C(b.At.Y), C(b.At.Z), C(b.Spin.X) / 10, C(b.Spin.Y) / 10, C(b.Spin.Z) / 10 }, c = m.Carrier, h = m.Held ? 1 : 0, l = Math.Round(m.Left, 1), g = (int)m.Phase, n = (int)m.Next, d = m.Side, w = m.Taker, s = m.Score, u = new[] { m.Contact.Count % 1000, m.Contact.Who, m.Contact.Foot, m.Contact.What }, v = Coming(m), o = m.Shootout ? new[] { m.Spots[0], m.Taken[0], m.Spots[1], m.Taken[1] } : null };
    }
    /// <summary>What a foot is about to do: who, in how many hundredths of a second from this moment, which foot, for what, and the way it kicks.</summary>
    private static int[]? Coming(Match m)
    {
        static int C(float v) => (int)MathF.Round(v * 100); const float tick = (float)WorldServer.Step; if (m.Held || m.Phase != Phase.Play) return null;
        if (m.Kick is { } s) { var a = s.Aim.LengthSquared() < 0.04f ? Pitch.Heading(m.Kickers[s.Who].Yaw) : s.Aim.Unit(); return [s.Who, C(Math.Max(0, s.In - tick)), s.Foot, s.Head ? 3 : s.What == Order.Shoot ? 2 : 1, C(a.X), C(a.Y)]; }
        if (m.Carrier < 0) return null; var f = m.Kickers[m.Carrier].Feet; return [m.Carrier, C(Math.Max(0, f.Due - tick)), f.Foot, 0, 0, 0];
    }
    private void Record(Court q)
    {
        var m = q.Match!; var room = q.Room; if (room is null || !room.Counts) return; var owners = m.Kickers.Where(k => k.Owner is not null).ToDictionary(k => k.Index, k => k.Owner!.Value); if (owners.Count == 0) return; var result = new Result(q.Id, room.Mode, room.Level, room.Booking?.Id, q.Started, m, [.. q.Kits.Select(k => k.Number)]);
        _ = Task.Run(async () =>
        {
            try { var (id, xp) = await football.RecordAsync(result); foreach (var c in around) foreach (var (place, who) in owners) if (c.CharacterId == who) c.Send(new { t = "fend", match = id, xp = xp.GetValueOrDefault(place) }); }
            catch (Exception e) { logger.LogError(e, "A match could not be written down"); foreach (var c in around) if (owners.ContainsValue(c.CharacterId)) Notice(c, "Kết quả trận chưa lưu được. Bạn thông cảm nhé."); }
        });
    }
}
