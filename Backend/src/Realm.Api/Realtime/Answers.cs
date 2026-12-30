using Dapper;
using Realm.Api.City;
using Realm.Api.Growth;
using Realm.Api.Residents;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.Realtime;

/// <summary>What people say when they are asked. Every figure comes from the records of the city or of the player who asks.</summary>
public sealed partial class Conversations
{
    private const int NewsDays = 3;
    private sealed record GoodRow { public string Name { get; init; } = ""; public long Price { get; init; } public int Satiety { get; init; } public int Hydration { get; init; } public string About { get; init; } = ""; }

    private TalkRole RoleOf(Resident r) => TalkRoles.Of(r.Role is { } known ? known : r.Post is { } post ? TalkRoles.AtCounter(post.Kind, post.Building?.Style) : r.Actor.Space > 0 && r.Errand.What == "work" && r.Lot >= 0
        ? TalkRoles.AtCounter(map.Lots[r.Lot].Kind, map.Lots[r.Lot].Building?.Style) : TalkRoles.InTheStreet(r.Life.Work >= 0 || r.Patrols, map.Wards[map.Lots[r.Life.Home].Ward].Look is "village" or "fields", r.Errand.What));

    private async Task<Answer> AnswerAsync(Ask q, string topic) => topic switch
    {
        TalkRoles.Hello => await GreetAsync(q), TalkRoles.More => new("Ừ, bạn hỏi đi. Biết gì tôi nói nấy."), "who" => Introduce(q.R), "favour" => await FavourAsync(q), "work" => await WorkAsync(q.R, q.X, q.Z), "land" => await LandAsync(q.X, q.Z), "food" => Food(q.R, q.X, q.Z), "tips" => await TipsAsync(q),
        "area" => Area(q), "news" => await NewsAsync(), "fair" => Fair(null), "sale" => Fair(Festival.Market), "goods" => await GoodsAsync(q, false), "filling" => await GoodsAsync(q, true), "crowd" => Crowd(q),
        "money" => await MoneyAsync(q), "rich" => await RichAsync(q), "transfer" => new("Bạn mở Ngân hàng, chọn chuyển khoản rồi nhập số tài khoản của người nhận. Tiền tới ngay, không mất phí.", Open: "bank"),
        "checkup" => Checkup(q.C), "tired" => new("Ngủ ở nhà là khỏe nhất. Gấp quá thì ăn một suất ở quán, hoặc uống cà phê. Dưới 20 thể lực là làm chậm, chạy cũng không nổi đâu.", Open: "bag"), "ambulance" => new("Bạn mở Điện thoại, vào Khẩn cấp rồi gọi 115. Đứng gần người bệnh để xe tìm được chỗ.", Open: "sos"),
        "career" => await CareerAsync(q), "pupils" => Pupils(q), "safe" => await SafeAsync(q), "report" => new("Bạn mở Khẩn cấp: 113 gọi công an, 114 báo cháy, 115 gọi cấp cứu. Phải đang ở gần chỗ xảy ra chuyện. Gọi đùa là bị phạt đấy.", Open: "sos"),
        "driving" => Driving(), "lost" => await LostAsync(q), "fire" => new("Tránh xa ra trước đã, rồi gọi 114. Đứng gần đó để chúng tôi biết chỗ, đừng tự dập khi lửa đã lớn.", Open: "sos"),
        "votes" => await VotesAsync(), "planner" => await PlannerAsync(q), "budget" => await BudgetAsync(), "mine" => await MineAsync(q), "zones" => await ZonesAsync(), "letters" => await LettersAsync(q), "ride" => Ride(q),
        "trade" => await TradeAsync(), "product" => Product(q.R), "colleague" => await ColleagueAsync(q), "old" => Old(q.R), "rice" => Rice(), "river" => River(q), "home" => await HomeAsync(q),
        "billiards" => new("CLB Bi-a 4 tầng có 13 bàn sẵn sàng chơi online hoặc đấu với máy. Mọi ván hoàn thành đều cộng thành tựu và nhiệm vụ tuần!", Open: "billiards"),
        "repair" => new("Phí sửa xe ở gara hiện hoàn toàn miễn phí (0 RC) cho cả sửa thường lẫn sửa nhanh. Bạn cứ đưa xe vào sân gara là xong.", Open: "repair"),
        "sports" => new("Sân bóng Mini Nova, sân cầu lông và Racing World đều tính thành tựu & nhiệm vụ tuần kim cương. Đấu với người chơi khác còn lên BXH thưởng RC mỗi tuần!", Open: "football"),
        "farm" => new("Bạn vào nông trại dọn cỏ, xới đất, gieo hạt và tưới nước. Sau cân bằng mới, cây cấp cao sinh lời ổn định và thu mỗi lứa cao hơn nhiều!", Open: "farm"),
        _ => City(q.R, q.Online)
    };

