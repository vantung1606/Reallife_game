namespace Realm.Domain;

/// <param name="Fact">What has to happen. Facts beginning with "in:", and "out" and "shift", are states and count at once when they already hold; "ui:" facts come from the player's screen; everything else is seen by the server.</param>
/// <param name="Touch">The hint for people without a keyboard.</param>
/// <param name="Target">Kind of place to show the way to.</param>
/// <param name="Station">Furniture or workplace to point at inside a room.</param>
public sealed record TutorialStep(string Fact, string Text, string Hint, string? Touch = null, double Count = 1, string? Target = null, string? Station = null);
/// <param name="Say">What the guide says at the beginning.</param>
/// <param name="Reward">Cents, paid once per account however often the mission is repeated.</param>
public sealed record TutorialMission(int Id, string Title, string Say, string Praise, long Reward, TutorialStep[] Steps);

public static class Tutorial
{
    public const string Guide = "Hạnh", GuideRole = "tổ trưởng khu phố";
    public static readonly TutorialMission[] Missions =
    [
        new(1, "Làm quen thành phố", "Chào em, chị là Hạnh, tổ trưởng khu phố này. Nhà mới nhận hả? Đi loanh quanh vài bước cho quen chân đã.", "Quen chân rồi đó. Lạc đường thì cứ mở bản đồ ra.", 0,
        [
            new("ui:look", "Nhìn quanh một vòng", "Kéo chuột trên màn hình để xoay góc nhìn.", "Kéo ngón tay ở nửa phải màn hình."),
            new("walk", "Đi vài bước", "Giữ W, A, S hoặc D. Nhấn C để đổi sang đi bộ chậm.", "Đặt ngón cái ở nửa trái màn hình rồi đẩy.", 8),
            new("run", "Chạy thử một đoạn", "Giữ Shift trong khi đi.", "Đẩy ngón cái ra thật xa.", 15),
            new("ui:map", "Mở bản đồ thành phố", "Nhấn M. Nhà em là chấm có viền trắng.", "Chạm nút Bản đồ.")
        ]),
        new(2, "Căn nhà của mình", "Giờ vào nhà xem đồ đạc đi em. Nhà nhỏ thôi nhưng là của em, không ai khác mở cửa được.", "Nhà cửa ổn rồi. Mệt thì cứ về đây ngủ, không tốn đồng nào.", 2000,
        [
            new("in:home", "Vào nhà của em", "Tới gần cửa nhấn E (chạm Mở cửa), rồi bước vào trong.", "Chạm Mở cửa rồi bước vào trong.", Target: "home"),
            new("sit", "Ngồi thử một chiếc ghế", "Tới chỗ có vòng vàng rồi nhấn E. Muốn đứng dậy thì bước đi.", Station: "sit"),
            new("light", "Bật tắt đèn", "Công tắc ở cạnh cửa ra vào.", Station: "light"),
            new("rest", "Nằm nghỉ một lát", "Giường ở phòng trong. Ngủ khoảng 15 giây thì hồi 50 thể lực.", Station: "rest"),
            new("ui:property", "Xem giấy tờ nhà đất", "Nhấn P mở Menu, chọn Nhà đất.", "Chạm Menu, chọn Nhà đất.")
        ]),
        new(3, "Quanh khu nhà mình", "Ra ngoài đi em, chị chỉ cho mấy chỗ hay lui tới. Gặp ai cứ hỏi chuyện, người ở đây dễ mến lắm.", "Vậy là biết chỗ mua đồ rồi. Tiệm đó cũng đang cần người làm.", 2000,
        [
            new("out", "Ra khỏi nhà", "Đi thẳng ra cửa trước."),
            new("in:shop", "Ghé siêu thị hoặc tiệm tạp hóa", "Đi theo cột sáng vàng. Tới cửa thì nhấn E.", Target: "shop"),
            // Inside the shop, because there is always someone behind the counter; streets can be empty.
            new("talk", "Hỏi chuyện người trong tiệm", "Tới gần người bán hàng rồi nhấn T. Gặp ai ngoài đường cũng hỏi được như vậy.", "Tới gần người bán hàng rồi chạm nút hỏi chuyện.")
        ]),
        new(4, "Công việc đầu tiên", "Muốn có tiền thì phải đi làm em ạ. Vốn em có đủ mở một tiệm nhỏ, nhưng làm vài ca cho quen đã. Mở Menu xem ai đang tuyển nào.", "Lương đầu tiên trong đời ở đây đó. Làm lâu thì lên bậc, lương cũng lên.", 2000,
        [
            new("ui:work", "Xem việc đang tuyển", "Nhấn P mở Menu, chọn Việc làm.", "Chạm Menu, chọn Việc làm."),
            new("in:job", "Tới một nơi đang tuyển người", "Tiệm tạp hóa hay quán cà phê đều được.", Target: "job"),
            new("shift", "Nhận việc", "Bấm Vào ca trong ô tuyển người."),
            new("task", "Làm xong việc đầu tiên", "Tới chỗ có vòng vàng rồi nhấn E, đứng yên tới khi xong."),
            new("paid", "Làm hết ca và nhận lương", "Làm nốt các việc còn lại. Nghỉ sớm thì chỉ được trả phần đã làm.")
        ]),
        new(5, "Giữ tiền cho khéo", "Có tiền rồi thì phải biết giữ. Em có sẵn tài khoản ngân hàng, gửi vào một ít cho quen.", "Ngày nào cũng ngó sổ thu chi một chút là không sợ hụt tiền.", 2000,
        [
            new("ui:bank", "Mở ứng dụng Ngân hàng", "Bấm vào số tiền ở đầu màn hình."),
            new("deposit", "Gửi tiền vào tài khoản", "Nhập số tiền tùy em, từ 1 RC, rồi bấm Gửi tiền."),
            new("in:food", "Tới quán ăn hoặc cà phê", "Đi theo cột sáng vàng.", Target: "food"),
            new("meal", "Mua một suất ăn", "Tới quầy có vòng vàng rồi nhấn E. Một suất hồi 35 thể lực.", Station: "eat"),
            new("ui:ledger", "Xem tiền mặt đã đi đâu", "Mở Ngân hàng, chọn mục Tiền mặt ở phía dưới.")
        ]),
        new(6, "Đường còn dài", "Từ đây là chuyện của em. Có người chăm làm để lên bậc, có người gom tiền mua đất, có người chỉ thích quen thật nhiều bạn. Không ai chấm điểm cả.", "Còn đúng một chuyện nữa thôi, là căn nhà của em.", 2000,
        [
            new("ui:profile", "Xem em đang có những gì", "Mở Menu, chọn Hồ sơ. Tổng tài sản nằm ở dòng cuối."),
            new("ui:parcel", "Xem giá một thửa đất", "Ở ngoài phố, bấm vào một tòa nhà hay lô đất bất kỳ, hoặc tìm trong Bản đồ."),
            new("wave", "Vẫy tay chào thành phố", "Nhấn phím 1.", "Chạm nút mặt cười ở góc màn hình, chọn Vẫy tay (hoặc vào Nhiệm vụ chạm Vẫy tay chào).")
        ]),
        new(7, "Nhà đẹp lên từng ngày", "Nhà nhỏ nhưng sửa kiểu gì là tùy em. Kê lại đồ, xây thêm phòng, sơn màu mới, có tiền thì gọi thợ xây to lên.", "Chị hết bài rồi. Chúc em sống vui ở NOVA. Muốn xem lại thì mở mục Nhiệm vụ trong Menu.", 5000,
        [
            new("ui:build", "Mở bản vẽ nhà mình", "Mở Menu, chọn Sửa nhà (hoặc nhấn B khi ở trong nhà).", "Mở Menu, chọn Sửa nhà."),
            new("furnish", "Sắm thêm một món đồ", "Chọn một món, kéo tới chỗ ưng ý rồi bấm Làm luôn. Cây cảnh trong nhóm Trang trí là rẻ nhất."),
            new("ui:levels", "Xem nhà lớn lên sẽ ra sao", "Trong bản vẽ, chọn Nâng tầng rồi bấm vào từng cấp để ngắm trước.")
        ])
    ];
    public static readonly HashSet<string> ScreenFacts = Missions.SelectMany(m => m.Steps).Select(s => s.Fact).Where(f => f.StartsWith("ui:")).ToHashSet();
}

