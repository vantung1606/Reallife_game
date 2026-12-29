namespace Realm.Domain.Cards;

public enum Kind { Single, Pair, Triple, Four, Run, Pairs }
/// <summary>Cards that are played together. Top: the highest of them. Count: how many cards.</summary>
public sealed record Combo(Kind Kind, int Count, int Top)
{
    /// <summary>Whether the cards are twos ("heo"), which only a few combinations may cut.</summary>
    public bool Twos => TienLen.Rank(Top) == TienLen.Two && Kind is (Kind.Single or Kind.Pair or Kind.Triple);
}

/// <summary>The rules of Tiến lên miền Nam. A card is a number from 0 to 51: four times its rank (3 is the lowest, 2 the highest) and its suit (spades, clubs, diamonds, hearts), so that the greater number is the better card.
/// The browser knows the same rules (cards/rules.ts) to show what can be played; the server decides.</summary>
public static class TienLen
{
    public const int Two = 12, Hand = 13; public static int Rank(int card) => card / 4; public static int Suit(int card) => card % 4; public static bool Red(int card) => card % 4 >= 2;

    /// <summary>What some cards are together, or null when they are nothing.</summary>
    public static Combo? Read(IReadOnlyCollection<int> cards)
    {
        var c = cards.Order().ToArray(); if (c.Length is 0 or > Hand || c.Distinct().Count() != c.Length || c[0] < 0 || c[^1] > 51) return null; var r = c.Select(Rank).ToArray(); var top = c[^1];
        if (r.All(q => q == r[0])) return new((Kind)(c.Length - 1), c.Length, top); if (r[^1] == Two) return null;
        if (c.Length >= 3 && r.Select((q, i) => q - i).Distinct().Count() == 1) return new(Kind.Run, c.Length, top);
        if (c.Length >= 6 && c.Length % 2 == 0 && r.Select((q, i) => q - i / 2).Distinct().Count() == 1) return new(Kind.Pairs, c.Length, top); return null;
    }
    /// <summary>Whether a may be laid on b.</summary>
    public static bool Beats(Combo a, Combo b) => a.Kind == b.Kind && a.Count == b.Count ? a.Top > b.Top : Cuts(a, b);
    /// <summary>The cuts ("chặt"): three pairs in a row take a two; a four takes a two, two twos and three pairs; four pairs in a row take all of these and a four.</summary>
    public static bool Cuts(Combo a, Combo b) => a.Kind switch
    {
        Kind.Four => b.Twos && b.Kind != Kind.Triple || b is { Kind: Kind.Pairs, Count: 6 },
        Kind.Pairs => b.Twos && (b.Kind == Kind.Single || b.Kind == Kind.Pair && a.Count >= 8 || b.Kind == Kind.Triple && a.Count >= 10) || a.Count >= 8 && b.Kind == Kind.Four || b.Kind == Kind.Pairs && a.Count > b.Count,
        _ => false
    };
    /// <summary>Points that change hands when this is cut, or still held at the end: a black two 1, a red two 2, a four or three pairs 3, longer pairs 5.</summary>
    public static int Worth(IEnumerable<int> cards, Combo what) => what.Twos ? cards.Sum(c => Red(c) ? 2 : 1) : what.Kind == Kind.Four || what is { Kind: Kind.Pairs, Count: 6 } ? 3 : what.Kind == Kind.Pairs ? 5 : 0;

    /// <summary>A hand that wins as it is dealt ("tới trắng"): the whole row from 3 to the ace, four twos, six pairs, or five pairs in a row.</summary>
    public static string? White(IReadOnlyCollection<int> hand)
    {
        var by = hand.GroupBy(Rank).ToDictionary(g => g.Key, g => g.Count()); if (hand.Count != Hand) return null; if (Enumerable.Range(0, Two).All(by.ContainsKey)) return "Sảnh rồng"; if (by.GetValueOrDefault(Two) == 4) return "Tứ quý heo";
        for (var k = 0; k + 5 <= Two; k++) if (Enumerable.Range(k, 5).All(r => by.GetValueOrDefault(r) >= 2)) return "Năm đôi thông"; return by.Values.Sum(n => n / 2) >= 6 ? "Sáu đôi" : null;
    }

