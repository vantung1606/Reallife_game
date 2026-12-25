# Kiến trúc

```
Trình duyệt ──HTTP──────► REALM API (ASP.NET Core, một tiến trình) ──► PostgreSQL (nguồn sự thật duy nhất)
     │                      ├─ tệp game đã build (WebClient/dist)
     └──WebSocket /ws─────► └─ WorldServer: mô phỏng 20 lần/giây, gửi vị trí 10 lần/giây
```

## Thay đổi khi chuyển sang web và bỏ Docker (25/12/2026)

| Trước | Nay | Lý do | Đánh đổi |
|---|---|---|---|
| Unity / Android | Three.js trong trình duyệt | Yêu cầu mới | – |
| Nakama | `WorldServer` trong API | Nakama trên Windows cần thêm một tiến trình và database; API đã có bản đồ va chạm | Tự viết đồng bộ; một thành phố chạy trên một tiến trình |
| Redis | `MemoryStore` khi `Realm:Redis` để trống | Windows không có bản Redis chính thức; một tiến trình không cần chia sẻ bộ đếm | Khởi động lại sẽ xóa bộ đếm giới hạn tần suất và vé 30 giây. Chạy nhiều tiến trình thì phải đặt lại Redis |
| Mailpit | Ghi email ra tệp khi có `Realm:MailDirectory` | Bớt một dịch vụ | Chỉ dùng khi phát triển |

Mã nối Nakama và cấu hình Docker vẫn được giữ.

| Quyết định | Lý do | Đánh đổi |
|---|---|---|
| ASP.NET Core, .NET 10 LTS | Hỗ trợ dài hạn, chạy thẳng trên Windows | SDK nằm trong `.runtime` |
| API là nơi duy nhất giữ danh tính và tài sản | Tiền và đất cần transaction SQL | – |
| Dapper + SQL viết tay | Giao dịch tiền cần kiểm soát khóa chính xác | Tự viết SQL |
| Monolith chia module (Auth, Characters, World, Land, Realtime) | Một transaction cho tiền + đất; dễ tách sau | Các module triển khai cùng nhau |
| Database tự chặn trạng thái sai (trigger, constraint, quyền) | Lỗi trong API không thể làm hỏng sổ cái | Logic bất biến nằm ở hai nơi, cần test cả hai |
| Migration tự viết, có checksum và khóa | Khoảng 60 dòng; phát hiện tệp bị sửa sau khi chạy | Không có rollback tự động: sửa lỗi bằng migration mới hoặc restore |

## Multiplayer

- Client xin vé dùng một lần (30 giây) qua API rồi mở `/ws`. Mỗi tài khoản một kết nối; kết nối mới thay kết nối cũ.
- Client chỉ gửi hướng và nhịp đi. Server tính tốc độ, va chạm nhà và ranh giới thành phố. Mỗi bước đi được "trả" bằng thời gian thật, nên gửi nhanh hơn không đi nhanh hơn.
- Mỗi người chỉ nhận người khác trong 110 m; chat trong 30 m, lưu vào `chat_messages`.
- Client chậm bị bỏ bớt gói cũ, không làm tăng bộ nhớ server.
- Mọi hành động có giá trị (mua, bán) đi qua API, không qua WebSocket.
- Đổi đồ hoặc ngoại hình: client kết nối lại để mọi người thấy.

Giao thức: client gửi `i` (bước đi), `e` (cử chỉ), `c` (chat). Server gửi `hello`, `s` (vị trí), `actor`, `gone`, `chat`, `notice`, `bye`.

## NPC

Hiện có 40 cư dân do server điều khiển, đi theo lộ trình vỉa hè cố định và dừng nghỉ. Họ chưa có lịch sinh hoạt, công việc hay hội thoại. Bảng cho các mức mô phỏng sâu hơn đã có trong database.
