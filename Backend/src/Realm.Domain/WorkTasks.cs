namespace Realm.Domain;

/// <summary>One thing to do at work: a request, and what lies ready to answer it. Answer holds the numbers of the right options, in order when Ordered.</summary>
public sealed record WorkTask(string Text, string Hint, string[] Options, int[] Answer, bool Ordered)
{
    /// <summary>Which of the choices are right. Done when nothing is missing and nothing is wrong.</summary>
    public (bool Done, int[] Right) Judge(IReadOnlyList<int> picks)
    {
        var right = Ordered ? picks.TakeWhile((p, i) => i < Answer.Length && Answer[i] == p).ToArray() : picks.Distinct().Where(Answer.Contains).ToArray();
        return (right.Length == Answer.Length && picks.Count == Answer.Length, right);
    }
}

/// <summary>The work itself: every trade has tasks of its own that need reading, choosing or sorting. The server makes them and keeps the answers.</summary>
public static class WorkTasks
{
    private static readonly (string Name, string[] Steps)[] Drinks =
    [
        ("Cà phê đen đá", ["Cà phê", "Đường", "Đá"]), ("Cà phê sữa đá", ["Sữa đặc", "Cà phê", "Đá"]), ("Bạc xỉu", ["Sữa đặc", "Sữa tươi", "Cà phê", "Đá"]), ("Trà đào", ["Trà", "Si-rô đào", "Đào miếng", "Đá"]),
        ("Trà sữa trân châu", ["Trà", "Sữa tươi", "Trân châu", "Đá"]), ("Cacao nóng", ["Bột cacao", "Sữa tươi", "Đường"]), ("Trà chanh", ["Trà", "Đường", "Chanh", "Đá"]), ("Cam vắt", ["Cam", "Đường", "Đá"])
    ];
    private static readonly (string Shelf, string[] Goods)[] Shelves =
    [
        ("Đồ uống", ["Nước suối", "Trà đóng chai", "Nước cam", "Sữa đậu nành"]), ("Gia vị", ["Nước mắm", "Muối", "Hạt tiêu", "Tương ớt"]), ("Rau củ", ["Cà rốt", "Rau muống", "Khoai tây", "Cà chua"]),
        ("Vệ sinh nhà cửa", ["Nước lau sàn", "Bột giặt", "Nước rửa chén", "Khăn lau"]), ("Đồ học tập", ["Vở kẻ ngang", "Bút bi", "Thước kẻ", "Cục tẩy"]), ("Bánh kẹo", ["Bánh quy", "Kẹo dừa", "Sô-cô-la", "Bánh gạo"])
    ];
    private static readonly string[] Parts = ["bóng đèn", "dây điện", "ốc vít", "tay nắm cửa", "bản lề", "ổ cắm", "vòi nước", "keo dán"];
    private static readonly string[] Care = ["Đo nhiệt độ", "Đo huyết áp", "Thay ga giường", "Rót nước ấm", "Mở rèm cửa", "Ghi phiếu theo dõi", "Đổi gối", "Đưa cháo"];
    private static readonly string[] Folders = ["Khai sinh", "Đất đai", "Kinh doanh", "Hộ khẩu", "Xây dựng", "Thuế"];

    /// <param name="streets">Streets of the city and the ward each belongs to.</param>
    public static WorkTask For(string job, Random random, IReadOnlyList<(string Street, string Ward)> streets) => job switch
    {
        "barista" => Barista(random), "bartender" => Bartender(random), "stocker" => Stocker(random), "packer" => Packer(random), "mail_sorter" => Mail(random, streets), "clerk" => Clerk(random), "tutor" => Tutor(random), "nurse_aide" => Nurse(random), _ => Office(random)
    };

