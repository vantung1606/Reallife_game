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
- Dữ liệu trên Railway tách hẳn dữ liệu ở máy phát triển. Bật sao lưu của Railway cho Postgres.

## Chuyển lên VPS (chưa thực hiện)

1. Chỉ dùng `Docker/docker-compose.yml`; tệp `dev` thêm tài khoản test và cổng database.
2. Tạo `.env` mới trên server, không chép từ máy phát triển. Đặt SMTP thật bằng `SMTP_HOST`, `SMTP_PORT`, `SMTP_TLS=true`, `SMTP_USER`, `SMTP_PASSWORD`.
3. Đặt reverse proxy có TLS phía trước, chặn `/internal/*`, và đặt `TRUSTED_PROXIES` (CIDR của proxy) để giới hạn tần suất theo IP thật. Giữ `BIND_ADDRESS=127.0.0.1`.
4. Build image trong CI, gắn tag theo phiên bản, chạy backup trước mỗi lần migrate.
5. Lên lịch backup hằng ngày và thử restore định kỳ.