    /// <summary>Everything a hand could play on what lies there, or could begin with.</summary>
    public static List<int[]> Moves(IReadOnlyCollection<int> hand, Combo? on)
    {
        var list = new List<int[]>(); var by = Enumerable.Range(0, 13).Select(r => hand.Where(c => Rank(c) == r).Order().ToArray()).ToArray(); void Add(IEnumerable<int> cards) { var c = cards.ToArray(); if (Read(c) is { } what && (on is null || Beats(what, on))) list.Add(c); }
        foreach (var g in by) { foreach (var c in g) Add([c]); for (var i = 0; i < g.Length; i++) for (var j = i + 1; j < g.Length; j++) { Add([g[i], g[j]]); for (var k = j + 1; k < g.Length; k++) Add([g[i], g[j], g[k]]); } if (g.Length == 4) Add(g); }
        // Of a row only its highest card counts, so all the others are the lowest there are.
        for (var from = 0; from < Two; from++) for (var to = from; to < Two && by[to].Length > 0; to++) { if (to - from >= 2) foreach (var last in by[to]) Add(Enumerable.Range(from, to - from).Select(r => by[r][0]).Append(last)); }
        for (var from = 0; from < Two; from++) for (var to = from; to < Two && by[to].Length > 1; to++) if (to - from >= 2) { var low = Enumerable.Range(from, to - from).SelectMany(r => by[r].Take(2)).ToArray(); for (var i = 0; i < by[to].Length; i++) for (var j = i + 1; j < by[to].Length; j++) Add(low.Concat([by[to][i], by[to][j]])); }
        return list;
    }
}
/// <summary>Something everybody at the table sees. What: play, cut, pass, trick (a new round begins), out (somebody is done), stuck (somebody never played a card), white, over.</summary>
public readonly record struct Happening(string What, int Seat, int Amount = 0, int Other = -1, string Text = "");

/// <summary>One game of two to four players. It knows nothing of the network: it is told what somebody plays, and says what is allowed and what comes of it.</summary>
public sealed class Deal
{
    public List<int>[] Hands { get; } public int Turn { get; private set; } public int[] Pile { get; private set; } = []; public Combo? On { get; private set; } public int Owner { get; private set; } = -1; public bool[] Passed { get; } public bool Over { get; private set; }
    /// <summary>Who is done, the first first. At the end everybody is in it.</summary>
    public List<int> Order { get; } = []; public int[] Points { get; } public HashSet<int> Stuck { get; } = []; public List<Happening> News { get; } = []; public string? White { get; private set; }
    /// <summary>The card that has to be in the very first play, or -1: whoever has the lowest card begins the first game.</summary>
    public int Must { get; private set; } = -1; private readonly bool[] played; private int stake, cut = -1, cutter = -1;
    public int Players => Hands.Length;

    /// <summary>first: who won the game before, or -1 when the lowest card decides.</summary>
    public Deal(int players, int first, Random random) : this(Shuffle(players, random), first) { }
    public Deal(IReadOnlyList<IEnumerable<int>> hands, int first)
    {
        Hands = [.. hands.Select(h => h.Order().ToList())]; Passed = new bool[Players]; Points = new int[Players]; played = new bool[Players]; if (first >= 0 && first < Players) Turn = first; else { Must = Hands.Min(h => h[0]); Turn = Array.FindIndex(Hands, h => h[0] == Must); }
        for (var k = 0; k < Players; k++) { var seat = (Turn + k) % Players; if (TienLen.White(Hands[seat]) is not { } what) continue; White = what; Order.Add(seat); for (var o = 0; o < Players; o++) if (o != seat) { Points[o] -= 3; Points[seat] += 3; Order.Add(o); } Over = true; News.Add(new("white", seat, 0, -1, what)); News.Add(new("over", seat)); break; }
    }
    private static List<int>[] Shuffle(int players, Random random) { var deck = Enumerable.Range(0, 52).ToArray(); random.Shuffle(deck); return [.. Enumerable.Range(0, players).Select(p => deck.Skip(p * TienLen.Hand).Take(TienLen.Hand).ToList())]; }
    private bool In(int seat) => Hands[seat].Count > 0 && !Stuck.Contains(seat);

