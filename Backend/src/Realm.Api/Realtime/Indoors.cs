using Realm.Api.Residents;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.Realtime;

/// <summary>Life inside the buildings: people at the desks, a cleaner in the corridors, neighbours on their way from the lift to their door, guests at the tables, patients in the beds and those the police hold. They are there while a player is on that floor, and cost nothing otherwise. Runs on the simulation loop.</summary>
public sealed class Indoors(WorldMap map)
{
    private const double Leaves = 20, Greets = 3.2; private const int Most = 9;
    private sealed class Extra(Actor who, string role) { public Actor Who { get; } = who; public string Role { get; } = role; public List<Footstep>? Way; public int At; public double Rest, Quiet; public bool Goes; public (double X, double Z, double Yaw)? Post; public int Turn; }
    private sealed class Stage(Interior room) { public Interior Room { get; } = room; public List<Extra> People { get; } = []; public Func<double, double, List<Footstep>?> Guide { get; } = RoomWays.Guide(room); public double Empty, Next = 3; }
    private readonly Dictionary<int, Stage> stages = []; private Func<int, Interior> room = null!; private Func<string, string, string[]?, Actor> cast = null!;
    /// <summary>Asks the simulation to show words over somebody's head.</summary>
    public event Action<Actor, string>? Said;
    public IEnumerable<Actor> People => stages.Values.SelectMany(s => s.People).Select(e => e.Who);
    public void Open(Func<int, Interior> rooms, Func<string, string, string[]?, Actor> people) => (room, cast) = (rooms, people);

    private static readonly string[] women = ["Chị Thu", "Cô Mai", "Chị Ngọc", "Bà Lành", "Chị Vy", "Cô Yến", "Chị Hà", "Cô Lan", "Bà Sáu", "Chị Trâm", "Cô Nhàn", "Chị Oanh", "Bà Tư", "Chị Diệp"], men = ["Anh Tuấn", "Chú Bình", "Anh Khoa", "Ông Phúc", "Anh Long", "Chú Sơn", "Anh Đạt", "Chú Tám", "Ông Năm", "Anh Quân", "Chú Hải", "Anh Thịnh", "Ông Bảy", "Anh Kiên"]; private static int named;
    private static readonly Dictionary<string, string[]> lines = new()
    {
        ["reception"] = ["Xin chào, bạn cần thuê hay mua phòng, mời lại quầy ạ.", "Chào bạn, chúc bạn một ngày vui.", "Cần gì bạn cứ hỏi quầy nhé."], ["guard"] = ["Chào bạn, mời vào.", "Ở đây có camera, bạn cứ yên tâm.", "Có gì lạ thì báo tôi ngay nhé."], ["cleaner"] = ["Sàn mới lau, bạn đi cẩn thận nhé.", "Tôi lau xong tầng này là lên tầng trên."], ["repair"] = ["Tôi kiểm tra đèn hành lang chút thôi."],
        ["neighbour"] = ["Chào hàng xóm!", "Hôm nay thang máy đông ghê.", "Bạn mới dọn tới à?", "Tối nay nhà tôi nấu lẩu đấy."], ["guest"] = ["Phòng ở đây nhìn đẹp thật.", "Bạn cũng đi du lịch à?", "Bữa sáng ở đây ngon lắm."], ["diner"] = ["Món này ngon, bạn thử đi.", "Chúc bạn ngon miệng."], ["patient"] = ["Bác sĩ bảo mai tôi được về.", "Nằm mãi cũng chán, cảm ơn bạn ghé thăm.", "Tôi đỡ sốt rồi."], ["nurse"] = ["Bạn nói khẽ giúp nhé, bệnh nhân đang nghỉ.", "Tôi đi kiểm tra một vòng."],
        ["held"] = ["Tôi chỉ chạy xe hơi nhanh thôi mà.", "Lần sau tôi không dám nữa.", "Bao giờ thì được về vậy?", "Đánh nhau một lần, giờ hối hận quá."], ["dealer"] = ["Mời bạn vào bàn. Chip ở đây chỉ để chơi vui thôi.", "Bạn xem luật trước rồi hãy đặt nhé."], ["cashier"] = ["Mỗi ngày bạn được nhận chip miễn phí ở đây."], ["bartender"] = ["Bạn uống gì nào?"], ["player"] = ["Ván này căng thật.", "Chơi vui thôi, thắng thua gì đâu."]
    };
    private Extra Cast(int space, string role, string? name = null, bool? woman = null)
    {
        var w = woman ?? (role is "nurse" or "dealer" or "bartender" || Random.Shared.Next(2) == 0); var clothes = role switch { "reception" or "cashier" => Uniforms.For("bank", w, 1), "guard" => Uniforms.For("police", w, 1), "cleaner" or "repair" => Uniforms.For("factory", w, 2), "nurse" => Uniforms.For("hospital", true, 2), "dealer" or "bartender" => Uniforms.For("cafe", true, 2), _ => null };
        var a = cast(name ?? (role switch { "reception" => "Lễ tân ", "guard" => "Bảo vệ ", "cleaner" => "Lao công ", "repair" => "Bảo trì ", "nurse" => "Y tá ", "dealer" => "Chia bài ", "cashier" => "Thu ngân ", "bartender" => "Pha chế ", _ => "" } + (w ? women : men)[(int)((uint)Interlocked.Increment(ref named) % 14)]), w ? "female" : "male", clothes); a.Space = space; return new(a, role) { Quiet = Random.Shared.NextDouble() * 2 };
    }
    private static void Stand(Extra e, double x, double z, double yaw, string motion) { (e.Who.X, e.Who.Z, e.Who.Yaw, e.Who.Motion) = (x, z, yaw, motion); e.Post = (x, z, yaw); }

