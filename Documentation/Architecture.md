# Kiến trúc

```
Unity 6 client ──HTTPS──► REALM API (ASP.NET Core) ──► PostgreSQL  (dữ liệu có giá trị, nguồn sự thật duy nhất)
      │                          │  └──────────────► Redis       (giới hạn tần suất, vé dùng một lần)
      │ vé 30 giây               └─► SMTP
      └──WebSocket──► Nakama ──HTTP nội bộ (đổi vé)──► REALM API
                        └────► PostgreSQL, database riêng "nakama"
```

| Quyết định | Lý do | Đánh đổi |
|---|---|---|
| ASP.NET Core, .NET 10 LTS | Cùng ngôn ngữ C# với Unity; hỗ trợ dài hạn | Build trong Docker vì máy chỉ có SDK 9 |
| API là nơi duy nhất giữ danh tính và tài sản; Nakama chỉ lo thời gian thực | Tiền và đất cần transaction SQL; Nakama mạnh ở socket và match | Phải đổi vé khi vào Nakama |
| Dapper + SQL viết tay | Giao dịch tiền cần kiểm soát khóa chính xác | Tự viết SQL |
| Monolith chia module (Auth, Characters, World, Land, Realtime) | Một transaction cho tiền + đất; dễ tách sau | Các module triển khai cùng nhau |
| Database tự chặn trạng thái sai (trigger, constraint, quyền) | Lỗi trong API không thể làm hỏng sổ cái | Logic bất biến nằm ở hai nơi, cần test cả hai |
| Migration tự viết, có checksum và khóa | Khoảng 60 dòng; phát hiện tệp bị sửa sau khi chạy | Không có rollback tự động: sửa lỗi bằng migration mới hoặc restore |

## Multiplayer (thiết kế, chưa triển khai)

- Nakama authoritative match cho từng ô lưới của thành phố. Client gửi input, server kiểm tra tốc độ và va chạm thô rồi phát vị trí.
- Interest management: chỉ nhận dữ liệu ô hiện tại và 8 ô liền kề; tần suất giảm theo khoảng cách.
- Kích thước ô, tick rate và số người mỗi match **chưa chốt**: sẽ chọn sau khi đo 10/30/50 client.
- Mọi hành động có giá trị (mua, trả, chuyển) đi qua API, không qua match.

## NPC (thiết kế, chưa triển khai)

Ba mức mô phỏng: `full` (behavior tree + NavMesh gần người chơi), `reduced` (di chuyển theo lộ trình), `statistical` (chỉ tính theo lịch). Bảng `npc_behaviors.simulation_tier` và `npc_profiles.importance` đã có sẵn. Quân đội chỉ kích hoạt theo `city_events`, không phản ứng với đời sống thường ngày.
