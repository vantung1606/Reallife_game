using Dapper;
using Npgsql;
using Realm.Api.City;
using Realm.Api.Residents;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.Realtime;

/// <summary>Talks with residents. Every answer is built from the real state of the city: open jobs, land for sale, places, time.</summary>
public sealed partial class Conversations(Realm.Api.Tutorials.TutorialService tutorial, Trips trips, WorldMap map, CityState city, NpgsqlDataSource source, ILogger<Conversations> logger)
{
    public const double Reach = 3.2;
    private const double Attention = 25;
    /// <param name="Goto">A place the player can be led to.</param><param name="Open">A page that shows more: bank, shop, work, city, sos, journey and the like.</param>
    private sealed record Answer(string Text, object? Goto = null, string? Open = null);
    /// <summary>A question, who asks whom, and where.</summary>
    /// <param name="Company">How many residents are in the same room.</param>
    private sealed record Ask(Client C, Resident R, TalkRole Role, double X, double Z, int Online, int Company);
    private sealed record JobRow { public string Code { get; init; } = ""; public string Title { get; init; } = ""; public long HourlyWage { get; init; } }
    private sealed record LandRow { public Guid ParcelId { get; init; } public long Price { get; init; } }

    /// <summary>Runs on the simulation loop; only the database part happens elsewhere.</summary>
    public void Say(Client c, Resident r, string topic, int online, int company)
    {
        var (a, n) = (c.Actor, r.Actor); double dx = a.X - n.X, dz = a.Z - n.Z;
        if (a.Space != n.Space || dx * dx + dz * dz > Reach * Reach || c.Talking) return;
        if (topic == "bye") { r.Listen(Math.Atan2(dx, dz), 1.5, 0); return; }
        if (topic != TalkRoles.Hello && !TalkRoles.MayAsk(topic)) return; var ask = new Ask(c, r, RoleOf(r), a.X, a.Z, online, company); var turn = ++r.Turns;
        r.Listen(Math.Atan2(dx, dz), Attention, 3.5); c.Talking = true;
        _ = Task.Run(async () =>
        {
            try
            {
                var answer = await AnswerAsync(ask, topic); c.Talking = false;   // before the answer leaves, so a quick next question is not lost
                Activities.Feel(c, c.Needs.Plus(mood: 3)); var ending = topic is TalkRoles.Hello or TalkRoles.More ? "" : TalkRoles.Ending(r.Number, turn);
                c.Send(new { t = "talk", id = n.Id, name = n.Name, role = ask.Role.Name, text = ending == "" ? answer.Text : $"{answer.Text} {ending}", @goto = answer.Goto, open = answer.Open, topics = TalkRoles.Next(ask.Role, topic).Select(t => new { id = t, label = TalkRoles.Questions[t] }) }); tutorial.Note(c, "talk");
            }
            catch (Exception e) { c.Talking = false; logger.LogError(e, "Conversation failed"); c.Send(new { t = "notice", text = "Có lỗi, hãy thử lại." }); }
        });
    }

