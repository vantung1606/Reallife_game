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
| WebSocket | Vé dùng một lần, kiểm tra Origin, tối đa 1 KB mỗi tin và 60 tin/giây, chat 5 tin/10 giây; vị trí do server tính |
| Lương | Server kiểm tra vị trí và thời gian từng việc, giới hạn số ca mỗi ngày; client không gửi số tiền |
| Trình duyệt | CSP chỉ cho mã cùng nguồn, không script nội tuyến; tên và chat hiển thị dạng văn bản. Access token chỉ ở bộ nhớ, refresh token xoay vòng trong localStorage |
| Secret | Sinh ngẫu nhiên vào `.env` (không commit); API dừng ngay khi thiếu hoặc quá ngắn |

`Nakama server key` phải nằm trong client theo thiết kế của Nakama. Nó không cấp quyền gì nếu không có vé hợp lệ.

## Đã xử lý ngày 29/12/2026

- Nhập sai mật khẩu bị đếm theo cặp tài khoản và IP (5 lần trong 15 phút), nên người khác không khóa được tài khoản của mình. Cả tài khoản chỉ bị khóa sau 40 lần sai.
- `Doorman` xem lại phiên mỗi 30 giây: tài khoản bị khóa hoặc phiên đã đăng xuất thì kết nối đang mở bị đóng.
- Phòng chat chung: lọc từ tục (`Words`), 8 tin mỗi phút, không nghe và không thấy tin của người mình chặn, báo cáo từ trang của người đó.
- Chợ và quà: máy chủ giữ món đồ ngay khi đăng, mỗi món bán đúng một lần; tối đa 20 món đang bán, 30 món quà một ngày.

## Gói quà và huy hiệu (30/12/2026)

- Client không bao giờ báo "đã trả tiền". Đồ chỉ vào nhân vật khi SePay báo với chữ ký đúng, hoặc khi chủ game bấm `/duyet` trong bot quản trị (chỉ các Telegram ID quản trị). Hai đường dùng chung một chỗ xử lý, một đơn chỉ trả một lần.
- Huy hiệu không mua được bằng tiền thật hay RC. Chip casino không đổi được ra huy hiệu, kim cương hay RC.
- Số tài khoản và tên chủ tài khoản chỉ nằm trong biến môi trường của máy chủ.

## Rủi ro đã biết, chưa xử lý

| Rủi ro | Mức | Hướng xử lý |
|---|---|---|
| Tạo nhiều tài khoản để gom tiền khởi đầu (chưa xác minh email) | Thấp hơn trước | Đã giới hạn: nhân vật mới chỉ chuyển được 1.000 RC trong ngày đầu, giá chợ chỉ từ 1/5 tới 5 lần giá thường. Còn thiếu xác minh email |
| Đăng ký cho biết email đã tồn tại | Trung bình | Giải quyết cùng xác minh email |
| Refresh token trong localStorage đọc được nếu có lỗi XSS | Trung bình | Chuyển sang cookie HttpOnly khi có TLS |
| Nakama (không còn dùng) chưa chặn client tự tạo match | Thấp | Chỉ xử lý nếu bật lại Nakama |
| Chưa có TLS | Cao nếu mở ra Internet | Reverse proxy có TLS trước khi triển khai |
| Chưa có MFA, chưa có API quản trị | Thấp ở giai đoạn này | Làm cùng module quản trị |
