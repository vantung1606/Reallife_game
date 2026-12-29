using System.Collections.Concurrent;
using Realm.Api.Casino;
using Realm.Domain.Cards;

namespace Realm.Api.Realtime;

/// <summary>What a player wants at a card table. What: open, join, leave, start, bots, lock, out, invite, play, pass or say. Text: cards with commas between them, or a person.</summary>
public sealed record CardMove(string What, int N = 0, string Text = "");
/// <summary>A place at a table. Who is null for the computer. Away: the computer plays for somebody who is gone or asleep. In: their number in the game that runs, or -1.</summary>
public sealed class Chair(Guid? who, string name) { public Guid? Who = who; public string Name = name; public int Score, In = -1, Slept; public long? Chips; public long Net; public double Missing; public bool Gone; public bool Away => Who is null || Gone || Slept >= 2; }
/// <summary>Two to four people around a table. They may be anywhere in the city: the table is in their phones.</summary>
public sealed class CardTable(int id, Guid host, string code)
{
    public int Id { get; } = id; public string Code { get; } = code; public Guid Host = host; public List<Chair> Chairs { get; } = []; public bool Open = true, Bots = true; public HashSet<Guid> Invited { get; } = []; public Dictionary<Guid, DateTimeOffset> Asked { get; } = []; public Deal? Deal; public int Games, First = -1; public Guid? Winner; public double Left, Think, Idle; public List<Happening> Told { get; } = [];
    /// <summary>Chips for a point, 0 for fun only; what is set aside for this game; and whose chips these are, by their number in the game.</summary>
    public int Stake = 10; public long Held; public Dictionary<int, (Guid Who, Guid Round)> Rounds { get; } = []; public bool Dealing;
    public bool Playing => Deal is { Over: false }; public Chair? Of(Guid who) => Chairs.FirstOrDefault(c => c.Who == who);
}

/// <summary>Tiến lên with friends, for points or for the free chips of the casino. RC and diamonds can be bought with real money, so they are never staked here. Every hand is known to the server and told only to whoever holds it. Runs on the simulation loop.</summary>
public sealed class CardTables(CardStakes stakes, IConfiguration settings, ILogger<CardTables> logger)
{
    public const int Most = 4, MostTables = 300; public const double Turn = 25, Pause = 14, Lost = 4, Forget = 45, Unused = 600; private static readonly string[] Names = ["Cô Ba", "Chú Tư", "Anh Năm", "Chị Bảy", "Dì Tám", "Bác Chín"];
    /// <summary>What a point may be worth, and how many points somebody can lose in one game at most.</summary>
    public static readonly int[] Stakes = [0, 5, 10, 20]; public const int Risk = 10; private readonly ConcurrentQueue<Action> done = new();
    /// <summary>What can be said at a table with one press.</summary>
    public static readonly string[] Words = ["Chặt nè!", "Nhanh lên bạn ơi", "Hay quá!", "Thôi xong rồi", "Haha", "Ván nữa nhé!"];
    private readonly Dictionary<int, CardTable> tables = []; private readonly RoomCodes codes = new(); private int numbers; private bool changed; private byte[] told = []; private IReadOnlyCollection<Client> around = []; private readonly double pace = settings.GetValue("Realm:CardPace", 1.0); public IReadOnlyCollection<CardTable> Tables => tables.Values;
    private static void Notice(Client c, string text) => c.Send(new { t = "notice", text }); private CardTable? Of(Guid who) => tables.Values.FirstOrDefault(t => t.Of(who) is not null); private Client? Find(Guid who) => around.FirstOrDefault(c => c.CharacterId == who && !c.Gone);

    public void Greet(Client c) { c.Send(Overview()); if (Of(c.CharacterId) is { } t) { var chair = t.Of(c.CharacterId)!; (chair.Gone, chair.Missing, chair.Slept) = (false, 0, 0); Tell(t); } else c.Send(new { t = "tl", room = (object?)null }); }
    private object Overview() => new { t = "tls", rooms = tables.Values.Select(t => new { t.Id, host = t.Of(t.Host)?.Name, code = t.Open ? t.Code : null, t.Stake, t.Open, playing = t.Playing, players = t.Chairs.Count(c => c.Who is not null), full = t.Chairs.Count(c => c.Who is not null) >= Most }) };

