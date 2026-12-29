using Realm.Api.Residents;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.Realtime;

/// <summary>Life inside the buildings: people at the desks, a cleaner in the corridors, neighbours on their way from the lift to their door, guests at the tables, patients in the beds and those the police hold. They are there while a player is on that floor, and cost nothing otherwise. Runs on the simulation loop.</summary>
public sealed class Indoors(WorldMap map, Homes.SuiteBook suites)
{
    private const double Leaves = 20, Greets = 3.2; private const int Most = 22;
    private sealed class Extra(Resident self, string role) { public Resident Self { get; } = self; public Actor Who { get; } = self.Actor; public string Role { get; } = role; public List<Footstep>? Way; public int At; public double Rest, Quiet; public bool Goes; public (double X, double Z, double Yaw)? Post; public int Turn; }
    private sealed class Stage(Interior room) { public Interior Room { get; } = room; public List<Extra> People { get; } = []; public Func<double, double, List<Footstep>?> Guide { get; } = RoomWays.Guide(room); public double Empty, Next = 3, Busy; public (double X, double Z)[]? Spots; }
    private readonly Dictionary<int, Stage> stages = []; private Func<int, Interior> room = null!; private Func<string, string, string[]?, string?, Resident> cast = null!;
    /// <summary>Asks the simulation to show words over somebody's head.</summary>
    public event Action<Actor, string>? Said;
    public IEnumerable<Actor> People => stages.Values.SelectMany(s => s.People).Select(e => e.Who);
    public void Open(Func<int, Interior> rooms, Func<string, string, string[]?, string?, Resident> people) => (room, cast) = (rooms, people);

