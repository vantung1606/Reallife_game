# Nhật ký phát triển REALM

Mới nhất ở trên. Số đo và chi tiết kỹ thuật nằm trong `Documentation/` (Status, Client, Graphics, API).

## 30/12/2026: Tắt nạp tiền

- Nạp kim cương và gói quà bằng tiền thật mặc định tắt, chặn ở máy chủ. Mở lại bằng `Realm__TopUp__Open=true`. Đơn đã tạo từ trước vẫn được cộng khi tiền tới. Kim cương từ nhiệm vụ và bộ VIP mua bằng kim cương giữ nguyên.

## 30/12/2026: Gõ chữ thì đứng thẳng

- Giao diện bỏ tông hồng: khung, nút, trang đăng nhập, cửa hàng, sự kiện chuyển sang xanh trời và vàng bơ (`cute.css`, `stage.css`, `shell.ts`). Màu nhà trong thành phố giữ nguyên.
- Đăng nhập, đăng ký đứng thẳng như trang thường; vào game thì nằm ngang. Đang chơi mà mở bàn phím (đặt tên, trò chuyện) thì màn hình đứng thẳng theo bàn phím, đóng lại là nằm ngang, chữ đang gõ còn nguyên.

## 30/12/2026: Khu đua xe cùng kiểu kẹo với thành phố

- Cổng là hai cây kẹo sọc và dải ruy băng hồng; showroom, garage, quán có mái phồng với màu riêng; khán đài mái hồng và xanh; Phố Đêm là các nhà gối bông có mây và sao. Đường đua tím nhạt, gờ cua hồng trắng, lốp chắn tím, cây kẹo và thông bạc hà.
- Đường chạy, va chạm, giá và luật đua không đổi.

## 30/12/2026: Game luôn nằm ngang trên Android và iPhone

- Trên máy cảm ứng, trang ngoài (`src/shell.ts`) chứa game trong một khung và xoay khung 90 độ khi máy đang dựng đứng, kể cả khi điện thoại khóa xoay. Máy nằm ngang thật thì khung thẳng lại, game không tải lại.
- Android: chạm lần đầu là toàn màn hình và khóa ngang. Ứng dụng cài ra màn hình chính cũng mở ngang (manifest).
- Bàn phím không che ô đang nhập, tai thỏ được chừa đúng cạnh, lái nghiêng máy vẫn đúng chiều.
- Màn hình chờ có nền trời hồng và mây Bông thay cho nền đen. Nút ở phần tạo nhân vật cùng kiểu với phần còn lại.
- Đã thử bằng Chrome và nhân WebKit của Safari ở khung điện thoại; chưa thử trên iPhone thật.

## 30/12/2026: Đường, cỏ, vỉa hè dễ thương

- Mặt đất ngoài trời không còn dùng ảnh chụp mà vẽ trong shader (`sweetGround` ở `world/material.ts`): cỏ xanh mềm có mảng đậm nhạt và hoa năm cánh, đường tím nhạt, vỉa hè gạch bo tròn màu kẹo, đường làng màu bánh quy. Áp dụng cho mặt nằm phẳng dưới trời, tường và phòng bên trong giữ nguyên.
- Buổi tối cỏ ngả xanh bạc hà thay vì rêu. Mưa làm đường tối ít hơn, vũng nước chỉ thấy khi ở gần nên nhìn xa hết loang lổ.
- Ruộng ngập nước màu xanh trời có hàng mạ, hết sọc nhấp nháy. Không thêm lệnh vẽ; chưa đo trên điện thoại thật.

## 30/12/2026: Tiền tới là màn hình đổi ngay, bot có doanh thu và lịch sử mua

- Ngân hàng báo (SePay) hoặc chủ game duyệt thì máy chủ gửi `order` tới mọi nhân vật đang chơi của tài khoản: quà hiện ngay, dù đang ở trang nào. Người vừa ở ứng dụng ngân hàng quay lại cũng thấy (`ui/stage/receipts.ts`). Mỗi đơn chỉ mừng một lần trên một máy.
- Bot Telegram: `/doanhthu`, `/lichsu [tên]`, `/duyet` có nút bấm và hỏi lại trước khi giao. Có tiền vào là bot nhắn ngay, trước đây chậm tới một phút.
- Nhận cả tiền vào tài khoản ảo của SePay (`subAccount`). Gói Tay Lái không còn trùng món với Gói Ngân Hà nên mua được cả hai.

## 30/12/2026: Sự kiện, quà mỗi ngày, cửa hàng và túi đồ toàn màn hình, khung giao diện dễ thương

- **Sự kiện** (biểu tượng hộp quà): điểm danh 7 bước, Lễ hội mùa đông (18/12 đến 17/1) và Tết sum vầy. Nhiệm vụ ngày và cả mùa cho huy hiệu (bông tuyết, hoa đào), đổi lấy đồ, cánh, xe máy, siêu xe, kim cương, RC. Migration 0057, seed 0032.
- **Đồ có hiệu ứng**: bộ Noel, bộ Tết, bộ VIP Ngân Hà; tuyết, cánh hoa hoặc sao bay quanh người mặc, người khác cũng thấy (`people/effects.ts`).
- **Cửa hàng** một chỗ: gói quà, quần áo, xe, đồ ăn giao tận nơi (phí 5 RC), nhà đất đang bán, thú cưng, kim cương. **Túi đồ** chia ngăn, chỉ dùng hình.
- **Gói quà** trả bằng chuyển khoản QR. Giá gạch ngang là tổng giá mua lẻ, tính từ giá thật. Không có SePay thì chủ game duyệt bằng `/duyet` trong bot Telegram quản trị.
- **Người mới**: bay giới thiệu 8 khu (chạm là qua), cẩm nang với nút Thử ngay và dấu x. Nhận quà có màn tung hoa.
- **Di chuyển**: bơi ở sông và biển, nhảy cao hơn với nhiều kiểu, đứng yên có cử động, tiếng chân, tiếng nút, nước lấp lánh.
- Khung cửa sổ, nút, ô nhập đổi sang kiểu nhãn dán bo tròn (`ui/cute.css`). Nhãn 12+ ở đầu màn hình. Thẻ mô tả, ảnh chia sẻ, robots.txt, sitemap.xml cho máy tìm kiếm.
- Chưa thử trên điện thoại thật và chưa thử với ngân hàng thật.

