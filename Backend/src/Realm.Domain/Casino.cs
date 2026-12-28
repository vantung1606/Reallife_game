namespace Realm.Domain;

/// <summary>One way to bet: what comes back for one chip, the chip itself included, and how often it wins.</summary>
public sealed record CasinoBet(string Code, string Name, int Pays, int Ways, int Of)
{
    public double Chance => Ways / (double)Of;
    public double Return => Chance * Pays;
}

/// <summary>The rules of the casino. Chips are free and worth nothing outside. Every number a player is shown comes from here.</summary>
public static class Casino
{
    public const long Gift = 1000, Least = 10, Most = 500; public const int RoundsADay = 200, MostBets = 6;

    // ---- Machine: three reels that stop independently ----
    /// <summary>Faces of a reel with how many of its twenty stops they take.</summary>
    public static readonly (string Name, int Stops, int Pays)[] Reel = [("Anh đào", 6, 8), ("Chanh", 5, 12), ("Chuông", 4, 20), ("Ngôi sao", 3, 40), ("Số bảy", 2, 70)];
    public const int Stops = 20;
    public static int[] Spin(Func<int, int> next) => [Face(next(Stops)), Face(next(Stops)), Face(next(Stops))];
    private static int Face(int stop) { var k = 0; while (stop >= Reel[k].Stops) stop -= Reel[k++].Stops; return k; }
    public static int SlotPays(int[] f) => f[0] == f[1] && f[1] == f[2] ? Reel[f[0]].Pays : f.Count(x => x == 0) == 2 ? 1 : 0;
    public static readonly CasinoBet[] Slot = [.. Reel.Select((r, k) => new CasinoBet($"3x{k}", $"Ba {r.Name.ToLowerInvariant()}", r.Pays, r.Stops * r.Stops * r.Stops, 8000)), new("2x0", "Hai anh đào", 1, 3 * 36 * 14, 8000)];

    // ---- Roulette: one zero ----
    private static readonly HashSet<int> red = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
    public static string Colour(int n) => n == 0 ? "green" : red.Contains(n) ? "red" : "black";
    public static readonly CasinoBet[] Roulette = [new("red", "Đỏ", 2, 18, 37), new("black", "Đen", 2, 18, 37), new("even", "Chẵn", 2, 18, 37), new("odd", "Lẻ", 2, 18, 37), new("low", "1 đến 18", 2, 18, 37), new("high", "19 đến 36", 2, 18, 37), new("d1", "1 đến 12", 3, 12, 37), new("d2", "13 đến 24", 3, 12, 37), new("d3", "25 đến 36", 3, 12, 37), new("n", "Một số", 36, 1, 37)];
    /// <summary>What one chip on this field brings when the ball lies on n; null for a field there is not.</summary>
    public static int? RoulettePays(string on, int n) => on switch
    {
        "red" or "black" => Colour(n) == on ? 2 : 0, "even" => n > 0 && n % 2 == 0 ? 2 : 0, "odd" => n % 2 == 1 ? 2 : 0, "low" => n is >= 1 and <= 18 ? 2 : 0, "high" => n >= 19 ? 2 : 0, "d1" => n is >= 1 and <= 12 ? 3 : 0, "d2" => n is >= 13 and <= 24 ? 3 : 0, "d3" => n >= 25 ? 3 : 0,
        _ => on.Length is 2 or 3 && on[0] == 'n' && int.TryParse(on.AsSpan(1), System.Globalization.NumberStyles.None, null, out var k) && k <= 36 && on == $"n{k}" ? k == n ? 36 : 0 : null
    };

    // ---- Three dice ----
    public static readonly CasinoBet[] Dice = [new("small", "Nhỏ, tổng 4 đến 10", 2, 105, 216), new("big", "Lớn, tổng 11 đến 17", 2, 105, 216), new("even", "Tổng chẵn", 2, 105, 216), new("odd", "Tổng lẻ", 2, 105, 216), new("triple", "Ba mặt giống nhau", 32, 6, 216)];
    public static int? DicePays(string on, int[] d) { var sum = d.Sum(); var same = d[0] == d[1] && d[1] == d[2]; return on switch { "small" => !same && sum <= 10 ? 2 : 0, "big" => !same && sum >= 11 ? 2 : 0, "even" => !same && sum % 2 == 0 ? 2 : 0, "odd" => !same && sum % 2 == 1 ? 2 : 0, "triple" => same ? 32 : 0, _ => null }; }

    // ---- Cards: 0 to 51, thirteen of a suit from the two to the ace ----
    public static int Rank(int card) => card % 13; public static int Suit(int card) => card / 13;
    public static List<int> Deck(Func<int, int> next) { var d = Enumerable.Range(0, 52).ToList(); for (var i = 51; i > 0; i--) { var j = next(i + 1); (d[i], d[j]) = (d[j], d[i]); } return d; }
    /// <summary>The best count of a hand: an ace is eleven as long as that does not go over.</summary>
    public static (int Sum, bool Soft) Count(IEnumerable<int> hand) { int sum = 0, aces = 0; foreach (var c in hand) { var r = Rank(c); if (r == 12) { aces++; sum++; } else sum += Math.Min(10, r + 2); } return aces > 0 && sum <= 11 ? (sum + 10, true) : (sum, false); }
    public static bool Natural(List<int> hand) => hand.Count == 2 && Count(hand).Sum == 21;
}

