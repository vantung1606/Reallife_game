# Đồ họa

Kiểm tra ngày 26/12/2026 trên máy phát triển (Intel UHD, i5-1035G1), Chrome, mức Vừa.

## Vì sao người trông như nhựa (trước khi sửa)

| Nguyên nhân | Đã sửa |
|---|---|
| Da chỉ có một ảnh màu, độ bóng đều khắp người | Da nổi lấy từ ảnh da, lỗ chân lông, độ bóng khác nhau ở trán, mũi, môi, thân |
| Ánh sáng tắt đột ngột ở vùng tối của da | Ánh sáng tán trong da: viền tối ấm, tai và ngón tay mỏng sáng lên khi ngược nắng |
| Không có chỗ tối tự nhiên ở hốc mắt, mũi, tai | Độ khuất tính sẵn từ hình cơ thể |
| Tóc như mũ: mép cắt cứng, từng dải sáng khác nhau | Chân tóc nhạt dần, mép mềm, ánh sáng chạy dọc sợi, cả mái tóc nhận sáng như một khối |
| Mắt tối đều, mặt không cử động | Mống mắt sáu tông màu, mí che bóng; 14 chuyển động cơ mặt, 10 tâm trạng, chớp mắt, đảo mắt, mấp máy khi nói |
| Vai, tay áo, tóc gãy góc | Chia lưới và uốn theo pháp tuyến cho nhân vật ở gần |
| Đứng khuỵu gối như nhân vật đối kháng | Duỗi gối trong bước chuyển động tác, bàn chân giữ nguyên chỗ |
| Cư dân na ná nhau | Mỗi cư dân có 24 thông số mặt và dáng riêng |

## Đại tu hướng tả thực (đang làm)

Đích đến: thành phố Việt Nam hiện đại, lấy cảm hứng từ Đà Nẵng. Làm từng hạng mục, soi trong game, rồi mới sang hạng mục sau. Tài nguyên cũ chỉ bỏ khi thứ thay thế đã chạy được.

| Thứ tự | Hạng mục | Hiện trạng trước khi sửa | Cách làm | Tình trạng |
|---|---|---|---|---|
| 1 | Người | Cao hơn 8 đầu như búp bê, một kiểu mặt, tóc như mũ, đồ dính thân | Tỷ lệ 7,7 đầu, 12 kiểu mặt, vóc người theo cân nặng thật, tóc từng lọn, tủ đồ xứ nóng | xong |
| 2 | Ánh sáng, vật liệu | Người đi đêm tối đen, màu ngày hơi xám | Đèn phố chiếu lên người, chỉnh trời, mưa ướt | kế tiếp |
| 3 | Phố và nhà | Nhà ngoại ô kiểu Mỹ, hàng rào gỗ trắng | Nhà ống, mái tôn, cổng sắt, dây điện, biển hiệu | chờ |
| 4 | Cầu Rồng, Ngã Ba Huế | Chưa có | Dựng mới | chờ |
| 5 | Xe | Ô tô cơ bản, chưa có xe máy | Thêm xe máy, nâng chi tiết | chờ |
| 6 | Tối ưu | | Đo lại trên máy bàn và điện thoại | chờ |

## Hệ thống nhân vật

- `Tools/art/build-characters.mjs` dựng gói nhân vật từ MakeHuman và Mesh2Motion. `lib/hair.mjs` mọc tóc từng lọn trên da đầu; `lib/made.mjs` làm nón lá, mũ bảo hiểm, tà áo dài và nếp vải. `lib/detail.mjs` sinh da nổi, bản đồ độ bóng, lỗ chân lông và vải dệt.
- `character/materials.ts`: da, mắt, tóc, vải, da giày. Người ở gần dùng bản đủ chi tiết, người khác dùng cùng cách tính sáng nhưng ít ảnh hơn.
- `character/face.ts`: biểu cảm. Chỉ ghi lại các đỉnh bị cử động, nên không tốn thêm bộ nhớ cho mỗi người.
- `character/refine.ts`: làm tròn đường viền.
- 46 động tác. Mới đưa vào gói: ngủ, dậy, mở cửa, bê đồ, lái xe, viết, nhắn tin, nhặt đồ và nhiều kiểu đi. Phần lớn chưa gắn vào việc gì trong game.

