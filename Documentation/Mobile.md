# REALM trên điện thoại

Cùng một trang web với bản máy tính. Màn hình cảm ứng tự nhận giao diện riêng; không có ứng dụng native.

## Màn hình theo việc đang làm

| Việc | Trên màn hình |
|---|---|
| Sinh hoạt | cần điều khiển, chạy, nhảy, một nút tương tác theo ngữ cảnh, bản đồ nhỏ; thanh trên: tiền, giờ, thời tiết, thông báo; thanh dưới: Xây dựng, Bản đồ, Túi đồ, Nhiệm vụ, Quản lý |
| Lái xe | vô lăng, ga, phanh, góc máy, xuống xe |
| Xây nhà | danh mục đồ, xoay, hoàn tác, làm lại, giá, xác nhận |
| Quy hoạch | lớp bản đồ, thông tin lô, đặt công trình, hoàn tác, bỏ phiếu |
| Nói chuyện | trò chuyện gần, cử chỉ; nhắn riêng và bạn bè ở Điện thoại |
| Chụp ảnh, ẩn giao diện | chỉ còn nút cần cho việc đó |

Kịch bản `mobile.mjs` đo phần thành phố còn nhìn thấy: ít nhất 70% ở màn hình rộng từ 350 px, 58% ở màn hình 320 px.

## Thao tác

- Chạm: chọn người, xe hoặc nhà; hiện tên, khoảng cách và việc làm được. Chạm hai lần: tới chỗ đó. Giữ: làm ngay việc hợp nhất (hỏi chuyện, xem lô đất, đi tới).
- Một ngón ở nửa phải: xoay máy quay. Hai ngón: phóng to, thu nhỏ.
- "Tự đi" tìm đường tránh nhà, hàng rào, hồ; chạm cần điều khiển là dừng. Nó không chờ đèn giao thông.
- Người đang tìm tới mà đi khuất thì có thông báo.
- Cỡ nút, độ trong, tay thuận, độ nhạy, rung và vị trí từng nhóm nút chỉnh ở Cài đặt; dọc và ngang lưu riêng.

## Mạng yếu và mất mạng

| Tình huống | Game làm gì |
|---|---|
| Tệp tải hỏng | thử lại sau 0,6, 1,8 và 4,5 giây; vẫn hỏng thì hiện nút "Tải lại" |
| Mở trang khi không tới được máy chủ | giữ phiên đăng nhập, thử lại mỗi 4 giây |
| Đường truyền im lặng quá 8 giây | coi là mất kết nối, báo người chơi, nhân vật đứng yên, nối lại |
| Có mạng trở lại | nối ngay, không chờ hết nhịp |
| Trang bị hệ điều hành cho ngủ | không tính thời gian ngủ là mất mạng |
| Thiết bị thu hồi chip đồ họa (hay gặp khi trang ở nền) | mở lại trang và vào tiếp đúng nhân vật, đúng chỗ. Nếu lặp lại trong một phút thì hỏi người chơi thay vì tự mở |
| Trễ 250 ms mỗi chiều | bước đi vẫn đáp ngay nhờ dự đoán |

Giao dịch tiền có khóa chống trùng, nên gửi lại không trả hai lần.

## Giữ đều 30 hình/giây

Ở Cài đặt → Hình ảnh. Bật sẵn trên điện thoại có chip đồ họa yếu, tắt sẵn ở máy khác. Khi bật, bộ tự giảm độ nét so với mốc 30 chứ không phải 60.

## Chưa làm, chưa kiểm

- **Chưa thử trên điện thoại thật.** Mọi kết quả là Chrome trên máy tính giả lập khung 390×844 và các cỡ khác. Chưa thử Safari trên iPhone.
- Chưa có phiên bản chơi khi không có mạng.
- Chưa có chat nhóm, chat thoại.

## Toàn màn hình và xoay ngang

- `src/ui/mobile/screen.ts`: trên máy cảm ứng, lần bấm nút đầu tiên mở toàn màn hình (Fullscreen API) nên thanh địa chỉ biến mất. Bấm vào ô nhập chữ thì không. Khi vào thành phố, máy được khóa nằm ngang (`screen.orientation.lock`); màn hình đăng nhập và tạo nhân vật xoay tự do vì cần gõ chữ.
- Người chơi tự thoát toàn màn hình thì trang không tự mở lại; nút `Toàn màn hình` hiện cạnh nút cài đặt. Chuyển sang ứng dụng khác rồi quay lại thì lần bấm kế tiếp mở lại. Hai lựa chọn nằm trong Cài đặt, mục Màn hình, và được nhớ trong máy (`realm.screen`).
- Trình duyệt không có Fullscreen API cho trang web (Safari trên iPhone): hiện một lần hướng dẫn thêm REALM vào màn hình chính. `manifest.webmanifest` và các thẻ của Apple giúp game mở từ biểu tượng không có thanh địa chỉ.
- `/iphone` (`public/iphone.html`) cho tải `realm.mobileconfig`: hồ sơ cấu hình chỉ thêm biểu tượng REALM mở toàn màn hình tới `https://realm.uno/`. Đổi tên miền thì phải sửa địa chỉ trong tệp, và người đã cài phải cài lại. Tệp chưa ký nên iPhone ghi "Chưa được ký". Đây không phải ứng dụng .ipa.
- Màn hình đăng nhập có nút `Tải về iPhone` (mở `/iphone`) và `Tải về Android` (Chrome trên Android hiện hộp cài đặt ngay nhờ `beforeinstallprompt`; trình duyệt khác mở trang hướng dẫn `/android`). Hai nút ẩn khi game đã mở từ biểu tượng. Không có tệp .apk.
- Kiểm thử: `node Tools/tests/screen.mjs <tiền tố ảnh>`. Chrome giả lập điện thoại nên lệnh xoay chỉ được ghi lại, không xoay thật; máy Android và iPhone thật chưa được thử.

## Luôn nằm ngang

`src/entry.ts` hỏi `shell.ts` trước: máy cảm ứng thì trang ngoài chỉ giữ một `iframe` (`/?in=1`) và xoay nó, máy khác thì chạy thẳng `main.tsx`. Trong khung mọi kích thước, media query và tọa độ chạm đã là của màn hình ngang nên code game không phải biết gì. Những gì thuộc trang ngoài (toàn màn hình, khóa hướng, bàn phím, lời mời cài đặt) đi qua `outer` trong `ui/mobile/outer.ts`. Dùng `var(--sa-top)`... thay cho `env(safe-area-inset-*)`. Trang có `?stats` không dùng khung, để kiểm thử cũ vẫn chạy. CSP phải cho `frame-ancestors 'self'`. Kiểm thử: `Tools/tests/turn.mjs chrome` và `webkit`.

Trang đăng nhập và mọi lúc bàn phím đang mở thì đứng thẳng theo máy, vì bàn phím luôn theo chiều của máy; đóng bàn phím là nằm ngang lại (`lieDown` trong `outer.ts`, `keys` trong `shell.ts`). Ai còn phiên đăng nhập thì nằm ngang ngay từ hình đầu. Kiểm thử: `Tools/tests/typing.mjs`.