    private static T[] Mixed<T>(IEnumerable<T> items, Random random) { var all = items.ToArray(); random.Shuffle(all); return all; }
    /// <summary>Puts the options in a random order and notes where the right ones went.</summary>
    private static WorkTask Make(string text, string hint, IReadOnlyList<string> right, IEnumerable<string> wrong, bool ordered, Random random)
    {
        var options = Mixed(right.Concat(wrong), random); return new(text, hint, options, [.. right.Select(r => Array.IndexOf(options, r))], ordered);
    }
    private static WorkTask Barista(Random r)
    {
        var (name, steps) = Drinks[r.Next(Drinks.Length)]; var others = Mixed(Drinks.SelectMany(d => d.Steps).Distinct().Except(steps), r).Take(7 - steps.Length);
        return Make($"Khách gọi một ly {name}.", "Cho vào ly theo thứ tự: " + string.Join(", ", steps.Select((s, i) => i == 0 ? s : s.ToLowerInvariant())) + ".", steps, others, true, r);
    }
    /// <summary>Drinks of the bar, none with alcohol.</summary>
    private static readonly (string Name, string[] Steps)[] Mocktails =
    [
        ("Hoàng hôn Nova", ["Đá", "Nước cam", "Nước dứa", "Siro lựu"]), ("Biển xanh", ["Đá", "Siro vỏ cam xanh", "Nước chanh", "Soda"]), ("Mojito dâu", ["Lá bạc hà", "Dâu tây", "Đá", "Soda"]), ("Chanh dây tuyết", ["Chanh dây", "Mật ong", "Đá xay"]), ("Dưa hấu bạc hà", ["Dưa hấu", "Lá bạc hà", "Đá xay"])
    ];
    private static WorkTask Bartender(Random r)
    {
        var (name, steps) = Mocktails[r.Next(Mocktails.Length)]; var others = Mixed(Mocktails.SelectMany(d => d.Steps).Distinct().Except(steps), r).Take(7 - steps.Length);
        return Make($"Khách gọi một ly {name}.", "Cho vào bình lắc theo thứ tự: " + string.Join(", ", steps.Select((s, i) => i == 0 ? s : s.ToLowerInvariant())) + ".", steps, others, true, r);
    }
    private static WorkTask Stocker(Random r)
    {
        var shelves = Mixed(Shelves, r); var right = Mixed(shelves[0].Goods, r).Take(3).ToArray();
        return Make($"Kệ {shelves[0].Shelf.ToLowerInvariant()} đang trống ba chỗ.", "Chọn ba món thuộc kệ này.", right, shelves[1].Goods.Take(2).Concat(shelves[2].Goods.Take(2)), false, r);
    }
    private static WorkTask Packer(Random r)
    {
        var parts = Mixed(Parts, r); string Line(string part, int n) => $"{n} {part}"; var order = parts.Take(3).Select(p => (Part: p, Count: r.Next(1, 6))).ToArray();
        // The wrong boxes hold the right things in the wrong number, or something nobody ordered.
        var wrong = order.Take(2).Select(o => Line(o.Part, o.Count + 1)).Concat(parts.Skip(3).Take(2).Select(p => Line(p, r.Next(1, 6))));
        return Make($"Đơn số {r.Next(1000, 9999)}: {string.Join(", ", order.Select(o => Line(o.Part, o.Count)))}.", "Chọn đúng món và đúng số lượng.", [.. order.Select(o => Line(o.Part, o.Count))], wrong, false, r);
    }
    private static WorkTask Mail(Random r, IReadOnlyList<(string Street, string Ward)> streets)
    {
        var to = streets[r.Next(streets.Count)]; var wards = Mixed(streets.Select(s => s.Ward).Distinct().Where(w => w != to.Ward), r).Take(3);
        return Make($"Thư gửi số {r.Next(1, 60)}, {to.Street}.", $"{to.Street} thuộc {to.Ward}. Bỏ thư vào ô của phường đó.", [to.Ward], wards, false, r);
    }
    private static WorkTask Clerk(Random r)
    {
        var folder = Folders[r.Next(Folders.Length)]; var numbers = Mixed(Enumerable.Range(0, 900), r).Take(5).Order().Select(n => $"HS-{n + 100}").ToArray();
        return Make($"Xếp ngăn {folder.ToLowerInvariant()}.", "Chọn hồ sơ theo số từ nhỏ đến lớn.", numbers, [], true, r);
    }
    private static WorkTask Tutor(Random r)
    {
        var right = new List<string>(); var wrong = new List<string>(); var bad = r.Next(1, 4);
        for (var i = 0; right.Count + wrong.Count < 6; i++)
        {
            int a = r.Next(3, 13), b = r.Next(2, 10); var (sign, value) = r.Next(3) switch { 0 => ("+", a + b), 1 => ("×", a * b), _ => ("−", a + b - b) }; if (sign == "−") a += b;
            var mistake = wrong.Count < bad; var line = $"{a} {sign} {b} = {(mistake ? value + (r.Next(2) == 0 ? 1 : -1) * r.Next(1, 4) : value)}"; if (right.Contains(line) || wrong.Contains(line)) continue; (mistake ? wrong : right).Add(line);
        }
        return Make("Chấm bài toán của học sinh.", $"Chọn {bad} phép tính sai.", wrong, right, false, r);
    }
    private static WorkTask Nurse(Random r)
    {
        var care = Mixed(Care, r); return Make($"Phiếu chăm sóc giường {r.Next(1, 13)}: {string.Join(", ", care.Take(3).Select((c, i) => i == 0 ? c : c.ToLowerInvariant()))}.", "Làm theo đúng thứ tự trên phiếu.", [.. care.Take(3)], care.Skip(3).Take(3), true, r);
    }
    private static WorkTask Office(Random r)
    {
        var right = new List<string>(); var wrong = new List<string>(); var bad = r.Next(1, 3);
        while (right.Count + wrong.Count < 5)
        {
            var n = r.Next(12, 98) * 100 + r.Next(10, 99); var text = n.ToString(); var typed = text; if (wrong.Count < bad) { var d = text.ToCharArray(); var k = r.Next(3); if (d[k] == d[k + 1]) continue; (d[k], d[k + 1]) = (d[k + 1], d[k]); typed = new(d); }
            var line = $"Sổ {text}, máy {typed}"; if (right.Contains(line) || wrong.Contains(line)) continue; (typed == text ? right : wrong).Add(line);
        }
        return Make("Đối chiếu sổ với số đã nhập vào máy.", $"Chọn {bad} dòng bị nhập lệch.", wrong, right, false, r);
    }
}
