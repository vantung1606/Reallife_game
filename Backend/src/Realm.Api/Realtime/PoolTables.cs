using Dapper;
using Npgsql;
using Realm.Domain.Billiards;

namespace Realm.Api.Realtime;

/// <summary>Client intent sent to a billiards table over WebSocket ("bi").</summary>
public sealed record PoolMove(string What, int N = 0, string Text = "", double Angle = 0, double Power = 0, double X = 0, double Z = 0);

public sealed class PoolSeat(Guid? who, string name, int botLevel = -1)
{
    public Guid? Who = who;
    public string Name = name;
    public int BotLevel = botLevel;
    public int Wins;
    public bool Again;
    public double Missing;
}

/// <summary>One physical pool table on a specific floor of the multi-floor Billiards Club.</summary>
public sealed class BilliardTable(int id, int floor, string tier, int cloth)
{
    public int Id { get; } = id;
    public int Floor { get; } = floor;
    public string Tier { get; } = tier;
    public int Cloth { get; } = cloth;
    public PoolSeat?[] Sides { get; } = [null, null];
    public HashSet<Guid> Invited { get; } = [];
    public HashSet<Guid> Spectators { get; } = [];
    public Dictionary<Guid, DateTimeOffset> Asked { get; } = [];
    public PoolMatch? Match;
    public int BotLevel = -1;
    public bool Saved;
    public double Left, Busy, Think, Waits, OverFor;
    public bool Playing => Match is { Over: false };
    public int SideOf(Guid who) => Sides[0]?.Who == who ? 0 : Sides[1]?.Who == who ? 1 : -1;
    public string Phase => Match is null ? (Sides[0] is not null || Sides[1] is not null ? "wait" : "free") : Match.Over ? "over" : "play";
}

/// <summary>Authoritative real-time hub for the 13 physical 8-ball tables across all 4 floors of the Billiards Club. Completed matches are persisted asynchronously for feats, weekly quests, and PvP rankings.</summary>
public sealed class PoolTables(NpgsqlDataSource? source = null, ILogger<PoolTables>? logger = null)
{
    public const double TurnSeconds = 45, WaitLimit = 180, OverLimit = 90, GoneLimit = 12;
    private static readonly string[] BotNames = ["Chú Ba (dễ)", "Anh Hùng (vừa)", "Cao thủ Minh (khó)"];
    public static readonly string[] Words = ["Cơ đẹp!", "Gần trúng!", "Hay quá!", "Đỏ vậy!", "Tính kỹ ghê", "Ván nữa nhé!"];

    /// <summary>Static table catalogue matching the physical pooltable stations generated across floors 0–3 of the Billiards Club.</summary>
    public static readonly (int Id, int Floor, string Tier, int Cloth)[] Layout =
    [
        (1, 0, "Sảnh Bar", 0), (2, 0, "Sảnh Bar", 0), (3, 0, "Sảnh Bar", 0),
        (4, 1, "Phổ thông", 0), (5, 1, "Phổ thông", 0), (6, 1, "Phổ thông", 0), (7, 1, "Phổ thông", 0),
        (8, 2, "Đấu hạng", 1), (9, 2, "Đấu hạng", 1), (10, 2, "Đấu hạng", 1), (11, 2, "Đấu hạng", 1),
        (12, 3, "VIP", 2), (13, 3, "VIP", 2),
    ];

    private readonly BilliardTable[] tables = [.. Layout.Select(x => new BilliardTable(x.Id, x.Floor, x.Tier, x.Cloth))];
    private IReadOnlyCollection<Client> around = [];
    private bool dirty = true;
    private byte[] cachedList = [];
    private double lastListAt;

    public IReadOnlyList<BilliardTable> Tables => tables;
    public BilliardTable? Get(int id) => tables.FirstOrDefault(t => t.Id == id);
    public BilliardTable? OfPlayer(Guid who) => tables.FirstOrDefault(t => t.SideOf(who) >= 0);
    public BilliardTable? Watching(Guid who) => tables.FirstOrDefault(t => t.Spectators.Contains(who));
    private Client? Find(Guid who) => around.FirstOrDefault(c => c.CharacterId == who && !c.Gone);
    private static void Notice(Client c, string text) => c.Send(new { t = "notice", text });