    private Stage Set(int space)
    {
        var r = room(space); var s = new Stage(r); var lot = map.Lots[Activities.LotOf(space)]; void Add(Extra e) { if (s.People.Count < Most) s.People.Add(e); }
        if (lot.Kind is not ("police" or "hospital")) foreach (var (role, x, z, yaw) in r.Medics) { var e = Cast(space, role); Stand(e, x, z, yaw, role == "guard" ? "idle2" : "idle"); Add(e); }
        var ill = lot.Kind == "hospital"; foreach (var (h, i) in r.Held.Select((h, i) => (h, i))) if (!ill || (lot.Code.GetHashCode() + space / 10_000 * 7 + i * 5 & 0x7fffffff) % 10 < 7) { var e = Cast(space, ill ? "patient" : "held"); Stand(e, h.X, h.Z, h.Yaw, h.Motion); Add(e); }
        if (r.Style == "ward") Add(Walker(s, space, "nurse")); if (r.Style == "corridor") Add(Walker(s, space, space / 10_000 % 4 == 3 ? "repair" : "cleaner"));
        if (r.Style is "canteen" or "casino") { var seats = r.Items.Where(i => i.Kind is "chair" or "stool").OrderBy(_ => Random.Shared.Next()).Take(r.Style == "casino" ? 3 : 4); foreach (var c in seats) { var e = Cast(space, r.Style == "casino" ? "player" : "diner"); Stand(e, c.X, c.Z, c.Turn * Math.PI / 2, "sit"); Add(e); } }
        if (r.Style == "lobby" || r.Style == "hotel") { foreach (var c in r.Items.Where(i => i.Kind == "sofa").OrderBy(_ => Random.Shared.Next()).Take(2)) { var e = Cast(space, r.Style == "hotel" ? "guest" : "neighbour"); Stand(e, c.X, c.Z, c.Turn * Math.PI / 2, "sit"); Add(e); } }
        return s;
    }
    private Extra Walker(Stage s, int space, string role) { var e = Cast(space, role); var (x, z) = s.Room.Inside; (e.Who.X, e.Who.Z) = (x, z); e.Rest = 1; return e; }