    /// <summary>Who strolls about in each kind of room and how many, and who sits there.</summary>
    private static (string Role, int Count) Strollers(Interior r, string kind) => r.Style switch { "mall" => ("shopper", 11), "furniture" => ("shopper", 5), "office" or "open" => ("worker", 5), "school" => ("student", 5), "class" => ("teacher", 1), "library" => ("reader", 2), "hospital" => ("visitor", 4), "ward" => ("visitor", 2), "post" or "hall" => ("client", 6), "civic" => ("client", 5), "factory" => ("hand", 5), "lounge" or "meeting" => ("worker", 2), "seats" => ("diner", 1), "hotel" => ("guest", 2), "lobby" => ("neighbour", 1), "casino" or "billiards" or "billiards_vip" => ("player", 3), "roof" => ("visitor", 2), _ => ("", 0) };
    private static (string Role, int Count) Sitters(Interior r) => r.Style switch { "mall" => ("shopper", 3), "office" => ("client", 4), "canteen" => ("diner", 8), "seats" => ("diner", 6), "casino" or "billiards" or "billiards_vip" => ("player", 4), "open" or "meeting" => ("worker", 7), "class" => ("student", 10), "library" => ("reader", 5), "lounge" => ("visitor", 5), "lobby" => ("neighbour", 3), "hotel" => ("guest", 4), "hospital" => ("visitor", 4), "civic" or "post" or "hall" => ("client", 4), "school" => ("student", 3), _ => ("", 0) };
    private static readonly Dictionary<string, string[]> lines = new()
    {
        ["reception"] = ["Xin chào, bạn cần thuê hay mua phòng, mời lại quầy ạ.", "Chào bạn, chúc bạn một ngày vui.", "Cần gì bạn cứ hỏi quầy nhé."], ["guard"] = ["Chào bạn, mời vào.", "Ở đây có camera, bạn cứ yên tâm.", "Có gì lạ thì báo tôi ngay nhé."], ["cleaner"] = ["Sàn mới lau, bạn đi cẩn thận nhé.", "Tôi lau xong tầng này là lên tầng trên."], ["repair"] = ["Tôi kiểm tra đèn hành lang chút thôi."],
        ["neighbour"] = ["Chào hàng xóm!", "Hôm nay thang máy đông ghê.", "Bạn mới dọn tới à?", "Tối nay nhà tôi nấu lẩu đấy."], ["guest"] = ["Phòng ở đây nhìn đẹp thật.", "Bạn cũng đi du lịch à?", "Bữa sáng ở đây ngon lắm."], ["diner"] = ["Món này ngon, bạn thử đi.", "Chúc bạn ngon miệng."], ["patient"] = ["Bác sĩ bảo mai tôi được về.", "Nằm mãi cũng chán, cảm ơn bạn ghé thăm.", "Tôi đỡ sốt rồi."], ["nurse"] = ["Bạn nói khẽ giúp nhé, bệnh nhân đang nghỉ.", "Tôi đi kiểm tra một vòng."],
        ["shopper"] = ["Hàng ở đây tươi ghê.", "Bạn thấy kệ nước ở đâu không?", "Hôm nay mua gì nấu tối nhỉ.", "Đang có giá tốt kìa."], ["worker"] = ["Chiều nay lại họp nữa.", "Bạn tìm phòng nào?", "Tôi gửi bảng tính rồi nhé."], ["student"] = ["Suỵt, cô đang giảng bài.", "Ra chơi đá bóng không?", "Bài này khó quá."], ["teacher"] = ["Các em mở sách trang mười hai.", "Bạn vào nghe giảng thì ngồi cuối lớp nhé."], ["reader"] = ["Cuốn này hay lắm.", "Nói nhỏ thôi nhé."], ["visitor"] = ["Tôi đang đợi người nhà.", "Ngồi nghỉ chân chút.", "Ở đây mát ghê."], ["client"] = ["Tôi lấy số rồi, đang đợi gọi.", "Bạn nhớ mang giấy tờ nhé.", "Hôm nay làm nhanh ghê."], ["hand"] = ["Coi chừng xe nâng nhé.", "Còn hai thùng nữa là xong.", "Đội mũ bảo hộ vào bạn ơi."], ["partygoer"] = ["Nhà đẹp quá!", "Cảm ơn đã mời tôi nhé.", "Nhạc hay ghê!", "Có gì ăn không nhỉ?"],
        ["held"] = ["Tôi chỉ chạy xe hơi nhanh thôi mà.", "Lần sau tôi không dám nữa.", "Bao giờ thì được về vậy?", "Đánh nhau một lần, giờ hối hận quá."], ["dealer"] = ["Mời bạn vào bàn. Chip ở đây chỉ để chơi vui thôi.", "Bạn xem luật trước rồi hãy đặt nhé."], ["cashier"] = ["Mỗi ngày bạn được nhận chip miễn phí ở đây."], ["bartender"] = ["Bạn uống gì nào?"], ["player"] = ["Ván này căng thật.", "Chơi vui thôi, thắng thua gì đâu."]
    };
    /// <summary>What they know about when a player talks to them; null for those who are busy, ill or locked up.</summary>
    private static string? TalksAs(string role) => role switch { "reception" or "guard" => "desk", "cleaner" or "repair" or "hand" => "factory", "worker" => "office", "teacher" => "school", "nurse" => "hospital", "diner" => "diner", "shopper" => "shopper", "neighbour" or "partygoer" => "neighbour", "guest" or "student" or "reader" or "visitor" or "client" => "stroller", _ => null };
    private Extra Cast(int space, string role, string? name = null, bool? woman = null)
    {
        var w = woman ?? (role is "nurse" or "dealer" or "bartender" || Random.Shared.Next(2) == 0); var clothes = role switch { "reception" or "cashier" => Uniforms.For("bank", w, 1), "guard" => Uniforms.For("police", w, 1), "cleaner" or "repair" => Uniforms.For("factory", w, 2), "hand" => Uniforms.For("factory", w, Random.Shared.Next(2)), "nurse" => Uniforms.For("hospital", true, 2), "dealer" or "bartender" => Uniforms.For("cafe", true, 2), _ => null };
        var self = cast(name is not null ? "=" + name : (role switch { "reception" => "Lễ tân ", "guard" => "Bảo vệ ", "cleaner" => "Lao công ", "repair" => "Bảo trì ", "nurse" => "Y tá ", "dealer" => "Chia bài ", "cashier" => "Thu ngân ", "bartender" => "Pha chế ", "teacher" => "Giáo viên ", _ => "" }), w ? "female" : "male", clothes, TalksAs(role)); self.Actor.Space = space; return new(self, role) { Quiet = Random.Shared.NextDouble() * 2 };
    }
    private static void Stand(Extra e, double x, double z, double yaw, string motion) { (e.Who.X, e.Who.Z, e.Who.Yaw, e.Who.Motion) = (x, z, yaw, motion); e.Post = (x, z, yaw); }