    /// <summary>Why somebody may not play these cards now, or null when they may.</summary>
    public string? Refuses(int seat, IReadOnlyCollection<int> cards)
    {
        if (Over || !In(seat)) return "Ván bài đã xong."; if (cards.Any(c => !Hands[seat].Contains(c))) return "Bạn không có lá này."; if (TienLen.Read(cards) is not { } what) return "Mấy lá này không thành bộ.";
        // Four pairs in a row may cut at any time, also by somebody who has passed.
        if (Turn != seat && !(what.Kind == Kind.Pairs && what.Count >= 8 && On is { } lies && Owner != seat && TienLen.Cuts(what, lies))) return "Chưa tới lượt bạn."; if (Must >= 0 && !cards.Contains(Must)) return "Lượt đầu phải có lá nhỏ nhất."; return On is { } on && !TienLen.Beats(what, on) ? "Bộ này chưa chặn được bài trên bàn." : null;
    }
    public bool Play(int seat, IReadOnlyCollection<int> cards)
    {
        if (Refuses(seat, cards) is not null) return false; var what = TienLen.Read(cards)!; Must = -1; played[seat] = true; Passed[seat] = false; var cuts = On is { } on && (on.Kind is Kind.Four or Kind.Pairs || TienLen.Cuts(what, on));
        if (cuts) { stake += TienLen.Worth(Pile, On!); cut = Owner; cutter = seat; News.Add(new("cut", seat, stake, Owner)); } else News.Add(new("play", seat));
        foreach (var c in cards) Hands[seat].Remove(c); (Pile, On, Owner) = ([.. cards.Order()], what, seat); if (Hands[seat].Count == 0) Done(seat); if (!Over) Next(seat); return true;
    }
    public bool Pass(int seat) { if (Over || Turn != seat || On is null) return false; Passed[seat] = true; News.Add(new("pass", seat)); Next(seat); return true; }

    private void Next(int from)
    {
        for (var k = 1; k < Players; k++) { var s = (from + k) % Players; if (s != Owner && In(s) && !Passed[s]) { Turn = s; return; } }
        // Nobody else wants to: whoever laid the last cards begins, or the next one when they are done.
        Settle(); Turn = Enumerable.Range(0, Players).Select(k => (Owner + k) % Players).First(In); Array.Clear(Passed); (Pile, On, Owner) = ([], null, -1); News.Add(new("trick", Turn));
    }
    /// <summary>What was cut in this round is paid by the one who was cut last to the one who cut last.</summary>
    private void Settle() { if (cut >= 0) { Points[cut] -= stake; Points[cutter] += stake; } (stake, cut, cutter) = (0, -1, -1); }
    private void Done(int seat)
    {
        Order.Add(seat); News.Add(new("out", seat, Order.Count)); if (Order.Count == 1) for (var s = 0; s < Players; s++) if (s != seat && !played[s]) { Stuck.Add(s); News.Add(new("stuck", s)); }
        var left = Enumerable.Range(0, Players).Where(In).ToArray(); if (left.Length > 1) return; Settle(); Order.AddRange(left); Order.AddRange(Stuck.Order()); int[] prize = Players switch { 2 => [1, -1], 3 => [2, 0, -2], _ => [3, 1, -1, -3] }; for (var k = 0; k < Players; k++) Points[Order[k]] += prize[k];
        // Twos and cutters that are still in the hand at the end, and never having played a card, cost extra. The winner gets it.
        foreach (var s in left.Concat(Stuck)) { var held = Hands[s].Where(c => TienLen.Rank(c) == TienLen.Two).Sum(c => TienLen.Red(c) ? 2 : 1) + Hands[s].GroupBy(TienLen.Rank).Count(g => g.Count() == 4 && g.Key != TienLen.Two) * 3 + (Stuck.Contains(s) ? 3 : 0); Points[s] -= held; Points[Order[0]] += held; }
        Over = true; News.Add(new("over", Order[0]));
    }
}

