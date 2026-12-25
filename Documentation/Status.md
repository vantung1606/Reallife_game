# Trạng thái (25/12/2026)

Game chơi được trong Chrome và Edge: đăng ký, tạo nhân vật, đi lại trong thành phố 3D, gặp và trò chuyện với người khác, tìm địa chỉ, mua và bán đất, đổi trang phục, vào trong nhà, đi làm nhận lương, qua đường có xe chạy, hỏi chuyện cư dân.

## Chức năng

| Hệ thống | Server | Client web |
|---|---|---|
| Tài khoản, phiên, khôi phục mật khẩu | có | có; chưa có đổi mật khẩu trong game |
| Tạo nhân vật: 33 thông số, 10 kiểu tóc, 16 món đồ ban đầu | có | có; sửa ngoại hình sau khi tạo chưa có giao diện |
| Thành phố: 320 lô đất, 318 công trình | có | có; vào được một phòng ở tầng trệt của mỗi công trình, chưa có tầng trên và phòng thứ hai |
| Đi lại nhiều người, cử chỉ, chat gần | có | có |
| Tìm địa chỉ, chỉ đường, mua, bán, lịch sử, ví | có | có |
| Cư dân NPC | 40 người: 30 đi theo lộ trình, 10 đứng quầy trong công trình công cộng | có; hỏi được 5 chủ đề, câu trả lời lấy từ dữ liệu thật (việc đang tuyển, đất đang bán, chỗ ăn), nhớ người đã gặp. Câu chữ viết sẵn, không phải AI |
| Xe cộ: 160 xe con, xe tải, xe buýt; đèn giao thông, dừng trạm, nhường người đi bộ, bấm còi | có | có; chưa lái được, chưa lên được xe buýt, chưa có xe máy |
| Việc làm: 8 nghề, làm từng việc tại chỗ, lương, thuế, bậc nghề, tối đa 12 ca mỗi ngày | có; mọi nghề đều do thành phố thuê | có |
| Ăn và nghỉ hồi thể lực | có; chỉ ngủ được ở nhà mình | có |
| Ngày đêm: một ngày dài 48 phút thật, đèn đường, cửa sổ sáng đèn, trăng sao | có | có |
| Âm thanh tổng hợp: bước chân, gió, tiếng phố, chim, dế, nút bấm | không cần | có; chưa có nhạc, chưa nghe thấy bước chân người khác |
| Thời tiết | chưa | chưa |
| Cho thuê, xây dựng, ngân hàng, doanh nghiệp, bầu cử, pháp luật, sự kiện | chỉ có bảng | chưa |
| 15 chỉ số nhân vật | thể lực, kinh nghiệm nghề và kỹ năng liên quan đến nghề thay đổi khi chơi; các chỉ số khác chưa | mới hiện thể lực và bậc nghề |

## Kiểm thử

| Bài | Kết quả |
|---|---|
| Unit test server | 42/42 |
| Integration test, PostgreSQL chạy trực tiếp trên Windows | 58/58 |
| Test client (hình khối nhà, nội thất và xe, đèn giao thông, va chạm, dự đoán, ánh sáng trong ngày) | 24/24 |
| Chơi tự động từ đăng ký đến mua đất, hai người | 11/11 trên Chrome và Edge |
| Vào bệnh viện, làm hai việc, nhận lương, ra phố, vào quán mua suất ăn | 11/11 trên Chrome, Edge và khung điện thoại giả lập |
| Xe chạy và dừng trước người chơi, hỏi chuyện cư dân, chỉ đường | 9/9 trên Chrome, Edge và khung điện thoại giả lập |
| Mô phỏng 20 phút với 160 xe | không va chạm, không vượt đèn đỏ, không kẹt cứng (nằm trong unit test) |
| Khung điện thoại 390×844, giả lập trên máy tính | 4/4 |
| Firefox, Safari, điện thoại thật | **chưa thử** |
| Khôi phục backup bản native | **chưa thử** |
| Độ phủ code | **chưa đo** |

### Tốc độ hình

Máy i5-1035G1, 8 GB RAM, Intel UHD, cửa sổ 1280×720, mức "Vừa", trình duyệt chạy ẩn. Khi người dùng nhìn thấy cửa sổ, số có thể khác.

| Góc nhìn | Khung hình/giây | Lệnh vẽ | Tam giác |
|---|---|---|---|
| Gương mặt | 60 (độ phân giải 68%) | 127 | 0,62 triệu |
| Đường phố | 57 (75%) | 112 | 0,43 triệu |
| Toàn thành phố | 60 (75%) | 36 | 0,59 triệu |
| Đường phố ban đêm, vừa vào game | 38 | | |
| Đường phố có xe chạy | 36 (100%), 27–30 khi nhìn dọc phố dài (77–88%) | 96–135 | 0,43–0,57 triệu |
| Trong bệnh viện | 48–59 qua ba lần đo (97%) | 49–98 | |

Game tự giảm độ phân giải khi dưới 28 hình/giây và tăng lại khi dư sức; tỷ lệ trong ngoặc là mức lúc đo.

Từ lúc mở trang đến màn hình tạo nhân vật: 4–7 giây trên máy chủ cục bộ, gồm cả thời gian kịch bản điền form. Lần đầu tải khoảng 15 MB.

### Thời gian thực

Mỗi mức 8 giây, mọi người đi lại quanh một chỗ, client và server cùng máy.

| Người chơi | Khoảng cách giữa hai lần cập nhật, p95 | Phản hồi thao tác, p95 | Dữ liệu mỗi người | Rớt |
|---|---|---|---|---|
| 1 | 110 ms | 64 ms | 7,0 KB/s | 0 |
| 10 | 111 ms | 65 ms | 10,0 KB/s | 0 |
| 30 | 112 ms | 66 ms | 17,6 KB/s | 0 |
| 50 | 112 ms | 68 ms | 25,0 KB/s | 0 |

Riêng việc vẽ xe tốn khoảng 2–4 ms mỗi khung hình trên máy này. API dùng 110 MB RAM khi đo. Chưa thử trên 50 người. Server từ chối người thứ 201; đó là giới hạn đặt sẵn, không phải số đã đo.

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
