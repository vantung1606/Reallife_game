using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.Residents;

/// <summary>From this city minute on, somebody wants to be at a place. What: home, yard, work, patrol, eat, shop or park.</summary>
public sealed record Errand(int From, int Lot, string What);
/// <summary>Where a resident lives and works, and an ordinary day. Work is -1 for people without a job. Hours: when work starts and ends.</summary>
public sealed record Life(int Home, int Work, (int Start, int End) Hours, IReadOnlyList<Errand> Day)
{
    public Errand At(double minute) { Errand found = Day[^1]; foreach (var e in Day) if (e.From <= minute) found = e; return found; }
}

/// <summary>Gives every resident a home, a job and a day, from the city as built. The same number always leads the same life.</summary>
public sealed class Population
{
    private const double Walking = 1.25, AtTheLight = 20;
    private const int Shift = 480, Bedtime = 1370, OfficerEvery = 23;
    private static readonly int[] PatrolShifts = [6, 14, 22];
    /// <summary>Metres along the streets. Everybody walks, so nobody takes a job at the other end of the city.</summary>
    private const double MaxCommute = 620;
    private readonly WorldMap map;
    private readonly Footways ways;
    private readonly Lot[] lots;
    private readonly int[] cottages, houses, flats, dwellings, workplaces, posts, cafes, bars, shops, parks;
    private readonly (int Lot, double Share)[] added;

    public Population(WorldMap map) : this(map, [.. map.Lots], Paths(map, map.Lots)) { }
    private static Footways Paths(WorldMap map, IReadOnlyList<Lot> lots) => new(map.Roads.Select(r => new TrafficRoad(r.X0, r.Z0, r.X1, r.Z1, r.Width)).ToList(), map.Passages(lots));
    /// <summary>The city with something else on some plots, and with the lanes that were opened there.</summary>
    public Population With(Lot[] next) => new(map, next, map.Passages(next).SequenceEqual(map.Passages(lots)) ? ways : Paths(map, next));
    private Population(WorldMap map, Lot[] lots, Footways ways)
    {
        (this.map, this.lots, this.ways) = (map, lots, ways); var founded = map.Founded;
        int[] First(Func<Lot, bool> which) => founded.Select((l, i) => (l, i)).Where(p => which(p.l)).Select(p => p.i).ToArray();
        int[] All(Func<Lot, bool> which) => lots.Select((l, i) => (l, i)).Where(p => which(p.l)).Select(p => p.i).ToArray();
        // People keep the home they had when the city was founded unless something else stands there now.
        cottages = First(l => l.Building?.Style == "cottage" && !l.Starter); houses = First(l => l.Building?.Style == "house"); flats = First(l => l.Building?.Style == "apartment"); dwellings = All(l => Dwelling(l) && !l.Starter); parks = All(l => l.Kind == "park");
        posts = All(l => l.Name is not null && l.Building is { Style: not ("hotel" or "casino") });   // those two have people of their own (Realtime/Indoors)
        workplaces = All(l => l.Building?.Style is "shophouse" or "tower" or "industrial" or "school" or "mall" or "hospital" or "civic");
        cafes = All(l => l.Kind == "cafe" || l.Kind == "lot" && l.Building?.Style == "shophouse"); shops = All(l => l.Kind is "shop" or "mall"); bars = All(l => l.Kind == "bar");
        added = All(l => Dwelling(l) && !l.Starter).Where(i => !Dwelling(founded[i]) || lots[i].Building!.Floors > founded[i].Building!.Floors + 1).Select(i => (i, Math.Clamp(lots[i].Building!.Footprint.Width * lots[i].Building!.Footprint.Depth * lots[i].Building!.Floors / 1e6, 0.002, 0.01))).ToArray();
    }
    private static bool Dwelling(Lot l) => l.Building?.Style is "cottage" or "house" or "apartment";
    /// <summary>Where somebody lives now: at the old address, in a new building they moved to, or close to where their old home stood.</summary>
    private int Lives(int n, int home, bool settled)
    {
        if (!settled) foreach (var (lot, share) in added) if (Draw(n, 7000 + lot) < share) return lot;
        return Dwelling(lots[home]) ? home : Nearest(dwellings, home, 5, Draw(n, 60));
    }
    public Footways Ways => ways;
    /// <summary>Places whose counter is staffed day and night, because players may come at any hour.</summary>
    public IReadOnlyList<int> Posts => posts;

    /// <summary>Where a building or park meets the street. out: how far in front of the door.</summary>
    public Doorstep Door(int lot, double out_ = 0.5)
    {
        var l = lots[lot]; if (l.Building is { } b) return ways.At((b.Footprint.X0 + b.Footprint.X1) / 2, b.Facing > 0 ? b.Footprint.Z1 + out_ : b.Footprint.Z0 - out_, b.Facing);
        var toward = map.Roads.First(r => r.Name == l.Street).Z0 > l.Bounds.Z0 ? 1 : -1; return ways.At(map.ParkGate(l), toward > 0 ? l.Bounds.Z1 - 0.5 : l.Bounds.Z0 + 0.5, toward);
    }

