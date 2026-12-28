using Realm.Api.Residents;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.Realtime;

/// <summary>Names for people who appear somewhere for a while. Each comes up again only after all the others.</summary>
public static class Folk
{
    private static readonly string[] women = ["Thu", "Mai", "Ngọc", "Lành", "Vy", "Yến", "Hà", "Lan", "Sáu", "Trâm", "Nhàn", "Oanh", "Diệp", "Hiền", "Loan", "Phượng", "Quyên", "Thảo", "Uyên", "Xuân", "Bích", "Châu", "Dung", "Giang", "Hoa", "Kim", "Liên", "My", "Nga", "Quỳnh"], men = ["Tuấn", "Bình", "Khoa", "Phúc", "Long", "Sơn", "Đạt", "Tám", "Năm", "Quân", "Hải", "Thịnh", "Bảy", "Kiên", "An", "Bảo", "Cường", "Dũng", "Hùng", "Khánh", "Lộc", "Minh", "Nam", "Phong", "Quang", "Sang", "Thành", "Toàn", "Vinh", "Việt"];
    private static int next;
    public static string Name(bool woman) { var n = (int)((uint)Interlocked.Increment(ref next) % 90); return (woman ? new[] { "Chị ", "Cô ", "Bà " } : ["Anh ", "Chú ", "Ông "])[n / 30] + (woman ? women : men)[(n * 7 + n / 30) % 30]; }
}

/// <summary>People in the streets around whoever plays: on their way from one door to another, running, sweeping the pavement, or talking with a friend. They fill up what the residents leave empty, and are gone once nobody is near. Runs on the simulation loop.</summary>
public sealed class Passers(WorldMap map)
{
    private const double Near = 48, From = 20, To = 62, Gone = 90, Hears = 3.4; private const int MostAround = 30, MostInCity = 240;
    private sealed class Walker(Actor who, string role) { public Actor Who { get; } = who; public string Role { get; } = role; public Stroll? Stroll; public double Rest, Quiet; public double Speed = 1.2; public int Lot, Stops, Turn; public Actor About = null!; }
    private readonly List<Walker> all = []; private readonly Crowd crowd = new(); private double next; private readonly Func<double, double, (double X, double Z)> solid = (x, z) => map.Resolve(x, z, 0.22);
    public event Action<Actor, string>? Said; public IEnumerable<Actor> People => all.Select(w => w.Who); public int Count => all.Count;
    private static readonly Dictionary<string, string[]> lines = new()
    {
        ["walk"] = ["Chào bạn!", "Hôm nay trời đẹp ghê.", "Tôi đang vội chút, chào nhé.", "Phố mình dạo này đông vui thật.", "Quán đầu đường mới có món ngon đấy."], ["jog"] = ["Chạy cùng không?", "Thêm một vòng nữa thôi!"], ["sweep"] = ["Phố sạch thì ai cũng vui.", "Bạn bỏ rác đúng chỗ giúp cô chú nhé."],
        ["friends"] = ["Cuối tuần đi câu cá không?", "Ông thấy trận bóng tối qua chưa?", "Để tôi kể nghe này.", "Bữa nào qua nhà tôi ăn lẩu nhé."], ["student"] = ["Mai có bài kiểm tra rồi.", "Học xong đi ăn kem không?"], ["courier"] = ["Đơn này giao nốt là xong.", "Bạn biết số nhà này ở đâu không?"]
    };
    /// <summary>How many people belong around a player at this hour, the residents among them.</summary>
    private static int Wanted(double minute, bool rain) { var h = minute / 60; var n = h is >= 7 and < 21 ? 26 : h is >= 5.5 and < 7 ? 14 : h is >= 21 and < 23 ? 14 : 6; return rain ? n / 2 : n; }