    private Stage Set(int space)
    {
        var r = room(space); var s = new Stage(r); var lot = map.Lots[Activities.LotOf(space)]; void Add(Extra e) { if (s.People.Count < Most) s.People.Add(e); }
        if (lot.Kind is not ("police" or "hospital")) foreach (var (role, x, z, yaw) in r.Medics) { var e = Cast(space, role); Stand(e, x, z, yaw, role == "guard" ? "idle2" : "idle"); Add(e); }
        var ill = lot.Kind == "hospital"; foreach (var (h, i) in r.Held.Select((h, i) => (h, i))) if (!ill || (lot.Code.GetHashCode() + space / 10_000 * 7 + i * 5 & 0x7fffffff) % 10 < 7) { var e = Cast(space, ill ? "patient" : "held"); Stand(e, h.X, h.Z, h.Yaw, h.Motion); Add(e); }
        if (r.Style == "ward") Add(Walker(s, space, "nurse")); if (r.Style == "corridor") Add(Walker(s, space, space / 10_000 % 4 == 3 ? "repair" : "cleaner"));
        // Chairs on a ground floor that residents use stay theirs; everywhere else some are taken.
        var residents = r.Floor == 0 && r.Style is "cafe" or "office" or "school"; var (sitter, seats) = Sitters(r); foreach (var c in r.Items.Where(i => i.Kind is "sofa" or "bench" or "armchair" || i.Kind is "chair" or "stool" && !residents).Where(c => !r.Held.Any(h => Math.Abs(h.X - c.X) + Math.Abs(h.Z - c.Z) < 1.2)).OrderBy(_ => Random.Shared.Next()).Take(seats)) { var e = Cast(space, sitter); Stand(e, c.X, c.Z, c.Turn * Math.PI / 2, "sit"); Add(e); }
        var (role2, count) = Strollers(r, lot.Kind); for (var n = 0; n < count && s.People.Count < Most; n++) { var e = Walker(s, space, role2); if (Places(s, e) is { Length: > 0 } at) { var (x, z) = at[Random.Shared.Next(at.Length)]; (e.Who.X, e.Who.Z) = (x, z); } e.Rest = Random.Shared.NextDouble() * 6; Add(e); }
        return s;
    }
    private Extra Walker(Stage s, int space, string role) { var e = Cast(space, role); var (x, z) = s.Room.Inside; (e.Who.X, e.Who.Z) = (x, z); e.Rest = 1; return e; }

