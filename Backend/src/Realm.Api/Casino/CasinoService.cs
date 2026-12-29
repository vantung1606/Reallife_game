using System.Security.Cryptography;
using System.Text.Json;
using Dapper;
using Npgsql;
using Realm.Api.Characters;
using Realm.Api.Common;
using Realm.Api.Realtime;
using Realm.Domain;
using Rules = Realm.Domain.Casino;

namespace Realm.Api.Casino;

public sealed record CasinoStake(string On, long Chips);
public sealed record CasinoPlay(string Game, CasinoStake[]? Bets);
public sealed record CasinoMove(string Do, long Bet = 0);

/// <summary>The casino of the city. Chips are free every day and lead nowhere: no money or diamonds buy them, and they buy nothing. All luck is drawn here from the system's own source of randomness, and every round is written down.</summary>
public sealed class CasinoService(NpgsqlDataSource source, WorldServer world, ILogger<CasinoService> logger) : BackgroundService
{
    private const string Today = "(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date"; private const int Think = 25; private static readonly JsonSerializerOptions web = new(JsonSerializerDefaults.Web);
    private static int Next(int below) => RandomNumberGenerator.GetInt32(below);
    private readonly SemaphoreSlim gate = new(1, 1); private readonly Dictionary<Guid, (Guid Round, Blackjack Hand)> hands = []; private readonly List<Table> tables = [];

    /// <summary>One poker table: up to four people of the game; neighbours take the free chairs while a hand is played.</summary>
    private sealed class Table { public readonly List<(Guid Character, Guid User, string Name)> Guests = []; public readonly Dictionary<Guid, Guid> Rounds = []; public readonly HashSet<Guid> Ready = []; public PokerHand? Hand; public DateTime Due; public bool Settled = true; public int First; }
    private static readonly (string Name, double Nerve)[] neighbours = [("Chú Bình", 0.1), ("Cô Mai", 0.2), ("Ông Phúc", 0.05), ("Chị Vy", 0.3), ("Anh Khoa", 0.4)];