    public void Tick(double dt, IReadOnlyCollection<Client> clients)
    {
        foreach (var c in clients) if (c.Actor.Space > 0 && c.Room is { Suite: 0, Style: not ("cottage" or "home") }) { if (!stages.TryGetValue(c.Actor.Space, out var s) || s.Room != c.Room) stages[c.Actor.Space] = s = Set(c.Actor.Space); s.Empty = 0; }
        if (stages.Count == 0) return;
        foreach (var (space, s) in stages.ToArray())
        {
            if ((s.Empty += dt) > Leaves) { stages.Remove(space); continue; }
            var here = clients.Where(c => c.Actor.Space == space).ToArray(); if (here.Length == 0) continue; if ((s.Next -= dt) <= 0) { s.Next = 9 + Random.Shared.NextDouble() * 14; Visit(s, space); }
            foreach (var e in s.People.ToArray()) { Live(s, e, dt); if (e.Goes && e.Way is null) { s.People.Remove(e); continue; } Greet(e, dt, here); }
        }
    }
    /// <summary>Somebody comes home or goes out: from the lift or the street to a door, or the other way.</summary>
    private void Visit(Stage s, int space)
    {
        if (s.People.Count >= Most || s.Room.Style is not ("corridor" or "lobby" or "hotel")) return; var r = s.Room; var hotel = map.Lots[Activities.LotOf(space)].Kind == "hotel"; var goals = r.Style == "corridor" ? r.Stations.Where(q => q.Action == "unit") : r.Stations.Where(q => q.Action == "lift"); var to = goals.OrderBy(_ => Random.Shared.Next()).FirstOrDefault(); if (to is null || s.Guide(to.X, to.Z) is not { Count: > 1 } way) return;
        var e = Cast(space, hotel ? "guest" : "neighbour"); if (Random.Shared.Next(2) == 0) way.Reverse(); (e.Who.X, e.Who.Z) = (way[0].X, way[0].Z); e.Way = way; e.At = 1; e.Goes = true; s.People.Add(e);
    }
    private void Live(Stage s, Extra e, double dt)
    {
        var a = e.Who; if (e.Way is { } way)
        {
            var to = way[Math.Min(e.At, way.Count - 1)]; double dx = to.X - a.X, dz = to.Z - a.Z, d = Math.Sqrt(dx * dx + dz * dz), step = 1.25 * dt; if (d <= step) { (a.X, a.Z) = (to.X, to.Z); if (++e.At >= way.Count) { e.Way = null; e.Rest = 4 + Random.Shared.NextDouble() * 6; a.Motion = e.Role is "cleaner" or "repair" or "nurse" ? "fix" : "idle"; } } else { a.X += dx / d * step; a.Z += dz / d * step; a.Yaw = Math.Atan2(dx, dz); a.Motion = "walk"; } return;
        }
        if (e.Role is not ("cleaner" or "repair" or "nurse") || e.Goes || (e.Rest -= dt) > 0) return;
        // To the next place that wants attention, by way of the landing, where the ways of a room meet.
        var r = s.Room; var places = e.Role == "nurse" ? r.Items.Where(i => i.Kind == "hospitalbed").Select(i => (i.X + Math.Sin(i.Turn * Math.PI / 2) * 1.5, i.Z + Math.Cos(i.Turn * Math.PI / 2) * 1.5)).ToArray() : r.Stations.Where(q => q.Action is "unit" or "lift").Select(q => (q.X, q.Z)).ToArray(); if (places.Length == 0) { e.Rest = 30; return; }
        var (x, z) = places[Random.Shared.Next(places.Length)]; if (s.Guide(a.X, a.Z) is not { } from || s.Guide(x, z) is not { } on) { e.Rest = 3; return; } if (r.Style == "corridor") e.Way = [new(a.X, a.Z), new(x, z)]; else { from.Reverse(); e.Way = [.. from, .. on]; } e.At = 1;
    }
    private void Greet(Extra e, double dt, Client[] here)
    {
        if ((e.Quiet -= dt) > 0 || e.Who.Motion == "walk" && e.Role is "neighbour" or "guest" && Random.Shared.Next(3) > 0) return; if (!here.Any(c => Math.Abs(c.Actor.X - e.Who.X) < Greets && Math.Abs(c.Actor.Z - e.Who.Z) < Greets)) { e.Quiet = 0.4; return; } if (lines.TryGetValue(e.Role, out var list)) Said?.Invoke(e.Who, list[e.Turn++ % list.Length]); e.Quiet = 22 + Random.Shared.NextDouble() * 20;
    }
}