    public void Greet(Client c)
    {
        c.Send(Overview());
        if (OfPlayer(c.CharacterId) is { } tb)
        {
            var seat = tb.Sides[tb.SideOf(c.CharacterId)]!;
            seat.Missing = 0;
            SendRoom(tb, c);
        }
        else c.Send(new { t = "biroom", room = (object?)null });
    }

    public void Tick(IReadOnlyCollection<Client> clients, double dt)
    {
        around = clients;
        foreach (var c in clients)
            while (c.PoolMoves.TryDequeue(out var m))
                if (!c.Gone) Handle(c, m);

        foreach (var tb in tables) Keep(tb, dt);

        lastListAt += dt;
        if (dirty && lastListAt >= 0.25)
        {
            dirty = false; lastListAt = 0;
            var packed = WorldServer.Pack(Overview());
            if (!packed.AsSpan().SequenceEqual(cachedList))
            {
                cachedList = packed;
                foreach (var c in clients) if (!c.Gone) c.Send(packed);
            }
        }
    }

    public void Leave(Client c)
    {
        if (Watching(c.CharacterId) is { } wt)
        {
            wt.Spectators.Remove(c.CharacterId);
            c.Send(new { t = "biroom", room = (object?)null });
        }
        if (OfPlayer(c.CharacterId) is not { } tb) return;
        var side = tb.SideOf(c.CharacterId);
        if (tb.Playing)
        {
            tb.Match!.GiveUp(side);
            RecordMatch(tb, true);
            tb.OverFor = 0;
            BroadcastRoom(tb);
        }
        tb.Sides[side] = null;
        if (tb.Sides[0] is { Who: null } || tb.Sides[1] is { Who: null })
        {
            // Bot leaves immediately once its human opponent steps away.
            Reset(tb);
        }
        else if (tb.Sides[0] is null && tb.Sides[1] is null)
        {
            Reset(tb);
        }
        else
        {
            BroadcastRoom(tb);
        }
        c.Send(new { t = "biroom", room = (object?)null });
        dirty = true;
    }

    private void Handle(Client c, PoolMove m)
    {
        switch (m.What)
        {
            case "list": c.Send(Overview()); return;
            case "open": Open(c, m.N, m.Text); return;
            case "join": Join(c, m.N); return;
            case "watch": Watch(c, m.N); return;
            case "leave": Leave(c); return;
        }

        if (OfPlayer(c.CharacterId) is not { } tb) return;
        var side = tb.SideOf(c.CharacterId);
        switch (m.What)
        {
            case "place" when tb.Playing && tb.Busy <= 0:
                if (tb.Match!.PlaceCue(side, m.X, m.Z)) BroadcastRoom(tb);
                break;
            case "shoot" when tb.Playing && tb.Busy <= 0:
                if (tb.Match!.Turn != side) { Notice(c, "Chưa tới lượt bạn."); return; }
                var report = tb.Match.Shoot(side, m.Angle, m.Power, m.X, m.Z);
                if (report is null) return;
                AfterShot(tb, report);
                break;
            case "again" when tb.Match is { Over: true }:
                tb.Sides[side]!.Again = true;
                if (tb.BotLevel >= 0 || tb.Sides.All(s => s is { Again: true }))
                    StartMatch(tb);
                else
                {
                    NotifyOthers(tb, c.CharacterId, $"{c.Actor.Name} muốn đánh ván mới.");
                    BroadcastRoom(tb);
                }
                break;
            case "invite" when Guid.TryParse(m.Text, out var who):
                Invite(c, tb, who);
                break;
            case "say" when m.N >= 0 && m.N < Words.Length:
                SendToTable(tb, new { t = "bisay", seat = side, n = m.N });
                break;
        }
    }