    private async Task<Answer> GreetAsync(Ask q)
    {
        var (c, r) = (q.C, q.R);
        await using var db = await source.OpenConnectionAsync();
        // One meeting per ten minutes, however often the player presses the key.
        var (meetings, fresh) = await db.QuerySingleAsync<(int, bool)>("""
            INSERT INTO npc_acquaintances AS k (character_id, npc_id) VALUES (@CharacterId, @Id)
            ON CONFLICT (character_id, npc_id) DO UPDATE SET meetings = k.meetings + (k.last_met_at < now() - interval '10 minutes')::int, last_met_at = CASE WHEN k.last_met_at < now() - interval '10 minutes' THEN now() ELSE k.last_met_at END
            RETURNING k.meetings, k.last_met_at = now()
            """, new { c.CharacterId, r.Id });
        // Friends of long standing give something now and then.
        if (fresh && meetings is (5 or 15 or 30 or 60))
        {
            var (code, called) = meetings switch { 5 => ("trai_cay", "hộp trái cây"), 15 => ("banh_ngot", "cái bánh ngọt"), 30 => ("com_hop", "hộp cơm nhà nấu"), _ => ("dua_hau", "quả dưa hấu") };
            if (fresh && await db.ExecuteAsync("INSERT INTO character_goods(character_id, good_code, quantity) VALUES (@CharacterId, @code, 1) ON CONFLICT (character_id, good_code) DO UPDATE SET quantity = character_goods.quantity + 1 WHERE character_goods.quantity < 50", new { c.CharacterId, code }) > 0) return new($"{c.Actor.Name.Split(' ')[0]} đấy à! Gặp nhau {meetings} lần rồi, coi như người nhà. Tôi có {called}, bạn cầm lấy nhé.", Open: "bag");
        }
        var hour = CityClock.Minute(DateTimeOffset.UtcNow) / 60; var time = hour switch { < 5 => "Khuya rồi mà bạn còn thức à", < 11 => "Chào buổi sáng", < 14 => "Chào buổi trưa", < 18 => "Chào buổi chiều", _ => "Chào buổi tối" }; var name = c.Actor.Name.Split(' ')[0];
        var sky = Holiday.At(DateTimeOffset.UtcNow) is { } feast && (r.Number + meetings) % 2 == 0 ? " " + feast.Wish : Weather.At(DateTimeOffset.UtcNow) is { Rains: true } ? " Mưa thế này, bạn nhớ cầm ô nhé." : Weather.At(DateTimeOffset.UtcNow) == Weather.Fog ? " Sương dày quá, qua đường nhớ nhìn kỹ." : ""; var says = q.Role.Hello[(r.Number + meetings) % q.Role.Hello.Length];
        return new((meetings switch { 1 => $"{time}! Tôi là {r.Actor.Name}, hình như mình chưa gặp nhau bao giờ.", < 5 => $"{time}, {name}! Lại gặp bạn rồi.", < 15 => $"{time}, {name}! Gặp hoài thành quen rồi nhỉ, lần thứ {meetings} rồi đó.", >= 30 => $"{name} ơi, bạn thân của tôi đây rồi! {time} nhé.", _ => $"{time}, {name}! Người quen cả, đây là lần thứ {meetings} mình nói chuyện rồi đấy." }) + " " + says + sky);
    }

    /// <summary>Something small to bring to another house, on foot or however one likes.</summary>
    private async Task<Answer> FavourAsync(Ask q)
    {
        if (q.C.Trip is not null) return new("Bạn đang bận mang đồ cho người khác mà. Xong rồi quay lại tôi nhé."); if (await trips.TodayAsync(q.C.CharacterId, "parcel") >= Trips.ParcelsADay) return new("Hôm nay bạn giúp cả phố rồi, nghỉ đi thôi. Mai gặp lại!");
        if (trips.Errand(q.X, q.Z) is not { } lot) return new("Quý hóa quá, nhưng giờ tôi không có việc gì."); string[] things = ["hộp bánh nhà làm", "cuốn sách mượn đã lâu", "túi trái cây trong vườn", "tấm thiệp mừng", "chùm chìa khóa để quên", "bình hoa mới cắm"]; var c = q.C; var from = q.R.Id; c.Results.Enqueue(() => trips.Carry(c, from, lot));
        return new($"May quá! Bạn mang giúp tôi {things[(q.R.Number + CityClockDay()) % things.Length]} tới {trips.Name(lot)} được không? Đi đúng giờ tôi gửi thêm chút tiền nước.", Target(map.Lots[lot]));
    }
    private static int CityClockDay() => (int)(Festival.Total(DateTimeOffset.UtcNow) / 1440 % 1000);