/// <summary>How the computer plays: it sorts its hand into as few combinations as it can, gets rid of the low ones first and keeps the twos for when they matter. It sees only its own cards and how many the others have.</summary>
public static class Player
{
    /// <summary>The hand in combinations, sorted by their highest card.</summary>
    public static List<int[]> Sort(IReadOnlyCollection<int> hand) { var a = Split(hand, true); var b = Split(hand, false); return [.. (a.Count <= b.Count ? a : b).OrderBy(c => c.Max())]; }
    private static List<int[]> Split(IReadOnlyCollection<int> hand, bool runs)
    {
        var left = hand.Where(c => TienLen.Rank(c) != TienLen.Two).Order().ToList(); var twos = hand.Where(c => TienLen.Rank(c) == TienLen.Two).ToArray(); var all = new List<int[]>(); void Take(int[] c) { all.Add(c); left.RemoveAll(c.Contains); }
        foreach (var g in left.GroupBy(TienLen.Rank).Where(g => g.Count() == 4).ToArray()) Take([.. g]); while (Longest(left, 2) is { } p) Take(p); if (runs) while (Longest(left, 1) is { } r) Take(r); foreach (var g in left.GroupBy(TienLen.Rank).Where(g => g.Count() == 3).ToArray()) Take([.. g]); if (!runs) while (Longest(left, 1) is { } r) Take(r); foreach (var g in left.GroupBy(TienLen.Rank).ToArray()) Take([.. g]);
        if (twos.Length > 0) { if (twos.Length == 4) all.Add(twos); else foreach (var t in twos) all.Add([t]); } return all;
    }
    private static int[]? Longest(List<int> cards, int deep)
    {
        var by = Enumerable.Range(0, 12).Select(r => cards.Where(c => TienLen.Rank(c) == r).Order().ToArray()).ToArray(); (int From, int Long) best = (0, 2); for (var from = 0; from < 12; from++) { var n = 0; while (from + n < 12 && by[from + n].Length >= deep) n++; if (n > best.Long) best = (from, n); }
        return best.Long < 3 ? null : [.. Enumerable.Range(best.From, best.Long).SelectMany(r => by[r].Take(deep))];
    }
    /// <summary>What to play now, or null to pass.</summary>
    public static int[]? Choose(Deal d, int seat, Random random)
    {
        var hand = d.Hands[seat]; var few = Enumerable.Range(0, d.Players).Where(s => s != seat && d.Hands[s].Count > 0 && !d.Stuck.Contains(s)).Select(s => d.Hands[s].Count).DefaultIfEmpty(13).Min(); var pieces = Sort(hand);
        if (d.On is null)
        {
            if (d.Must >= 0) return pieces.First(p => p.Contains(d.Must)); var free = pieces.Where(p => !Cutter(p) && TienLen.Rank(p.Max()) != TienLen.Two).ToList(); if (free.Count == 0) free = pieces; if (pieces.Count == 2) return pieces.OrderByDescending(p => p.Max()).First();
            if (few == 1) return free.FirstOrDefault(p => p.Length > 1) ?? free.OrderByDescending(p => p.Max()).First(); return free.OrderBy(p => p.Max() - p.Length * 2).First();
        }
        var on = d.On; var moves = TienLen.Moves(hand, on).Where(m => d.Refuses(seat, m) is null).ToArray(); if (moves.Length == 0) return null; if (moves.FirstOrDefault(m => m.Length == hand.Count) is { } last) return last; int[]? best = null; var least = double.MaxValue;
        foreach (var m in moves)
        {
            var what = TienLen.Read(m)!; var broken = Sort([.. hand.Except(m)]).Count - (pieces.Count - 1); var cost = broken * 9.0 + TienLen.Rank(m.Max()) * 0.7 + (m.Any(c => TienLen.Rank(c) == TienLen.Two) ? 9 : 0) + (Cutter(m) && !TienLen.Cuts(what, on) ? 12 : 0) - (TienLen.Cuts(what, on) ? 30 : 0); if (cost < least) (best, least) = (m, cost);
        }
        // The closer somebody is to the end, the more it is worth to stop them.
        var bears = 11 + (few <= 5 ? (6 - few) * 5 : 0) + (hand.Count <= 6 ? 6 : 0) + random.NextDouble() * 4; return least <= bears ? best : null;
    }
    private static bool Cutter(int[] p) => TienLen.Read(p) is { Kind: Kind.Four or Kind.Pairs };
}