/// <summary>A hand of blackjack: one pack, shuffled anew; the dealer draws up to sixteen and stands on every seventeen.</summary>
public sealed class Blackjack
{
    private readonly List<int> deck; public List<int> Mine { get; } = []; public List<int> Dealer { get; } = []; public long Bet { get; private set; } public bool Over { get; private set; } public long Pays { get; private set; } public string Result { get; private set; } = "";
    /// <summary>How hands end for somebody who plays by the usual table; the test measures it.</summary>
    public const double Wins = 0.43, Ties = 0.085, Return = 0.99;
    public Blackjack(List<int> deck, long bet) { this.deck = deck; Bet = bet; Mine.Add(Draw()); Dealer.Add(Draw()); Mine.Add(Draw()); Dealer.Add(Draw()); if (Casino.Natural(Mine) || Casino.Natural(Dealer)) End(); }
    private int Draw() { var c = deck[^1]; deck.RemoveAt(deck.Count - 1); return c; }
    public bool CanDouble => !Over && Mine.Count == 2;
    public void Hit() { if (Over) return; Mine.Add(Draw()); if (Casino.Count(Mine).Sum >= 21) Stand(); }
    public void Double() { if (!CanDouble) return; Bet *= 2; Mine.Add(Draw()); Stand(); }
    public void Stand() { if (Over) return; if (Casino.Count(Mine).Sum <= 21) while (Casino.Count(Dealer).Sum < 17) Dealer.Add(Draw()); End(); }
    private void End()
    {
        Over = true; var (me, he) = (Casino.Count(Mine).Sum, Casino.Count(Dealer).Sum); var (mine, his) = (Casino.Natural(Mine), Casino.Natural(Dealer));
        (Pays, Result) = me > 21 ? (0, "Quá 21, bạn thua") : mine && !his ? (Bet * 5 / 2, "Xì dách, ăn gấp rưỡi") : his && !mine ? (0, "Nhà cái có xì dách") : he > 21 ? (Bet * 2, "Nhà cái quá 21, bạn thắng") : me > he ? (Bet * 2, "Bạn thắng") : me == he ? (Bet, "Hòa, nhận lại chip") : (0, "Nhà cái thắng");
    }
}

/// <summary>Whoever sits at a poker table. Human is null for a neighbour of the city.</summary>
public sealed class PokerSeat(string name, Guid? human, double nerve)
{
    public string Name { get; } = name; public Guid? Human { get; } = human; public double Nerve { get; } = nerve; public int[] Cards { get; set; } = []; public long Put { get; set; } public long Round { get; set; } public bool Folded { get; set; } public bool Acted { get; set; } public long Won { get; set; } public string Last { get; set; } = "";
}