    private bool Free(Client c)
    {
        if (OfPlayer(c.CharacterId) is not null) { Notice(c, "Bạn đang chơi ở một bàn bi-a rồi."); return false; }
        if (c.Pitch is not null || c.Race is not null || c.Rally is not null || c.Shift is not null || c.Cuffed) { Notice(c, "Bạn đang bận việc khác, xong rồi vào chơi bi-a nhé."); return false; }
        if (c.Actor.Motion is "drive" or "bike") { Notice(c, "Hãy xuống xe trước khi vào quán bi-a."); return false; }
        return true;
    }

    private void Open(Client c, int tableId, string mode)
    {
        if (!Free(c)) return;
        var tb = Get(tableId) ?? tables.FirstOrDefault(t => t.Phase == "free");
        if (tb is null) { Notice(c, "Hiện cả 4 tầng đều kín bàn. Bạn thử xem trực tiếp nhé!"); return; }
        if (tb.Phase != "free") { Notice(c, $"Bàn {tb.Id} đang có người chơi. Hãy chọn bàn trống khác hoặc xem trực tiếp!"); return; }
        LeaveSpectator(c);

        tb.Invited.Clear(); tb.Waits = 0; tb.OverFor = 0;
        tb.Sides[0] = new(c.CharacterId, c.Actor.Name);
        if (mode.StartsWith("bot:") && int.TryParse(mode.AsSpan(4), out var lvl))
        {
            lvl = Math.Clamp(lvl, 0, 2);
            tb.BotLevel = lvl;
            tb.Sides[1] = new(null, BotNames[lvl], lvl);
            StartMatch(tb);
        }
        else
        {
            tb.BotLevel = -1;
            tb.Sides[1] = null;
            BroadcastRoom(tb);
        }
        dirty = true;
    }

    private void Join(Client c, int tableId)
    {
        if (!Free(c)) return;
        if (Get(tableId) is not { } tb) { Notice(c, "Bàn này không tồn tại."); return; }
        if (tb.Phase != "wait" || tb.Sides[0] is null || tb.Sides[1] is not null) { Notice(c, "Bàn này hiện không còn chỗ trống."); return; }
        LeaveSpectator(c);
        tb.Sides[1] = new(c.CharacterId, c.Actor.Name);
        tb.BotLevel = -1;
        NotifyOthers(tb, c.CharacterId, $"{c.Actor.Name} đã vào Bàn {tb.Id}!");
        StartMatch(tb);
        dirty = true;
    }

    private void Watch(Client c, int tableId)
    {
        if (Get(tableId) is not { } tb) return;
        if (OfPlayer(c.CharacterId) is not null) return;
        LeaveSpectator(c);
        tb.Spectators.Add(c.CharacterId);
        SendRoom(tb, c);
    }

    private void LeaveSpectator(Client c)
    {
        if (Watching(c.CharacterId) is { } old) old.Spectators.Remove(c.CharacterId);
    }

    private void Invite(Client c, BilliardTable tb, Guid who)
    {
        if (who == c.CharacterId || tb.Invited.Count >= 16) return;
        if (Find(who) is not { } guest) { Notice(c, "Người này không có trong thành phố."); return; }
        if (guest.Muted.Contains(c.CharacterId) || OfPlayer(who) is not null) return;
        var now = DateTimeOffset.UtcNow;
        if (tb.Asked.TryGetValue(who, out var last) && now - last < TimeSpan.FromSeconds(5)) return;
        tb.Asked[who] = now;
        tb.Invited.Add(who);
        guest.Send(new { t = "biinvite", table = tb.Id, floor = tb.Floor + 1, from = c.Actor.Name });
        Notice(c, $"Đã mời {guest.Actor.Name} tới Bàn {tb.Id} (Tầng {tb.Floor + 1}).");
    }

    private void StartMatch(BilliardTable tb)
    {
        foreach (var s in tb.Sides) if (s is not null) s.Again = false;
        var first = Random.Shared.Next(tb.BotLevel >= 0 ? 1 : 2); // Player always breaks first against AI for instant fun.
        tb.Match = new(Random.Shared, first);
        tb.Saved = false;
        tb.Left = TurnSeconds;
        tb.Busy = 0;
        tb.Think = 1.0;
        tb.OverFor = 0;
        BroadcastRoom(tb);
        dirty = true;
    }