**Trang xem nhân vật:** `/showcase.html`. Sáu người, mười góc nhìn, mười tám động tác, mười biểu cảm, bốn kiểu ánh sáng, chạy bằng đúng mã của game. Chụp hàng loạt: `node Tools/tests/showcase.mjs <ảnh.jpg> <số cột> "v=face&p=1" …`.

## Chi phí đo được

1280 × 720, tỷ lệ 1,0, một trình duyệt, `node Tools/tests/cost.mjs`. Sai số giữa các lần đo khoảng 5 ms.

| Cảnh trước nhà | ms mỗi khung | Lệnh vẽ | Tam giác |
|---|---|---|---|
| Đủ mọi thứ | 28 | 65 | 644.000 |
| Bỏ nhân vật của mình | 27 | 46 | 478.000 |
| Bỏ bóng đổ | 20 | 43 | 402.000 |

Nhân vật chi tiết tốn khoảng 1,5 đến 4 ms. Bóng đổ là phần đắt nhất đo được. Đo trước đợt đại tu. Gói nhân vật nay gồm 4,8 MB hình khối chung và 15,2 MB đồ mặc, tóc tải theo nhu cầu.

## Xe

Tám xe ngay trước mặt tốn thêm khoảng 2–4 ms mỗi khung hình và 220.000 tam giác (1280 × 720, cùng cách đo). Trang xem xe: `/vehicles.html`, chụp hàng loạt bằng `PAGE=vehicles node Tools/tests/showcase.mjs`.

## Nhà, cây và đường

| Trước | Nay |
|---|---|
| Cây có tán hình trái tim, lá to, thân cam | Cành mọc dần về chỗ còn ánh sáng ("space colonization"), thân có gốc loe, lá nhỏ, sáng lên khi ngược nắng, mỗi cây một sắc xanh. Bốn loại, trong đó có cọ ở ven sông. Ba mức chi tiết |
| Bãi cỏ là một tấm ảnh lặp lại | Cỏ thật mọc trong 10 m quanh người chơi, tránh lối đi, nhà và hồ; xa hơn là mặt cỏ có mảng khô, mảng tươi |
| Mặt đường một màu xanh đen | Màu nhựa đường, vết mòn, miếng vá, vết nứt, rãnh thoát nước, song chắn rác, nắp cống |
| Tường sạch đều | Vết bẩn chân tường, vệt nước mưa, chỗ bạc màu |
| Biển hiệu trống, tủ kính tối | 24 tên cửa hàng tự đặt, sáng vào ban đêm; trong tủ kính có kệ hàng; vài phòng kéo rèm |
| Cửa và cánh chớp gần như đen, viên gạch quá to, cửa nhà khởi đầu hở ở giữa | Đã sửa |

Trang thử kiến trúc: `/architecture.html` (chín kiểu công trình và cây, năm góc nhìn, ngày, chiều, đêm). Chụp hàng loạt: `PAGE=architecture node Tools/tests/showcase.mjs`.

Chi phí ở sáu góc nhìn cố định, 1280 × 720, tỷ lệ 1,0, đo một lần trước và một lần sau:

| Góc | Trước (ms) | Sau (ms) | Tam giác sau |
|---|---|---|---|
| Phố hàng quán | 35,3 | 40,4 | 0,70 triệu |
| Biệt thự | 21,3 | 26,1 | 0,67 triệu |
| Công viên từ ngoài | 25,3 | 27,3 | 0,67 triệu |
| Đại lộ buổi chiều | 24,9 | 29,9 | 0,64 triệu |
| Giữa công viên | 28,6 | 31,5 | 0,76 triệu |

Tức là chậm hơn khoảng 2–5 ms mỗi khung. Khi chơi, game tự hạ độ phân giải để bù.

## Chọn chất lượng hình

Điện thoại trong game, mục Cài đặt, phần Hình ảnh. Mã ở `WebClient/src/game/graphics.ts` và `ui/picture.tsx`.

