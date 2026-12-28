# Nhật ký phát triển REALM

Mới nhất ở trên. Số đo và chi tiết kỹ thuật nằm trong `Documentation/` (Status, Client, Graphics, API).

## 28/12/2026: Công viên Cổng Bắc và cầu lông

**Đã làm**

- Công viên 80 × 84 m có bản vẽ riêng: cổng, đài phun, hồ sen và cầu gỗ, nhà nghỉ mát, khu trẻ em, khu tập thể dục, vườn hoa, đường chạy 257 m, nhà vệ sinh, vòi nước, bàn dã ngoại, quầy cầu lông, bản đồ và nội quy.
- Hoạt động: năm bài tập, ngồi 21 ghế, chạy bộ tính giờ, rửa mặt, uống nước. Cư dân đi quanh đài phun, ngồi ghế, tập thể dục; đêm nhạc và buổi dọn rác vẫn ở đây.
- Cầu lông đơn: hai sân đúng kích thước, đấu với máy ba mức hoặc với người thật, giao cầu, thuận tay, trái tay, đập, bỏ nhỏ, cao sâu, quỹ đạo có sức cản không khí, luật 11 hoặc 21 điểm, một hoặc ba ván, tạm nghỉ, bỏ cuộc, chơi lại. Thuê vợt, mua vợt, thuê sân riêng, mời bạn, cấp cầu lông, lịch sử trận.

**Tệp chính.** `Backend/src/Realm.Domain/ParkGround.cs`, `Badminton/`; `Realm.Api/Realtime/ParkLife.cs`, `Rallies.cs`; `Realm.Api/Badminton/`; `Database/Migrations/0044_badminton.sql`; `WebClient/src/park/`, `src/badminton/`, `src/ui/badminton/`, `src/ui/park.tsx`.

**Kiểm thử.** Server 255/255 (14 bài mới); trình duyệt 305/305; bài thử với cơ sở dữ liệu cho phần này và phần liên quan 15/15. Trong game: `badminton.mjs` hết trận với máy (máy tính và điện thoại), hai trình duyệt đấu với nhau 6/6; `park.mjs` tập, uống nước, chạy một vòng 45,6 giây.

**Lỗi đã sửa trong lúc làm.** Mặt lát nhiều lớp làm công viên vẽ chậm gấp đôi các khu khác: 78 ms còn 42 ms.

**Commit.** Xem `git log`, commit "The city park and badminton".

## TODO

- Cầu lông đôi; giải đấu; đổi bên giữa các ván.
- Trẻ em và cư dân dùng cầu trượt, xích đu; người chơi chưa ngồi được xích đu.
- Trung tâm thương mại, bến xe, trạm xăng: thành phố đang mở chưa có.

## BUG

- GPS trên máy tính tìm lại đường 2 lần ở một góc cua khi tự đi (`ways.mjs`, cho phép 1).
- `drive.mjs` và `plan.mjs` dừng giữa chừng vì bài thử cũ, không phải vì game.
- `streetlife.mjs` không mở được menu ngay sau khi nộp phạt ở đồn.

## PERFORMANCE

- Chưa đo trên điện thoại thật hay máy có card đồ họa. Mọi số đo là Chrome vẽ bằng CPU, chỉ để so sánh. Chưa khẳng định được 60 hình/giây.
- Bóng đổ của nhà ở gần là phần đắt nhất còn lại.

## UI/UX

- Thông báo cứu hộ che đồng hồ chạy bộ khi hiện cùng lúc.

## GRAPHICS

- Tóc và váy chưa bay theo gió.

## GAMEPLAY

- Cân lại độ khó của máy khi có số liệu người chơi thật.
