using System.Text.Json;
using Realm.Domain;
using Realm.Domain.Badminton;
using Xunit;
using Xunit.Abstractions;

namespace Realm.UnitTests;

public class ParkTests(ITestOutputHelper log)
{
    private static readonly ParkGround Park = new("Công viên", new(205, -64, 285, 20), 259);
    private static bool Blocked(double x, double z, double r = 0.35) => Park.Walls.Any(w => x > w.X0 - r && x < w.X1 + r && z > w.Z0 - r && z < w.Z1 + r);

    /// <summary>Walks over the free ground in steps of half a metre from the gate.</summary>
    private static HashSet<(int, int)> Reached()
    {
        var seen = new HashSet<(int, int)>(); var next = new Queue<(int, int)>(); (int, int) Cell(double x, double z) => ((int)Math.Round(x * 2), (int)Math.Round(z * 2)); next.Enqueue(Cell(Park.Gate, Park.Bounds.Z0 + 0.3)); seen.Add(next.Peek());
        while (next.TryDequeue(out var c)) foreach (var (dx, dz) in new[] { (1, 0), (-1, 0), (0, 1), (0, -1) }) { var n = (c.Item1 + dx, c.Item2 + dz); double x = n.Item1 / 2.0, z = n.Item2 / 2.0; if (x < 205 || x > 285 || z < -64.5 || z > 20.5 || Blocked(x, z) || !seen.Add(n)) continue; next.Enqueue(n); } return seen;
    }
    [Fact] public void Everything_can_be_walked_to_from_the_gate()
    {
        var seen = Reached(); bool Near(double x, double z, double r) => seen.Any(c => Math.Pow(c.Item1 / 2.0 - x, 2) + Math.Pow(c.Item2 / 2.0 - z, 2) < r * r);
        foreach (var s in Park.Stations) Assert.True(Near(s.X, s.Z, 1.25), $"{s.Label} at {s.X}, {s.Z}"); foreach (var b in Park.Benches) Assert.True(Near(b.X + Math.Sin(b.Yaw) * 0.8, b.Z + Math.Cos(b.Yaw) * 0.8, 0.8), $"bench at {b.X}, {b.Z}");
        foreach (var (x, z) in Park.Courts) { Assert.True(Near(x, z - 4, 0.6)); Assert.True(Near(x, z + 4, 0.6)); } Assert.True(Near((Park.Bridge.X0 + Park.Bridge.X1) / 2, Park.Pond.Z, 0.6)); Assert.True(Near(Park.Back, Park.Bounds.Z1, 1));
    }
    [Fact] public void Nothing_stands_inside_something_else()
    {
        foreach (var b in Park.Benches) Assert.False(Blocked(b.X, b.Z, 0.1), $"bench at {b.X}, {b.Z}"); foreach (var l in Park.Lamps) Assert.False(Blocked(l.X, l.Z, 0.05), $"lamp at {l.X}, {l.Z}");
        var solid = Park.Things.Where(t => t.W > 0).ToArray(); foreach (var a in solid) foreach (var b in solid) if (a != b) Assert.True(Math.Abs(a.X - b.X) > (Size(a).W + Size(b).W) / 2 - 0.01 || Math.Abs(a.Z - b.Z) > (Size(a).D + Size(b).D) / 2 - 0.01, $"{a.Kind} and {b.Kind}");
        static (double W, double D) Size(ParkThing t) => Math.Abs(Math.Cos(t.Yaw)) > 0.7 ? (t.W, t.D) : (t.D, t.W);
    }
    [Fact] public void The_track_is_free_and_counts_its_sides()
    {
        double x = (Park.Track.X0 + Park.Track.X1) / 2, z = (Park.Track.Z0 + Park.Track.Z1) / 2; Assert.Equal([0, 1, 2, 3], new[] { Park.OnTrack(x, Park.Track.Z0), Park.OnTrack(Park.Track.X1, z), Park.OnTrack(x, Park.Track.Z1), Park.OnTrack(Park.Track.X0, z) }.Select(q => { Assert.True(q.Away < 0.01); return q.Quarter; }));
        for (var u = Park.Track.X0 + 8; u < Park.Track.X1 - 8; u += 0.5) { Assert.False(Blocked(u, Park.Track.Z0)); Assert.False(Blocked(u, Park.Track.Z1)); } for (var v = Park.Track.Z0 + 8; v < Park.Track.Z1 - 8; v += 0.5) { Assert.False(Blocked(Park.Track.X0, v)); Assert.False(Blocked(Park.Track.X1, v)); } Assert.InRange(Park.TrackLength, 230, 280);
    }

