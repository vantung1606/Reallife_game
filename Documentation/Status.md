# Trạng thái (25/12/2026)

Game chơi được trong Chrome và Edge: đăng ký, tạo nhân vật, đi lại trong thành phố 3D, gặp và trò chuyện với người khác, tìm địa chỉ, mua và bán đất, đổi trang phục.

## Chức năng

| Hệ thống | Server | Client web |
|---|---|---|
| Tài khoản, phiên, khôi phục mật khẩu | có | có; chưa có đổi mật khẩu trong game |
| Tạo nhân vật: 33 thông số, 10 kiểu tóc, 16 món đồ ban đầu | có | có; sửa ngoại hình sau khi tạo chưa có giao diện |
| Thành phố: 320 lô đất, 318 công trình | có | có; chưa vào được bên trong nhà |
| Đi lại nhiều người, cử chỉ, chat gần | có | có |
| Tìm địa chỉ, chỉ đường, mua, bán, lịch sử, ví | có | có |
| Cư dân NPC | 40 người đi theo lộ trình | có; chưa nói chuyện được |
| Ngày đêm, thời tiết, xe cộ, âm thanh | chưa | chưa |
| Cho thuê, xây dựng, ngân hàng, việc làm, doanh nghiệp, bầu cử, pháp luật, sự kiện | chỉ có bảng | chưa |
| 15 chỉ số nhân vật | lưu được, chưa thay đổi theo lối chơi | chưa hiện |

## Kiểm thử

| Bài | Kết quả |
|---|---|
| Unit test server | 28/28 |
| Integration test, PostgreSQL chạy trực tiếp trên Windows | 49/49 |
| Test client (hình khối nhà, va chạm, dự đoán) | 13/13 |
| Chơi tự động từ đăng ký đến mua đất, hai người | 9/9 trên Chrome, 9/9 trên Edge |
| Khung điện thoại 390×844, giả lập trên máy tính | 4/4 |
| Firefox, Safari, điện thoại thật | **chưa thử** |
| Khôi phục backup bản native | **chưa thử** |
| Độ phủ code | **chưa đo** |

### Tốc độ hình

Máy i5-1035G1, 8 GB RAM, Intel UHD, cửa sổ 1280×720, mức "Vừa", trình duyệt chạy ẩn. Khi người dùng nhìn thấy cửa sổ, số có thể khác.

| Góc nhìn | Khung hình/giây | Lệnh vẽ | Tam giác |
|---|---|---|---|
| Gương mặt | 49–53 | 102–112 | 0,46–0,57 triệu |
| Đường phố | 42–49 | 107–117 | 0,43–0,46 triệu |
| Toàn thành phố | 53–57 | 36 | 0,59 triệu |

Từ lúc mở trang đến màn hình tạo nhân vật: 4–7 giây trên máy chủ cục bộ, gồm cả thời gian kịch bản điền form. Lần đầu tải khoảng 15 MB.

### Thời gian thực

Mỗi mức 8 giây, mọi người đi lại quanh một chỗ, client và server cùng máy.

| Người chơi | Khoảng cách giữa hai lần cập nhật, p95 | Phản hồi thao tác, p95 | Dữ liệu mỗi người | Rớt |
|---|---|---|---|---|
| 1 | 111 ms | 64 ms | 5,0 KB/s | 0 |
| 10 | 112 ms | 65 ms | 7,3 KB/s | 0 |
| 30 | 112 ms | 66 ms | 15,3 KB/s | 0 |
| 50 | 113 ms | 64 ms | 24,1 KB/s | 0 |

API dùng 104 MB RAM khi đo. Chưa thử trên 50 người. Server từ chối người thứ 201; đó là giới hạn đặt sẵn, không phải số đã đo.

## Còn tồn tại

- Mặt nhân vật chưa có biểu cảm và chưa mấp máy khi nói.
- Tóc và quần áo không chuyển động riêng.
- Phím chạy bộ mặc định có dáng khá gấp so với tốc độ.
- Rủi ro bảo mật còn mở: xem Security.md. Chưa nên mở ra Internet.

## Lỗi đáng chú ý đã sửa

- Tìm kiếm có dấu ("Đại lộ") không ra kết quả.
- Đổi chữ hoa/thường trong URL né được giới hạn đăng nhập.
- Phiên Nakama vẫn gia hạn được sau khi đăng xuất hoặc đổi mật khẩu.
- Tạo nhân vật đồng thời có thể làm cạn connection pool.
- Vai trò API có thể mở lại tin bán đã đóng hoặc thêm bút toán vào giao dịch cũ.