    public void Tick(IReadOnlyCollection<Client> clients, double dt)
    {
        around = clients; while (done.TryDequeue(out var then)) then(); foreach (var c in clients) while (c.CardMoves.TryDequeue(out var m)) if (!c.Gone) Handle(c, m); foreach (var t in tables.Values.ToArray()) Keep(t, dt); if (changed) { changed = false; var all = WorldServer.Pack(Overview()); if (!all.AsSpan().SequenceEqual(told)) { told = all; foreach (var c in clients) c.Send(all); } }
    }
    private void Handle(Client c, CardMove m)
    {
        var t = Of(c.CharacterId); if (m.What == "open") { Open(c, m.N == 1, m.Text); return; } if (m.What == "join") { Join(c, tables.GetValueOrDefault(m.N), false); return; }
        if (m.What == "code") { if (codes.Find(c.CharacterId, m.Text, tables.Values, q => q.Code, out var why) is { } found) Join(c, found, true); else Notice(c, why); return; }
        // Any table that is open and has a chair, one that waits first; when there is none, a new one that others find.
        if (m.What == "quick") { if (tables.Values.Where(q => q.Open && q.Of(c.CharacterId) is null && q.Chairs.Count(k => k.Who is not null) < Most).OrderBy(q => q.Playing).ThenByDescending(q => q.Chairs.Count(k => k.Who is not null)).FirstOrDefault() is { } any) Join(c, any, false); else Open(c, false, ""); return; } if (t is null) return; var me = t.Of(c.CharacterId)!; var host = t.Host == c.CharacterId; t.Idle = 0; if (me.Slept > 0) { var asleep = me.Slept >= 2; me.Slept = 0; if (asleep) Tell(t); }
        switch (m.What)
        {
            case "leave": Leave(t, me); break;
            case "stake" when host && !t.Playing && !t.Dealing && Stakes.Contains(m.N): t.Stake = m.N; Tell(t); break;
            case "start" when host && !t.Playing && !t.Dealing: if (!Start(t)) Notice(c, "Cần ít nhất hai người. Mời bạn vào, hoặc cho máy ngồi chỗ trống."); break;
            case "bots" when host: t.Bots = m.N == 1; if (!t.Bots && !t.Playing) t.Chairs.RemoveAll(q => q.Who is null); Tell(t); break;
            case "lock" when host: t.Open = m.N != 1; Tell(t); break;
            case "out" when host && Guid.TryParse(m.Text, out var who) && who != t.Host && t.Of(who) is { } other: if (Find(who) is { } gone) Notice(gone, "Chủ bàn đã mời bạn rời bàn."); Leave(t, other); break;
            case "invite" when Guid.TryParse(m.Text, out var asked): Invite(c, t, asked); break;
            case "say" when m.N >= 0 && m.N < Words.Length: foreach (var q in t.Chairs) if (q.Who is { } w && Find(w) is { } o && !o.Muted.Contains(c.CharacterId)) o.Send(new { t = "tlsay", seat = t.Chairs.IndexOf(me), n = m.N }); break;
            case "pass" when t.Playing && me.In >= 0: if (t.Deal!.Pass(me.In)) After(t); break;
            case "play" when t.Playing && me.In >= 0:
                var cards = m.Text.Split(',').Select(s => int.TryParse(s, out var n) ? n : -1).ToArray(); if (t.Deal!.Refuses(me.In, cards) is { } why) { Notice(c, why); Tell(t, c); break; } t.Deal.Play(me.In, cards); After(t); break;
        }
    }
    private bool Free(Client c)
    {
        if (c.Pitch is not null || c.Race is not null || c.Rally is not null || c.Shift is not null || c.Cuffed) { Notice(c, "Bạn đang bận việc khác, xong rồi vào đánh bài nhé."); return false; }
        if (c.Actor.Motion is "drive" or "bike") { Notice(c, "Dừng xe lại rồi hãy đánh bài nhé."); return false; } return true;
    }
    /// <summary>Whoever goes to another room leaves the one before: nobody is ever stuck in a room they have forgotten.</summary>
    private void Quit(Client c) { if (Of(c.CharacterId) is { } old) Leave(old, old.Of(c.CharacterId)!); }
    /// <summary>A new table. now: against the computer at once. how: chips for a point, whether computers take the free chairs, and whether it is locked, with colons between them.</summary>
    private void Open(Client c, bool now, string how)
    {
        if (!Free(c)) return; if (tables.Count >= MostTables) { Notice(c, "Các bàn đang kín, bạn thử lại sau ít phút nhé."); return; } Quit(c); var t = tables[++numbers] = new(numbers, c.CharacterId, RoomCodes.New(tables.Values.Select(q => q.Code))); if (how.Split(':') is [var chips, var bots, var locks]) { if (int.TryParse(chips, out var stake) && Stakes.Contains(stake)) t.Stake = stake; t.Bots = bots != "0"; t.Open = locks != "1"; }
        t.Chairs.Add(new(c.CharacterId, c.Actor.Name)); Purse(t, c); if (now) { t.Open = false; Start(t); } else Tell(t);
    }
    private void Join(Client c, CardTable? t, bool knows)
    {
        if (!Free(c)) return; if (t?.Of(c.CharacterId) is not null) { Tell(t, c); return; } if (t is null) { Notice(c, "Bàn này không còn nữa."); return; } if (!knows && !t.Open && !t.Invited.Contains(c.CharacterId)) { Notice(c, "Bàn này đang khóa. Nhập mã phòng để vào."); return; } if (t.Chairs.Count(q => q.Who is not null) >= Most) { Notice(c, "Bàn đã đủ bốn người."); return; } Quit(c);
        // A computer gives up its chair, also in the middle of a game: the newcomer goes on with its cards.
        if (t.Chairs.FirstOrDefault(q => q.Who is null) is { } bot) { (bot.Who, bot.Name, bot.Score, bot.Slept, bot.Gone, bot.Missing) = (c.CharacterId, c.Actor.Name, 0, 0, false, 0); (bot.Chips, bot.Net) = (null, 0); if (t.Playing && t.Deal!.Turn == bot.In) t.Left = Turn; } else t.Chairs.Add(new(c.CharacterId, c.Actor.Name)); Purse(t, c);
        foreach (var q in t.Chairs) if (q.Who is { } w && w != c.CharacterId && Find(w) is { } o) Notice(o, $"{c.Actor.Name} đã vào bàn."); t.Idle = 0; Tell(t);
    }
    private void Invite(Client c, CardTable t, Guid who)
    {
        if (Find(who) is not { } guest) { Notice(c, "Người này không có trong thành phố."); return; } if (guest.Muted.Contains(c.CharacterId) || t.Of(who) is not null) return; var now = DateTimeOffset.UtcNow; if (t.Asked.TryGetValue(who, out var last) && now - last < TimeSpan.FromSeconds(5)) return; t.Asked[who] = now; t.Invited.Add(who); guest.Send(new { t = "tlinvite", room = t.Id, from = c.Actor.Name }); Notice(c, $"Đã mời {guest.Actor.Name}.");
    }
    private void Leave(CardTable t, Chair chair)
    {
        var who = chair.Who!.Value; if (Find(who) is { } c) c.Send(new { t = "tl", room = (object?)null });
        // In a game the computer goes on with the cards, so that the others can finish.
        if (t.Playing && chair.In >= 0) (chair.Who, chair.Name) = (null, Name(t)); else t.Chairs.Remove(chair); if (t.Chairs.All(q => q.Who is null)) { Finish(t); tables.Remove(t.Id); changed = true; return; } if (t.Host == who) t.Host = t.Chairs.First(q => q.Who is not null).Who!.Value; Tell(t);
    }
    /// <summary>Reads the chips of somebody who has sat down, away from the loop.</summary>
    private void Purse(CardTable t, Client c) { var who = c.CharacterId; Later(async () => { var (chips, gift) = await stakes.SitAsync(who); return () => { if (t.Of(who) is not { } chair) return; chair.Chips = chips; if (gift && Find(who) is { } o) Notice(o, "Quà hôm nay: 1.000 chip để đánh bài."); Tell(t); }; }, () => { }); }
    private void Later(Func<Task<Action>> work, Action failed) => _ = Task.Run(async () => { try { done.Enqueue(await work()); } catch (Exception e) { logger.LogError(e, "Chips of a card table could not be moved"); done.Enqueue(failed); } });
    /// <summary>Everybody has gone in the middle of a game: the computers play it out at once, so that the chips on the table find their owners.</summary>
    private void Finish(CardTable t) { if (t.Deal is not { Over: false } d || t.Rounds.Count == 0) return; for (var k = 0; k < 600 && !d.Over; k++) if (Player.Choose(d, d.Turn, Random.Shared) is { } cards) d.Play(d.Turn, cards); else d.Pass(d.Turn); if (d.Over) Pay(t); }
    private static string Name(CardTable t) => Names.Where(n => t.Chairs.All(q => q.Name != $"{n} (máy)")).OrderBy(_ => Random.Shared.Next()).First() + " (máy)";

