# Chạy REALM AutoPost 24/7 trên Railway (tắt máy tính vẫn tự chạy)

Repo `vantung1606/Reallife_game` là **public**, nên **TUYỆT ĐỐI KHÔNG** commit `.env`, `.tokens.json`, `state.json` hay 500 MB video lên GitHub. Toàn bộ bí mật nằm trong **Railway Variables**, còn dữ liệu bền vững & video nằm trong **Railway Volume (`/data`)**.

## 1. Tạo service riêng trên Railway
1. Trong project Railway (tách riêng khỏi service game!), tạo **Empty Service** đặt tên `realm-autopost`.
2. Gắn **Volume** mount tại **`/data`** (khuyên chọn `2 GB` trở lên).
3. Đặt **Root Directory** = `Tools/autopost` (hoặc deploy trực tiếp thư mục `Tools/autopost` bằng `railway up`).
   - File `Dockerfile` và `railway.toml` đã cấu hình sẵn Node 22 + FFmpeg + font tiếng Việt (`fonts-noto-core`, `fonts-dejavu-core`) + healthcheck `/health`.

## 2. Đặt biến môi trường (Railway Variables)
Sao chép từ `Tools/autopost/.env` cục bộ vào **Railway → Variables**:
- `AUTOPOST_PLATFORMS=tiktok` *(xoá trống khi muốn đăng cả FB + TikTok)*
- `AUTO_GENERATE_MIN_QUEUE=4`
- `AUTO_GENERATE_DURATION=28`
- `AUTO_GENERATE_HOURS=12,19`
- `POLL_SECONDS=60`
- `TIKTOK_CLIENT_KEY=...`
- `TIKTOK_CLIENT_SECRET=...`
- `TIKTOK_REFRESH_TOKEN=...`
- `TIKTOK_POST_MODE=inbox` *(đổi sang `direct` + `PUBLIC_TO_EVERYONE` sau khi TikTok duyệt Production)*
- `TIKTOK_PRIVACY_LEVEL=SELF_ONLY`
- *(Tuỳ chọn)* `TELEGRAM_BOT_TOKEN`, `TELEGRAM_ADMIN_CHAT_ID` để báo về Telegram mỗi khi đăng/lỗi.
- *(Tuỳ chọn)* `MEDIA_BASE_URL=https://github.com/vantung1606/Reallife_game/releases/download/autopost-media` để container tự tải các file `.mp4` nguồn về `/data/media/` lần đầu.
- *(Tuỳ chọn)* `AUTOPOST_STATUS_TOKEN=<chuỗi random dài>` để xem `GET /status` với header `Authorization: Bearer <token>`.

## 3. Đưa video nguồn vào cloud (chọn 1 trong 2 cách)
- **Cách A (khuyên dùng — miễn phí, dễ nhất):** vào GitHub repo → **Releases → Draft a new release** → tạo tag `autopost-media` → kéo thả 6 file video nguồn & banner (`REALM_TikTok_*.mp4`, `REALM_Full_Demo_Landscape_3Phut.mp4`, `REALM_Gameplay_ThucTe_Landscape.mp4`, `realm_official_banner.jpg`) → điền `MEDIA_BASE_URL=https://github.com/vantung1606/Reallife_game/releases/download/autopost-media` vào Railway. Container tự tải 1 lần duy nhất vào `/data/media/`.
- **Cách B:** copy thẳng file vào Volume `/data/media/` qua SFTP/Cloudflare R2.

## 4. Tắt lịch cục bộ (để không đăng trùng với cloud!)
Sau khi Railway báo `health` OK và chạy ổn định:
```powershell
powershell -ExecutionPolicy Bypass -File D:\REALM\Tools\autopost\install-schedule.ps1 -Uninstall
```
Từ lúc đó bạn **tắt hẳn máy tính** vẫn tự tạo video & tự gửi TikTok 2 lần/ngày (`12:00` & `19:00`) mãi mãi!