## 30/12/2026: Bên trong nhà cũng dễ thương

- `world/cozy.ts`, `world/cozy-looks.ts`: tường pastel với chân tường lượn sóng, cửa sổ tròn có rèm và bồn hoa, viền kem dưới trần, cờ dây, mây sao tim treo trần, sàn ô kẹo hoặc gỗ sáng, thảm tròn. Mỗi loại phòng một bộ màu (khách sạn bạc hà, chung cư hồng, bệnh viện trắng xanh, casino tím...).
- Đồ đạc tròn mập hơn, màu vải và gỗ nhạt hơn, cây cảnh có thêm bụi tròn nở hoa. Vị trí đồ, va chạm và chức năng không đổi.
- Nhà riêng và căn hộ giữ màu tường, sàn chủ nhà đã chọn, chỉ thêm chân tường lượn sóng và rèm. Bar và CLB bi-a giữ tông tối neon.

## 30/12/2026: Mọi tòa nhà lớn đều phồng tròn

- `world/sweets.ts`: cao ốc là cuộn kẹo có kem, bánh, gấu ngủ hoặc macaron trên đỉnh; nhà phố là dãy bánh mì nhiều màu; trung tâm thương mại là hộp quà thắt nơ; bệnh viện có trái tim chữ thập; trường học giữa hai bút sáp; tòa thị chính, tòa án, công an có mái thạch và cột nến; casino mũ kem với đèn; xưởng là ổ bánh có ống khói bông. Bến xe và trạm xăng có mái pastel với mây.
- Lối vào, phòng bên trong và luật chơi giữ nguyên. Nhà riêng nhỏ và quán bar chưa đổi. Chưa đo trên điện thoại thật.

## 30/12/2026: Chung cư, khách sạn và cả thành phố dễ thương

- Chung cư là chồng gối bông nhiều màu, mây ngủ trên mái, ban công tròn, bồn hoa; khách sạn là bánh kem ba tầng có hai tháp và ngôi sao (`world/puffy.ts`). Bốn bảng màu chung cư, ba bảng màu khách sạn. Lối vào, phòng và căn thuê giữ nguyên.
- Không khí: trời xanh dịu, mây tròn hơn, bóng râm ngả hồng, hoàng hôn màu đào, đêm tím có cửa sổ vàng ấm. Đường màu bánh quy, vỉa hè màu kem, cây sáng mềm và khoảng một phần tư nở hoa hồng, gốc cây có hoa, đèn đường tròn.
- Sửa thẻ khách sạn và thẻ phòng bị méo chữ ở màn hình ngang (`suites.css`).
- Số tam giác nhìn gần: chung cư gần như cũ, khách sạn tăng 17 đến 26%; nhìn xa khoảng 1.600 đến 2.800 mỗi tòa (trước khoảng 850). Chưa đo trên điện thoại thật.

## 30/12/2026: Đánh bài: luồng phòng rõ ràng

- Trang Đánh bài: Tạo phòng (chọn cược, chỗ trống, khóa hay không rồi mới tạo), Tìm phòng (mã, danh sách, vào nhanh), Đánh với máy. Ai đang có phòng thấy ngay phòng của mình với nút Vào lại và Rời phòng.
- Phòng chờ hiện bốn chỗ ngồi và ai đã vào. Rời phòng thì về lại trang phòng. Thu nhỏ thì có nút "Phòng bài 12345, Vào lại" ở mép trên.
- Vào game lại không còn bị phòng cũ bật lên che màn hình. Tạo hoặc vào phòng khác thì tự rời phòng cũ, trước đây bị từ chối.

## 30/12/2026: Mã phòng, tìm phòng, vào nhanh

- Đánh bài và đua xe: mỗi phòng có mã 5 số, chép được. Nhập mã là vào, không cần kết bạn hay được mời, kể cả phòng khóa. Nhập sai 8 lần trong một phút thì phải đợi (`RoomCodes`).
- Trang Đánh bài có danh sách phòng (phòng khóa không lộ mã), nút "Vào nhanh một bàn bất kỳ": không có bàn trống thì tự mở phòng mới. Tối đa 300 bàn cùng lúc.

## 30/12/2026: Đánh bài Tiến lên miền Nam

- Mục "Đánh bài" trong điện thoại: đánh với máy (chia bài ngay) hoặc mở bàn mời bạn bè, 2 đến 4 người, đang ở đâu trong thành phố cũng vào được. Máy ngồi chỗ trống, đánh thay khi có người mất mạng, bỏ đi hay để quá giờ hai lượt.
- Luật ở `Realm.Domain/Cards/TienLen.cs`: đủ bộ, chặt heo, chặt chồng, bốn đôi thông chặt ngoài lượt, tới trắng, cóng, thối heo. Trình duyệt có cùng luật (`cards/rules.ts`), đối chiếu bằng `tests/tienlen.json`.
- Máy chủ giữ mọi lá bài và chỉ gửi bài của ai cho người đó. Điểm không lưu sau khi rời bàn.
- **Cược bằng chip miễn phí của casino** (0, 5, 10, 20 chip mỗi điểm; quà 1.000 chip mỗi ngày). `CardStakes` giữ trước 10 điểm của mỗi người lúc chia bài, trả lại theo kết quả, mỗi ván đúng một lần; máy chủ tắt giữa ván thì trả lại hết. Không cược RC: RC mua được bằng tiền thật qua kim cương. Migration 0056.
- Bàn che cả màn hình nên cảnh 3D phía sau chỉ vẽ khoảng 5 hình/giây cho đỡ nóng máy.
- Kiểm thử: 1.200 ván máy tự đánh đúng luật; `CardTests` ở máy chủ; `Tools/tests/cards.mjs` hai điện thoại chỉ chạm, nằm ngang và đứng.

