# REALM AutoPost (Facebook Page + TikTok API v2)

Script Node.js nhẹ (**0 thư viện ngoài**, dùng sẵn Node 22) giúp tự động đăng video/ảnh/bài viết theo lịch lên **Facebook Page** (bài thường, ảnh, video feed resumable, Reels) và **TikTok** (Content Posting API v2, tự chia chunk cho video > 60 MB, tự làm mới token, tự báo về Telegram Admin).

## An toàn tích hợp sẵn
- **Không bao giờ đăng trùng:** khóa nguyên tử `(post.id, platform)` trong `state.json` trước khi gọi API.
- **Không tự retry khi kết quả `unknown`** (timeout sau khi đã gửi lệnh đăng) — tránh đăng 2 lần; chỉ đăng lại khi bạn tự kiểm tra kênh và truyền `--allow-duplicate`.
- **Retry từng kênh:** nếu Facebook đăng xong mà TikTok lỗi token, lần chạy sau chỉ thử lại TikTok.
- **Không cắt cụt caption:** từ chối rõ ràng nếu vượt giới hạn (TikTok 2.200 ký tự, Facebook 63.206 ký tự).
- **Bảo vệ token:** `.env`, `state.json`, `.tokens.json` đã nằm trong `.gitignore`.

## 1. Cấu hình biến môi trường

Sao chép `.env.example` thành `.env`:

```powershell
Copy-Item Tools\autopost\.env.example Tools\autopost\.env
```

### A. Facebook Page (`FB_PAGE_ID`, `FB_PAGE_ACCESS_TOKEN`)
1. Vào [Meta for Developers](https://developers.facebook.com/) → tạo App (kiểu Business).
2. Mở **Graph API Explorer**, chọn App của bạn và xin các quyền: `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`.
3. Đổi sang **Long-Lived User Token**, sau đó gọi `GET /me/accounts` để lấy **`id`** (điền vào `FB_PAGE_ID`) và **`access_token`** của Page (điền vào `FB_PAGE_ACCESS_TOKEN`).
   *(Page Access Token lấy từ long-lived user token không tự hết hạn nếu không đổi mật khẩu/thu hồi quyền.)*

### B. TikTok (`TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET`, `TIKTOK_REFRESH_TOKEN`)
1. Vào [TikTok for Developers](https://developers.tiktok.com/) → tạo App, bật **Login Kit** + **Content Posting API** với scope `video.publish` và `video.upload`, thêm Redirect URI `http://127.0.0.1:3456/callback` (khuyên test ở Sandbox + thêm tài khoản TikTok của bạn vào *Target Users* trước).
2. Điền `TIKTOK_CLIENT_KEY` và `TIKTOK_CLIENT_SECRET` vào `.env`, rồi chạy **1 lệnh tự động**:
   ```powershell
   node Tools\autopost\auth-tiktok.mjs
   ```
   Script sẽ tự mở trình duyệt, bắt callback và tự lưu `TIKTOK_REFRESH_TOKEN` vào `.env` + `.tokens.json`.
   *(Nếu app TikTok của bạn dùng Redirect URI `https://...`, chạy `--redirect "https://..."` rồi truyền lại `--code "<URL hoặc code>"`.)*
3. **Lưu ý quan trọng về kiểm duyệt TikTok:**
   - Khi App **chưa qua audit** của TikTok, API chỉ cho đăng ở chế độ riêng tư (`TIKTOK_PRIVACY_LEVEL=SELF_ONLY`) hoặc đẩy vào hộp thư nháp (`TIKTOK_POST_MODE=inbox` — bạn bấm Đăng trên điện thoại).
   - Sau khi TikTok duyệt App, đổi `TIKTOK_PRIVACY_LEVEL=PUBLIC_TO_EVERYONE` để tự đăng công khai hoàn toàn.

### C. Thông báo Telegram (tuỳ chọn)
Điền `TELEGRAM_BOT_TOKEN` và `TELEGRAM_ADMIN_CHAT_ID` để nhận tin báo mỗi khi bài đăng thành công hoặc gặp lỗi.

## 2. Kiểm tra trước khi bật lịch

`queue.json` đã xếp sẵn 7 bài dùng trực tiếp video & banner có sẵn trong `D:\REALM\`. Kiểm tra ngay (không gọi API):

```powershell
node Tools\autopost\autopost.mjs --dry-run
node Tools\autopost\autopost.mjs --status
```

Thử đăng ngay 1 bài:

```powershell
node Tools\autopost\autopost.mjs --post-now day-1-drift-deo-bien
```

## 3. Bật tự động chạy theo lịch

**Cách 1 — Windows Task Scheduler (khuyên dùng, máy khởi động lại vẫn tự chạy):**
```powershell
powershell -ExecutionPolicy Bypass -File Tools\autopost\install-schedule.ps1 -IntervalMinutes 10
```
Gỡ lịch:
```powershell
powershell -ExecutionPolicy Bypass -File Tools\autopost\install-schedule.ps1 -Uninstall
```

**Cách 2 — Chạy nền trực tiếp trong terminal:**
```powershell
node Tools\autopost\autopost.mjs --daemon
```

## 4. Giao diện web xem luồng trực quan (local)

```powershell
node Tools\autopost\dashboard.mjs
```

Mở **`http://127.0.0.1:4177`** để xem trực tiếp:
- Sơ đồ 4 bước (`Video nguồn → Dựng clip 9:16 → Hàng đợi → Kết quả FB/TikTok`).
- Trạng thái kết nối (không lộ token), xem trước video/ảnh ngay trong trang.
- Bấm **`+ Tạo video 9:16`**, **`Kiểm tra (Dry-run)`**, **`Chạy bài đến giờ`**, **`Đăng ngay`**, **`Tạm tắt / Bật lại`**, **`Xoá`**, hoặc dựng clip từ bất kỳ mẫu nào trong 12 mẫu.

## 5. Tự động tạo video dọc 9:16 (FFmpeg + mẫu caption, 0 API key)

Dựng highlight 1080×1920 từ các video demo có sẵn (nền mờ + khung sắc nét + viền vàng + hook chữ tiếng Việt + CTA 6 giây cuối) và tự nối vào `queue.json`:

```powershell
# Xem trước clip sẽ cắt (không render)
node Tools\autopost\make-video.mjs --dry-run

# Tạo 1 video 28 giây và xếp lịch vào cuối queue.json (19:00 ngày kế tiếp)
node Tools\autopost\make-video.mjs --count 1 --enqueue

# Hoặc chạy trực tiếp qua autopost CLI
node Tools\autopost\autopost.mjs --generate 2
```

Muốn **chạy vô hạn tự động** (cạn bài là tự cắt video mới + tự thêm lịch + tự đăng): đặt `AUTO_GENERATE_MIN_QUEUE=2` trong `.env`. Lịch sử clip đã cắt được lưu trong `generated-log.json` để không lặp lại đoạn cũ.

## 5. Chạy unit test

```powershell
node --test Tools\autopost\test\autopost.test.mjs
```