    [Theory]
    [InlineData(Stroke.Clear, 2.4, 4, 5.8, 1.3, 2.6)] [InlineData(Stroke.Clear, 0.6, 4, 5.8, 1.3, 2.8)] [InlineData(Stroke.Drop, 2.4, 4, 1.8, 0.7, 1.7)] [InlineData(Stroke.Smash, 2.5, 3.5, 4.3, 0.25, 0.9)] [InlineData(Stroke.Drop, 0.5, 1.5, 1.5, 0.5, 1.6)]
    public void Strokes_pass_the_net_and_land_where_they_were_meant(Stroke stroke, double high, double back, double to, double least, double most)
    {
        var f = Flight.To(new(0.5, high, -back), -1.2, to, stroke); log.WriteLine($"{stroke} from {high} m: {f.Lasts:0.00} s, {f.Speed.Length:0} m/s, lands {f.Lands.X:0.00}, {f.Lands.Z:0.00}"); Assert.False(f.Netted); Assert.InRange(f.Lasts, least, most); Assert.InRange(f.Lands.Z, to - 0.7, to + 0.9); Assert.InRange(f.Lands.X, -1.7, -0.7);
    }
    [Fact] public void A_shuttle_that_is_too_low_falls_from_the_net() { var f = new Flight(new(0, 1.2, -2), new(0, 0.5, 14)); Assert.True(f.Netted); Assert.True(f.Lands.Z < 0); }
    [Fact] public void A_game_goes_to_twenty_one_with_two_to_spare_and_never_beyond_thirty()
    {
        var s = new Score(21, 3); for (var i = 0; i < 20; i++) { Assert.False(s.Win(0)); Assert.False(s.Win(1)); } Assert.False(s.Win(0)); Assert.False(s.Win(1)); Assert.False(s.Win(0)); Assert.True(s.Win(0)); Assert.Equal([23, 21], s.Past[0]); Assert.False(s.Over);
        s.Next(); for (var i = 0; i < 29; i++) { s.Win(0); s.Win(1); } Assert.Equal([29, 29], s.Points); Assert.True(s.Win(1)); s.Next(); for (var i = 0; i < 20; i++) s.Win(1); Assert.False(s.Over); Assert.True(s.Win(1)); Assert.True(s.Over); Assert.Equal(1, s.Winner);
    }
    [Fact] public void The_server_stands_right_with_an_even_score_and_left_with_an_odd_one() { var s = new Score(21, 1) { Server = 1 }; Assert.Equal(1, s.From); s.Win(1); Assert.Equal(-1, s.From); s.Win(0); Assert.Equal(0, s.Server); Assert.Equal(1, s.From); s.Win(0); Assert.Equal(-1, s.From); }