## 29/12/2026: Bỏ thuê sân bóng và sân cầu lông

- Không còn đặt sân, chọn sân, chọn giờ. Hai nút lớn: đá với máy (bấm là vào sân) và đá với bạn bè (mở phòng, mời ngay). Máy chủ tự lấy sân trống. Phần ít dùng nằm trong "Tùy chỉnh trận đấu". Cầu lông làm giống vậy.
- Trận dài tới 15 phút, cầu lông 21 điểm hay ba ván: ai cũng chọn được.
- Người vào phòng là sẵn sàng luôn. Phòng chưa vào sân sau 5 phút tự đóng để không giữ sân.
- **Hoàn tiền:** khi máy chủ khởi động, mọi lượt thuê còn hiệu lực hoặc vừa hết trong một ngày qua được trả lại đủ vào ví, mỗi lượt đúng một lần (`GiveBackAsync`). Bảng `pitch_bookings`, `badminton_bookings` giữ lại làm sổ cũ.
- Gỡ các API `football/pitches`, `football/bookings`, `badminton/courts`. Kiểm thử mới `football-online.mjs`: hai điện thoại, chỉ chạm.

## 29/12/2026: Chơi online: cầu lông bấm không ăn, phòng đua báo sai

- **Cầu lông:** quả cầu trên màn hình trễ hơn máy chủ đúng bằng độ trễ mạng, nên bấm theo mắt là đánh hụt. Nay máy khách đo thời gian một cú bấm tới nơi (`bd ping`, `bping`) và vẽ cầu đang bay tới sớm hơn chừng đó (`Badminton.lag`, tối đa 0,4 giây). Đo với đường truyền chậm 110 ms mỗi chiều (`court-lag.mjs`): trước 4 trúng trên 11 lần bấm, nay gần như lần nào cũng trúng.
- Nút đánh luôn có phản ứng, kể cả giữa hai lượt cầu. Trang sân có sẵn hai nút Đấu với máy, Đấu với người; thiếu vợt hay chưa tới sân thì nút nói rõ và dẫn tới đó thay vì mờ đi.
- **Phòng đua:** bạn bè đã vào phòng bị lọc khỏi danh sách mời rồi trang lại báo "chưa có ai online"; trạng thái bạn bè cũng cũ tới 60 giây. Danh sách mời mới `ui/invite.tsx` dùng chung cho đua xe, cầu lông, bóng đá: làm mới mỗi 5 giây, nói rõ ai đã ở trong phòng, ai chưa vào game, mời lại được sau 10 giây.
- Vào phòng đua là sẵn sàng luôn; chủ phòng được báo có người vào.
- Kiểm thử mới bằng chạm trên hai điện thoại: `court-online.mjs`, `race-online.mjs`.

## 29/12/2026: Bấm avatar trên điện thoại không hiện gì

- Thẻ nhân vật có mở nhưng bị chính luật ẩn HUD khi có cửa sổ (`.covered`) làm tàng hình; đã sửa trong `premium.css`. Màn hình ngang có thẻ rộng, thấp, đủ bốn nút không phải cuộn.
- Thông báo ngắn nằm cạnh avatar, không đè lên avatar và nút nhiệm vụ nữa.
- Kiểm thử mới: `Tools/tests/avatar.mjs` (ngang, đứng, máy tính).

## 29/12/2026: Cầu lông: hết tường vô hình, nhảy đập, góc nhìn, hiệu năng

- **Bị chặn đường:** luật cũ nhốt người chơi trong ô giao cầu, nhân vật chạy tại chỗ. Nay được đi khắp nửa sân mọi lúc (`Match.Ground`, `groundOf`); chạm mép sân thì đứng lại.
- **Góc nhìn:** camera thường ghi đè chỗ đứng mỗi khung hình, nên máy càng mượt góc nhìn càng thấp. Camera trận đấu nay giữ vị trí riêng, cao hơn, gần như không lắc ngang, cắt bỏ cây che trước người chơi.
- **Tốc độ:** 4 / 7,8 / 9 m/s (trước 3,2 / 6 / 7,4); máy cũng nhanh hơn một chút.
- **Đập là nhảy:** bấm Đập thì bật lên 0,5 m, vợt chạm cầu sau khoảng 0,2 giây, với tới 3,2 m (đứng đất 2,78 m). Máy chủ quyết định; cầu quá thấp thì đánh ngay.
- Quả cầu to và sáng hơn, có vệt trắng; vòng rơi rõ hơn; không bung ô trong trận; chữ báo điểm nhỏ lại, bảng hướng dẫn ẩn khi cầu đang bay.
- **Hiệu năng trong trận:** tầm nhìn 75 m, nửa lượng mưa, nhân vật mức vừa; điện thoại giảm một bậc ngay lúc đếm ngược, máy yếu bỏ giới hạn 30 hình; mục tiêu 42 hình/giây thay vì 28. Hết trận trả lại như cũ. Script chỉ tốn vài ms mỗi khung. Chưa đo trên điện thoại thật.
- Kiểm thử: `badminton.mjs` có màn hình nằm ngang và các mục mới. Các bài chơi thử đã theo màn hình đăng ký và HUD mới.

## 29/12/2026: Làm lại giao diện xây dựng

