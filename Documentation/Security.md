# Bảo mật

Nguyên tắc: client chỉ gửi ý định; server quyết định số dư, sở hữu, giá, thuế, chỉ số và quyền.

| Yêu cầu | Cách làm |
|---|---|
| Mật khẩu | PBKDF2-HMAC-SHA512, 210.000 vòng, salt riêng |
| Phiên | Access token 10 phút; mỗi request kiểm tra phiên trong database, nên đăng xuất và khóa tài khoản có hiệu lực ngay |
| Refresh token | Xoay vòng, chỉ lưu hash; dùng lại token cũ sẽ hủy phiên |
| Dò mật khẩu | 10 lần/phút/IP cho mỗi endpoint; khóa 15 phút sau 5 lần sai, đếm trước khi kiểm tra mật khẩu |
| Chống lặp giao dịch | `Idempotency-Key` duy nhất theo tài khoản, lưu trong sổ cái |
| Phân quyền | Mọi truy vấn nhân vật lọc theo chủ sở hữu; của người khác trả về 404. Endpoint mới mặc định phải đăng nhập |
| SQL injection | Chỉ dùng tham số; phần ghép chuỗi là hằng số trong code |
| Database | API dùng vai trò ít quyền; bất biến được bảo vệ bằng trigger (xem Database.md) |
| Nakama | Chỉ nhận vé dùng một lần từ API; các cách đăng nhập khác và refresh bị tắt |
| Secret | Sinh ngẫu nhiên vào `.env` (không commit); API dừng ngay khi thiếu hoặc quá ngắn |

`Nakama server key` phải nằm trong client theo thiết kế của Nakama. Nó không cấp quyền gì nếu không có vé hợp lệ.

## Rủi ro đã biết, chưa xử lý

| Rủi ro | Mức | Hướng xử lý |
|---|---|---|
| Tạo nhiều tài khoản để gom tiền khởi đầu (chưa xác minh email) | Trung bình | Bắt buộc xác minh email trước khi cấp tiền; giới hạn giá so với giá tham khảo |
| Đăng ký cho biết email đã tồn tại | Trung bình | Giải quyết cùng xác minh email |
| Kẻ xấu cố tình nhập sai để khóa tài khoản người khác | Trung bình | Giới hạn theo cặp tài khoản + IP |
| Người bị khóa vẫn giữ kết nối Nakama tối đa 15 phút | Trung bình | API gọi Nakama để ngắt kết nối; cần trước khi có multiplayer |
| Nakama chưa chặn client tự tạo relayed match và kênh chat | Trung bình | Chặn bằng realtime hook khi làm multiplayer |
| Chưa có TLS | Cao nếu mở ra Internet | Reverse proxy có TLS trước khi triển khai |
| Chưa có MFA, chưa có API quản trị | Thấp ở giai đoạn này | Làm cùng module quản trị |
