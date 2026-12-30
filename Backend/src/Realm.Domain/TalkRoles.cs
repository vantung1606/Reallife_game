namespace Realm.Domain;

/// <summary>What somebody is to the player who speaks to them: it decides the greeting, and what can be asked.</summary>
/// <param name="Hello">Said after the greeting, one of them each time.</param>
/// <param name="Topics">What this person knows about, in the order it is offered.</param>
public sealed record TalkRole(string Code, string Name, string[] Hello, string[] Topics);

/// <summary>Everybody in the city answers from where they stand: a nurse knows about health, an officer about safety, a farmer about rice.</summary>
public static class TalkRoles
{
    public const string More = "more", Bye = "bye", Hello = "hello";
    /// <summary>Every question there is, with the words the player says.</summary>
    public static readonly IReadOnlyDictionary<string, string> Questions = new Dictionary<string, string>
    {
        ["who"] = "Bạn làm gì ở đây?", ["favour"] = "Bạn cần giúp gì không?", ["work"] = "Ở đâu đang tuyển người?", ["land"] = "Gần đây có đất bán không?", ["food"] = "Ăn ở đâu được?", ["city"] = "Thành phố có gì hay?",
        ["tips"] = "Tôi mới tới, nên làm gì trước?", ["area"] = "Sống ở khu này thế nào?", ["news"] = "Dạo này có tin gì mới?", ["fair"] = "Khi nào có hội?",
        ["goods"] = "Hôm nay có gì ngon?", ["filling"] = "Món nào rẻ mà no lâu?", ["sale"] = "Bao giờ có phiên chợ giảm giá?", ["crowd"] = "Hôm nay đông khách không?",
        ["money"] = "Tôi nên gửi tiền không?", ["rich"] = "Làm sao để khá lên?", ["transfer"] = "Muốn chuyển tiền cho bạn thì sao?",
        ["checkup"] = "Khám giúp tôi với", ["tired"] = "Làm sao cho đỡ mệt?", ["ambulance"] = "Gặp người ngất thì gọi ai?",
        ["career"] = "Tôi đang ở bậc nghề mấy?", ["pupils"] = "Trường có đủ chỗ cho trẻ con không?",
        ["safe"] = "Khu này có an toàn không?", ["report"] = "Tôi muốn báo một việc", ["driving"] = "Lái xe cần nhớ gì?", ["lost"] = "Tôi bị lạc, nhà tôi ở đâu?", ["fire"] = "Thấy cháy thì làm gì?",
        ["votes"] = "Thành phố đang hỏi ý dân việc gì?", ["planner"] = "Làm sao để được quy hoạch thành phố?", ["budget"] = "Ngân sách còn nhiều không?",
        ["mine"] = "Tôi đang có những mảnh đất nào?", ["zones"] = "Đất nào xây được gì?", ["letters"] = "Có tin nhắn nào cho tôi không?", ["ride"] = "Đi đâu cho nhanh?",
        ["trade"] = "Ở đây làm ăn thế nào?", ["product"] = "Xưởng này làm ra gì?", ["colleague"] = "Chỗ bạn làm có tuyển người không?",
        ["old"] = "Ngày trước ở đây ra sao?", ["rice"] = "Lúa năm nay thế nào?", ["river"] = "Sông này qua lối nào?", ["home"] = "Nhà bạn đẹp quá, làm sao được vậy?",
        ["billiards"] = "Chơi bi-a ở đâu vậy?", ["repair"] = "Sửa xe mất bao nhiêu?", ["sports"] = "Có giải thể thao nào không?", ["farm"] = "Làm nông trại bắt đầu sao?",
        [More] = "Tôi hỏi chuyện khác nhé", [Bye] = "Tạm biệt"
    };
    /// <summary>What anybody can be asked.</summary>
    public static readonly string[] Common = ["who", "favour", "tips", "work", "food", "land", "city"];