    private bool Start(CardTable t)
    {
        if (!t.Bots) t.Chairs.RemoveAll(q => q.Who is null); else while (t.Chairs.Count < Most) t.Chairs.Add(new(null, Name(t))); if (t.Chairs.Count < 2) return false; t.Idle = 0;
        var people = t.Chairs.Where(q => q.Who is not null).Select(q => q.Who!.Value).ToArray(); if (t.Stake == 0) { Shuffle(t); return true; } var held = (long)t.Stake * Risk; var game = Guid.NewGuid(); t.Dealing = true;
        Later(async () => { var (rounds, who, why) = await stakes.HoldAsync(people, held, game); return () => Dealt(t, people, held, rounds, who, why); }, () => { t.Dealing = false; foreach (var w in people) if (Find(w) is { } c) Notice(c, "Chưa chia được bài, thử lại nhé."); t.Left = Pause; }); return true;
    }
    /// <summary>The chips are set aside, or somebody has too few: then this table goes on for fun.</summary>
    private void Dealt(CardTable t, Guid[] people, long held, IReadOnlyDictionary<Guid, (Guid Round, long Chips)>? rounds, Guid who, string why)
    {
        t.Dealing = false; if (rounds is null) { var poor = t.Of(who)?.Name ?? "Có người"; t.Stake = 0; foreach (var w in people) if (Find(w) is { } c) Notice(c, w == who ? $"{why} Bàn chuyển sang chơi vui." : $"{poor} không đủ chip. Bàn chuyển sang chơi vui."); if (tables.ContainsKey(t.Id)) Start(t); return; }
        // Whoever left in the meantime has not played: their chips go back, and the others are dealt anew.
        if (!tables.ContainsKey(t.Id) || people.Any(w => t.Of(w) is null) || t.Chairs.Count < 2) { var back = people.Select(w => (w, rounds[w].Round, held, 0L, "Ván chưa chia, trả lại chip")).ToArray(); Later(async () => { await stakes.PayAsync(back); return () => { if (tables.ContainsKey(t.Id) && !t.Playing && !t.Dealing) Start(t); }; }, () => { }); return; }
        Shuffle(t); t.Held = held; foreach (var w in people) { var chair = t.Of(w)!; chair.Chips = rounds[w].Chips; t.Rounds[chair.In] = (w, rounds[w].Round); } if (t.Deal!.Over) Pay(t); Tell(t);
    }
    /// <summary>Hands the chips out after a game: also to somebody who has left, whose cards the computer played on.</summary>
    private void Pay(CardTable t)
    {
        var d = t.Deal!; if (t.Rounds.Count == 0) return; var net = CardStakes.Split(d.Points, t.Stake, t.Held); var all = t.Rounds.Select(r => (r.Value.Who, r.Value.Round, t.Held, net[r.Key], $"Tiến lên, hạng {d.Order.IndexOf(r.Key) + 1}/{d.Players}")).ToArray(); foreach (var q in t.Chairs) q.Net = q.In >= 0 && (q.Who is null || t.Rounds.TryGetValue(q.In, out var r) && r.Who == q.Who) ? net[q.In] : 0; t.Rounds.Clear();
        Later(async () => { var left = await stakes.PayAsync(all); return () => { foreach (var q in t.Chairs) if (q.Who is { } w && left.TryGetValue(w, out var chips)) q.Chips = chips; if (tables.ContainsKey(t.Id)) Tell(t); }; }, () => { });
    }
    private void Shuffle(CardTable t)
    {
        for (var k = 0; k < t.Chairs.Count; k++) { t.Chairs[k].In = k; t.Chairs[k].Net = 0; } t.Rounds.Clear(); t.Held = 0;
        // Whoever won begins the next game; when they are gone, the lowest card decides.
        t.Deal = new(t.Chairs.Count, t.Winner is { } w ? t.Chairs.FindIndex(q => q.Who == w) : t.First >= 0 && t.First < t.Chairs.Count && t.Chairs[t.First].Who is null ? t.First : -1, Random.Shared); t.Games++; After(t);
    }
    /// <summary>After everything that happens in a game: the clock of the next one, and points when it is over.</summary>
    private void After(CardTable t)
    {
        var d = t.Deal!; t.Told.AddRange(d.News); d.News.Clear(); if (d.Over) { foreach (var q in t.Chairs) if (q.In >= 0) q.Score += d.Points[q.In]; var first = t.Chairs.First(q => q.In == d.Order[0]); t.Winner = first.Who; t.First = t.Chairs.IndexOf(first); t.Left = Pause * pace; Pay(t); } else { t.Left = Turn; t.Think = (0.9 + Random.Shared.NextDouble() * 0.9 + (d.On is null ? 0.4 : 0)) * pace; } Tell(t); t.Told.Clear();
    }
    private void Keep(CardTable t, double dt)
    {
        foreach (var q in t.Chairs.ToArray()) if (q.Who is { } who) { if (Find(who) is not null) { q.Missing = 0; if (q.Gone) { q.Gone = false; Tell(t); } } else if ((q.Missing += dt) > Forget || !t.Playing && q.Missing > Lost * 3) { Leave(t, q); if (!tables.ContainsKey(t.Id)) return; } else if (q.Missing > Lost && !q.Gone) { q.Gone = true; Tell(t); } }
        if (t.Dealing) return; if (t.Deal is not { } d) { if ((t.Idle += dt) > Unused) foreach (var q in t.Chairs.ToArray()) if (q.Who is { } w) { if (Find(w) is { } c) Notice(c, "Bàn bài đóng vì lâu quá chưa chia bài."); Leave(t, q); } return; }
        t.Left -= dt; if (d.Over)
        {
            // The next game begins by itself, unless everybody has fallen asleep.
            if (t.Left > 0) return; if (t.Chairs.All(q => q.Away)) { foreach (var q in t.Chairs.ToArray()) if (q.Who is not null) Leave(t, q); return; } if (!Start(t)) { t.Deal = null; foreach (var q in t.Chairs) q.In = -1; Tell(t); } return;
        }
        var chair = t.Chairs.First(q => q.In == d.Turn); t.Think -= dt; if (chair.Away) { if (t.Think > 0) return; } else if (t.Left > 0) return; else chair.Slept++;
        if (Player.Choose(d, d.Turn, Random.Shared) is { } cards && (chair.Away || d.On is null)) d.Play(d.Turn, cards); else d.Pass(d.Turn); After(t);
    }