- **Lỗi gốc:** sòng bài (28/12) đặt tên lớp `.tray` cho khay xúc xắc, trùng với khung của màn hình xây dựng, làm mọi tab thành nền tím và chữ dồn thành cột. Đã đổi tên các lớp trùng (`dice-tray`, `bet-numbers`, `reel-strip`, `club-goal`, `week-ranks`, `city-news`); `tests/styles.test.ts` chặn lặp lại.
- **Thiết kế mới** (`WebClient/src/ui/build.css`): điện thoại nằm ngang và máy tính có thanh mục dọc, biểu tượng kèm chữ, nội dung cuộn riêng; điện thoại đứng có hàng mục vuốt ngang. Dùng chung cho xây nhà và quy hoạch thành phố.
- Thảm dệt trước đây không hiện hình, cả trong nhà lẫn trong danh sách; đã sửa.
- Kiểm thử: `Tools/tests/buildui.mjs` chụp 14 trang và bắt chữ dồn cột, bị cắt, chữ quá nhỏ, nút quá nhỏ; đạt ở điện thoại nằm ngang, đứng và máy tính. `build.mjs` đạt tới bước chờ thợ (cần chạy máy chủ với `-BuildSeconds 20`, lần này không chạy).

## 29/12/2026: Chat chung nhỏ gọn, nhóm Zalo, bớt nút với NPC

- Khung trò chuyện trên màn hình (`WebClient/src/ui/chat.tsx`): Chung, Gần đây, Riêng; cử chỉ nằm sau nút mặt cười. Tin chung chỉ hiện một dòng trong 4 giây và số tin mới trên nút.
- Nói chuyện với NPC: còn hai câu gợi ý, các câu khác nằm sau nút "Khác…". Bỏ nút Tạm biệt vì đã có dấu X.
- Sửa lỗi: trong Tin nhắn, dòng nhập chữ trước đây nằm ngoài màn hình khi có nhiều tin; tên người nói bị nhòe.
- Kiểm thử: `Tools/tests/chat.mjs` ở ba cỡ màn hình, `community.mjs`, `whatsnew.mjs`.

Đầu mục Tin nhắn có nút tham gia nhóm Zalo của người chơi (`ZALO` trong `WebClient/src/ui/social.tsx`), mở ở trang mới nên không thoát game.

## 29/12/2026: Bảng "Có gì mới"

**Đã làm.** Mỗi lần đăng nhập hoặc mở game, ngay ở màn hình chọn nhân vật, có một bảng giới thiệu từng chức năng mới: hình chụp trong game, một câu, nút thử ngay, dấu X để đóng. Bấm thử thì vào thành phố rồi mở đúng chỗ; có nhiều nhân vật thì chọn nhân vật trước. Xem lại trong Điện thoại, mục "Có gì mới". Bản đầu chỉ hiện một lần và bị ẩn khi đang có nhiệm vụ hướng dẫn, chủ game không thấy nên đã đổi.

**Thêm tin mới.** Viết thêm một mục vào đầu `NEWS` trong `WebClient/src/ui/whatsnew.tsx`. Hình: `Tools/news-pictures.mjs`, lưu WebP vào `WebClient/public/assets/news`.

**Kiểm thử.** `Tools/tests/whatsnew.mjs` 13/13 ở cỡ điện thoại đứng, điện thoại nằm ngang và máy tính. Chưa thử tài khoản có nhiều nhân vật.

## 29/12/2026: Thả tim nhà đẹp, sơn lại xe

**Đã làm**

- Vào nhà hoặc căn hộ của người khác thì có nút thả tim; mỗi nhà một tim một tuần. Thêm bảng "Nhà đẹp" vào bảng xếp hạng tuần, có thưởng như các bảng khác.
- Sơn lại xe đạp, xe máy, ô tô với giá 30 RC.

**Tệp chính.** `Community/HeartService.cs`, `Vehicles/VehicleService.cs` (`PaintAsync`); `Database/Migrations/0054_hearts_paint.sql`; `WebClient/src/ui/community.tsx` (`Heart`), `cars.tsx`.

**Kiểm thử.** Với cơ sở dữ liệu: thả tim ba lần cùng lúc chỉ tính một, trả tiền sơn đúng một lần. `motorbike.mjs` 9/9 cỡ điện thoại. Nút thả tim chưa được xem bằng mắt với hai người chơi thật. Toàn bộ bài thử với cơ sở dữ liệu: 217/217.

## 29/12/2026: Khu vui chơi và ngày lễ

**Đã làm**

- Cầu trượt, bập bênh (hai người hai đầu), đu quay trong công viên lớn chơi được.
- Ngày lễ theo lịch thật: Giáng sinh, Năm mới (đang diễn ra tới 2/1), Tết, Trung thu. Đèn lồng dưới đèn đường, pháo hoa trên công viên từ 19 giờ trong thành phố, quà mỗi ngày một lần, người ngoài phố chúc mừng.

- Ba cử chỉ mới: Nhảy chung (ai nhảy gần nhau thì đúng nhịp với nhau), Cúi chào, Ăn mừng.

**Tệp chính.** `Realm.Domain/Holiday.cs`, `ParkGround.cs`; `Community/HolidayService.cs`; `Database/Migrations/0053_holidays.sql`; `WebClient/src/world/holiday.ts`, `park/place.ts`, `people/motions.ts`; `Tools/tests/playground.mjs`, `feast.mjs`.

**Kiểm thử.** `playground.mjs` 8/8, `feast.mjs` 4/4 trong Chrome; quà chỉ nhận được một lần dù gửi bốn yêu cầu cùng lúc. Toàn bộ bài thử với cơ sở dữ liệu: 216/216.

**Còn thiếu.** Ngày Tết, Trung thu mới có tới năm 2029.

## 29/12/2026: Chở khách, ngồi sau xe máy, giúp hàng xóm, mục tiêu tuần của hội

**Đã làm**