    // ---- Chips -------------------------------------------------------------------------------------------------------------
    private sealed record Account { public long Balance { get; init; } public bool Gifted { get; init; } public int Played { get; init; } public long Net { get; init; } }
    private static Task<Account> AccountAsync(NpgsqlConnection db, Guid me) => db.QuerySingleAsync<Account>($"SELECT coalesce(c.balance, 0) AS balance, coalesce(c.gifted_on = {Today}, false) AS gifted, coalesce(r.n, 0)::int AS played, coalesce(r.net, 0)::bigint AS net FROM (SELECT @me AS id) q LEFT JOIN casino_chips c ON c.character_id = q.id LEFT JOIN LATERAL (SELECT count(*) AS n, sum(coalesce(payout, 0) - bet) AS net FROM casino_rounds WHERE character_id = q.id AND played_at >= {Today}::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh') r ON true", new { me });
    private void Here(Guid me) { if (world.RoomOf(me) != "casino") throw AppException.Conflict("not_here", "Hãy vào trong casino đã."); }
    public async Task<object> LookAsync(Guid user, Guid me)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, user, me); var a = await AccountAsync(db, me); var past = (await db.QueryAsync<(string Game, long Bet, long? Payout, string Detail, DateTime PlayedAt)>("SELECT game, bet, payout, detail::text, played_at FROM casino_rounds WHERE character_id = @me ORDER BY played_at DESC LIMIT 40", new { me })).ToArray();
        await gate.WaitAsync(); try { return new { chips = a.Balance, gift = new { amount = Rules.Gift, ready = !a.Gifted }, a.Played, a.Net, limits = new { least = Rules.Least, most = Rules.Most, rounds = Rules.RoundsADay, bets = Rules.MostBets }, reel = Rules.Reel.Select(r => r.Name), slot = Rules.Slot, roulette = Rules.Roulette, dice = Rules.Dice, blackjack = new { wins = Blackjack.Wins, ties = Blackjack.Ties, @return = Blackjack.Return }, stake = PokerHand.Stake, reserve = PokerHand.Reserve, history = past.Select(p => new { game = p.Game, bet = p.Bet, payout = p.Payout, detail = JsonDocument.Parse(p.Detail).RootElement, at = p.PlayedAt }), hand = hands.TryGetValue(me, out var h) ? View(h.Hand) : null, poker = TableOf(me) is { } t ? View(t, me) : null }; } finally { gate.Release(); }
    }
    public async Task GiftAsync(Guid user, Guid me)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, user, me); Here(me);
        if (await db.ExecuteAsync($"INSERT INTO casino_chips(character_id, balance, gifted_on) VALUES (@me, @Gift, {Today}) ON CONFLICT (character_id) DO UPDATE SET balance = casino_chips.balance + @Gift, gifted_on = {Today} WHERE casino_chips.gifted_on IS DISTINCT FROM {Today}", new { me, Rules.Gift }) == 0) throw AppException.Conflict("gifted", "Hôm nay bạn đã nhận chip rồi. Mai quay lại nhé.");
    }
    /// <summary>Takes the chips and opens a round, or returns null when this key has played already. Everything about chips happens under the lock on the player's row.</summary>
    internal static async Task<Guid?> StakeAsync(NpgsqlConnection db, Guid me, string game, long bet, string key)
    {
        await db.ExecuteAsync("INSERT INTO casino_chips(character_id) VALUES (@me) ON CONFLICT DO NOTHING; SELECT 1 FROM casino_chips WHERE character_id = @me FOR UPDATE", new { me }); if (await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM casino_rounds WHERE character_id = @me AND key = @key)", new { me, key })) return null; var a = await AccountAsync(db, me);
        if (a.Played >= Rules.RoundsADay) throw AppException.Conflict("day_limit", $"Bạn đã chơi đủ {Rules.RoundsADay} ván hôm nay. Nghỉ một chút, mai chơi tiếp nhé."); if (a.Balance < bet) throw AppException.Conflict("no_chips", $"Cần {bet} chip, bạn còn {a.Balance}.");
        await db.ExecuteAsync("UPDATE casino_chips SET balance = balance - @bet WHERE character_id = @me", new { me, bet }); return await db.ExecuteScalarAsync<Guid>("INSERT INTO casino_rounds(character_id, key, game, bet) VALUES (@me, @key, @game, @bet) RETURNING id", new { me, key, game, bet });
    }
    /// <summary>Closes a round once: writes down what happened and hands out the chips.</summary>
    internal static async Task CloseAsync(NpgsqlConnection db, Guid round, long bet, long payout, object detail) => await db.ExecuteAsync("WITH r AS (UPDATE casino_rounds SET bet = @bet, payout = @payout, detail = @detail::jsonb, finished_at = now() WHERE id = @round AND payout IS NULL RETURNING character_id) UPDATE casino_chips c SET balance = balance + @payout FROM r WHERE c.character_id = r.character_id", new { round, bet, payout, detail = JsonSerializer.Serialize(detail, web) });
    private static void Key(string key) { if (key.Length is < 8 or > 90) throw AppException.Invalid("Header 'Idempotency-Key' must have 8-90 characters."); }
    private static void Fits(long bet) { if (bet is < Rules.Least or > Rules.Most) throw AppException.Invalid($"Đặt từ {Rules.Least} đến {Rules.Most} chip."); }

    // ---- Machine, roulette and dice: one question, one answer ---------------------------------------------------------------
    public async Task<object> PlayAsync(Guid user, Guid me, CasinoPlay play, string key)
    {
        Key(key); await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, user, me); Here(me); var bets = play.Bets ?? []; if (play.Game is not ("slot" or "roulette" or "dice") || bets.Length is 0 or > Rules.MostBets || bets.Any(b => b?.On is null || b.Chips < Rules.Least) || play.Game == "slot" && bets.Length != 1 || bets.DistinctBy(b => b.On).Count() != bets.Length) throw AppException.Invalid("Cược không hợp lệ.");
        foreach (var b in bets) if (b.Chips > Rules.Most) Fits(b.Chips); var bet = bets.Sum(b => b.Chips); Fits(bet); if (play.Game == "roulette" && bets.Any(b => Rules.RoulettePays(b.On, 0) is null) || play.Game == "dice" && bets.Any(b => Rules.DicePays(b.On, [1, 2, 3]) is null)) throw AppException.Invalid("Không có ô cược này.");
        await using var tx = await db.BeginTransactionAsync();
        if (await StakeAsync(db, me, play.Game, bet, key) is { } round)
        {
            int[] drawn = play.Game switch { "slot" => Rules.Spin(Next), "roulette" => [Next(37)], _ => [Next(6) + 1, Next(6) + 1, Next(6) + 1] };
            var won = play.Game switch { "slot" => bet * Rules.SlotPays(drawn), "roulette" => bets.Sum(b => b.Chips * Rules.RoulettePays(b.On, drawn[0])!.Value), _ => bets.Sum(b => b.Chips * Rules.DicePays(b.On, drawn)!.Value) }; await CloseAsync(db, round, bet, won, new { drawn, bets });
        }
        await tx.CommitAsync(); var r = await db.QuerySingleAsync<(long Bet, long Payout, string Detail)>("SELECT bet, payout, detail::text FROM casino_rounds WHERE character_id = @me AND key = @key", new { me, key }); return new { bet = r.Bet, payout = r.Payout, detail = JsonDocument.Parse(r.Detail).RootElement, chips = (await AccountAsync(db, me)).Balance };
    }

    // ---- Blackjack ------------------------------------------------------------------------------------------------------------
    /// <summary>The dealer's second card stays hidden until the hand is over.</summary>
    private static object View(Blackjack h) => new { mine = h.Mine, dealer = h.Over ? h.Dealer : h.Dealer.Take(1), sum = Rules.Count(h.Mine).Sum, dealerSum = Rules.Count(h.Over ? h.Dealer : h.Dealer.Take(1)).Sum, bet = h.Bet, over = h.Over, pays = h.Pays, result = h.Result, canDouble = h.CanDouble };
    public async Task<object> BlackjackAsync(Guid user, Guid me, CasinoMove m, string key)
    {
        Key(key); await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, user, me); Here(me); await gate.WaitAsync();
        try
        {
            if (m.Do == "deal")
            {
                if (hands.TryGetValue(me, out var open)) return new { hand = View(open.Hand), chips = (await AccountAsync(db, me)).Balance }; Fits(m.Bet); await using var tx = await db.BeginTransactionAsync(); if (await StakeAsync(db, me, "blackjack", m.Bet, key) is not { } round) throw AppException.Conflict("repeated", "Ván này đã chơi rồi."); var h = new Blackjack(Rules.Deck(Next), m.Bet);
                if (h.Over) await CloseAsync(db, round, h.Bet, h.Pays, Told(h)); await tx.CommitAsync(); if (!h.Over) hands[me] = (round, h); return new { hand = View(h), chips = (await AccountAsync(db, me)).Balance };
            }
            if (!hands.TryGetValue(me, out var now)) throw AppException.Conflict("no_hand", "Bạn chưa vào ván nào.");
            switch (m.Do)
            {
                case "hit": now.Hand.Hit(); break;
                case "stand": now.Hand.Stand(); break;
                case "double":
                    if (!now.Hand.CanDouble) throw AppException.Conflict("too_late", "Chỉ gấp đôi được khi còn hai lá."); if (await db.ExecuteAsync("UPDATE casino_chips SET balance = balance - @Bet WHERE character_id = @me AND balance >= @Bet", new { me, now.Hand.Bet }) == 0) throw AppException.Conflict("no_chips", "Bạn không đủ chip để gấp đôi."); await db.ExecuteAsync("UPDATE casino_rounds SET bet = bet * 2 WHERE id = @Round", new { now.Round }); now.Hand.Double(); break;
                default: throw AppException.Invalid("Unknown move.");
            }
            if (now.Hand.Over) { hands.Remove(me); await CloseAsync(db, now.Round, now.Hand.Bet, now.Hand.Pays, Told(now.Hand)); } return new { hand = View(now.Hand), chips = (await AccountAsync(db, me)).Balance };
        }
        finally { gate.Release(); }
    }
    private static object Told(Blackjack h) => new { mine = h.Mine, dealer = h.Dealer, result = h.Result };

    // ---- Poker ----------------------------------------------------------------------------------------------------------------
    private Table? TableOf(Guid me) => tables.Find(t => t.Guests.Any(g => g.Character == me));
    private static object View(Table t, Guid me)
    {
        var h = t.Hand; var mine = h?.Seats.Find(s => s.Human == me); var turn = h is { Over: false } ? h.Current : null; var shown = h is { Over: true } && h.Seats.Count(s => !s.Folded) > 1;
        return new
        {
            guests = t.Guests.Select(g => new { g.Name, me = g.Character == me, ready = t.Ready.Contains(g.Character) }), wait = Math.Max(0, (int)Math.Ceiling((t.Due - DateTime.UtcNow).TotalSeconds)), playing = mine is not null, ready = t.Ready.Contains(me),
            hand = h is null ? null : new { board = h.Board, pot = h.Pot, stage = PokerHand.Stages[h.Stage], over = h.Over, myTurn = turn is not null && turn.Human == me, toCall = mine is null ? 0 : Math.Max(0, h.Bet - mine.Round), canRaise = h.CanRaise, step = PokerHand.Steps[Math.Min(3, h.Stage)], rank = mine is not null && h.Board.Count >= 3 ? PokerHand.Ranks[(int)(PokerHand.Value([.. mine.Cards, .. h.Board]) >> 20)] : null, seats = h.Seats.Select(s => new { s.Name, me = s.Human == me, human = s.Human is not null, cards = s.Human == me || shown && !s.Folded ? s.Cards : [-1, -1], s.Put, s.Folded, turn = s == turn, s.Last, s.Won }) }
        };
    }
    private void Tell(Table t) { foreach (var g in t.Guests) world.Tell(g.Character, new { t = "poker", table = View(t, g.Character) }); }
    public async Task<object?> PokerAsync(Guid user, Guid me, CasinoMove m)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, user, me); if (m.Do != "leave") Here(me); await gate.WaitAsync();
        try
        {
            var t = TableOf(me); if (m.Do == "leave") { if (t is not null) await LeaveAsync(t, me); return null; }
            if (m.Do == "sit") { if (t is null) { var name = await db.ExecuteScalarAsync<string>("SELECT name::text FROM characters WHERE id = @me", new { me }); t = tables.Find(q => q.Guests.Count < 4); if (t is null) tables.Add(t = new()); t.Guests.Add((me, user, name!)); } if (t.Ready.Add(me) && t.Hand is not { Over: false } && t.Ready.Count == 1) t.Due = DateTime.UtcNow.AddSeconds(t.Guests.Count > 1 ? 8 : 2); }
            else { if (t?.Hand is not { Over: false } h || h.Current.Human != me) throw AppException.Conflict("not_your_turn", "Chưa tới lượt bạn."); if (m.Do is not ("fold" or "call" or "raise")) throw AppException.Invalid("Unknown move."); if (m.Do == "raise" && !h.CanRaise) throw AppException.Conflict("no_raise", "Vòng này không tố thêm được nữa."); h.Act(m.Do); await MovedAsync(t); }
            Tell(t); return View(t, me);
        }
        finally { gate.Release(); }
    }
    private async Task LeaveAsync(Table t, Guid me)
    {
        t.Ready.Remove(me); if (t.Hand is { Over: false } h && h.Seats.Find(s => s.Human == me) is { Folded: false } s) { if (h.Current == s) h.Act("fold"); else { s.Folded = true; s.Last = "Rời bàn"; s.Acted = true; if (h.Seats.Count(o => !o.Folded) == 1) { h.Act("call"); } } await MovedAsync(t); }
        t.Guests.RemoveAll(g => g.Character == me); if (t.Guests.Count == 0) { if (t.Hand is { Over: false } left) { while (!left.Over) left.Act("call"); await SettleAsync(t); } tables.Remove(t); } else Tell(t);
    }
    private async Task MovedAsync(Table t) { var h = t.Hand!; if (h.Over) { await SettleAsync(t); t.Due = DateTime.UtcNow.AddSeconds(4); } else t.Due = DateTime.UtcNow.AddSeconds(h.Current.Human is null ? 1.1 + Random.Shared.NextDouble() * 1.2 : Think); }
    /// <summary>What was set aside and not put in comes back, with whatever was won.</summary>
    private async Task SettleAsync(Table t)
    {
        if (t.Settled) return; t.Settled = true; var h = t.Hand!; await using var db = await source.OpenConnectionAsync(); foreach (var s in h.Seats) if (s.Human is { } c && t.Rounds.TryGetValue(c, out var round)) { var spare = PokerHand.Reserve - s.Put; await db.ExecuteAsync("UPDATE casino_chips SET balance = balance + @spare WHERE character_id = @c AND EXISTS (SELECT 1 FROM casino_rounds WHERE id = @round AND payout IS NULL)", new { c, spare, round }); await CloseAsync(db, round, s.Put, s.Won, new { mine = s.Cards, board = h.Board, result = s.Won > 0 ? $"Thắng{(h.Stage == 4 ? $", {s.Last.ToLowerInvariant()}" : "")}" : s.Last }); } t.Rounds.Clear();
    }
    private async Task DealAsync(Table t)
    {
        var seats = new List<PokerSeat>(); t.Rounds.Clear(); foreach (var g in t.Guests.Where(g => t.Ready.Contains(g.Character)).ToArray())
            try { await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync(); if (await StakeAsync(db, g.Character, "poker", PokerHand.Reserve, Guid.NewGuid().ToString()) is { } round) { await tx.CommitAsync(); t.Rounds[g.Character] = round; seats.Add(new(g.Name, g.Character, 0)); } } catch (AppException e) { world.Tell(g.Character, new { t = "notice", text = e.Message }); }
        t.Ready.Clear(); if (seats.Count == 0) { t.Hand = null; Tell(t); return; } foreach (var (name, nerve) in neighbours.OrderBy(_ => Random.Shared.Next()).Take(4 - seats.Count)) seats.Add(new(name, null, nerve)); var turn = t.First++ % seats.Count; t.Hand = new([.. seats.Skip(turn), .. seats.Take(turn)], Next); t.Settled = false; await MovedAsync(t); Tell(t);
    }
    private async Task TickAsync()
    {
        await gate.WaitAsync();
        try
        {
            foreach (var t in tables.ToArray())
            {
                foreach (var g in t.Guests.ToArray()) if (world.RoomOf(g.Character) != "casino") await LeaveAsync(t, g.Character); if (!tables.Contains(t) || DateTime.UtcNow < t.Due) continue;
                if (t.Hand is { Over: false } h) { h.Act(h.Current.Human is null ? h.Think() : h.ToCall > 0 ? "fold" : "call"); await MovedAsync(t); Tell(t); } else if (t.Ready.Count > 0) await DealAsync(t);
            }
        }
        finally { gate.Release(); }
    }
    /// <summary>Hands that were on the table when the server went down count as never played.</summary>
    public async Task ReturnAsync() { await using var db = await source.OpenConnectionAsync(); foreach (var (id, bet) in (await db.QueryAsync<(Guid, long)>("SELECT id, bet FROM casino_rounds WHERE payout IS NULL")).ToArray()) await CloseAsync(db, id, bet, bet, new { result = "Ván bị ngắt, trả lại chip" }); }
    protected override async Task ExecuteAsync(CancellationToken stop)
    {
        try { await ReturnAsync(); } catch (Exception e) when (e is not OperationCanceledException) { logger.LogError(e, "Open hands could not be returned"); }
        using var timer = new PeriodicTimer(TimeSpan.FromMilliseconds(300)); while (await timer.WaitForNextTickAsync(stop)) try { await TickAsync(); } catch (Exception e) when (e is not OperationCanceledException) { logger.LogError(e, "A poker table stopped"); }
    }
}

public static class CasinoEndpoints
{
    public static void MapCasino(this RouteGroupBuilder api)
    {
        var me = api.MapGroup("/characters/{id:guid}/casino"); static Guid U(HttpContext h) => h.User.UserId(); static string K(HttpContext h) => h.Request.Headers["Idempotency-Key"].ToString();
        me.MapGet("", async (Guid id, CasinoService s, HttpContext h) => Reply.Ok(await s.LookAsync(U(h), id))); me.MapPost("/gift", async (Guid id, CasinoService s, HttpContext h) => { await s.GiftAsync(U(h), id); return Reply.Ok(await s.LookAsync(U(h), id)); });
        me.MapPost("/play", async (Guid id, CasinoPlay p, CasinoService s, HttpContext h) => Reply.Ok(await s.PlayAsync(U(h), id, p, K(h)))); me.MapPost("/blackjack", async (Guid id, CasinoMove m, CasinoService s, HttpContext h) => Reply.Ok(await s.BlackjackAsync(U(h), id, m, K(h)))); me.MapPost("/poker", async (Guid id, CasinoMove m, CasinoService s, HttpContext h) => Reply.Ok(await s.PokerAsync(U(h), id, m)));
    }
}