    /// <summary>The table as one of them sees it: their own cards, of the others only how many. After the game everybody shows what is left.</summary>
    private void Tell(CardTable t, Client? only = null)
    {
        changed = true; var d = t.Deal; foreach (var (me, seat) in t.Chairs.Select((q, k) => (q, k)).ToArray()) if (me.Who is { } who && Find(who) is { } c && (only is null || only == c)) c.Send(new
        {
            t = "tl", room = new
            {
                t.Id, t.Code, t.Host, t.Open, t.Bots, t.Games, t.Stake, stakes = Stakes, held = (long)t.Stake * Risk, chips = me.Chips, dealing = t.Dealing, phase = d is null ? "wait" : d.Over ? "over" : "play", me = seat, left = d is null ? 0 : Math.Round(t.Left, 1), limit = d is { Over: true } ? Pause : Turn, turn = d is { Over: false } ? t.Chairs.FindIndex(q => q.In == d.Turn) : -1, must = d is not null && me.In == d.Turn ? d.Must : -1, white = d?.White,
                hand = d is not null && me.In >= 0 ? d.Hands[me.In] : [], pile = d?.Pile ?? [], owner = d is { Owner: >= 0 } ? t.Chairs.FindIndex(q => q.In == d.Owner) : -1,
                seats = t.Chairs.Select(q => new { q.Who, q.Name, q.Score, q.Net, bot = q.Who is null, away = q.Who is not null && q.Away, count = d is not null && q.In >= 0 ? d.Hands[q.In].Count : 0, plays = q.In >= 0 && d is not null, passed = d is { Over: false } && q.In >= 0 && d.Passed[q.In], place = d is not null && q.In >= 0 ? d.Order.IndexOf(q.In) + 1 : 0, stuck = d is not null && d.Stuck.Contains(q.In), won = d is { Over: true } && q.In >= 0 ? d.Points[q.In] : (int?)null, rest = d is { Over: true } && q.In >= 0 ? d.Hands[q.In] : null })
            },
            news = t.Told.Select(n => new { what = n.What, seat = t.Chairs.FindIndex(q => q.In == n.Seat), amount = n.Amount, other = n.Other < 0 ? -1 : t.Chairs.FindIndex(q => q.In == n.Other), text = n.Text })
        });
    }
}