- Ngồi trên ô tô hoặc xe máy của mình, bấm nút "Chở khách": có cư dân gọi ở gần, đón, chở tới nơi, nhận tiền. Khách ngồi thật trên xe.
- Bạn bè ngồi sau xe máy được khi xe đang dừng.
- Người ngoài phố nhờ mang đồ tới nhà khác; giúp xong thì thân hơn.
- Mục tiêu tuần của hội: ca làm, trận đấu, cá, chuyến chở đều tính điểm, đủ thì quỹ hội được thưởng.

**Tệp chính.** `Realm.Api/Realtime/Trips.cs`, `Vehicles/BicycleFleet.cs`, `Community/ClubService.cs`; `Database/Migrations/0052_trips.sql`; `WebClient/src/ui/work.tsx`, `people/bicycle-rider.ts`; `Tools/tests/rides.mjs`.

**Kiểm thử.** Với cơ sở dữ liệu: gọi khách, đón, trả, trả tiền đúng một lần, thưởng hội đúng một lần. Trong Chrome cỡ điện thoại: gọi, đón, ngồi sau xe, trả khách và nhận tiền đều chạy; máy lái tự động của bài thử hay kẹt vào tường nên tới trễ. Chưa thử hai người thật ngồi chung xe máy.

## 29/12/2026: Hội, chợ người chơi, giải tuần, xe máy, bảo mật

**Đã làm**

- Trò chuyện cả thành phố và trong hội. Hội có trưởng, phó, duyệt người vào, quỹ chung.
- Tặng quà và chợ người chơi: đăng bán, bán riêng cho bạn, mua, gỡ. Giá trong khoảng 1/5 tới 5 lần giá thường, thuế 5%.
- Năm bảng xếp hạng tuần, thưởng 300, 200, 100 RC.
- Tiết kiệm 0,5% một ngày (tối đa 5.000 RC, 14 ngày) và vay sau 5 ca làm (tối đa 3.000 RC, phí 5%, 7 ngày).
- Người dạo phố và người trong nhà nay là cư dân thật: nói chuyện được, nhớ mặt, tặng quà khi thân.
- Xe máy: ba mẫu (145, 220, 310 RC), nhanh hơn xe đạp, có còi và tiếng máy, giao ở lề đường gần nhất.
- Bảo mật: xem mục "Đã xử lý" trong `Documentation/Security.md`.

**Tệp chính.** `Realm.Api/Community/`, `Realtime/Doorman.cs`, `Vehicles/BicycleFleet.cs`, `Realm.Domain/Bicycle.cs`; `Database/Migrations/0050_community.sql`, `0051_motorbikes.sql`; `WebClient/src/ui/community.tsx`, `world/moto.ts`; `Tools/tests/community.mjs`, `motorbike.mjs`.

**Kiểm thử.** Với cơ sở dữ liệu: 212/213 khi chạy toàn bộ; bài còn lại đặt giới hạn số người xem nhạc quá chặt, đã sửa và chạy lại riêng. Cỡ điện thoại trong Chrome: `community.mjs` 14/14, `motorbike.mjs` 8/8.

**Còn thiếu.** Xe máy chưa có xăng, hư hỏng. Hội chưa có trụ sở. Chưa xác minh email, chưa có TLS. Chưa thử trên điện thoại thật.

## 29/12/2026: Phố đông người, tự kê đồ căn hộ, tiệc, chỗ đỗ xe

**Đã làm**

- Ngoài phố: quanh người chơi có khoảng 26 người vào ban ngày (đi bộ, chạy bộ, đi cùng bạn, học sinh, lao công quét phố, người giao hàng). Họ đi ra từ cửa nhà, theo vỉa hè, đợi đèn, tránh nhau; xe dừng cho họ. Đêm và lúc mưa thì vắng hơn.
- Trong nhà: siêu thị, văn phòng, trường học, thư viện, bệnh viện, bưu điện, nhà xưởng, căng tin, phòng nghỉ có người mua hàng, nhân viên, học sinh, khách chờ. Người chơi ngồi vào ghế đang có người thì người đó đứng dậy nhường.
- Máy yếu: chỉ vẽ một số người gần nhất (17 ở mức thấp, 34 ở mức vừa), người chơi khác luôn được vẽ.
- Căn hộ của mình: bản vẽ nhìn từ trên, kéo, xoay, mua thêm, bán lại nửa giá. Máy chủ kiểm tra không chồng nhau, không chắn cửa, không bịt lối.
- Mở tiệc: cửa mở, bạn bè đang chơi được mời kèm chỉ đường, hàng xóm tự ghé.
- Chỗ đỗ xe có vạch và biển P trước mọi chung cư và khách sạn; người đang ở gọi xe về đó miễn phí.

**Tệp chính.** `Realm.Api/Realtime/Passers.cs`, `Indoors.cs`; `Realm.Domain/Suites.cs` (`Problem`); `Realm.Api/Homes/SuiteService.cs`; `Vehicles/Garage.cs` (`Bays`); `Database/Migrations/0049_suite_furniture.sql`; `WebClient/src/ui/furnish.tsx`; `Tools/tests/party.mjs`.

**Kiểm thử.** Với cơ sở dữ liệu, chạy toàn bộ: 207/208; bài còn lại đòi quá nhiều chỗ đỗ ở một tòa do bài thử khác xây, đã sửa và đạt khi chạy riêng. Trình duyệt 313/313. Trong game cỡ điện thoại: `party.mjs` 11/11 (mua căn, kê và mua đồ, mở tiệc, hàng xóm tới, khoảng 10 người trên cùng vỉa hè trong 26 m). Chưa đo trên điện thoại thật.

## 29/12/2026: Chung cư, khách sạn, casino, người trong các tòa nhà

**Đã làm**

