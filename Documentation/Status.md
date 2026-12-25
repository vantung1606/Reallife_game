# Trạng thái và báo cáo giai đoạn (25/12/2026)

| Giai đoạn | Trạng thái |
|---|---|
| A. Phân tích, thiết kế | Xong bản đầu |
| B. Docker, database, backend, đăng nhập | Xong, đã kiểm thử |
| C. Unity client | **Chưa bắt đầu**: máy chưa có Unity, Blender, adb |
| D. APK, Redmi K90, FPS | **Chưa bắt đầu**: phụ thuộc C |

## Chức năng

| Hệ thống | Database | API | Client |
|---|---|---|---|
| Tài khoản, phiên, khôi phục mật khẩu | có | có | chưa |
| Nhân vật, ngoại hình, 15 chỉ số, trang phục | có | có; chưa có gameplay làm chỉ số thay đổi | chưa |
| Địa chỉ, tìm kiếm, 320 lô đất | có | có | chưa |
| Mua, bán, lịch sử, chứng nhận đất | có | có | chưa |
| Ví và sổ cái | có | có (xem) | chưa |
| Nối Nakama bằng vé | – | có | chưa |
| Cho thuê, thừa kế, giấy phép xây dựng | chỉ có bảng | chưa | chưa |
| Ngân hàng, lương, vay, doanh nghiệp | chỉ có bảng | chưa | chưa |
| Xã hội, bầu cử, pháp luật, NPC, sự kiện | chỉ có bảng | chưa | chưa |
| Đồng bộ vị trí multiplayer | – | chưa | chưa |

## Kiểm thử

| Bài | Kết quả |
|---|---|
| Unit test | 28/28 |
| Integration test (PostgreSQL và Redis thật) | 42/42 |
| Smoke test trên stack đang chạy | 12/12 |
| Backup, khôi phục sang database riêng | đạt |
| Dữ liệu còn nguyên sau khi restart PostgreSQL, Redis, API | đạt |
| `restore -Force` (thay database đang chạy) | **chưa thử** |
| Độ phủ code | **chưa đo** |

Tải API chỉ đọc, mỗi mức 12 giây, client và server cùng máy (i5-1035G1, 8 GB RAM). Đo trước đợt sửa lỗi bảo mật cuối; chưa đo lại.

| Người dùng ảo | Request/giây | p50 | p95 | p99 | Lỗi |
|---|---|---|---|---|---|
| 1 | 8 | 13 ms | 29 ms | 105 ms | 0 |
| 10 | 78 | 22 ms | 40 ms | 64 ms | 0 |
| 30 | 242 | 19 ms | 45 ms | 61 ms | 0 |
| 50 | 358 | 27 ms | 106 ms | 185 ms | 0 |

Ở mức 50, PostgreSQL dùng khoảng 3 nhân CPU: tìm địa chỉ đang quét toàn bảng. Đây không phải số người chơi tối đa, vì chưa có đồng bộ vị trí.

## Lỗi đáng chú ý đã sửa

- Tìm kiếm có dấu ("Đại lộ") không ra kết quả.
- Đổi chữ hoa/thường trong URL né được giới hạn đăng nhập.
- Phiên Nakama vẫn gia hạn được sau khi đăng xuất hoặc đổi mật khẩu.
- Tạo nhân vật đồng thời có thể làm cạn connection pool.
- Vai trò API có thể mở lại tin bán đã đóng hoặc thêm bút toán vào giao dịch cũ.

## Còn tồn tại

- Log migrate có dòng `Cannot load library libgssapi_krb5.so.2`: driver dò Kerberos, không dùng đến; kết nối vẫn hoạt động.
- Rủi ro bảo mật còn mở: xem Security.md.
- Máy phát triển 8 GB RAM, GPU tích hợp: dễ thiếu RAM khi chạy Unity cùng Docker.
