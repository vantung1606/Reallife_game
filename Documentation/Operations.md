# Vận hành và triển khai

## Chạy trực tiếp trên Windows

`Tools\dev.ps1` là lối vào duy nhất (lệnh: xem README). Dữ liệu nằm trong `.runtime\pgdata`, log trong `.runtime\logs`. PostgreSQL dùng cổng 5433, API 8090, cả hai chỉ mở cho máy này. Phần còn lại của tài liệu nói về bản Docker cũ, trừ khi ghi khác.

`Tools\dev.ps1 backup` tạo bản sao lưu. Khôi phục bản native **chưa có lệnh và chưa được thử**; có thể dùng `pg_restore` trong `.runtime\pgsql\bin`.

Dữ liệu cũ trong volume Docker không được chuyển sang; volume vẫn còn nguyên.

## Sao lưu và khôi phục

```powershell
Tools\realm.ps1 backup                      # Backups\realm-<thời điểm>.dump
Tools\realm.ps1 restore Backups\<tệp>       # khôi phục sang "realm_restore" và kiểm tra, không đụng dữ liệu đang chạy
Tools\realm.ps1 restore Backups\<tệp> -Force  # đưa bản khôi phục vào dùng; database cũ được đổi tên và giữ lại
```

Bản backup chỉ gồm database `realm`, không gồm database `nakama` và Redis. Tệp chứa email và hash mật khẩu: hãy lưu ở nơi an toàn, ngoài máy chạy server.

## Kiểm thử trên điện thoại cùng Wi-Fi

Đặt `BIND_ADDRESS=0.0.0.0` trong `.env`, chạy lại `up`, và cho phép cổng 8090, 7350 trong Windows Firewall ở mạng Private. PostgreSQL, console và hộp thư vẫn chỉ mở cho máy này.

## Railway

Railway tự build mỗi khi nhánh `main` có commit mới, theo `railpack.json` (cách build), `railway.json` (kiểm tra sức khỏe, số bản chạy) và `start.sh` (cập nhật database rồi chạy server). Không dùng Dockerfile.

Dự án cần hai dịch vụ: PostgreSQL và repo này. Trong mục Variables của dịch vụ repo, thêm **một** biến:

```
DATABASE_URL=${{Postgres.DATABASE_URL}}
```

`HostedDatabase` suy ra mật khẩu của `realm_owner`, `realm_app` và các khóa từ mật khẩu trong địa chỉ đó bằng HKDF, nên không phải nhập gì thêm. Đổi mật khẩu Postgres thì mọi khóa đổi theo và người chơi phải đăng nhập lại. Biến `Realm__…` đặt tay luôn được ưu tiên.

- Chỉ chạy **một** bản (`numReplicas: 1`): thành phố nằm trong bộ nhớ của server.
- Chưa có `Realm__SmtpHost` thì thư đặt lại mật khẩu không được gửi.
- Tab **Database** của Postgres trên Railway hiện "You have no tables" dù dữ liệu vẫn đủ: tab đó mở database `railway`, còn game tạo và dùng database riêng tên `realm` trên cùng máy chủ (bảng nằm trong schema `realm`). Xem bằng tab **Console**: `psql -U postgres -d realm -P pager=off -c "\dt realm.*"`. Xem bằng DBeaver hoặc pgAdmin: Settings → Networking → Public Access, lấy `DATABASE_PUBLIC_URL`, đổi tên database cuối địa chỉ từ `railway` thành `realm`; xem xong nên tắt Public Access. Không tạo bảng bằng tay.
- Dữ liệu trên Railway tách hẳn dữ liệu ở máy phát triển. Bật sao lưu của Railway cho Postgres.

## Người quản lý

Quản lý thấy nút "Báo cáo của người chơi" trong Cài đặt. Cấp quyền trong Console của Postgres (thay tên đăng nhập), rồi người đó đăng nhập lại:

`psql -U postgres -d realm -c "INSERT INTO realm.user_roles(user_id, role_code) SELECT id, 'admin' FROM realm.users WHERE username = 'ten_dang_nhap' ON CONFLICT DO NOTHING"`