- 27 tòa chung cư có sẵn nay vào được: sảnh có quầy quản lý, thang máy, thang bộ, hành lang, cửa đánh số (0501 là tầng 5, căn 1). Thuê 1, 7, 30 ngày thật có cọc, hoặc mua có giấy chứng nhận; gia hạn, trả nhà, rao bán, cho thuê lại, phí điện nước và quản lý, đổi phong cách, nâng nội thất. Năm loại căn, từ studio tới penthouse, có đồ dùng được và ban công.
- Khách sạn Sao Mai trên Đại lộ Nova: năm hạng phòng, một đêm là một ngày trong thành phố (48 phút). Người chơi xây được khách sạn trên đất C1, O1, E1; tiền phòng về ví chủ sau thuế 10%.
- Quyền ra vào: người ở, người có chìa, khách được mời, hoặc ai cũng vào được khi mở cửa đón khách. Người lạ chỉ bấm chuông. Nhà ở riêng đóng với người ngoài; cửa hàng, văn phòng, tòa nhà công cộng mở cho mọi người.
- Lỗi "đã thuê, đã mua vẫn không vào được": trước đây cả tòa chung cư là một căn nhà đóng kín. Nay mỗi căn là một không gian riêng, có bài thử thuê xong là vào được.
- Casino Ánh Trăng: chip phát miễn phí mỗi ngày, không mua được bằng tiền hay kim cương, không đổi ra gì. Máy kéo, roulette, xúc xắc, xì dách, poker (nhiều người chơi chung bàn, hàng xóm ngồi ghế trống). Mỗi ván 10–500 chip, 200 ván một ngày, có tỷ lệ thắng và lịch sử.
- Bệnh viện có bệnh nhân và y tá đi kiểm tra; đồn công an có phòng giam với người bị tạm giữ; sảnh, hành lang, nhà hàng có lễ tân, bảo vệ, lao công, hàng xóm đi lại. Chỉ tầng có người chơi mới có họ.
- Cầu lông: đang trong pha cầu thì chạy nhanh hơn (đi 3,2, chạy 6, bứt tốc 7,4 m/s) và với xa hơn (2 m).
- Vào sảnh lớn thì máy quay nhìn từ bên cạnh, không còn bị tóc nhân vật che hết. Ba bài hướng dẫn lần đầu (chung cư, khách sạn, casino) có nút BỎ QUA, xem lại trong Sổ tay.

**Tệp chính.** `Realm.Domain/Suites.cs`, `Casino.cs`; `Realm.Api/Homes/SuiteBook.cs`, `SuiteService.cs`; `Realm.Api/World/InteriorSuites.cs`; `Realm.Api/Realtime/Indoors.cs`; `Realm.Api/Casino/`; `Database/Migrations/0047_suites.sql`, `0048_casino.sql`; `Database/Seeds/0030_hotel_casino.sql`; `WebClient/src/ui/suites.tsx`, `casino.tsx`, `primer.tsx`; `Tools/tests/suites.mjs`, `casino.mjs`.

**Kiểm thử.** Với cơ sở dữ liệu, chạy toàn bộ: 203/203 (thuê, mua, bốn người tranh một căn, bấm năm lần trả một lần, hết hạn trả cọc, người lạ bị chặn, chip cộng trừ khớp từng ván). Luật và số liệu: 264/264, gồm tỷ lệ thắng của từng trò đúng bằng con số hiện ra. Trình duyệt 313/313. Trong game: căn hộ 12/12 trên máy tính và điện thoại, khách sạn, bệnh viện, công an, casino vào được trên máy tính; các trò casino 11/11 trên điện thoại; cầu lông 12/12 có cả hai người chơi.

Sau khi gộp với quán bar và siêu xe của phiên song song, chạy lại toàn bộ: 203/205; một bài đếm số mẫu xe đã cũ (nay có 5, đã sửa), một bài nhặt rác trong công viên lúc trượt lúc đạt (chạy riêng ba lần đều đạt).

**Lỗi đã sửa trong lúc làm.** Cửa căn hộ che máy quay khi tường đã ẩn; lối ra thang bộ ở hành lang quá hẹp; ghế trong phòng giam mời người ngoài ngồi. Hai bài thử quyền cơ sở dữ liệu đã cũ từ khi có trang quản trị (0036): chúng đặt mọi thuế về 0 và làm ba bài khác trượt theo; đã đổi sang câu lệnh vẫn bị cấm.

**Còn thiếu.** Khách thành phố chưa hiện thành từng lượt thuê phòng; tiền từ họ đã nằm trong tiền thuê mặt bằng chủ nhà nhận mỗi ngày. Chưa thử trên điện thoại thật và chưa đo FPS với card đồ họa.

## 29/12/2026: Siêu xe chạy phố

- Siêu Kẹo của khu đua (`apex0`) bán ở mục Ô tô, giá 7.500 RC như trong khu đua, chạy tối đa 90 km/h ngoài phố. Dùng chung mẫu 3D `racing/shapes.ts`; `Tools/art/build-vehicles.mjs` gói vào `vehicles.bin`.
- Tệp: `DrivenCar.cs`, `Seeds/0029_street_supercar.sql`, `cars/bodies.ts`, `driving.ts`. Theo yêu cầu chỉ biên dịch và xem hình, chưa chạy thử lái trong game.

## 29/12/2026: Quán bar Nova

**Đã làm**

- Quán bar trên Đại lộ Nova, cạnh Nova Plaza: tòa nhà tím viền đèn neon, bên trong có quầy bar, ghế cao, bàn, sofa, sàn nhảy đèn màu, quả cầu gương, bốn đèn chiếu, bàn DJ. Có trong Bản đồ, Đi chơi, taxi và chỉ đường.
- Mở cả ngày. Từ 18 giờ đến 4 giờ sáng (giờ trong game) có DJ, năm khách quen và nhạc lớn; đứng ngoài đường nghe tiếng trầm vọng ra. Nhạc chơi bằng nốt trong trình duyệt nên không vướng bản quyền, mọi người nghe cùng nhịp. Đèn chuyển màu êm, không chớp.
- Sáu món chỉ bán ở quán, đồ uống đều không cồn. Nhảy tăng tinh thần 14 khi có DJ, 7 khi vắng. Việc mới: Nhân viên pha chế quán bar.
- Cư dân đi chơi tối ở đây.