    /// <param name="n">Number of the resident in the order of moving in.</param><param name="home">The home from the city's records, if there is one.</param>
    public Life Plan(int n, int? home)
    {
        var crew = n < posts.Length * 3; var work = -1; if (crew) work = posts[n % posts.Length];
        var kind = Draw(n, 1); var lives = Lives(n, home ?? (crew ? Nearest(cottages.Concat(flats).Concat(houses), work, 30, Draw(n, 2)) : (kind < 0.62 ? cottages : kind < 0.8 ? houses : flats) is { Length: > 0 } list ? list[(int)(Draw(n, 2) * list.Length)] : dwellings[(int)(Draw(n, 2) * dwellings.Length)]), crew || home is not null);
        var trade = Draw(n, 3); if (!crew && trade < 0.72) { var (hx, hz) = Middle(lives); var close = workplaces.Where(i => { var (x, z) = Middle(i); return Math.Abs(x - hx) + Math.Abs(z - hz) < MaxCommute; }); if (close.Any()) work = Nearest(close, lives, 16, Draw(n, 4)); }
        // Every so many residents one is with the police, and walks the beat around their own home day and night.
        var officer = !crew && n % OfficerEvery == 7;
        // Three shifts at the counters; elsewhere mostly office hours, some evenings and nights.
        var start = crew ? new[] { 5, 13, 21 }[n / posts.Length] * 60 : trade < 0.5 ? 390 + (int)(Draw(n, 5) * 13) * 15 : trade < 0.66 ? 750 + (int)(Draw(n, 5) * 9) * 15 : 1230 + (int)(Draw(n, 5) * 5) * 15;
        var day = new List<Errand>(); void Go(double at, int lot, string what) => day.Add(new((int)((at % 1440 + 1440) % 1440), lot, what));
        if (officer) { var on = PatrolShifts[n / OfficerEvery % PatrolShifts.Length] * 60; Go(on, lives, "patrol"); Leisure(on + Shift, on >= 1200 ? 0 : 1); return new(lives, -1, (on, on + Shift), day.OrderBy(e => e.From).ToArray()); }
        if (work >= 0)
        {
            var travel = Minutes(lives, work); Go(start - travel - 6, work, "work"); var end = start + Shift;
            if (!crew && start is >= 390 and < 600 && Draw(n, 6) < 0.45) { Go(690 + Draw(n, 7) * 60, Nearest(cafes, work, 3, Draw(n, 8)), "eat"); Go(790 + Draw(n, 7) * 40, work, "work"); }
            Leisure(end + (crew ? 6 : 0), start >= 1200 ? 0 : start >= 720 ? 1 : 2); if (start >= 1200 && Minutes(lives, Nearest(parks, lives, 1, 0)) < 70) { var leave = start - travel - 6; Go(leave - 230 + Draw(n, 9) * 40, Nearest(parks, lives, 1, 0), "park"); Go(leave - 100, lives, "home"); }   // before a night at work, when the park is close
        }
        else { var rise = 390 + Draw(n, 10) * 150; var park = Nearest(parks, lives, 1, 0); if (Minutes(lives, park) < 150) Go(rise, park, "park"); Go(rise + 190 + Draw(n, 11) * 60, Pick(12), Draw(n, 12) < 0.5 ? "eat" : "shop"); Go(rise + 400, lives, "home"); Leisure(900 + Draw(n, 13) * 90, 2); }
        return new(lives, work, (start, start + Shift), day.OrderBy(e => e.From).ToArray());

        int Pick(int salt) => Draw(n, salt) < 0.5 ? Nearest(cafes, lives, 3, Draw(n, 14)) : Nearest(shops, lives, 2, Draw(n, 14));
        // After work: a coffee, the shop or the park, then home, for some with a while in the front yard.
        void Leisure(double from, int stops)
        {
            var at = work >= 0 ? work : lives;
            for (var k = 0; k < stops; k++)
            {
                var wish = Draw(n, 20 + k); var stay = 95 + Draw(n, 30 + k) * 90;
                var (to, what) = wish < 0.38 ? (Nearest(cafes, lives, 4, Draw(n, 40 + k)), "eat") : wish < 0.55 ? (Nearest(shops, lives, 2, Draw(n, 40 + k)), "shop") : (Nearest(parks, lives, 1, 0), "park"); var walk = Minutes(at, to);
                // In the evening some would rather go out, and stay longer.
                var late = 0; if (bars.Length > 0 && from > 1040 && Draw(n, 70 + k) < 0.4 && Minutes(at, bars[0]) < 130) { (to, what, late) = (bars[0], "eat", 150); wish = 0; walk = Minutes(at, to); }
                // Not too far, and home again at a decent hour.
                if (wish > 0.92 || walk > 150 || from + walk + stay + Minutes(to, lives) > Bedtime + late) continue; Go(from, to, what); from += walk + stay; at = to;
            }
            var there = from + Minutes(at, lives); if (lots[lives].Building!.Style is "cottage" or "house" && there is > 420 and < 1290 && Draw(n, 50) < 0.55) { Go(from, lives, "yard"); from = there + 40 + Draw(n, 51) * 90; }
            Go(from, lives, "home");
        }
    }
    /// <summary>City minutes it takes to walk from one place to another, with the usual wait at every light.</summary>
    public double Minutes(int from, int to) { var way = ways.Route(Door(from), Door(to)); return (Stroll.Length(way) / Walking + way.Count(p => p.Over is not null) * AtTheLight) * CityClock.Rate; }
    private int Nearest(IEnumerable<int> lots, int from, int among, double draw)
    {
        var (x, z) = Middle(from); var near = lots.OrderBy(i => { var (a, b) = Middle(i); return Math.Abs(a - x) + Math.Abs(b - z); }).ThenBy(i => i).Take(among).ToArray(); return near[(int)(draw * near.Length)];
    }
    private (double X, double Z) Middle(int lot) { var b = lots[lot].Bounds; return ((b.X0 + b.X1) / 2, (b.Z0 + b.Z1) / 2); }
    /// <summary>A number in [0, 1) that depends only on the resident and the question.</summary>
    internal static double Draw(int n, int salt) { var h = (uint)(n * 73856093) ^ (uint)(salt * 19349663) ^ 0x9e3779b9; h ^= h >> 16; h *= 0x7feb352d; h ^= h >> 15; h *= 0x846ca68b; h ^= h >> 16; return h / 4294967296d; }
}