    public static readonly TalkRole[] All =
    [
        new("shop", "Người bán hàng", ["Bạn cứ xem tự nhiên, cần gì gọi tôi.", "Hàng mới lên kệ lúc sáng đấy.", "Bạn mua gì hay ghé chơi?"], ["goods", "filling", "sale", "crowd", "work"]),
        new("cafe", "Người pha chế", ["Bạn uống gì để tôi pha?", "Ngồi đâu cũng được nhé, quạt ở góc trong mát hơn.", "Máy vừa nóng, cà phê giờ này là ngon nhất."], ["goods", "news", "crowd", "work", "fair"]),
        new("bar", "Người pha chế quán bar", ["Bạn uống gì nào? Ở đây toàn đồ không cồn, uống thoải mái.", "Tối đến DJ lên nhạc là sàn đông ngay.", "Thử ly Hoàng hôn Nova đi, món tủ của quán đấy."], ["goods", "crowd", "fair", "news", "work"]),
        new("bank", "Giao dịch viên", ["Tôi giúp gì được cho bạn?", "Bạn gửi, rút hay hỏi thông tin?", "Mời bạn ngồi, tôi làm nhanh thôi."], ["money", "rich", "transfer", "work"]),
        new("hospital", "Điều dưỡng", ["Bạn thấy trong người thế nào?", "Bạn cần khám hay thăm người nhà?", "Bạn ngồi nghỉ chút đi, tôi xem cho."], ["checkup", "tired", "ambulance", "work"]),
        new("school", "Giáo viên", ["Tôi đang rảnh giữa hai tiết, bạn hỏi đi.", "Bạn tìm hiểu trường cho cháu nhà mình à?", "Bọn trẻ vừa vào lớp, giờ mới yên được chút."], ["career", "pupils", "work"]),
        new("police", "Công an trực ban", ["Công an Trung tâm nghe đây, bạn cần gì?", "Bạn ngồi xuống, có chuyện gì cứ kể từ từ.", "Trực ban đây. Bạn trình báo hay hỏi đường?"], ["report", "safe", "lost", "driving", "work"]),
        new("patrol", "Công an tuần tra", ["Tôi đang đi tuần, bạn cần giúp gì không?", "Khu này hôm nay tôi phụ trách.", "Đi đường cẩn thận nhé. Có gì cứ gọi tôi."], ["safe", "report", "lost", "driving"]),
        new("fire", "Lính cứu hỏa", ["Đội chúng tôi trực cả ngày lẫn đêm.", "Xe lúc nào cũng sẵn sàng, bạn yên tâm.", "Bạn ghé thăm đội à?"], ["fire", "safe", "report"]),
        new("hall", "Cán bộ tiếp dân", ["Phòng tiếp dân mở cửa, mời bạn.", "Bạn đến góp ý hay hỏi thủ tục?", "Thành phố đang đổi từng ngày, bạn hỏi gì tôi nói nấy."], ["votes", "planner", "budget", "work"]),
        new("land", "Cán bộ địa chính", ["Bạn hỏi mua đất hay tra sổ?", "Sổ sách ở đây rõ ràng cả, bạn cần thửa nào?", "Đất cát phải xem kỹ, tôi chỉ cho."], ["mine", "land", "zones", "planner"]),
        new("post", "Nhân viên bưu điện", ["Bạn gửi thư hay nhận hàng?", "Sáng nay hàng về nhiều quá.", "Bạn chờ chút, tôi dán xong tem này đã."], ["letters", "news", "work"]),
        new("station", "Nhân viên điều hành bến", ["Bạn đi đâu để tôi chỉ xe?", "Đường hôm nay thông thoáng.", "Bạn nhớ đứng trong vạch chờ nhé."], ["ride", "driving", "lost"]),
        new("office", "Nhân viên văn phòng", ["Tôi vừa họp xong, bạn hỏi nhanh nhé.", "Bạn có hẹn với ai không?", "Bạn thông cảm, bàn tôi hơi bừa."], ["trade", "work", "news"]),
        new("factory", "Công nhân", ["Bạn nói to lên nhé, máy chạy ồn lắm!", "Đang giờ giải lao, bạn hỏi đi.", "Vào xưởng nhớ đội mũ đấy."], ["product", "work", "tired"]),
        new("desk", "Lễ tân", ["Tôi giúp gì được bạn nào?", "Bạn mới tới à? Cứ ngồi nghỉ đã.", "Bạn cần chỉ đường hay tìm chỗ ăn?"], ["ride", "food", "news", "area"]),
        new("commuter", "Người đi làm", ["Tôi đang trên đường đi làm, vừa đi vừa nói nhé.", "Sáng nào tôi cũng đi lối này.", "Còn mấy phút nữa vào ca, bạn hỏi nhanh thôi."], ["colleague", "area", "tips"]),
        new("diner", "Người ra quán", ["Tôi ra quán ngồi một lát cho thoải mái.", "Đói quá, đang tính ăn gì đây.", "Bạn ăn gì chưa?"], ["food", "news", "area"]),
        new("shopper", "Người đi chợ", ["Tôi đi mua ít đồ cho nhà.", "Nhà hết nước mắm, đi mua đây.", "Bạn cũng đi mua đồ à?"], ["filling", "sale", "area"]),
        new("stroller", "Người dạo công viên", ["Ra công viên cho thoáng, ở nhà mãi bí lắm.", "Ngồi đây nhìn người qua lại cũng vui.", "Chỗ này chiều nào tôi cũng ra."], ["fair", "area", "tips"]),
        new("neighbour", "Hàng xóm", ["Xong việc rồi, ra sân đứng cho mát.", "Nhà tôi ngay đây thôi.", "Bạn ở gần đây à?"], ["home", "area", "tips"]),
        new("walker", "Người qua đường", ["Tôi đang về nhà đây.", "Trời này đi bộ là thích nhất.", "Bạn đi đâu đấy?"], ["area", "tips", "news"]),
        new("retired", "Người lớn tuổi", ["Nghỉ hưu rồi nên tôi thong thả lắm, bạn cứ hỏi.", "Lâu lắm mới có người trẻ dừng lại nói chuyện.", "Tôi ở đây từ hồi phố còn vắng tanh."], ["old", "tips", "area", "fair"]),
        new("farmer", "Người làm ruộng", ["Tôi vừa ở ruộng về, chân còn lấm đây.", "Dưới này yên tĩnh, khác hẳn trên phố.", "Trời thế này là lúa thích lắm."], ["rice", "river", "area", "old"]),
        new("story_hanh", "Hướng dẫn viên phố Nova", ["Chào mừng bạn tới Nova! Mới vào chưa biết đi đâu cứ hỏi chị nhé.", "Hôm nay bạn muốn thử làm ca đầu tiên, ghé CLB Bi-a hay ra đường đua nào?"], ["tips", "billiards", "sports", "farm", "work"]),
        new("story_tam", "Thợ máy gara", ["Xe cộ trầy xước cứ đưa vào sân gara, bác sửa miễn phí 0 đồng cho!", "Sửa xe ở đây không tốn RC đâu, thích tốc độ thì ghé đường đua thử cả 8 xe miễn phí nhé."], ["repair", "driving", "sports", "work"]),
        new("story_khai", "Chủ CLB Bi-a", ["CLB Bi-a 4 tầng có 13 bàn từ sảnh Bar tới VIP Penthouse, vào là chơi ngay!", "Thắng giao hữu với người chơi khác còn lên Bảng xếp hạng tuần và nhận kim cương nữa đấy."], ["billiards", "fair", "city", "work"]),
        new("story_nam", "Trưởng nông trại", ["Mảnh đất đầu tiên đang đợi bạn. Cây lâu năm giờ lời hơn nhiều rồi đấy!", "Tưới nước giữ ẩm, gặp mưa đỡ mệt hẳn. Cần giống thì ra chợ nông sản phía cổng nhé."], ["farm", "rice", "money", "tips"]),
        new("story_tuan", "Trọng tài sân bóng", ["Sân bóng Mini Nova và sân cầu lông lúc nào cũng sẵn. Đá solo hay đấu online đều cộng thành tựu!", "Mỗi tuần có nhiệm vụ kim cương và giải thưởng BXH cho người chơi thật đấu với nhau."], ["sports", "fair", "tips", "work"]),
    ];
    private static readonly Dictionary<string, TalkRole> byCode = All.ToDictionary(r => r.Code);
    public static TalkRole Of(string code) => byCode[code];