/// <summary>Where one player is in the tutorial. Knows the order of things, but nothing about the world or the database.</summary>
public sealed class TutorialProgress(int mission = 1, int step = 0, int done = 0, string status = "active")
{
    public int Mission { get; private set; } = mission;
    public int Step { get; private set; } = step;
    /// <summary>One bit for each finished mission.</summary>
    public int Done { get; private set; } = done;
    /// <summary>active, skipped or finished.</summary>
    public string Status { get; private set; } = status;
    public double Amount { get; private set; }

    public TutorialMission? CurrentMission => Status == "active" ? Tutorial.Missions[Mission - 1] : null;
    public TutorialStep? Current => CurrentMission?.Steps[Step];
    public bool IsDone(int id) => (Done & 1 << id - 1) != 0;

    /// <summary>Counts something that happened. True when that finished the step; <paramref name="finished"/> is set when it also finished the mission.</summary>
    public bool Note(string fact, double amount, out TutorialMission? finished)
    {
        finished = null;
        if (Current is not { } s || s.Fact != fact || !(amount > 0)) return false;
        Amount += amount; if (Amount < s.Count) return false;
        Amount = 0; var m = CurrentMission!;
        if (++Step < m.Steps.Length) return true;
        finished = m; Done |= 1 << m.Id - 1; Next(); return true;
    }
    /// <summary>Leaves this mission unfinished and goes on with the next.</summary>
    public void SkipMission() { if (Status == "active") Next(); }
    public void SkipAll() { if (Status == "active") { Status = "skipped"; Amount = 0; } }
    /// <summary>Starts any mission from its beginning, finished or not.</summary>
    public bool Start(int id) { if (id < 1 || id > Tutorial.Missions.Length) return false; (Mission, Step, Amount, Status) = (id, 0, 0, "active"); return true; }

    private void Next()
    {
        (Step, Amount) = (0, 0);
        var next = Tutorial.Missions.FirstOrDefault(m => m.Id > Mission && !IsDone(m.Id));
        if (next is not null) Mission = next.Id; else Status = Tutorial.Missions.All(m => IsDone(m.Id)) ? "finished" : "skipped";
    }
}