    public void Tick(double dt, double minute, bool rain, IReadOnlyCollection<Client> clients, Neighbours residents, Traffic traffic, Func<string, string, string[]?, Actor> cast)
    {
        var out_ = clients.Where(c => c.Actor.Space == 0).ToArray(); all.RemoveAll(w => !out_.Any(c => Away(c.Actor, w.Who) < Gone)); if (out_.Length == 0) return;
        crowd.Clear(); foreach (var c in out_) if (c.Car is null) crowd.Add(Seen(c.Actor)); foreach (var a in residents.Outdoors) if (out_.Any(c => Away(c.Actor, a) < Gone)) crowd.Add(Seen(a)); foreach (var w in all) crowd.Add(Seen(w.Who));
        if ((next -= dt) <= 0)
        {
            next = 0.25; foreach (var c in out_)
            {
                if (c.Car is { } car && Math.Abs(car.Body.Speed) > 9 || all.Count >= MostInCity) continue; var mine = all.Count(w => Away(c.Actor, w.Who) < Gone); if (mine >= MostAround || mine + residents.Outdoors.Count(a => Away(c.Actor, a) < Near) >= Wanted(minute, rain)) continue; Appear(c.Actor, minute, residents.Population, cast);
            }
        }
        foreach (var w in all.ToArray()) { Live(w, dt, minute, residents.Population, traffic); Greet(w, dt, out_); }
    }
    private static double Away(Actor a, Actor b) => Math.Sqrt((a.X - b.X) * (a.X - b.X) + (a.Z - b.Z) * (a.Z - b.Z));
    private static Passer Seen(Actor a) { var v = a.Motion switch { "walk" => 1.3, "jog" => 3, _ => 0 }; return new(a.Id, a.X, a.Z, Math.Sin(a.Yaw) * v, Math.Cos(a.Yaw) * v); }

    /// <summary>Out of a door some way off, so that nobody is seen to come from nowhere.</summary>
    private void Appear(Actor about, double minute, Population city, Func<string, string, string[]?, Actor> cast)
    {
        var doors = map.Lots.Select((l, i) => (l, i)).Where(p => p.l.Building is { Style: not "cottage" } b && p.l.Site is null && map.Stands(p.i)).Select(p => (p.i, d: Distance(about, p.l))).Where(p => p.d is > From and < To).ToArray(); if (doors.Length == 0) return;
        // Mostly out of the houses of the street the player is in.
        var street = map.Lots[doors.MinBy(p => p.d).i].Street; if (Random.Shared.NextDouble() < 0.8 && doors.Where(p => map.Lots[p.i].Street == street).ToArray() is { Length: > 0 } same) doors = same; var lot = doors[Random.Shared.Next(doors.Length)].i; var draw = Random.Shared.NextDouble(); var h = minute / 60;
        var role = h is >= 5 and < 9 && draw < 0.3 || draw < 0.08 ? "jog" : h is >= 6 and < 17 && draw < 0.24 ? "sweep" : h is >= 6.5 and < 18 && draw < 0.42 ? "student" : draw < 0.5 ? "courier" : draw < 0.72 ? "friends" : "walk"; var first = Make(role, lot, about, cast); if (!Send(first, city, 0.3)) return; all.Add(first);
        if (role is not ("friends" or "student")) return; var second = Make(role, lot, about, cast); second.Speed = first.Speed; second.Stops = first.Stops; var way = Way(lot, first.Lot, city, 1.05); if (way is null) return; second.Lot = first.Lot; second.Stroll = new(second.Who.Id, way, second.Speed); (second.Who.X, second.Who.Z) = (way[0].X + 0.6, way[0].Z); all.Add(second);
    }
    private static Walker Make(string role, int lot, Actor about, Func<string, string, string[]?, Actor> cast)
    {
        var woman = Random.Shared.Next(2) == 0; var clothes = role == "sweep" ? Uniforms.For("factory", woman, 2) : null; var a = cast(role switch { "sweep" => "Lao công ", "courier" => "Giao hàng ", _ => "" } + Folk.Name(woman), woman ? "female" : "male", clothes); a.Space = 0;
        return new(a, role) { Lot = lot, About = about, Speed = role == "jog" ? 2.9 + Random.Shared.NextDouble() * 0.5 : 1.1 + Random.Shared.NextDouble() * 0.4, Quiet = 1 + Random.Shared.NextDouble() * 3, Stops = role == "sweep" ? 8 : role == "jog" ? 6 : Random.Shared.Next(3, 6) };
    }
    private static double Distance(Actor a, Lot l) { var f = l.Building!.Footprint; double x = (f.X0 + f.X1) / 2 - a.X, z = (l.Building.Facing > 0 ? f.Z1 : f.Z0) - a.Z; return Math.Sqrt(x * x + z * z); }
    /// <summary>To another door, on the same side of the street as a rule, so that people pass by the player instead of waiting at the lights at its ends.</summary>
    private bool Send(Walker w, Population city, double side)
    {
        var (x, z) = Middle(w.Lot); var here = map.Lots[w.Lot]; bool Close(int i, double most) { var (gx, gz) = Middle(i); return Math.Abs(gx - w.About.X) + Math.Abs(gz - w.About.Z) < most && Math.Abs(gx - x) + Math.Abs(gz - z) > 16; }
        var all_ = Enumerable.Range(0, map.Lots.Count).Where(i => i != w.Lot && map.Lots[i] is { Building: not null, Site: null } && Close(i, 110)).ToArray(); var goals = Random.Shared.NextDouble() < 0.85 ? all_.Where(i => map.Lots[i].Street == here.Street && map.Lots[i].Building!.Facing == here.Building!.Facing && Close(i, 75)).ToArray() : all_; if (goals.Length == 0) goals = all_; if (goals.Length == 0) return false;
        var to = goals[Random.Shared.Next(goals.Length)]; if (Way(w.Lot, to, city, side) is not { } way) return false; w.Stroll = new(w.Who.Id, way, w.Speed); if (w.Who is { X: 0, Z: 0 }) (w.Who.X, w.Who.Z) = (way[0].X, way[0].Z); w.Lot = to; return true;
    }
    private (double X, double Z) Middle(int lot) { var f = map.Lots[lot].Building!.Footprint; return ((f.X0 + f.X1) / 2, (f.Z0 + f.Z1) / 2); }
    private static List<Footstep>? Way(int from, int to, Population city, double side) { var way = Footways.KeepRight(city.Ways.Route(city.Door(from), city.Door(to)), side); return way.Count > 1 ? way : null; }