    public void Tick(double dt, IReadOnlyCollection<Client> clients)
    {
        foreach (var c in clients) if (c.Actor.Space > 0 && c.Room is { Style: not ("cottage" or "home" or "bar") } q && (q.Suite == 0 || Party(c.Actor.Space))) { if (!stages.TryGetValue(c.Actor.Space, out var s) || s.Room != c.Room) stages[c.Actor.Space] = s = Set(c.Actor.Space); s.Empty = 0; }
        if (stages.Count == 0) return;
        foreach (var (space, s) in stages.ToArray())
        {
            s.Busy -= dt; if ((s.Empty += dt) > Leaves) { stages.Remove(space); continue; }
            var here = clients.Where(c => c.Actor.Space == space).ToArray(); if (here.Length == 0) continue; if (s.Room.Suite > 0) { Host(s, space, dt); } else if ((s.Next -= dt) <= 0) { s.Next = 9 + Random.Shared.NextDouble() * 14; Visit(s, space); }
            foreach (var e in s.People.ToArray()) { Yield(s, e, here); Live(s, e, dt); if (e.Goes && e.Way is null) { s.People.Remove(e); continue; } Greet(e, dt, here); }
        }
    }
    /// <summary>A flat whose door stands open while somebody who lives there is at home is a party: neighbours drop in.</summary>
    private bool Party(int space) { var lot = Activities.LotOf(space); var of = suites.Of(lot, Activities.SuiteOf(space)); return !of.Locked && of.Occupant(DateTimeOffset.UtcNow) is not null; }
    private void Host(Stage s, int space, double dt)
    {
        var on = Party(space); if (!on) { foreach (var e in s.People) if (!e.Goes) Leave(s, e); return; } if ((s.Next -= dt) > 0 || s.People.Count >= 7) return; s.Next = 5 + Random.Shared.NextDouble() * 8; var guest = Walker(s, space, "partygoer"); s.People.Add(guest); guest.Rest = 0.2;
    }
    private static void Leave(Stage s, Extra e) { e.Goes = true; e.Post = null; e.Way = RoomWays.Between(s.Room, e.Who.X, e.Who.Z, s.Room.Inside.X, s.Room.Inside.Z); e.At = 1; }
    /// <summary>Whoever sits where a player sits down gets up and goes.</summary>
    private static void Yield(Stage s, Extra e, Client[] here) { if (e.Post is null || e.Goes || e.Who.Motion != "sit" || !here.Any(c => c.Emote == "sit" && Math.Abs(c.Actor.X - e.Who.X) + Math.Abs(c.Actor.Z - e.Who.Z) < 0.7)) return; if (s.Guide(e.Who.X, e.Who.Z) is { } way) { way.Reverse(); e.Way = way; e.At = 1; e.Goes = true; e.Post = null; } else e.Goes = true; }
    private static readonly HashSet<string> wanders = ["cleaner", "repair", "nurse", "shopper", "worker", "student", "teacher", "reader", "visitor", "client", "hand", "guest", "neighbour", "player", "diner", "partygoer"];
    /// <summary>Where somebody has something to do: shelves, desks, beds, doors.</summary>
    private static (double X, double Z)[] Places(Stage s, Extra e)
    {
        var r = s.Room; if (e.Role is "nurse" || e.Role == "visitor" && r.Style == "ward") return r.Items.Where(i => i.Kind == "hospitalbed").Select(i => (i.X + Math.Sin(i.Turn * Math.PI / 2) * 1.5, i.Z + Math.Cos(i.Turn * Math.PI / 2) * 1.5)).ToArray(); if (e.Role is "cleaner" or "repair") return r.Stations.Where(q => q.Action is "unit" or "lift").Select(q => (q.X, q.Z)).ToArray();
        return s.Spots ??= [.. r.Stations.Where(q => q.Action is not ("sit" or "rest" or "work" or "up" or "down" or "light")).Select(q => (q.X, q.Z)), .. r.Items.Where(i => i.Kind is "gondola" or "shelf" or "bookcase" or "picture" or "plant" or "aquarium" or "machine" or "crate" or "slot" or "sofa" or "tv").Select(i => Front(r, i)).Where(p => p is not null).Select(p => p!.Value).Take(24)];
    }
    /// <summary>A free place in front of a piece of furniture, or behind it.</summary>
    private static (double X, double Z)? Front(Interior r, Furniture i) { foreach (var d in new[] { 1.1, -1.1, 1.5 }) { double x = i.X + Math.Sin(i.Turn * Math.PI / 2) * d, z = i.Z + Math.Cos(i.Turn * Math.PI / 2) * d; var (a, b) = r.Resolve(x, z, 0.26); if (Math.Abs(a - x) + Math.Abs(b - z) < 1e-6) return (x, z); } return null; }
    /// <summary>Somebody comes home or goes out: from the lift or the street to a door, or the other way.</summary>
    private void Visit(Stage s, int space)
    {
        if (s.People.Count >= Most || s.Room.Style is not ("corridor" or "lobby" or "hotel")) return; var r = s.Room; var hotel = map.Lots[Activities.LotOf(space)].Kind == "hotel"; var goals = r.Style == "corridor" ? r.Stations.Where(q => q.Action == "unit") : r.Stations.Where(q => q.Action == "lift"); var to = goals.OrderBy(_ => Random.Shared.Next()).FirstOrDefault(); if (to is null || s.Guide(to.X, to.Z) is not { Count: > 1 } way) return;
        var e = Cast(space, hotel ? "guest" : "neighbour"); if (Random.Shared.Next(2) == 0) way.Reverse(); (e.Who.X, e.Who.Z) = (way[0].X, way[0].Z); e.Way = way; e.At = 1; e.Goes = true; s.People.Add(e);
    }
    private void Live(Stage s, Extra e, double dt)
    {
        if (e.Self.Minds(dt)) { if (e.Who.Motion != "sit") e.Who.Motion = e.Self.Speaking > 0 ? "talk" : "idle"; return; }
        var a = e.Who; if (e.Way is { } way)
        {
            var to = way[Math.Min(e.At, way.Count - 1)]; double dx = to.X - a.X, dz = to.Z - a.Z, d = Math.Sqrt(dx * dx + dz * dz), step = 1.25 * dt; if (d <= step) { (a.X, a.Z) = (to.X, to.Z); if (++e.At >= way.Count) { e.Way = null; e.Rest = 4 + Random.Shared.NextDouble() * 6; a.Motion = e.Role switch { "cleaner" or "repair" or "nurse" or "hand" => "fix", "partygoer" => new[] { "dance", "clap", "talk", "idle2" }[Random.Shared.Next(4)], "teacher" or "client" => "talk", _ => Random.Shared.Next(2) == 0 ? "idle" : "idle2" }; } } else { a.X += dx / d * step; a.Z += dz / d * step; a.Yaw = Math.Atan2(dx, dz); a.Motion = "walk"; } return;
        }
        if (e.Post is not null || !wanders.Contains(e.Role) || e.Goes || (e.Rest -= dt) > 0) return; var r = s.Room; var places = Places(s, e); if (places.Length == 0) { e.Rest = 30; return; }
        var (x, z) = places[Random.Shared.Next(places.Length)]; if (Math.Abs(x - a.X) + Math.Abs(z - a.Z) < 0.6 || s.People.Any(o => o != e && Math.Abs(o.Who.X - x) + Math.Abs(o.Who.Z - z) < 0.7)) { e.Rest = 1.5; return; }
        if (s.Room.Style == "corridor") e.Way = [new(a.X, a.Z), new(x, z)]; else if (s.Busy > 0) { e.Rest = 0.5; return; } else { s.Busy = 0.4; e.Way = RoomWays.Between(r, a.X, a.Z, x, z); if (e.Way is null) { e.Rest = 5; return; } } e.At = 1;
    }
    private void Greet(Extra e, double dt, Client[] here)
    {
        if ((e.Quiet -= dt) > 0 || e.Who.Motion == "walk" && e.Role is "neighbour" or "guest" && Random.Shared.Next(3) > 0) return; if (!here.Any(c => Math.Abs(c.Actor.X - e.Who.X) < Greets && Math.Abs(c.Actor.Z - e.Who.Z) < Greets)) { e.Quiet = 0.4; return; } if (lines.TryGetValue(e.Role, out var list)) Said?.Invoke(e.Who, list[e.Turn++ % list.Length]); e.Quiet = 22 + Random.Shared.NextDouble() * 20;
    }
}