    private async Task<Answer> TipsAsync(Ask q)
    {
        await using var db = await source.OpenConnectionAsync(); var life = await GrowthService.FiguresAsync(db, q.C.CharacterId); var done = (await db.QueryAsync<string>("SELECT code FROM path_steps WHERE character_id = @CharacterId", new { q.C.CharacterId })).ToHashSet(); var at = Journey.Now(done);
        if (at >= Journey.Path.Length) return new("Bạn là kiến trúc sư trưởng rồi còn hỏi tôi! Cả phố trông vào bản quy hoạch của bạn đấy.", Open: "city");
        var c = Journey.Path[at]; var missing = c.Goals.FirstOrDefault(g => life.GetValueOrDefault(g.Fact) < g.Need);
        if (missing is null) return new($"Bạn xong việc của chương {at + 1} rồi, sao chưa vào nhận thưởng? Mở Nhiệm vụ, thẻ Lộ trình ấy.", Open: "path");
        return new($"{(at == 0 ? "Ai mới tới cũng vậy, đừng lo." : $"Nhìn bạn là biết đang ở đoạn \"{c.Name}\" rồi.")} Theo tôi, giờ bạn nên: {char.ToLowerInvariant(missing.Text[0]) + missing.Text[1..]}. Xong đoạn này thì {char.ToLowerInvariant(c.Opens[0]) + c.Opens[1..]}.", Open: "path");
    }

    private static string Good(double q) => q switch { > 0.85 => "sống sướng lắm", > 0.7 => "ở được, tôi hài lòng", > 0.5 => "tạm ổn", _ => "còn thiếu thốn nhiều" };
    private static string Called(string service) => service switch { "park" => "cây xanh", "school" => "trường học", "hospital" => "chỗ khám bệnh", _ => CityState.Name(service) };
    private Answer Area(Ask q)
    {
        var w = map.Lots[q.R.Life.Home].Ward; var r = city.Reports()[w]; var worst = r.Coverage.MinBy(c => c.Value); var best = r.Coverage.Where(c => c.Key != worst.Key).MaxBy(c => c.Value);
        var lack = worst.Value > 0.95 ? "Điện nước, trường lớp đều đủ cả." : $"Chỉ có {Called(worst.Key)} là chưa đủ, mới đáp ứng được {worst.Value * 100:0}%. Giá mà có ai đứng ra đề xuất với thành phố.";
        return new($"Tôi ở {map.Wards[w].Name}, {Good(r.Quality)}. Phường có {Number(r.Population)} người. {Capital(Called(best.Key))} thì khỏi chê. {lack}", Open: worst.Value > 0.95 ? null : "city");
    }

    private async Task<Answer> NewsAsync()
    {
        await using var db = await source.OpenConnectionAsync(); var news = (await db.QueryAsync<string>("SELECT body FROM city_news WHERE created_at > now() - make_interval(days => @NewsDays) ORDER BY id DESC LIMIT 2", new { NewsDays })).ToArray();
        return news.Length == 0 ? new("Mấy hôm nay êm ả, chẳng có gì để kể.") : new($"Tôi nghe người ta nói: {news[0]}{(news.Length > 1 ? $" À, còn nữa: {news[1]}" : "")}", Open: "city");
    }

    /// <summary>The next festival, or the next market.</summary>
    private static Answer Fair(string? kind)
    {
        var now = DateTimeOffset.UtcNow; if (Festival.At(now) is { } on && (kind is null || on.Kind == kind)) return new($"Đang có luôn đấy: {on.Title}! {on.About}", Open: "events");
        var next = Festival.After(now, 8).FirstOrDefault(f => kind is null || f.Kind == kind); if (next is null) return new("Dạo này chưa thấy lịch gì cả."); var minutes = Math.Max(1, (int)((next.Start - Festival.Total(now)) / CityClock.Rate / 60));
        return new($"Sắp tới có {next.Title}, chừng {(minutes < 60 ? $"{minutes} phút" : $"{minutes / 60} giờ {minutes % 60} phút")} nữa. {next.About}", Open: "events");
    }

    private async Task<Answer> GoodsAsync(Ask q, bool filling)
    {
        await using var db = await source.OpenConnectionAsync(); var shelf = q.Role.Code switch { "cafe" => "in_cafe", "bar" => "in_bar", _ => "in_shop" }; var now = Festival.At(DateTimeOffset.UtcNow);
        var goods = (await db.QueryAsync<GoodRow>($"SELECT name, about, price, satiety::int, hydration::int FROM goods WHERE kind IN ('food','drink') AND NOT raw AND {shelf} ORDER BY sort_order")).ToArray(); if (goods.Length == 0) return new("Hôm nay hết hàng mất rồi.");
        if (filling) { var best = goods.MaxBy(g => (double)g.Satiety / g.Price)!; var drink = goods.MaxBy(g => (double)g.Hydration / g.Price)!; return new($"{best.Name} là chắc bụng nhất, {Money(Festival.Sale(best.Price, now))} RC thôi. Khát thì {drink.Name.ToLowerInvariant()} {Money(Festival.Sale(drink.Price, now))} RC là đủ.", Open: "shop"); }
        var turn = (q.R.Number + (int)(DateTimeOffset.UtcNow.ToUnixTimeSeconds() / 600)) % goods.Length; var picks = Enumerable.Range(0, Math.Min(3, goods.Length)).Select(k => goods[(turn + k) % goods.Length]).ToArray();
        return new($"Hôm nay tôi mời bạn {string.Join(", ", picks.Select(g => $"{g.Name.ToLowerInvariant()} {Money(Festival.Sale(g.Price, now))} RC"))}. {(now is { Kind: Festival.Market } ? $"Đang phiên chợ nên bớt {Festival.Discount}% đấy." : picks[0].About)}", Open: "shop");
    }

    private static Answer Crowd(Ask q) => new(q.Company switch { <= 1 => "Giờ này vắng, có mỗi tôi với bạn.", < 4 => $"Lác đác thôi, trong này đang có {q.Company} người.", _ => $"Đông chứ! Đếm sơ cũng {q.Company} người trong này." });

    private async Task<(long Cash, long Bank)> PurseAsync(Guid character)
    {
        await using var db = await source.OpenConnectionAsync(); return await db.QuerySingleAsync<(long, long)>("SELECT coalesce((SELECT a.balance FROM wallets w JOIN ledger_accounts a ON a.id = w.ledger_account_id WHERE w.character_id = @character), 0)::bigint, coalesce((SELECT sum(a.balance) FROM bank_accounts b JOIN ledger_accounts a ON a.id = b.ledger_account_id WHERE b.character_id = @character), 0)::bigint", new { character });
    }
    private async Task<Answer> MoneyAsync(Ask q)
    {
        var (cash, bank) = await PurseAsync(q.C.CharacterId); if (cash < 20_000) return new($"Trong tài khoản bạn có {Money(bank)} RC, còn cầm tay {Money(cash)} RC. Giữ lại mà ăn uống đã, đi làm thêm vài ca rồi gửi sau.", Open: "work");
        return new($"Bạn đang cầm {Money(cash)} RC tiền mặt, trong tài khoản có {Money(bank)} RC. Để ra chừng {Money(cash / 2 / 1000 * 1000)} RC gửi vào cho gọn, vừa khỏi tiêu lung tung, vừa được tính vào lộ trình.", Open: "bank");
    }
    private async Task<Answer> RichAsync(Ask q)
    {
        await using var db = await source.OpenConnectionAsync(); var life = await GrowthService.FiguresAsync(db, q.C.CharacterId);
        return life["shops"] > 0 && life["built"] > 0 ? new($"Tổng tài sản của bạn khoảng {Money(life["wealth"])} RC rồi. Người như bạn nên xây thêm nhà cho thuê, tiền thuê về đều mỗi ngày.", Open: "city")
            : life["shops"] > 0 ? new("Bạn có tiệm rồi thì bước tiếp theo là đất. Mua một lô, xây nhà phố, tầng dưới bán hàng, tầng trên cho thuê.", Open: "city")
            : life["wealth"] > 1_000_000 ? new($"Tài sản của bạn chừng {Money(life["wealth"])} RC. Để không thì phí, thử mở một tiệm nhỏ xem.", Open: "business") : new("Ai khá lên cũng bắt đầu từ đồng lương. Làm đều, lên bậc nghề thì lương cao hơn, đủ vốn thì mở tiệm. Đừng nóng.", Open: "work");
    }

    private static Answer Checkup(Client c)
    {
        var n = c.Needs; var bad = new List<string>(); if (n.Satiety < 40) bad.Add("bụng đói"); if (n.Hydration < 40) bad.Add("thiếu nước"); if (n.Hygiene < 35) bad.Add("cần tắm rửa"); if (n.Mood < 35) bad.Add("tinh thần hơi xuống"); if (c.Energy < 40) bad.Add("kiệt sức");
        if (bad.Count == 0) return new($"Mạch đều, da dẻ hồng hào, sức khỏe {c.Health:0} trên 100. {(c.Health >= Health.Good ? "Bạn khỏe lắm, cứ giữ vậy nhé." : "Còn hơi yếu, bạn đăng ký khám ở quầy cho chắc.")}", Open: "health");
        return new($"Tôi thấy bạn {string.Join(", ", bad)}. {(n.Hydration < 40 || n.Satiety < 40 ? "Ăn uống ngay đi đã." : c.Energy < 40 ? "Về nhà ngủ một giấc là lại sức." : n.Hygiene < 35 ? "Về tắm một cái là nhẹ người." : "Ra công viên nghe nhạc, gặp gỡ mọi người cho khuây khỏa.")} Muốn khám kỹ thì bạn đăng ký ở quầy bệnh viện.", Open: "bag");
    }

    private async Task<Answer> CareerAsync(Ask q)
    {
        await using var db = await source.OpenConnectionAsync(); var level = ShiftPay.Level(await db.ExecuteScalarAsync<decimal?>("SELECT value FROM character_stats WHERE character_id = @CharacterId AND stat_key = 'career_xp'", new { q.C.CharacterId }) ?? 0);
        var next = await db.QueryFirstOrDefaultAsync<(string Title, int Level)>("SELECT title, min_level::int FROM job_types WHERE min_level > @level ORDER BY min_level, hourly_wage LIMIT 1", new { level });
        return new(next.Title is null ? $"Bậc {level}. Nghề nào trong thành phố bạn cũng làm được cả, giỏi thật!" : $"Bạn đang ở bậc {level}. Lên bậc {next.Level} là xin được việc {next.Title.ToLowerInvariant()}. Cứ làm đều, đúng việc, đừng để kiệt sức là lên nhanh.", Open: "work");
    }
    private Answer Pupils(Ask q)
    {
        var w = map.Lots[q.R.Lot >= 0 ? q.R.Lot : q.R.Life.Home].Ward; var share = city.Reports()[w].Coverage["school"];
        return share >= 0.98 ? new($"{map.Wards[w].Name} đủ chỗ học cho mọi đứa trẻ. Hiếm nơi được vậy đấy.") : new($"Chưa đâu. {map.Wards[w].Name} mới đủ chỗ cho {share * 100:0}% trẻ con. Nếu ai đó đề xuất xây thêm trường, tôi bỏ phiếu thuận ngay.", Open: "city");
    }

    private async Task<Answer> SafeAsync(Ask q)
    {
        await using var db = await source.OpenConnectionAsync(); var (all, solved) = await db.QuerySingleAsync<(int, int)>("SELECT count(*)::int, (count(*) FILTER (WHERE status = 'resolved'))::int FROM public_incidents WHERE created_at > now() - interval '1 day'"); var dark = CityClock.Minute(DateTimeOffset.UtcNow) / 60 is < 5 or > 20;
        return new($"{(all == 0 ? "Cả ngày nay chưa có vụ nào." : $"Từ hôm qua tới giờ có {all} vụ trong thành phố, đã xử lý {solved}.")} {(dark ? "Tối rồi, bạn đi chỗ có đèn cho yên tâm." : "Ban ngày thì cứ yên tâm mà đi.")} Thấy chuyện gì bạn gọi 113, có thưởng cho người báo đúng.", Open: "sos");
    }
    private Answer Driving()
    {
        var w = Weather.At(DateTimeOffset.UtcNow); var sky = w.Rains ? "Trời đang mưa, đường trơn, phanh sớm vào." : w == Weather.Fog ? "Sương dày thế này thì chạy chậm lại, bật đèn lên." : "Hôm nay đường khô, dễ chạy.";
        return new($"{sky} Đi bên phải, chờ đèn xanh, thấy người qua đường thì nhường. Khóa xe trước khi đi đâu nhé.");
    }
    private async Task<Answer> LostAsync(Ask q)
    {
        await using var db = await source.OpenConnectionAsync(); var home = await db.ExecuteScalarAsync<Guid?>("SELECT o.parcel_id FROM parcel_ownership o JOIN homes h ON h.parcel_id = o.parcel_id WHERE o.character_id = @CharacterId AND o.released_at IS NULL ORDER BY h.level DESC, o.acquired_at LIMIT 1", new { q.C.CharacterId });
        if (home is not { } id) return new("Tôi tra không thấy nhà nào đứng tên bạn. Bạn hỏi bên địa chính thử xem."); var lot = map.Lots[map.IndexOf(id)]; var away = Distance(lot, q.X, q.Z);
        return new($"Tôi tra ra rồi: số {lot.Number} {Street(lot)}, {map.Wards[lot.Ward].Name}. {(away > 400 ? "Xa đấy, bạn gọi taxi cho nhanh." : "Gần thôi, đi bộ một lát là tới.")}", Target(lot));
    }

    private async Task<Answer> VotesAsync()
    {
        await using var db = await source.OpenConnectionAsync(); var open = (await db.QueryAsync<string>("SELECT title FROM city_proposals WHERE status = 'open' ORDER BY closes_at LIMIT 3")).ToArray();
        return open.Length == 0 ? new("Lúc này chưa có đề xuất nào. Bạn có đất trong phố thì gửi một cái đi, dân sẽ bỏ phiếu.", Open: "city") : new($"Đang lấy ý kiến: {string.Join("; ", open)}. Bạn vào Thành phố bỏ một phiếu nhé, phiếu nào cũng tính.", Open: "city");
    }
    private async Task<Answer> PlannerAsync(Ask q)
    {
        await using var db = await source.OpenConnectionAsync(); var s = await Proposals.StandingAsync(db, q.C.UserId, q.C.CharacterId);
        return new(s.Rank switch
        {
            "resident" => "Trước hết phải có một lô đất trong phố. Có đất là được xây, được gửi đề xuất. Đi từng bước rồi bạn sẽ tới chức kiến trúc sư trưởng.",
            "investor" => $"Bạn có đất rồi. Xây xong 2 công trình và đầu tư 5.000 RC là được đề xuất cho cả đất công. Bạn đang có {s.Built} công trình, đã đầu tư {Money(s.Invested)} RC.",
            "developer" => "Bạn là nhà phát triển đô thị rồi. Đi hết lộ trình 10 chương, bạn sẽ thành kiến trúc sư trưởng, mỗi ngày được ký duyệt một đề xuất.",
            "architect" => "Chào kiến trúc sư trưởng! Hôm nay còn đề xuất nào đáng ký, bạn xem trong Thành phố.", _ => "Bạn quản lý cả thành phố này rồi còn hỏi tôi."
        }, Open: s.Rank is "architect" or "manager" ? "city" : "path");
    }
    private async Task<Answer> BudgetAsync()
    {
        await using var db = await source.OpenConnectionAsync(); var r = city.Reports();
        return new($"Ngân sách đang có {Money(await CityLedger.TreasuryAsync(db) / 100 * 100)} RC, lo cho {Number(city.Population)} dân. Chất lượng sống chung là {CityState.Quality(r) * 100:0}%. Tiền làm đường, trường học, công viên đều từ đây mà ra.", Open: "city");
    }

    private async Task<Answer> MineAsync(Ask q)
    {
        await using var db = await source.OpenConnectionAsync(); var lots = (await db.QueryAsync<Guid>("SELECT parcel_id FROM parcel_ownership WHERE character_id = @CharacterId AND released_at IS NULL ORDER BY acquired_at", new { q.C.CharacterId })).Select(map.Find).OfType<int>().Select(i => map.Lots[i]).ToArray();
        return lots.Length == 0 ? new("Sổ chưa có thửa nào đứng tên bạn.", Open: "map") : new($"Sổ ghi bạn có {lots.Length} thửa: {string.Join("; ", lots.Take(3).Select(l => $"số {l.Number} {Street(l)}"))}{(lots.Length > 3 ? " và mấy thửa nữa" : "")}.", Open: "property");
    }
    private async Task<Answer> ZonesAsync()
    {
        await using var db = await source.OpenConnectionAsync(); var zones = (await db.QueryAsync<(string Name, int Floors)>("SELECT name, max_floors::int FROM zoning_rules WHERE is_tradable ORDER BY max_floors, sort_order")).ToArray(); if (zones.Length == 0) return new("Bạn xem trong mục Thành phố nhé.", Open: "city");
        return new($"Mỗi phân khu một kiểu: {string.Join(", ", new[] { zones[0], zones[zones.Length / 2], zones[^1] }.DistinctBy(z => z.Name).Select(z => $"{z.Name.ToLowerInvariant()} tối đa {z.Floors} tầng"))}. Bấm vào lô đất là thấy ngay luật của lô đó. Muốn đổi thì phải gửi đề xuất.", Open: "city");
    }
    private async Task<Answer> LettersAsync(Ask q)
    {
        await using var db = await source.OpenConnectionAsync(); var unread = await db.ExecuteScalarAsync<int>("""
            SELECT count(*)::int FROM friendships f JOIN chat_messages m ON m.channel = 'dm:' || f.character_a || ':' || f.character_b LEFT JOIN message_reads r ON r.character_id = @CharacterId AND r.other_id = m.sender_character_id
            WHERE f.status = 'accepted' AND (f.character_a = @CharacterId OR f.character_b = @CharacterId) AND m.sender_character_id <> @CharacterId AND m.moderated_at IS NULL AND m.id > coalesce(r.last_read, 0)
            """, new { q.C.CharacterId });
        return unread == 0 ? new("Không có gì mới cả. Kết bạn với vài người đi, thư từ sẽ nhiều lên thôi.", Open: "friends") : new($"Có {unread} tin bạn chưa đọc đấy, xem đi kẻo người ta mong.", Open: "messages");
    }
    private Answer Ride(Ask q)
    {
        var s = map.TaxiStands.MinBy(t => Math.Pow(t.X - q.X, 2) + Math.Pow(t.Z - q.Z, 2))!; var away = Math.Sqrt(Math.Pow(s.X - q.X, 2) + Math.Pow(s.Z - q.Z, 2));
        return new($"Trạm taxi {s.Name} cách đây chừng {Math.Round(away / 10) * 10:0} mét, đón ở trạm thì rẻ hơn gọi tận nơi. Đi nhiều thì mua xe riêng cho đáng.", new { x = s.X, z = s.Z, label = s.Name }, "taxi");
    }

    private async Task<Answer> TradeAsync()
    {
        await using var db = await source.OpenConnectionAsync(); var shops = await db.ExecuteScalarAsync<int>("SELECT count(*)::int FROM businesses WHERE status = 'active'"); var r = city.Reports(); var jobs = (int)r.Sum(w => w.Stock.Jobs); var share = city.Employment(r);
        return new($"Thành phố có {Number(jobs)} chỗ làm, {(share >= 0.98 ? "ai muốn làm cũng có việc" : $"đủ cho {share * 100:0}% người cần việc")}. {(shops == 0 ? "Chưa có người mới nào mở tiệm, bạn mở là người đầu tiên đấy." : $"Người mới tới đã mở {shops} tiệm rồi.")}", Open: "business");
    }
    private Answer Product(Resident r)
    {
        string[] made = ["bao bì với thùng giấy cho các siêu thị trong phố", "khung thép với cửa sắt cho mấy công trình đang xây", "bàn ghế gỗ, có khi cái ghế nhà bạn cũng từ đây ra đấy", "gạch lát với đá ốp, khu đô thị mới lấy của chúng tôi nhiều lắm"];
        return new($"Bọn tôi làm {made[Math.Max(0, r.Lot) % made.Length]}. Đứng máy thì mỏi, nhưng nhìn hàng lên xe là thấy vui.");
    }
    private async Task<Answer> ColleagueAsync(Ask q)
    {
        if (q.R.Life.Work < 0) return await WorkAsync(q.R, q.X, q.Z); var lot = map.Lots[q.R.Life.Work]; if (lot.Building is null || InteriorPlan.JobAt(lot) is not { } code) return await WorkAsync(q.R, q.X, q.Z);
        await using var db = await source.OpenConnectionAsync(); var job = await db.QueryFirstOrDefaultAsync<JobRow>("SELECT code, title, hourly_wage FROM job_types WHERE code = @code", new { code }); if (job is null) return await WorkAsync(q.R, q.X, q.Z);
        return new($"Tôi làm ở {Place(lot)}. Bên đó vẫn cần {job.Title.ToLowerInvariant()}, {job.HourlyWage / 100} RC một ca. {Way(lot, Distance(lot, q.X, q.Z))}", Target(lot));
    }

    private Answer Old(Resident r)
    {
        var w = map.Wards[map.Lots[r.Life.Home].Ward]; string[] said =
        [
            $"Hồi tôi dọn tới, {w.Name} buổi tối tối om, ra đường phải mang đèn pin. Giờ sáng trưng.", "Ngày trước muốn qua sông phải chờ đò. Từ hồi có cầu, bọn trẻ đi học đỡ khổ.",
            $"{w.Name} khi đó chỉ lác đác mấy nóc nhà, ai cũng biết mặt nhau. Bây giờ thành phố có {Number(city.Population)} người, đi cả ngày không gặp hết.", "Hồi trẻ tôi phụ xây mấy tòa ở khu trung tâm đấy. Giờ đi ngang vẫn chỉ cho cháu xem."
        ];
        return new(said[(r.Number + r.Turns) % said.Length]);
    }
    private static Answer Rice()
    {
        var w = Weather.At(DateTimeOffset.UtcNow); return new(w.Rains ? "Mưa xuống là đỡ phải bơm nước, lúa lên xanh mướt. Bạn đi men bờ thôi nhé, đừng giẫm vào ruộng." : "Đang có ruộng xanh, có ruộng chín vàng rồi. Bạn đứng trên bờ mà nhìn, chiều xuống đẹp lắm.");
    }
    private Answer River(Ask q)
    {
        var b = map.Bridges.MinBy(b => Math.Abs((b.Deck.X0 + b.Deck.X1) / 2 - q.X) + Math.Abs((b.Deck.Z0 + b.Deck.Z1) / 2 - q.Z))!; double x = (b.Deck.X0 + b.Deck.X1) / 2, z = (b.Deck.Z0 + b.Deck.Z1) / 2;
        return new($"Bạn qua {b.Name} là gần nhất. Đứng giữa cầu nhìn xuống, gió mát lắm.", new { x, z, label = b.Name });
    }
    private async Task<Answer> HomeAsync(Ask q)
    {
        await using var db = await source.OpenConnectionAsync(); var level = await db.ExecuteScalarAsync<int?>("SELECT max(h.level)::int FROM homes h JOIN parcel_ownership o ON o.parcel_id = h.parcel_id AND o.released_at IS NULL WHERE o.character_id = @CharacterId", new { q.C.CharacterId }) ?? 0;
        return new(level >= 5 ? "Nhà bạn cấp 5 mới gọi là đẹp chứ, hôm trước tôi đi ngang phải dừng lại nhìn!" : $"Tôi làm dần thôi, mỗi tháng một ít. Nhà bạn đang cấp {Math.Max(1, level)}, lên cấp {level + 1} là rộng ra trông thấy. Sơn lại tường, thêm mấy chậu cây là khác ngay.", Open: "home");
    }
    private static string Number(long n) => n.ToString("#,0", new System.Globalization.NumberFormatInfo { NumberGroupSeparator = "." });
}