    private void Live(Walker w, double dt, double minute, Population city, Traffic traffic)
    {
        var a = w.Who; if (w.Stroll is { } s)
        {
            s.Advance(dt, minute, traffic, crowd, solid); (a.X, a.Z, a.Yaw, a.Motion) = (s.X, s.Z, s.Yaw, s.Walking ? w.Role == "jog" ? "jog" : "walk" : "idle"); if (!s.Done) return; w.Stroll = null; w.Stops--;
            // At the door: some go in and are gone, others stay a while in front of it.
            if (w.Stops <= 0 && w.Role != "friends") { all.Remove(w); return; } w.Rest = w.Role switch { "sweep" => 14, "jog" => 4, "friends" => 18, "courier" => 6, _ => 8 } + Random.Shared.NextDouble() * 10; a.Motion = w.Role switch { "sweep" => "fix", "friends" => "talk", "jog" => "stretch", _ => "idle2" };
            if (w.Role is "friends" or "student" && all.Find(o => o != w && o.Role == w.Role && o.Stroll is null && Away(o.Who, a) < 2.5) is { } friend) { a.Yaw = Math.Atan2(friend.Who.X - a.X, friend.Who.Z - a.Z); friend.Who.Yaw = a.Yaw + Math.PI; } return;
        }
        if ((w.Rest -= dt) > 0) return; if (w.Stops <= 0 || !Send(w, city, 0.2 + Random.Shared.NextDouble() * 0.5)) all.Remove(w);
    }
    private void Greet(Walker w, double dt, Client[] here)
    {
        if ((w.Quiet -= dt) > 0) return; w.Quiet = 0.5; if (!here.Any(c => c.Car is null && Away(c.Actor, w.Who) < Hears)) return; w.Quiet = 30 + Random.Shared.NextDouble() * 40; if (w.Role is "walk" or "courier" && Random.Shared.Next(3) == 0) return; Said?.Invoke(w.Who, lines[w.Role][w.Turn++ % lines[w.Role].Length]);
    }
}