/// <summary>One hand of Texas Hold'em with fixed bets: everybody pays a stake, then four rounds of checking, betting, calling and folding. Nobody can lose more than Reserve.</summary>
public sealed class PokerHand
{
    public const long Stake = 20; public const int Raises = 2; public static readonly long[] Steps = [20, 20, 40, 40]; public static readonly long Reserve = Stake + Steps.Sum() * Raises;
    public static readonly string[] Stages = ["Bài tẩy", "Ba lá chung", "Lá thứ tư", "Lá cuối", "Lật bài"]; public static readonly string[] Ranks = ["Bài lẻ", "Một đôi", "Hai đôi", "Ba lá", "Sảnh", "Thùng", "Cù lũ", "Tứ quý", "Thùng phá sảnh"];
    private readonly List<int> deck; private readonly Func<int, int> next; private int raised; public List<PokerSeat> Seats { get; } public List<int> Board { get; } = []; public int Stage { get; private set; } public int Turn { get; private set; } public bool Over { get; private set; } public long Bet { get; private set; }
    public long Pot => Seats.Sum(s => s.Put); public PokerSeat Current => Seats[Turn]; public bool CanRaise => !Over && raised < Raises; public long ToCall => Bet - Current.Round;
    public PokerHand(List<PokerSeat> seats, Func<int, int> next) { this.next = next; Seats = seats; deck = Casino.Deck(next); foreach (var s in seats) { s.Cards = [Draw(), Draw()]; s.Put = Stake; } }
    private int Draw() { var c = deck[^1]; deck.RemoveAt(deck.Count - 1); return c; }
    /// <summary>The one whose turn it is folds, checks or calls, or bets one step more.</summary>
    public void Act(string what)
    {
        if (Over) return; var s = Current; s.Acted = true;
        if (what == "fold") { s.Folded = true; s.Last = "Bỏ bài"; }
        else if (what == "raise" && CanRaise) { raised++; Bet += Steps[Stage]; s.Last = raised == 1 ? $"Cược {Bet}" : $"Tố lên {Bet}"; Pay(s); foreach (var o in Seats) if (o != s) o.Acted = false; }
        else { s.Last = ToCall > 0 ? $"Theo {ToCall}" : "Xem bài"; Pay(s); }
        if (Seats.Count(o => !o.Folded) == 1) { End(); return; }
        for (var k = 1; k <= Seats.Count; k++) { var o = Seats[(Turn + k) % Seats.Count]; if (!o.Folded && (!o.Acted || o.Round < Bet)) { Turn = (Turn + k) % Seats.Count; return; } }
        // Everybody has answered: the next cards, or the end.
        if (Stage == 3) { End(); return; } Stage++; Bet = 0; raised = 0; for (var k = Stage == 1 ? 3 : 1; k > 0; k--) Board.Add(Draw()); foreach (var o in Seats) { o.Round = 0; o.Acted = false; if (!o.Folded) o.Last = ""; } Turn = Seats.FindIndex(o => !o.Folded);
    }
    private void Pay(PokerSeat s) { var due = Bet - s.Round; s.Round += due; s.Put += due; }
    private void End()
    {
        Over = true; var left = Seats.Where(s => !s.Folded).ToList(); if (left.Count > 1) { Stage = 4; foreach (var s in left) s.Last = Ranks[(int)(Value([.. s.Cards, .. Board]) >> 20)]; }
        var best = left.Count == 1 ? left : [.. left.GroupBy(s => Value([.. s.Cards, .. Board])).MaxBy(g => g.Key)!]; var pot = Pot; foreach (var s in best) s.Won = pot / best.Count; best[0].Won += pot % best.Count;
    }
    /// <summary>What a neighbour does: he guesses from his own cards and the open ones how often he would win, never from the cards of others.</summary>
    public string Think(int tries = 160)
    {
        var s = Current; var others = Seats.Count(o => !o.Folded) - 1; var known = s.Cards.Concat(Board).ToHashSet(); var rest = Enumerable.Range(0, 52).Where(c => !known.Contains(c)).ToArray(); double won = 0;
        for (var t = 0; t < tries; t++)
        {
            var need = 5 - Board.Count + others * 2; for (var i = 0; i < need; i++) { var j = i + next(rest.Length - i); (rest[i], rest[j]) = (rest[j], rest[i]); }
            var board = Board.Concat(rest.Take(5 - Board.Count)).ToArray(); var mine = Value([.. s.Cards, .. board]); var beaten = false; for (var o = 0; o < others && !beaten; o++) beaten = Value([rest[5 - Board.Count + o * 2], rest[6 - Board.Count + o * 2], .. board]) > mine; if (!beaten) won++;
        }
        var chance = won / tries + (next(100) - 50) / 100.0 * s.Nerve; var fair = 1.0 / (others + 1); var price = ToCall / (double)(Pot + ToCall); return chance > fair + 0.18 && CanRaise ? "raise" : ToCall == 0 || chance > price + 0.02 ? "call" : "fold";
    }

    /// <summary>The best five of up to seven cards as a number: the kind of hand first, then its cards from the most important one.</summary>
    public static long Value(ReadOnlySpan<int> cards)
    {
        Span<int> of = stackalloc int[13]; Span<int> suits = stackalloc int[4]; Span<int> masks = stackalloc int[4]; var all = 0; foreach (var c in cards) { of[c % 13]++; suits[c / 13]++; masks[c / 13] |= 1 << (c % 13); all |= 1 << (c % 13); }
        var flush = -1; for (var k = 0; k < 4; k++) if (suits[k] >= 5) flush = k; if (flush >= 0 && Straight(masks[flush]) is >= 0 and var sf) return (8L << 20) + sf;
        int four = -1, three = -1, pair = -1, second = -1; for (var r = 12; r >= 0; r--) { if (of[r] == 4) four = r; else if (of[r] == 3) { if (three < 0) three = r; else if (pair < 0) pair = r; } else if (of[r] == 2) { if (pair < 0) pair = r; else if (second < 0) second = r; } }
        if (four >= 0) return (7L << 20) + four * 13 + High(all & ~(1 << four), 1); if (three >= 0 && pair >= 0) return (6L << 20) + three * 13 + pair; if (flush >= 0) return (5L << 20) + High(masks[flush], 5); if (Straight(all) is >= 0 and var st) return (4L << 20) + st;
        if (three >= 0) return (3L << 20) + three * 169 + High(all & ~(1 << three), 2); if (second >= 0) return (2L << 20) + (pair * 13 + second) * 13 + High(all & ~(1 << pair) & ~(1 << second), 1); if (pair >= 0) return (1L << 20) + pair * 2197 + High(all & ~(1 << pair), 3); return High(all, 5);
    }
    /// <summary>The highest card of five in a row, or -1; the ace also stands below the two.</summary>
    private static int Straight(int mask) { for (var top = 12; top >= 4; top--) if ((mask >> (top - 4) & 31) == 31) return top; return (mask & 0b1000000001111) == 0b1000000001111 ? 3 : -1; }
    private static int High(int mask, int count) { var v = 0; for (var r = 12; r >= 0 && count > 0; r--) if ((mask >> r & 1) == 1) { v = v * 13 + r; count--; } return v; }
}