    private void AfterShot(BilliardTable tb, ShotReport r)
    {
        var dur = r.Frames.Count > 0 ? r.Frames[^1].T : 0;
        tb.Busy = Math.Clamp(dur + 0.35, 0.5, 9.5);
        tb.Left = TurnSeconds;
        tb.Think = 0.95 + Random.Shared.NextDouble() * 0.55;
        if (r.Winner >= 0 && tb.Sides[r.Winner] is { } w) w.Wins++;
        if (r.Winner >= 0) RecordMatch(tb, false);
        SendToTable(tb, new
        {
            t = "bishot",
            table = tb.Id,
            shooter = r.Shooter,
            angle = Math.Round(r.Angle, 4),
            power = Math.Round(r.Power, 3),
            firstHit = r.FirstHit,
            pocketed = r.Pocketed,
            scratched = r.Scratched,
            foul = r.Foul,
            note = r.Note,
            kept = r.KeptTurn,
            winner = r.Winner,
            frames = r.Frames.Select(f => new object[] { f.T, f.Balls }),
            pockets = r.PockEvents.Select(p => new object[] { p.T, p.Ball, p.Pocket })
        });
        BroadcastRoom(tb);
        dirty = true;
    }

    private void Keep(BilliardTable tb, double dt)
    {
        if (tb.Phase == "free") return;
        for (var i = 0; i < 2; i++)
        {
            if (tb.Sides[i] is not { Who: { } who } s) continue;
            if (Find(who) is not null) { s.Missing = 0; continue; }
            if ((s.Missing += dt) > GoneLimit)
            {
                if (tb.Playing) { tb.Match!.GiveUp(i); RecordMatch(tb, true); tb.OverFor = 0; BroadcastRoom(tb); }
                tb.Sides[i] = null;
                if (tb.Sides[0] is null && tb.Sides[1] is null || tb.BotLevel >= 0) { Reset(tb); return; }
                dirty = true;
            }
        }

        if (tb.Phase == "wait")
        {
            if ((tb.Waits += dt) > WaitLimit)
            {
                foreach (var s in tb.Sides) if (s?.Who is { } w && Find(w) is { } c) { Notice(c, $"Bàn {tb.Id} tự đóng vì chờ lâu."); c.Send(new { t = "biroom", room = (object?)null }); }
                Reset(tb);
            }
            return;
        }

        if (tb.Match is not { } m) return;
        if (tb.Busy > 0) { tb.Busy = Math.Max(0, tb.Busy - dt); return; }

        if (m.Over)
        {
            if ((tb.OverFor += dt) > OverLimit)
            {
                foreach (var s in tb.Sides) if (s?.Who is { } w && Find(w) is { } c) c.Send(new { t = "biroom", room = (object?)null });
                Reset(tb);
            }
            return;
        }

        var turnSeat = tb.Sides[m.Turn];
        if (turnSeat is null) return;
        if (turnSeat.Who is null)
        {
            if ((tb.Think -= dt) > 0) return;
            var plan = PoolBot.Choose(m, m.Turn, turnSeat.BotLevel, Random.Shared);
            if (m.BallInHand && plan.PlaceX is { } px && plan.PlaceZ is { } pz) m.PlaceCue(m.Turn, px, pz);
            var rep = m.Shoot(m.Turn, plan.Angle, plan.Power, plan.SpinX, plan.SpinY);
            if (rep is not null) AfterShot(tb, rep);
            return;
        }

        if ((tb.Left -= dt) <= 0)
        {
            // Auto-shoot safely or pass turn on timeout so matches never deadlock.
            m.GiveUp(m.Turn);
            RecordMatch(tb, true);
            NotifyOthers(tb, Guid.Empty, $"{turnSeat.Name} hết giờ.");
            BroadcastRoom(tb);
            dirty = true;
        }
    }

    private void Reset(BilliardTable tb)
    {
        foreach (var w in tb.Spectators.ToArray()) if (Find(w) is { } c) c.Send(new { t = "biroom", room = (object?)null });
        tb.Spectators.Clear();
        tb.Invited.Clear();
        tb.Sides[0] = tb.Sides[1] = null;
        tb.Match = null;
        tb.Saved = false;
        tb.BotLevel = -1;
        tb.Busy = tb.Left = tb.Waits = tb.OverFor = 0;
        dirty = true;
    }

