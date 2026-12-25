# REALM – NOVA CITY

Game mô phỏng xã hội 3D trực tuyến (Unity 6 / Android). Trạng thái từng hệ thống: [Documentation/Status.md](Documentation/Status.md).

## Chạy trên máy phát triển (Windows)

Cần Docker Desktop đang chạy. Không cần cài .NET, PostgreSQL hay Redis: mọi thứ được build trong container.

```powershell
cd D:\REALM
powershell -ExecutionPolicy Bypass -File Tools\init-env.ps1    # chỉ lần đầu: tạo .env với mật khẩu ngẫu nhiên
powershell -ExecutionPolicy Bypass -File Tools\realm.ps1 up     # build, migrate, khởi động, chờ healthy
node Tools\tests\smoke.mjs                                      # kiểm tra toàn hệ thống
```

| Dịch vụ | Địa chỉ |
|---|---|
| API | http://127.0.0.1:8090/health/ready |
| Nakama | 127.0.0.1:7350 |
| Nakama Console | http://127.0.0.1:7351 (`admin`, mật khẩu `NAKAMA_CONSOLE_PASSWORD`) |
| Hộp thư thử (Mailpit) | http://127.0.0.1:8025 |
| Adminer (chạy `realm.ps1 tools` trước) | http://127.0.0.1:8091 (server `postgres`, user `realm_owner`, database `realm`) |
| PostgreSQL | 127.0.0.1:5433 |

Tài khoản development: `test_player1`, `test_player2`; mật khẩu là `TEST_ACCOUNT_PASSWORD` trong `.env`. Chúng chỉ được tạo khi có `docker-compose.dev.yml`.

Lệnh khác của `Tools\realm.ps1`: `status`, `logs [dịch vụ]`, `test`, `backup`, `restore <tệp>`, `down` (giữ nguyên dữ liệu).

## Tài liệu

- [Kiến trúc](Documentation/Architecture.md) · [Database](Documentation/Database.md) · [API](Documentation/API.md)
- [Bảo mật](Documentation/Security.md) · [Thiết kế client 3D](Documentation/Client.md) · [Vận hành và triển khai](Documentation/Operations.md)
- [Trạng thái, kết quả kiểm thử, rủi ro](Documentation/Status.md)