## Nạp kim cương bằng chuyển khoản

**Mặc định tắt.** Chỉ mở khi đặt `Realm__TopUp__Open` là `true` và có đủ bốn biến ngân hàng của dịch vụ Reallife_game. Khi tắt, người chơi không thấy nút nạp, gói quà hay số tài khoản, máy chủ từ chối mọi đơn mới; tiền chuyển cho đơn đã tạo từ trước vẫn được cộng. `Realm__TopUp__Secret` không bắt buộc:

| Biến | Nội dung |
|---|---|
| `Realm__TopUp__Open` | `true` để mở bán; bỏ trống hoặc giá trị khác là tắt |
| `Realm__TopUp__BankNumber` | mã BIN sáu số của ngân hàng, ví dụ 970436 cho Vietcombank |
| `Realm__TopUp__BankName` | tên ngân hàng để hiện cho người chơi |
| `Realm__TopUp__Account` | số tài khoản nhận tiền |
| `Realm__TopUp__Holder` | tên chủ tài khoản, viết hoa không dấu |
| `Realm__TopUp__Secret` | khóa bí mật từ 16 ký tự, giống khóa đặt ở SePay. Bỏ trống thì duyệt tay |

Duyệt tay: gửi `/duyet` cho bot Telegram quản trị, bấm vào đơn đã thấy tiền rồi xác nhận. Hãy so đúng số tiền và mã đơn trước khi bấm. `/doanhthu` và `/lichsu [tên]` xem số liệu; chỉ tính các lần chuyển khớp đơn.

Ở SePay, tạo webhook cho giao dịch tiền vào tới `https://<tên miền>/api/v1/payments/sepay`, chọn chứng thực HMAC-SHA256 và dán cùng khóa bí mật.

- Người chơi quét mã QR, nội dung chuyển khoản là mã đơn `RLM` và 8 chữ cái. Server chỉ cộng kim cương khi chữ ký đúng, thông báo không cũ quá 5 phút, đúng mã đơn và đủ tiền. Một giao dịch chỉ được tính một lần.
- Chuyển thiếu, chuyển lại cho đơn đã trả hay sai mã được ghi vào `gem_payments` với `outcome` là `too_little`, `already_paid`, `no_order` để chủ game tự hoàn tiền.
- Nếu SePay cấp tài khoản ảo (VA) cho ngân hàng của bạn, đặt `Realm__TopUp__Account` là số VA đó.
- `Realm__Telegram__Api` trỏ bot tới máy chủ Bot API riêng, dùng khi kiểm thử.
- Mới thử với thông báo tự ký ở máy phát triển, **chưa thử với ngân hàng thật**. Hãy tự nạp gói nhỏ nhất một lần trước khi mở cho mọi người.
- Bán vật phẩm trong game lấy tiền thật ở Việt Nam có thể cần giấy phép trò chơi. Hãy hỏi người am hiểu trước khi mở.

## Chuyển lên VPS (chưa thực hiện)

1. Chỉ dùng `Docker/docker-compose.yml`; tệp `dev` thêm tài khoản test và cổng database.
2. Tạo `.env` mới trên server, không chép từ máy phát triển. Đặt SMTP thật bằng `SMTP_HOST`, `SMTP_PORT`, `SMTP_TLS=true`, `SMTP_USER`, `SMTP_PASSWORD`.
3. Đặt reverse proxy có TLS phía trước, chặn `/internal/*`, và đặt `TRUSTED_PROXIES` (CIDR của proxy) để giới hạn tần suất theo IP thật. Trên Railway server tự đọc IP từ `X-Real-IP` (đúng cả khi đứng sau Cloudflare); nơi khác mặc định `X-Forwarded-For`, đổi bằng `Realm__AddressHeader`. Giữ `BIND_ADDRESS=127.0.0.1`.
4. Build image trong CI, gắn tag theo phiên bản, chạy backup trước mỗi lần migrate.
5. Lên lịch backup hằng ngày và thử restore định kỳ.