**Sửa lỗi gặp trên đường.** Cư dân né nhau ở mét cuối không còn bị giật về chỗ; công an tuần tra trước nhà mình đi bộ vào sân thay vì hiện vụt vào.

**Tệp chính.** `Realm.Domain/Nightlife.cs`, `Realm.Api/Realtime/Party.cs`, `Interior.FurnishBar`; `Database/Migrations/0046_bar.sql`, `Seeds/0028_bar.sql`; `WebClient/src/world/{nightbar,party}.ts`, `game/music.ts` (`Club`); `Tools/tests/bar.mjs` (chạy server với `Realm__Hour=21` để thấy buổi tối).

**Kiểm thử.** Unit test 261/261, trình duyệt 313/313. Với cơ sở dữ liệu: hai bài mới đạt; còn trượt `Api_role_lacks_dangerous_rights` (2) và `Litter_is_collected…`, cả ba cũng trượt trên `main` trước đó. Trong game: `bar.mjs` 13/13. Chưa đo trên máy thật.

## 28/12/2026: Trung tâm thương mại Nova Plaza

- Mảnh đất công còn trống gần giữa Đại lộ Nova thành Nova Plaza: siêu thị ở tầng trệt (mua đồ, suất ăn, việc làm), nội thất, khu ăn uống, khu giải trí, có thang máy và cầu thang. Dùng lại tòa nhà và các tầng đã có trong mã.
- Seed `0027_shopping_centre.sql` chỉ lấy đất của thành phố chưa ai mua, thuê, xây hay bỏ phiếu. Nếu không còn mảnh nào như vậy thì không tạo.
- Kiểm thử: `Tools/tests/plaza.mjs` trên máy tính 8/8 (vào cửa, đi thang máy đủ bốn tầng); thành phố, cửa hàng, kinh doanh, taxi với cơ sở dữ liệu 17/17. Chưa thử trên cỡ điện thoại.
- Mọi cửa sổ: 360×640 đạt 48/48 (gồm Xăng và Xe buýt), 390×844 đạt 46/46, 1366×768 đạt 45/45.

## 28/12/2026: Soát lỗi cũ

- Nộp phạt xong thì cửa sổ đồn công an tự đóng (trước đây phải tự tắt, bấm P lần đầu chỉ đóng cửa sổ). `streetlife.mjs` phần cảnh sát, va chạm, thú cưng trên máy tính: 22/22.
- Đồng hồ chạy bộ và bảng chờ xe buýt lùi xuống khi có tin cứu hộ.

## 28/12/2026: Bốn góc màn hình trên máy tính

- Tên, giờ, thể lực, nhu cầu và nhiệm vụ nay nằm trên thẻ nền sáng, đọc được trên mọi cảnh; trước đây là chữ trắng chìm vào tường và trời.
- Bảy nút góc máy dưới bản đồ nhỏ gom vào một nút "Góc nhìn", chỉ mở khi cần. Phím V, K, G giữ nguyên.
- Tệp: `src/ui/desk.css`, `map.tsx`. Kiểm thử: `Tools/tests/corners.mjs` ở 1920×1080, 1366×768, 1280×640, 1024×768: không gì chồng nhau hay tràn màn hình, 10/10. Đã xem cả lúc lái xe.

## 28/12/2026: Trạm xăng, bến xe buýt

**Đã làm**

- Trạm xăng Nova (Đại lộ Nova, phía đông): bốn cột bơm, mái che, cửa hàng, chỗ đỗ, bảng giá, người đứng bơm. Xe nay có bình xăng: đồng hồ dưới số km/h, một bình đầy chạy 12–14 km, 0,5 RC một lít. Dưới 15% thì nhắc. Hết xăng xe vẫn lết 4 m/s, và gọi được người mang xăng tới (8 RC, thêm 20%). Xe đang có của mọi người bắt đầu với bình đầy.
- Bến xe Nova đối diện: nhà chờ, quầy vé có người bán, năm chỗ đỗ. Năm tuyến: Cổng Bắc, Sáng Tạo, Làng Nam Sông, Racing World, Nông trại; vé 2–4 RC, 40 giây một chuyến, mỗi đầu có biển trạm để đi về. Xe chạy mới trừ tiền; đi khỏi bến thì không mất gì.
- Cả hai có trong Bản đồ, Đi chơi, taxi, chỉ đường và Sổ tay.
- Bóng đổ: bản thử của phần này (đổ bóng bằng khối đơn giản) đã bỏ, vì phiên làm việc song song có cách tốt hơn: bóng của vật đứng yên vẽ một lần rồi giữ lại (`world/shade.ts`). Hai phần đã gộp.

**Tệp chính.** `Realm.Domain/PetrolGround.cs`, `BusGround.cs`; `Realm.Api/Vehicles/Fuel.cs`, `Garage.cs`; `Realm.Api/Travel/Buses.cs`; `Database/Migrations/0045_fuel.sql`; `WebClient/src/stations/`, `src/ui/stations.tsx`; `Tools/tests/stations.mjs`.

**Kiểm thử.** Server 260/260 (5 bài mới); trình duyệt 313/313 sau khi gộp (4 bài mới); với cơ sở dữ liệu: xăng, xe buýt, taxi, lái xe đều đạt. Trong game: máy tính 18/18; điện thoại 390×844: xăng 11/11, xe buýt 8/8.

**Lỗi đã sửa trong lúc làm.** Xe giao ở lề Đại lộ Nova bị cây và đèn chặn, không chạy được: đã lùi cây, đèn vào 0,65 m. Trên điện thoại, dấu × của bản tin ngắn rơi ra ngoài khung. Bài thử `A_race_is_driven…` hỏng từ trước vì đã cũ: đã cập nhật.