| Mức | Độ phân giải | Bóng đổ | Ảnh bề mặt | Tầm nhìn chi tiết | Người, xe | Cỏ, mưa | Bóng góc khuất |
|---|---|---|---|---|---|---|---|
| Nhẹ máy | 0,75 | 512, gần | nhỏ | 65% | 60% | 50% | không |
| Vừa | 1 | 1024 | vừa | 100% | 100% | 100% | không |
| Đẹp | 1,5 | 2048 | nét | 150% | 140% | 140% | không |
| Cao nhất | 2 | 4096 | nét | 200% | 180% | 180% | có |

- Lần đầu mở game, mức được chọn theo tên chip đồ họa, số nhân và bộ nhớ. Người chơi thấy mức được gợi ý và tự chỉnh từng thanh.
- Độ phân giải không bao giờ vượt quá màn hình thật. "Tự giảm độ nét khi giật" hạ độ phân giải khi dưới 28 hình/giây trong 3 giây và chỉ nâng lại khi dư sức. Mức vừa gây chậm sẽ không được thử lại trong 3 phút, nên hình không đổi liên tục. Mức Rất cao tắt tính năng này.
- Khử răng cưa và cỡ ảnh bề mặt chỉ đổi sau khi tải lại trang; bảng cài đặt có ghi rõ.
- "Người" là khoảng cách vẽ và số người đủ chi tiết ở máy của người chơi. Số cư dân sống trong thành phố do server quyết định, giống nhau với mọi người.

## Đã tối ưu gì ở giai đoạn 8

Đo bằng `Tools/tests/bench.mjs`, mức Vừa, 1280×720, Intel UHD, Chrome chạy ẩn. "1% chậm nhất" là tốc độ của những khung hình tệ nhất.

| Cảnh | Trước: hình/giây (1% chậm nhất) | Sau | Lần khựng trên 60 ms, trước và sau |
|---|---|---|---|
| Trước nhà | 38 (13,6) | 45 (29) | 2, 0 |
| Trung tâm | 44 (19,9) | 44 (19,9), nét hơn (80% thay vì 70%) | 1, 1 |
| Ban đêm | 41 (8,1) | 45 (27) | 7, 0 |
| Đám đông xem nhạc | 34 (12) | 31 (19,9), nét hơn (70% thay vì 50%) | 6, 0 |
| Nhìn từ trên cao | 51 (29) | 44 (29) | 0, 0 |

| Mức | Trước nhà | Trung tâm | Đêm | Đám đông | Từ trên cao |
|---|---|---|---|---|---|
| Nhẹ máy | 52 | 58 | 50 | 35 | 50 |
| Đẹp | 33 | 43 | 41 | 24 | 33 |
| Cao nhất | 15 | 22 | 21 | 16 | 19 |

Mức Đẹp và Cao nhất không dành cho máy này. Bộ nhớ JavaScript 122–180 MB, CPU 3–12 ms mỗi khung: giới hạn là chip đồ họa.

- Khựng khi có người mới xuất hiện là do trình duyệt biên dịch chương trình vẽ. Nay việc đó làm hết trong lúc tải (`game/warmup.ts`).
- Cây ngoài tầm nhìn không còn được vẽ, cây và xe chỉ gửi phần thay đổi lên chip đồ họa.
- Người ở vừa tầm dùng hình đơn giản hơn để đổ bóng. Tam giác ở trung tâm giảm từ 655.000 xuống 468.000, trong đám đông từ 1.431.000 xuống khoảng 900.000.
- Nhà phố nhìn từ xa từng có cửa sổ ở vách bên rồi mất khi lại gần; nay giống nhau ở mọi khoảng cách.

## Còn thiếu

- Tóc là dải lưới, chưa bay theo gió hay chuyển động. Tóc xoăn ngắn nhìn sát vẫn thấy ô lưới.
- Quần áo chưa có nếp nhăn thay đổi theo tư thế. Chỉ có 22 món.
- Kệ hàng trong tủ kính là hình vẽ, không phải đồ vật thật. Phần lớn cửa hàng trên phố lớn chỉ để ngắm. Bụi cây và chậu cây vẫn là lá phẳng cỡ to. Tòa công sở còn đơn điệu.
- Xe: chưa có hành khách, cửa chưa mở được, mẫu xe do dự án tự dựng nên chưa sắc nét như mẫu quét từ xe thật.
- Đổ bóng nhiều tầng, khử răng cưa theo thời gian và hiệu ứng hậu kỳ ngoài bóng góc khuất chưa có.