    private Answer Introduce(Resident r)
    {
        if (r.Role is not null) { var at = map.Lots[r.Life.Home]; return new($"Tôi sống ở số {at.Number} {Street(at)}, {map.Wards[at.Ward].Name}. {(r.Life.Work < 0 ? "Tôi nghỉ làm rồi, ngày nào cũng ra đây." : $"Tôi làm ở {Place(map.Lots[r.Life.Work])}, tranh thủ ra đây có chút việc.")}"); }
        if (r.Patrols && r.Errand.What == "patrol") return new($"Tôi là công an khu vực, phụ trách {map.Wards[map.Lots[r.Life.Home].Ward].Name}. Ca này tôi đi tuần tới {r.Life.Hours.End / 60 % 24} giờ. Thấy gì lạ bạn cứ gọi 113, tôi hoặc đồng đội tới ngay.");
        if (r.Post is { } post) return new($"Tôi trực quầy ở {Place(post)}, {Street(post)}, ca từ {r.Life.Hours.Start / 60} giờ. Bạn cần gì cứ hỏi.");
        var home = map.Lots[r.Life.Home]; var lives = $"Tôi sống ở số {home.Number} {Street(home)}, {map.Wards[home.Ward].Name}."; var now = r.Errand.What switch { "work" => "Tôi đang đi làm đây.", "eat" => "Tôi ra quán ngồi một lát.", "shop" => "Tôi đi mua ít đồ.", "park" => "Tôi ra công viên hóng gió.", "yard" => "Xong việc rồi nên tôi ra sân đứng cho mát.", _ => "Tôi đang trên đường về nhà." };
        if (r.Patrols) return new($"{lives} Tôi là công an khu vực, hôm nay hết ca rồi. {now}");
        return new(r.Life.Work < 0 ? $"{lives} Tôi không còn đi làm nữa. {now}" : $"{lives} Tôi làm ở {Place(map.Lots[r.Life.Work])}, ca từ {r.Life.Hours.Start / 60} giờ{(r.Life.Hours.Start % 60 == 0 ? "" : $" {r.Life.Hours.Start % 60}")}. {now}");
    }

    private async Task<Answer> WorkAsync(Resident r, double x, double z)
    {
        await using var db = await source.OpenConnectionAsync(); var jobs = (await db.QueryAsync<JobRow>("SELECT code, title, hourly_wage FROM job_types")).ToDictionary(j => j.Code);
        // Among the nearest places of each kind, the best pay within a walk.
        var best = map.Lots.Where(l => l.Building is not null).Select(l => (Lot: l, Away: Distance(l, x, z))).OrderBy(p => p.Away).Take(60).Select(p => (p.Lot, p.Away, Job: InteriorPlan.JobAt(p.Lot))).Where(p => p.Job is not null && jobs.ContainsKey(p.Job)).DistinctBy(p => p.Job).Take(3).OrderByDescending(p => jobs[p.Job!].HourlyWage).FirstOrDefault();
        if (best.Lot is null) return new("Quanh đây thì không. Bạn thử vào khu trung tâm xem.");
        var job = jobs[best.Job!]; if (best.Lot == r.Post) return new($"Ngay ở đây này! Chỗ tôi đang cần {job.Title.ToLowerInvariant()}, {job.HourlyWage / 100} RC một ca. Bạn bấm \"Vào ca\" là làm được luôn.");
        return new($"{Capital(Place(best.Lot))} đang cần {job.Title.ToLowerInvariant()}, {job.HourlyWage / 100} RC một ca. {Way(best.Lot, best.Away)}", Target(best.Lot));
    }

    private async Task<Answer> LandAsync(double x, double z)
    {
        await using var db = await source.OpenConnectionAsync();
        var offers = (await db.QueryAsync<LandRow>("SELECT parcel_id, price FROM property_listings WHERE status = 'active'")).ToDictionary(o => o.ParcelId, o => o.Price);
        var near = map.Lots.Where(l => offers.ContainsKey(l.ParcelId)).Select(l => (Lot: l, Away: Distance(l, x, z))).OrderBy(p => p.Away).Take(12).OrderBy(p => offers[p.Lot.ParcelId]).FirstOrDefault();
        if (near.Lot is null) return new("Dạo này không thấy ai rao bán cả.");
        return new($"Có thửa số {near.Lot.Number} {Street(near.Lot)}, người ta rao {Money(offers[near.Lot.ParcelId])} RC. Mấy chỗ gần đây thì đó là rẻ nhất. {Way(near.Lot, near.Away)}", Target(near.Lot));
    }