    private Match Play(int a, int b, int seed, out int points, out int strokes)
    {
        var m = new Match(new(0, a), new(1, b), new(11, 1), new Random(seed)); points = strokes = 0; var reasons = new Dictionary<string, int>(); for (var i = 0; i < 20 * 60 * 40 && m.Phase != Phase.Over; i++)
        {
            m.Step(0.05); foreach (var e in m.News) { if (e.What == "point") { points++; reasons[e.Why] = reasons.GetValueOrDefault(e.Why) + 1; } if (e.What == "hit") strokes++; } m.News.Clear();
            foreach (var p in m.Players) { var g = m.Ground(p.Side); Assert.InRange(p.X, g.X0 - 3.5, g.X1 + 3.5); Assert.True(p.Z * Court.Way(p.Side) < 0); }
        }
        log.WriteLine($"{a} against {b}: {string.Join("-", m.Score.Past[0])}, {points} rallies, {(double)strokes / points:0.0} strokes each, longest {m.Longest}, {m.Played:0} s, {string.Join(" ", reasons.Select(r => $"{r.Key} {r.Value}"))}"); Assert.Equal(Phase.Over, m.Phase); return m;
    }
    [Fact] public void Computers_play_whole_matches_and_the_better_one_wins()
    {
        var won = 0; double all = 0, rallies = 0; for (var i = 0; i < 12; i++) { var m = Play(2, 0, i, out var points, out var strokes); if (m.Score.Winner == 0) won++; all += strokes; rallies += points; } Assert.True(won >= 10, $"{won} of 12"); for (var level = 0; level < 3; level++) { Play(level, level, 40 + level, out var points, out var strokes); Assert.InRange((double)strokes / points, 1.2, 24); }
    }
    [Fact] public void Somebody_who_never_swings_loses_and_nobody_can_strike_from_afar()
    {
        var m = new Match(new(0), new(1, 1), new(11, 1), new Random(3)); for (var i = 0; i < 20 * 60 * 20 && m.Phase != Phase.Over; i++) { m.Place(0, 2.5, -6.4); m.Swing(0, Stroke.Clear, 0, 0); m.Step(0.05); if (m.Players[0].Hits > 0) { var s = m.News.Where(e => e.What == "hit" && e.Side == 0); foreach (var e in s) if (e.Why != "serve") Assert.InRange(Math.Abs(m.Shuttle.X - 2.5), 0, 6); } m.News.Clear(); } Assert.Equal(Phase.Over, m.Phase);
        var idle = new Match(new(0), new(1, 0), new(11, 1), new Random(5)); for (var i = 0; i < 20 * 60 * 30 && idle.Phase != Phase.Over; i++) { idle.Step(0.05); idle.News.Clear(); } Assert.Equal(1, idle.Score.Winner);
    }
    [Fact] public void Nobody_is_held_in_a_box_while_somebody_serves()
    {
        var m = new Match(new(0), new(1), new(11, 1), new Random(4)); var ready = m.Ground(1); while (m.Phase != Phase.Serve) m.Step(0.05); Assert.Equal(ready, m.Ground(1)); Assert.True(ready.X0 < -Court.Double && ready.X1 > Court.Double && ready.Z0 > 0); for (var side = 0; side < 2; side++) { var at = m.Stand(side); Assert.True(Court.In(at.X, at.Z)); Assert.True(at.Z * Court.Way(side) < 0); } Assert.True(m.Stand(0).X * m.Stand(1).X < 0);
    }
    /// <summary>A smash is a jump: the shuttle is struck a moment after the button, and higher than anybody reaches from the ground.</summary>
    [Fact] public void A_smash_is_struck_in_the_air()
    {
        (double After, double High, bool Hit) Try(Stroke stroke, double when)
        {
            var m = new Match(new(0), new(1), new(11, 1), new Random(9)); m.Score.Server = 0; while (m.Phase != Phase.Serve) m.Step(0.05); m.Place(0, 0, -4); m.Swing(0, Stroke.Clear, 0, 0); var pressed = -1.0; m.News.Clear();
            for (var t = 0.0; t < 6 && m.Phase == Phase.Rally; t += 0.05) { m.Place(1, m.Flight!.Lands.X, m.Flight.Lands.Z); if (pressed < 0 && m.Shuttle.Z > 2 && m.Shuttle.Y < when && m.Flown > 0.5) { pressed = t; m.Swing(1, stroke, 0, 0); } var high = m.Shuttle.Y; m.Step(0.05); if (m.News.Any(e => e.What == "hit" && e.Side == 1)) return (t - pressed, m.Flight!.From.Y, true); m.News.Clear(); } return (0, 0, false);
        }
        var smash = Try(Stroke.Smash, 4.2); log.WriteLine($"smash {smash.After:0.00} s after the button, at {smash.High:0.00} m"); Assert.True(smash.Hit); Assert.InRange(smash.After, Match.Leap - 0.05, 0.5); Assert.True(smash.High > Match.Highest); var late = Try(Stroke.Smash, 1.9); log.WriteLine($"late {late}"); Assert.True(late.Hit); Assert.InRange(late.After, 0, 0.06); var clear = Try(Stroke.Clear, 4.2); log.WriteLine($"clear {clear}"); Assert.True(clear.Hit); Assert.InRange(clear.High, 0, Match.Highest);
    }
    /// <summary>The same strokes as the browser's test reads: both sides must work out the same flight.</summary>
    [Fact] public void The_browser_knows_the_same_flights()
    {
        var file = Path.Combine(AppContext.BaseDirectory, "../../../../../../WebClient/tests/badminton.json"); var flights = new[] { (new Spot(0.4, 2.5, -4), Stroke.Clear, -1.5, 5.8), (new Spot(-1, 2.6, -3), Stroke.Smash, 1.5, 4.3), (new Spot(1, 2.4, 5), Stroke.Drop, -1, -1.6), (new Spot(0.2, 0.7, 1.7), Stroke.Drop, 0.5, -1.4) }.Select(q => Flight.To(q.Item1, q.Item3, q.Item4, q.Item2)).Append(new Flight(new(0, 1.2, -2), new(0.4, 0.5, 14)));
        var text = JsonSerializer.Serialize(flights.Select(f => new { p = new[] { f.From.X, f.From.Y, f.From.Z }, v = new[] { f.Speed.X, f.Speed.Y, f.Speed.Z }, netted = f.Netted, lasts = Math.Round(f.Lasts, 4), at = new[] { 0.1, 0.3, f.Lasts }.Select(t => f.At(t)).Select(s => new[] { Math.Round(s.X, 4), Math.Round(s.Y, 4), Math.Round(s.Z, 4) }) })); if (!File.Exists(file)) File.WriteAllText(file, text); Assert.Equal(File.ReadAllText(file), text);
    }
}