**Chưa chắc.** `Blows_make_people_angry…` trượt một lần khi chạy chung (xe cảnh sát kẹt trong phố), chạy riêng thì đạt.

## 28/12/2026: Xích đu, Sổ tay, soát lại lỗi cũ

- Ngồi đu xích đu thật (ghế và người chuyển động cùng nhau, người khác cũng thấy). Sổ tay có thêm bài "Dạo công viên" và "Đánh cầu lông".
- Lỗi GPS tìm lại đường ở góc cua: không phải lỗi game. Bài thử đếm chung lượt tìm đường của chế độ tự đi; đã tách riêng, `ways.mjs` phần đi bộ 11/11 trên máy tính.
- Cửa sổ: 360×640 đạt 46/46; 1920×1080 chạy được 38 mục đều đạt rồi hết thời gian thử.
- Kiểm thử: trình duyệt 305/305, `ParkTests` 14/14, xích đu và Sổ tay 3/3 trong game.
- Commit: "Swings to sit on, and the park and badminton in the handbook". Đã đẩy lên `main`.
- Tiếp theo: xem TODO.

## 28/12/2026: Công viên Cổng Bắc và cầu lông

**Đã làm**

- Công viên 80 × 84 m có bản vẽ riêng: cổng, đài phun, hồ sen và cầu gỗ, nhà nghỉ mát, khu trẻ em, khu tập thể dục, vườn hoa, đường chạy 257 m, nhà vệ sinh, vòi nước, bàn dã ngoại, quầy cầu lông, bản đồ và nội quy.
- Hoạt động: năm bài tập, ngồi 21 ghế, chạy bộ tính giờ, rửa mặt, uống nước. Cư dân đi quanh đài phun, ngồi ghế, tập thể dục; đêm nhạc và buổi dọn rác vẫn ở đây.
- Cầu lông đơn: hai sân đúng kích thước, đấu với máy ba mức hoặc với người thật, giao cầu, thuận tay, trái tay, đập, bỏ nhỏ, cao sâu, quỹ đạo có sức cản không khí, luật 11 hoặc 21 điểm, một hoặc ba ván, tạm nghỉ, bỏ cuộc, chơi lại. Thuê vợt, mua vợt, thuê sân riêng, mời bạn, cấp cầu lông, lịch sử trận.

**Tệp chính.** `Backend/src/Realm.Domain/ParkGround.cs`, `Badminton/`; `Realm.Api/Realtime/ParkLife.cs`, `Rallies.cs`; `Realm.Api/Badminton/`; `Database/Migrations/0044_badminton.sql`; `WebClient/src/park/`, `src/badminton/`, `src/ui/badminton/`, `src/ui/park.tsx`.

**Kiểm thử.** Server 255/255 (14 bài mới); trình duyệt 305/305; bài thử với cơ sở dữ liệu cho phần này và phần liên quan 15/15. Trong game: `badminton.mjs` hết trận với máy (máy tính và điện thoại), hai trình duyệt đấu với nhau 6/6; `park.mjs` tập, uống nước, chạy một vòng 45,6 giây.

**Lỗi đã sửa trong lúc làm.** Mặt lát nhiều lớp làm công viên vẽ chậm gấp đôi các khu khác: 78 ms còn 42 ms.

**Commit.** `a697418`, đã đẩy lên `main`. **Tiếp theo.** Xích đu, hướng dẫn, soát lỗi cũ.

## TODO

- Người dạo phố và người trong nhà mới chỉ chào, chưa trò chuyện dài như cư dân.
- Cầu lông đôi; giải đấu; đổi bên giữa các ván.
- Cầu trượt, bập bênh, đu quay mới để ngắm; cư dân chưa chơi ở khu trẻ em.
- Xe buýt đỗ ở bến để ngắm; chuyến đi là một màn hình ngắn, chưa ngồi xe chạy trong phố. Xe đua ở Racing World và xe đạp không dùng xăng.

## BUG

- Bài thử `The_map_ends_with_the_open_streets…` chỉ đạt khi chạy cả bộ; chạy riêng hoặc chạy lẫn vài bài thì trượt và kéo bài khác trượt theo, vì nó đổi trạng thái đường phố trong cơ sở dữ liệu thử.
- Bài thử `Litter_is_collected_once…` thỉnh thoảng trượt khi chạy chung: người máy đi thẳng, kẹt vào đồ trong công viên khi rác rơi chỗ khó. Lỗi của bài thử.
- `drive.mjs` và `plan.mjs` dừng giữa chừng vì bài thử cũ, không phải vì game.

## PERFORMANCE

- Chưa đo trên điện thoại thật hay máy có card đồ họa. Mọi số đo là Chrome vẽ bằng CPU, chỉ để so sánh. Chưa khẳng định được 60 hình/giây.

## UI/UX

- Chưa xem lại từng cửa sổ con ở 1920×1080 sau khi đổi bốn góc màn hình.

## GRAPHICS

- Tóc và váy chưa bay theo gió.

## GAMEPLAY

- Cân lại độ khó của máy khi có số liệu người chơi thật.

- 2026-12-29: driving on a phone: the roulette wheel of the casino shared the class `wheel` with the steering wheel and pulled it into the middle; renamed to `roulette`. Smaller controls, car buttons beside the map, nothing on top of the task.

- 2026-12-29: the live city had no casino: the hotel took the only free plot large enough and seed 0030 skipped the casino in silence. Seed 0031 puts it on any free plot of 38 x 40 m.

- 2026-12-30: badminton from the side on the real 3D court with the real people instead of a drawn canvas: camera across the court, stick back, buttons Nhảy, Đập, Cao sâu, Bỏ nhỏ (the one that would come off lights up), a jump raises the reach and hardens a smash (`Match.Jump`), and strokes meet the shuttle closer to the body.