    private Answer Food(Resident r, double x, double z)
    {
        var place = map.Lots.Where(l => l.Building?.Style is "shophouse" or "mall").Select(l => (Lot: l, Away: Distance(l, x, z))).MinBy(p => p.Away);
        if (place.Lot == r.Post) return new("Ở đây luôn! Bạn lại quầy mua một suất, 15 RC là khỏe lại ngay.");
        return new($"Bạn ra {Place(place.Lot)} mà ăn, một suất 15 RC là khỏe lại ngay. {Way(place.Lot, place.Away)}", Target(place.Lot));
    }

    private Answer City(Resident r, int online)
    {
        var night = CityClock.Minute(DateTimeOffset.UtcNow) / 60 is < 5 or > 18; string[] said =
        [
            night ? "Buổi tối đèn đường lên đẹp lắm. Bạn thử lăn chuột ra xa nhìn cả thành phố mà xem." : "Bạn thử lăn chuột ra xa nhìn cả thành phố mà xem, từ trên cao đẹp lắm.",
            online > 1 ? $"Hôm nay có {online} người mới tới thành phố đang ở quanh đây, bạn thử làm quen đi." : "Hôm nay vắng người mới quá, chỉ có mình bạn thôi.",
            "Qua đường nhớ nhìn đèn nhé. Xe ở đây biết nhường, nhưng đứng giữa đường lâu là người ta bấm còi đấy.",
            "Mua được nhà riêng thì tối có chỗ ngủ, sáng dậy khỏe hẳn. Tôi thấy nhiều người bắt đầu từ mấy thửa nhỏ.",
            $"Thành phố có {map.Lots.Count} thửa đất, mỗi thửa đều có địa chỉ. Bấm vào tòa nhà nào là biết của ai ngay, trừ khi chủ không muốn nói tên."
        ];
        return new(said[(r.Actor.Id + (int)(Environment.TickCount64 / 20_000)) % said.Length]);
    }

    private static string Place(Lot l) => l.Name ?? $"{(l.Building?.Style switch { "shophouse" => "quán cà phê", "tower" => "văn phòng", "industrial" => "nhà xưởng", "apartment" => "chung cư", _ => "nhà" })} số {l.Number} {l.Street}";
    /// <summary>12.345,5 as written in Vietnamese; the server runs without regional data.</summary>
    private static string Money(long cents) => (cents / 100m).ToString("#,0.##", new System.Globalization.NumberFormatInfo { NumberGroupSeparator = ".", NumberDecimalSeparator = "," });
    private static string Street(Lot l) => l.Street.StartsWith("Đại lộ") || l.Street.StartsWith("Phố") ? l.Street : "đường " + l.Street;
    private static string Capital(string s) => char.ToUpperInvariant(s[0]) + s[1..];
    private static string Way(Lot l, double away) => away < 40 ? "Ngay cạnh đây thôi." : $"Cách đây chừng {Math.Round(away / 10) * 10:0} mét, {Street(l)}.";
    private static double Distance(Lot l, double x, double z) { var (tx, tz) = Front(l); return Math.Sqrt((tx - x) * (tx - x) + (tz - z) * (tz - z)); }
    private static (double X, double Z) Front(Lot l) => l.Building is { } b ? ((b.Footprint.X0 + b.Footprint.X1) / 2, b.Facing > 0 ? b.Footprint.Z1 + 2 : b.Footprint.Z0 - 2) : ((l.Bounds.X0 + l.Bounds.X1) / 2, (l.Bounds.Z0 + l.Bounds.Z1) / 2);
    private static object Target(Lot l) { var (x, z) = Front(l); return new { x, z, label = Place(l) }; }
}
