namespace Realm.Domain;

/// <summary>What a blow with the fist can reach. The browser swings at once; whether somebody is hit is decided here.</summary>
public static class Fists
{
    /// <summary>Metres between two people, half the angle in front of the fist, seconds from the start of the swing to the blow, and until the next swing.</summary>
    public const double Reach = 1.35, HalfAngle = 0.85, Windup = 0.16, Rest = 0.65;
    /// <summary>Metres somebody is pushed by a blow.</summary>
    public const double Push = 0.45;
    public static bool Hits(double x, double z, double yaw, double tx, double tz)
    {
        double dx = tx - x, dz = tz - z, far = Math.Sqrt(dx * dx + dz * dz); if (far > Reach) return false; if (far < 0.05) return true;
        return (dx * Math.Sin(yaw) + dz * Math.Cos(yaw)) / far >= Math.Cos(HalfAngle);
    }
    /// <summary>Nothing solid between two places: asked every quarter of a metre.</summary>
    public static bool Clear(double x, double z, double tx, double tz, Func<double, double, bool> free)
    {
        double dx = tx - x, dz = tz - z, far = Math.Sqrt(dx * dx + dz * dz); for (var at = 0.25; at < far; at += 0.25) if (!free(x + dx / far * at, z + dz / far * at)) return false; return true;
    }
}

public enum Nature { Calm, Timid, Proud, Dutiful }
public enum Feeling { Normal, Surprised, Annoyed, Angry, Afraid }
public enum Answer { Startle, Scold, Flee, Fight, Call }

/// <summary>How annoyed one resident is with one player, from 0 to 100, and what they do about it. Not everybody is alike.</summary>
public static class Temper
{
    public const double Nudge = 5, Punch = 34, Again = 10, StillAtIt = 12, CoolPerSecond = 0.3, CalmAgain = 8;
    public static Nature Of(int number) => ((number * 7919 + 13) % 10) switch { 0 or 1 or 2 => Nature.Calm, 3 or 4 or 5 => Nature.Timid, 6 or 7 => Nature.Proud, _ => Nature.Dutiful };
    /// <param name="before">Blows this resident has already taken from the player.</param><param name="reacting">Hit while still scolding, running or fighting.</param>
    public static double Struck(double was, int before, bool reacting) => Math.Min(100, was + Punch + Again * Math.Min(before, 3) + (reacting ? StillAtIt : 0));
    public static double Cooled(double was, double dt) => Math.Max(0, was - CoolPerSecond * dt);
    public static Feeling Feels(double v, Nature nature) => v < CalmAgain ? Feeling.Normal : v < 20 ? Feeling.Surprised : nature == Nature.Timid && v >= 34 ? Feeling.Afraid : v < 50 ? Feeling.Annoyed : v < 88 || nature == Nature.Proud ? Feeling.Angry : Feeling.Afraid;
    /// <summary>Annoyance from which somebody of this nature calls the police.</summary>
    public static double CallsAt(Nature n) => n switch { Nature.Dutiful => 30, Nature.Timid => 60, Nature.Calm => 72, _ => 95 };
    public static Answer Next(double v, Nature n, bool called) =>
        !called && v >= CallsAt(n) ? n is Nature.Dutiful or Nature.Calm ? Answer.Call : Answer.Flee
        : n switch { Nature.Timid => Answer.Flee, Nature.Proud => v >= 34 ? Answer.Fight : Answer.Scold, _ => v >= 88 ? Answer.Flee : v >= 20 ? Answer.Scold : Answer.Startle };
}

