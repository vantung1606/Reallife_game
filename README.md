# REALM: Thành phố NOVA

Game mô phỏng xã hội 3D nhiều người chơi, chạy trong trình duyệt. Trạng thái từng hệ thống: [Documentation/Status.md](Documentation/Status.md).

## Chơi trên máy này (Windows, không cần Docker)

Bấm đúp [Play.cmd](Play.cmd), hoặc:

```powershell
powershell -ExecutionPolicy Bypass -File Tools\dev.ps1 start    # rồi mở http://127.0.0.1:8090
powershell -ExecutionPolicy Bypass -File Tools\dev.ps1 stop     # tắt server và database, giữ nguyên dữ liệu
```

Điều khiển: `W A S D` đi lại, `Shift` chạy nhanh, `Space` nhảy, `X` đấm, `C` đổi sang đi bộ, `E` vào nhà, ra ngoài và làm việc tại chỗ đang đứng, `T` nói chuyện với cư dân đứng gần, `B` sửa nhà khi đang ở trong nhà mình, `N` mở quy hoạch, kéo chuột để nhìn, lăn chuột để phóng từ gương mặt lên toàn thành phố, bấm vào tòa nhà để xem địa chỉ. Trên điện thoại: kéo ở góc trái dưới để đi, kéo chỗ khác để nhìn, hai ngón để phóng.

## Cài trên máy mới

Cần Node.js 22 trở lên, và hai bộ công cụ giải nén vào `.runtime` (không cài vào Windows):

- [.NET SDK 10](https://dotnet.microsoft.com/download/dotnet/10.0) bản zip vào `.runtime\dotnet`, hoặc bộ cài thông thường.
- [PostgreSQL 17](https://www.enterprisedb.com/download-postgresql-binaries) bản zip vào `.runtime\pgsql`.

Sau đó chạy `Tools\dev.ps1 setup` một lần: tạo `.env` với mật khẩu ngẫu nhiên, tạo database, build server và client.

## Phát triển

| Việc | Lệnh |
|---|---|
| Sửa giao diện, xem ngay | `Tools\dev.ps1 start`, rồi `npm run dev` trong `WebClient` và mở http://127.0.0.1:5173 |
| Build lại | `Tools\dev.ps1 build` |
| Test server | `Tools\dev.ps1 test` |
| Test client | `npm test` trong `WebClient` |
| Chơi thử tự động trong Chrome hoặc Edge | `node Tools\tests\play.mjs anh- chrome` |
| Các bài chơi thử khác | `tutorial.mjs` (trọn phần hướng dẫn), `home.mjs` (nhà, ngân hàng), `work.mjs` (đi làm), `street.mjs` (xe, cư dân), `phone.mjs` (màn hình cảm ứng); mỗi lúc chạy tối đa hai bài |
| Vào nhà, làm một ca, nhận lương, mua suất ăn | `node Tools\tests\work.mjs anh- chrome` (thêm `phone` để thử khung điện thoại) |
| Xe cộ, dừng xe, hỏi chuyện cư dân | `node Tools\tests\street.mjs anh- chrome` (thêm `phone` để thử khung điện thoại) |
| Xây và sửa nhà | `Tools\dev.ps1 start -BuildSeconds 20`, rồi `node Tools\tests\build.mjs anh- chrome` (thêm `phone` để thử khung điện thoại) |
| Nhà nhiều tầng, kiểu nhà, kim cương, hướng dẫn | `Tools\dev.ps1 start -BuildSeconds 900`, rồi `node Tools\tests\tall.mjs anh- chrome` (thêm `phone` để thử khung điện thoại) |
| Quy hoạch và xây trên đất của mình | `Tools\dev.ps1 start -BuildSeconds 20 -VoteSeconds 25`, rồi `node Tools\tests\plan.mjs anh- chrome` (thêm `phone` để thử khung điện thoại) |
| Thành phố tự lớn lên | `Tools\dev.ps1 start -DaySeconds 2 -BuildSeconds 4 -VoteSeconds 2`, rồi `node Tools\tests\growth.mjs` |
| Nông trại: nhận đất, trồng, thu hoạch, mua đất, xây dựng | `Tools\dev.ps1 start -Play -FarmPace 60`, rồi `node Tools\tests\farm.mjs anh- chrome` (thêm `phone` để thử khung điện thoại). Xem riêng mô hình cây: `npm run dev` rồi mở `/farm.html?c=ca_chua,ho_tieu` hoặc `/farm.html?works` |
| Chân chạm bóng: dẫn, đổi hướng, dừng, sút, đo từng khung hình | `node Tools\tests\touches.mjs anh- chrome` |
| Nhảy, đấm, công an, va chạm xe, gara, thú cưng | `node Tools\tests\streetlife.mjs anh- chrome phone` (hoặc `landscape`, `desktop`; thêm `controls`, `police`, `crash`, `pets` để chạy riêng từng phần). Xem riêng: `npm run dev` rồi mở `/pets.html`, `/vehicles.html?h=2`. Dựng lại mô hình thú cưng: `node Tools\art\build-pets.mjs` |
| Màn hình điện thoại | `node Tools\tests\phone.mjs anh-` |
| Cư dân: công viên, phố, hàng rào | `Tools\dev.ps1 start -Hour 17`, rồi `node Tools\tests\neighbours.mjs anh-` |
| Cư dân tốn bao nhiêu sức server | `Tools\dev.ps1 start -Residents 1000 -Hour 17`, rồi `node Tools\tests\residents.mjs` |
| Tải thời gian thực | `Tools\dev.ps1 start -LoadTest`, rồi `node Tools\tests\crowd.mjs` |
| Sao lưu | `Tools\dev.ps1 backup` |

Email (ví dụ mã đặt lại mật khẩu) được ghi thành tệp trong `.runtime\mail`. Tài khoản thử `test_player1`, `test_player2` dùng mật khẩu `TEST_ACCOUNT_PASSWORD` trong `.env`.

Cấu hình Docker và Nakama cũ vẫn nằm trong `Docker/`, `Tools/realm.ps1`, `Tools/tests/smoke.mjs`; bản web không dùng đến.

## Tài liệu

[Kiến trúc](Documentation/Architecture.md) · [Client web](Documentation/Client.md) · [Đồ họa](Documentation/Graphics.md) · [Database](Documentation/Database.md) · [API](Documentation/API.md) · [Bảo mật](Documentation/Security.md) · [Vận hành](Documentation/Operations.md) · [Tài nguyên và giấy phép](Documentation/Assets.csv)