    /// <summary>The role behind a counter, from the kind of place and the style of its building.</summary>
    public static string AtCounter(string kind, string? style) => kind switch
    {
        "shop" or "mall" => "shop", "cafe" or "restaurant" => "cafe", "bar" => "bar", "bank" => "bank", "hospital" => "hospital", "school" => "school", "police" => "police", "fire_station" => "fire", "city_hall" or "court" => "hall", "land_registry" => "land", "post_office" => "post", "bus_station" => "station",
        _ => style switch { "mall" => "shop", "shophouse" => "cafe", "industrial" => "factory", "hospital" => "hospital", "school" => "school", _ => "office" }
    };
    /// <summary>The role of somebody in the street, from the life they lead and what they are out for.</summary>
    public static string InTheStreet(bool works, bool countryside, string errand) => errand switch
    {
        "patrol" => "patrol", _ when countryside && errand is not ("eat" or "shop") => "farmer", _ when !works => "retired", "work" => "commuter", "eat" => "diner", "shop" => "shopper", "park" or "show" => "stroller", "yard" => "neighbour", _ => "walker"
    };
    /// <summary>What can be asked next: first what this person knows best; the common questions after "something else".</summary>
    /// <summary>People in the street, who may have something to bring to somebody.</summary>
    private static readonly HashSet<string> Helped = ["walker", "stroller", "neighbour", "retired", "commuter", "farmer"];
    public static IEnumerable<string> Next(TalkRole role, string asked)
    {
        var common = asked == More || (Common.Contains(asked) && !role.Topics.Contains(asked)); var list = common ? Common.Concat(role.Topics.Take(2)) : asked == Hello && Helped.Contains(role.Code) ? role.Topics.Take(1).Append("favour").Concat(role.Topics.Skip(1).Take(3)).Append(More) : role.Topics.Append(More); return list.Where(t => t != asked).Distinct().Append(Bye);
    }
    public static bool MayAsk(string topic) => Questions.ContainsKey(topic);

    /// <summary>How somebody talks. It belongs to the person and never changes.</summary>
    public static readonly string[][] Manners =
    [
        ["", "Vui ghê!", "Hôm nay gặp ai tôi cũng thấy vui."], ["", "Vậy thôi.", "Tôi nói ít, bạn thông cảm."], ["", "Mệt thì mệt thật, nhưng thôi cũng quen rồi.", "Cái gì cũng lên giá, chán ghê."],
        ["", "Bạn đừng nói với ai là tôi kể nhé.", "Chuyện ở đây kể cả ngày không hết đâu."], ["", "Chúc bạn một ngày tốt lành.", "Cần gì bạn cứ quay lại hỏi tôi."]
    ];
    /// <summary>Something added to an answer now and then, the way this person would.</summary>
    public static string Ending(int person, int turn) { var m = Manners[person % Manners.Length]; return (turn % 3) switch { 0 => m[1], 2 when person % 2 == 0 => m[2], _ => m[0] }; }
}