/// <summary>What the police charge, and how much it costs. The limits agree with the table laws.</summary>
public static class Penalty
{
    public const string Disorder = "ORD-01", Assault = "AST-01", Damage = "VND-01";
    /// <summary>Seconds of waiting at the station that make up for a hundred RC, for those who cannot pay.</summary>
    public const double SecondsPerHundred = 20, LeastSeconds = 30, MostSeconds = 180;
    public static (string Law, long Amount) For(int blows, int victims, int officersHit, int fled)
    {
        var assault = blows >= 3 || victims >= 2 || officersHit > 0;
        return assault ? (Assault, Math.Min(500_000, 50_000 + 6_000L * Math.Max(0, blows - 3) + 15_000L * Math.Max(0, victims - 1) + 40_000L * officersHit + 10_000L * Math.Min(3, fled)))
            : (Disorder, Math.Min(80_000, 10_000 + 8_000L * Math.Max(0, blows - 1) + 10_000L * Math.Min(3, fled)));
    }
    public static double Seconds(long amount) => Math.Clamp(amount / 10_000d * SecondsPerHundred, LeastSeconds, MostSeconds);
    public static string Reason(string law, int blows, int victims, int fled) => (law == Assault ? $"Tấn công người khác: {blows} cú đấm, {victims} người bị đánh" : $"Gây rối trật tự: {blows} cú đấm") + (fled > 0 ? ", bỏ chạy khi được yêu cầu dừng" : "");
}

/// <summary>The way on foot around whatever is solid: a search on a grid that is asked only when the straight way is closed.</summary>
public static class FootSearch
{
    private const int Most = 9000;
    /// <param name="free">Whether a body fits at a place.</param><param name="cell">Metres of a square.</param>
    /// <returns>Places to walk to one after the other, or null when there is no way.</returns>
    public static List<(double X, double Z)>? Find(double x, double z, double tx, double tz, Func<double, double, bool> free, double cell = 0.8, double room = 45)
    {
        int gx = (int)Math.Round((tx - x) / cell), gz = (int)Math.Round((tz - z) / cell), wide = (int)(room / cell); if (gx == 0 && gz == 0) return [(tx, tz)];
        var cost = new Dictionary<(int, int), double> { [(0, 0)] = 0 }; var from = new Dictionary<(int, int), (int, int)>(); var closed = new HashSet<(int, int)>(); var open = new PriorityQueue<(int X, int Z), double>(); open.Enqueue((0, 0), 0); (int X, int Z)? end = null; var near = double.MaxValue; (int, int) best = (0, 0);
        while (open.TryDequeue(out var at, out _) && closed.Count < Most)
        {
            if (!closed.Add(at)) continue; var left = Math.Sqrt(Math.Pow(at.X - gx, 2) + Math.Pow(at.Z - gz, 2)); if (left < near) (near, best) = (left, at); if (left < 1.5) { end = at; break; }
            for (var dx = -1; dx <= 1; dx++) for (var dz = -1; dz <= 1; dz++)
            {
                if (dx == 0 && dz == 0) continue; var to = (X: at.X + dx, Z: at.Z + dz); if (closed.Contains(to) || to.X < Math.Min(0, gx) - wide || to.X > Math.Max(0, gx) + wide || to.Z < Math.Min(0, gz) - wide || to.Z > Math.Max(0, gz) + wide) continue;
                if (!free(x + to.X * cell, z + to.Z * cell) || dx != 0 && dz != 0 && (!free(x + at.X * cell, z + to.Z * cell) || !free(x + to.X * cell, z + at.Z * cell))) continue;
                var c = cost[at] + (dx != 0 && dz != 0 ? 1.414 : 1); if (cost.TryGetValue(to, out var known) && known <= c) continue; cost[to] = c; from[to] = at; open.Enqueue(to, c + Math.Sqrt(Math.Pow(to.X - gx, 2) + Math.Pow(to.Z - gz, 2)));
            }
        }
        if (end is null && near > 4) return null; var way = new List<(double, double)>(); if (end is not null) way.Add((tx, tz)); for (var at = end ?? best; at != (0, 0); at = from[at]) way.Add((x + at.Item1 * cell, z + at.Item2 * cell)); way.Reverse(); return way;
    }
}