    private void RecordMatch(BilliardTable tb, bool givenUp)
    {
        if (source is null || tb.Saved || tb.Match is not { Over: true } m || m.Winner < 0) return;
        var a = tb.Sides[0]; var b = tb.Sides[1];
        if (a?.Who is null && b?.Who is null) return;
        tb.Saved = true;
        var (tableId, floor, ca, cb, na, nb, winner, shots) = (tb.Id, tb.Floor, a?.Who, b?.Who, a?.Name ?? "Bot", b?.Name ?? "Bot", m.Winner, m.Shots);
        _ = Task.Run(async () =>
        {
            try
            {
                await using var db = await source.OpenConnectionAsync();
                await db.ExecuteAsync("INSERT INTO pool_matches(table_id, floor, character_a, character_b, name_a, name_b, winner, given_up, shots) VALUES (@tableId, @floor, @ca, @cb, @na, @nb, @winner, @givenUp, @shots)",
                    new { tableId, floor, ca, cb, na, nb, winner, givenUp, shots = Math.Min(short.MaxValue, shots) });
            }
            catch (Exception e) { logger?.LogWarning(e, "Pool match on table {Table} could not be saved", tableId); }
        });
    }

    private void NotifyOthers(BilliardTable tb, Guid skip, string text)
    {
        foreach (var s in tb.Sides)
            if (s?.Who is { } w && w != skip && Find(w) is { } o) Notice(o, text);
    }

    private void SendToTable(BilliardTable tb, object msg)
    {
        var packed = WorldServer.Pack(msg);
        foreach (var s in tb.Sides)
            if (s?.Who is { } w && Find(w) is { } c) c.Send(packed);
        foreach (var w in tb.Spectators)
            if (Find(w) is { } c) c.Send(packed);
    }

    private object Overview() => new
    {
        t = "bilist",
        tables = tables.Select(tb => new
        {
            id = tb.Id,
            floor = tb.Floor,
            tier = tb.Tier,
            cloth = tb.Cloth,
            phase = tb.Phase,
            names = tb.Sides.Select(s => s?.Name).ToArray(),
            spectators = tb.Spectators.Count
        })
    };

    private void BroadcastRoom(BilliardTable tb)
    {
        foreach (var s in tb.Sides)
            if (s?.Who is { } w && Find(w) is { } c) SendRoom(tb, c);
        foreach (var w in tb.Spectators)
            if (Find(w) is { } c) SendRoom(tb, c);
    }

    private void SendRoom(BilliardTable tb, Client c)
    {
        var m = tb.Match;
        c.Send(new
        {
            t = "biroom",
            room = new
            {
                id = tb.Id,
                floor = tb.Floor,
                tier = tb.Tier,
                cloth = tb.Cloth,
                phase = tb.Phase,
                me = tb.SideOf(c.CharacterId),
                bot = tb.BotLevel,
                busy = Math.Round(tb.Busy, 2),
                left = Math.Round(Math.Max(0, tb.Left), 1),
                limit = TurnSeconds,
                seats = tb.Sides.Select(s => s is null ? null : new { name = s.Name, bot = s.Who is null, wins = s.Wins, again = s.Again }).ToArray(),
                spectators = tb.Spectators.Count,
                match = m is null ? null : new
                {
                    turn = m.Turn,
                    groups = m.Groups,
                    left = new[] { m.Remaining(0), m.Remaining(1) },
                    isBreak = m.IsBreak,
                    ballInHand = m.BallInHand,
                    breakScratch = m.BreakScratch,
                    over = m.Over,
                    winner = m.Winner,
                    shots = m.Shots,
                    status = m.Status,
                    balls = m.Balls.Select(b => new object[] { b.Id, Math.Round(b.X, 4), Math.Round(b.Z, 4), b.Sunk ? 1 : 0 }).ToArray()
                }
            }
        });
    }
}
