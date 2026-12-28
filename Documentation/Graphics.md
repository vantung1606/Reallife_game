# Đồ họa

Kiểm tra ngày 27/12/2026 trên máy phát triển (Intel UHD, i5-1035G1), Chrome, mức Vừa.

## Hướng hình ảnh

Từ 26/12/2026 game đổi từ tả thực sang chibi 3D kiểu truyện tranh: người, trang phục, giao diện, rồi tới cảnh vật và các trò tiêu khiển. Làm từng hạng mục, soi trong game rồi mới sang hạng mục sau.

| Thứ tự | Hạng mục | Tình trạng |
|---|---|---|
| 1 | Nhân vật, trang phục, phòng tạo nhân vật | xong |
| 2 | Cảnh vật: cây, nhà, đường, xe, đồ đạc | xong |
| 3 | Câu cá và bộ sưu tập cá | chờ |
| 4 | Bàn chơi bài | chờ |
| 5 | Các trò tiêu khiển khác | chờ |

## Hệ thống nhân vật

- `people/material.ts`: da, vải, len, da thuộc, kim loại dùng chung một chương trình vẽ, mỗi chất có độ bóng, viền sáng và hoa văn riêng. Độ khuất ở nếp gấp được tính sẵn khi dựng hình.
- `people/face.ts`: biểu cảm, chớp mắt, đảo mắt, mấp máy khi nói.
- Mức chi tiết của người chỉnh riêng được trong Cài đặt, không phụ thuộc cây cối, nhà cửa hay bóng đổ.

## Chi phí đo được

1280 × 720, tỷ lệ 1,0, một trình duyệt, `node Tools/tests/cost.mjs`. Sai số giữa các lần đo khoảng 5 ms.

| Cảnh trước nhà | ms mỗi khung | Lệnh vẽ | Tam giác |
|---|---|---|---|
| Đủ mọi thứ | 28 | 65 | 644.000 |
| Bỏ nhân vật của mình | 27 | 46 | 478.000 |
| Bỏ bóng đổ | 20 | 43 | 402.000 |

Bóng đổ là phần đắt nhất đo được. Bảng này đo trước khi đổi sang chibi.

## Xe

Năm mẫu xe đồ chơi: thân tròn, đèn pha như mắt, lưới tản nhiệt như nụ cười, bánh to. Người lái và ghế có thật bên trong. Kích thước trên mặt đất giữ nguyên vì server dùng để tính va chạm; xe chỉ cao hơn để đủ chỗ cho đầu nhân vật. Trang xem xe: `/vehicles.html`, chụp hàng loạt bằng `PAGE=vehicles node Tools/tests/showcase.mjs`.

## Nhà, cây và đường

- Nhà: mái cong viền kem, cửa sổ vòm có bồn hoa, cửa gỗ tròn, chân tường đá. Mỗi cấp nhà của người chơi một dáng, cấp 5 là lâu đài nhỏ.
- Đường: 14 bề mặt vẽ tay thay ảnh chụp, nhẹ hơn (0,3 MB thay vì 1,8 MB). Đèn đường hình đèn lồng, ghế gỗ, thùng rác hình nấm.
- Cây: bốn loại, tán tròn thành cụm, ba mức chi tiết. Phượng nở ba màu.
- Trong nhà: đồ đạc bo tròn, chân gỗ dày, màu tươi; cửa ra vào có ô kính vòm. Chỗ ngồi và chỗ đứng không đổi.
- Từ tầng năm trở lên, bồn hoa và khung cửa dùng hình đơn giản hơn vì không ai lại gần.

Trang thử kiến trúc: `/architecture.html` (các kiểu công trình và cây, năm góc nhìn, ngày, chiều, đêm). Chụp hàng loạt: `PAGE=architecture node Tools/tests/showcase.mjs`.

Đo ngày 27/12/2026 trên máy i5-1035G1, Intel UHD, cửa sổ 1280×720, mức Vừa, Chrome chạy ẩn, mỗi cảnh 12 giây:

| Cảnh | Hình/giây (1% chậm nhất) | Độ phân giải tự chọn | Tam giác | Lệnh vẽ |
|---|---|---|---|---|
| Trước nhà | 36 (20) | 80% | 551.000 | 45 |
| Trung tâm ban ngày | 39 (19) | 60% | 844.000 | 66 |
| Trung tâm ban đêm | 40 (23) | 60% | 845.000 | 64 |

Chậm hơn kiểu cũ (45, 44 và 45 hình/giây ở độ phân giải 80%) vì khối bo tròn cần nhiều tam giác hơn: ở trung tâm 844.000 thay vì 468.000.

## Chọn chất lượng hình

Điện thoại trong game, mục Cài đặt, phần Hình ảnh. Mã ở `WebClient/src/game/graphics.ts` và `ui/picture.tsx`.

| Mức | Độ phân giải | Bóng đổ | Ảnh bề mặt | Tầm nhìn chi tiết | Người, xe | Cỏ, mưa | Bóng góc khuất |
|---|---|---|---|---|---|---|---|
| Siêu nhẹ | 0,6 | tắt | nhỏ | 65% | 50% | không cỏ | không |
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

## Sân bóng, đo ngày 27/12/2026

Cùng cách đo: Intel UHD Graphics, 1280×720, Chrome chạy ẩn, bản đã đóng gói, 8–10 giây mỗi cảnh, trận 5 đấu 5 có người xem.

| Cảnh | Nhẹ máy: trước, sau (1% chậm nhất) | Tam giác | Vừa: trước, sau (1% chậm nhất) | Tam giác |
|---|---|---|---|---|
| Khu sân bóng | 37, 44 (30) | 800.000, 565.000 | 30, 30 (16) | 1.274.000, 1.121.000 |
| Trận ban ngày | 37, 42–48 (24–30) | 853.000, 455.000 | 28, 33 (29) | 1.310.000, 1.034.000 |
| Trận dưới đèn | 35, 41 (27–30) | 838.000, 545.000 | 30, 33 (20) | 1.175.000, 1.063.000 |

**Mục tiêu 60 hình/giây trong trận chưa đạt trên máy này.** Chưa đo trên card đồ họa rời hay điện thoại thật. Hai lượt đo cùng mức chênh nhau khoảng 6 hình/giây.

- Mặt đất thành phố được chia ô, phần ngoài khung hình không vẽ. Chi tiết nhỏ hơn 1,6 m trên mặt đất ẩn khi xa quá 170 m.
- Nhà điều hành, khán đài và hàng rào sân bóng cũng chia mảnh. Ở mức bóng đổ thấp, ghế, cột và đồ nhỏ không đổ bóng.
- Bộ nhớ: sáu trận liên tiếp (`memory.mjs … 6 match`), sau khi dọn rác giữ ở 34 MB, không tăng.

## Tầm nhìn riêng của từng máy (28/12/2026)

Mỗi máy chỉ vẽ những gì trong `Quality.reach` mét quanh người chơi, dù ở xa có ai hay không. Server và người khác không bị ảnh hưởng.

- `Game.see` tính tầm nhìn mỗi khung hình, đặt `camera.far`, truyền `sight` cho thành phố, cây, sân bóng, khu đua xe, nông trại, xe, người. Sương (`Sky.update`) che mép. Nhìn từ trên cao xa gấp ba; khi đua xe, lái xe, đá bóng có mức tối thiểu riêng.
- Mức: Siêu nhẹ 80 m, Nhẹ máy 110, Vừa 260, Đẹp 600, Cao nhất toàn thành phố. Chỉnh riêng ở hàng "Tầm nhìn".
- `Steady` tự hạ từng bậc khi dưới 28 hình/giây trong 3 giây: rút tầm nhìn, rồi tắt bóng đổ và cỏ, rồi mới giảm độ nét. Bậc cuối được nhớ (`realm.relief`).
- `plain` (bề mặt mức Thấp): bỏ vân nổi, phản chiếu, phòng sau cửa kính. Bầu trời vẽ sau cùng nên phần bị che không tốn gì. Mức bóng Thấp vẽ lại bóng mỗi hai khung.

Đo bằng `Tools/tests/areas.mjs`, khung điện thoại, độ nét 0,75, Chrome vẽ bằng CPU (chỉ để so sánh, chưa đo trên điện thoại thật). Mili giây một hình:

| Khu | Trước, Nhẹ máy | Nay, Siêu nhẹ |
|---|---|---|
| Điểm vào game | 260 | 44 |
| Trung tâm | 243 | 38 |
| Đại lộ | 188 | 30 |
| Sân bóng | 163 | 37 |
| Khu đua xe | 202 | 37 |
| Nông trại | 125 | 44 |
| Làng | 258 | 37 |

Nhẹ máy khi chưa tự giảm, ở điểm vào game: 131. Kiểm tra: `Tools/tests/sight.mjs`.

## Tối ưu ngày 28/12/2026 (hình không đổi)

Máy đo không có chip đồ họa, nên không có số hình/giây thật. So bản cũ và bản mới ngay trong cùng một cảnh, từng điểm ảnh.

| Cảnh | Tam giác mỗi hình: cũ, mới | Giá trị màu lệch quá 2 (trên 2.073.600) |
|---|---|---|
| Công viên ban ngày, mức Vừa | 668.000, 607.000 | 307, tối đa 18/255 |
| Chiều muộn, bóng dài, mức Vừa | 941.000, 692.000 | 218, tối đa 30/255 |
| Đám đông, mức Vừa | 773.000, 538.000 | 119, tối đa 24/255 |
| Ban ngày, mức Cao nhất | 1.354.000, 642.000 | 54, tối đa 21/255 |
| Ban đêm, mức Cao nhất | 1.721.000, 1.062.000 | 18, tối đa 16/255 |

Phần lệch chỉ nằm ở viền bóng của người (dáng đơn giản hơn). Giữ bóng và thứ tự vẽ không lệch điểm nào.

- **Bóng đổ** (`world/shade.ts`): bóng của vật đứng yên vẽ một lần rồi giữ lại, mỗi hình chỉ vẽ thêm bóng của người và xe. Vật nào đứng yên thì tự phát hiện, nên thêm vật mới không cần khai báo. Đi cùng `shadowEvery` của mức Thấp. Khi mặt trời đổi góc, người chơi đi xa hoặc nhà cửa thay đổi thì vẽ lại. Người ở gần đổ bóng bằng hình đơn giản hơn (`userData.shade`).
- **Thứ tự vẽ** (`world/order.ts`): vật che nhiều vẽ trước, mặt đất vẽ sau, bầu trời vẽ cuối. Vẽ bằng CPU nhanh hơn 4 đến 9%.
- **Dựng nhà chi tiết** (`world/smith.ts`) chạy ở luồng phụ. Chạy bộ 45 giây qua phố: số hình tốn trên 6 ms từ 8 còn 1. Trình duyệt không có Worker thì dựng tại chỗ như cũ.
- **Vật liệu**: số lần phải tra lại chương trình vẽ mỗi hình từ 18 còn 7. Ảnh phản chiếu bầu trời vẽ vào cùng một ảnh thay vì tạo ảnh mới.
- **Tải**: tệp lớn được nén brotli lúc `npm run build` (`vite.config.ts`), `GameClient.cs` gửi bản nén. Lần vào đầu tiên trên điện thoại từ 10,4 MB còn 4,5 MB.
- **Điện thoại 120 Hz** vẽ 60 hình/giây, trừ khi người chơi chọn không giới hạn (`pace.ts`).
- Bộ nhớ sau 5 vòng vào nhà, mở điện thoại, vào lại thành phố: 24 đến 26 MB, không tăng tiếp; số hình khối đứng ở 355 từ vòng 3.

Đo: `node Tools/tests/perf.mjs <kết quả.json> chrome desktop medium home,centre,crowd,match` (thêm `TOP=1` để biết hàm nào tốn nhất).

**Còn lại:** chưa đo hình/giây, nhiệt và pin trên điện thoại thật hay chip đồ họa thật. Lọc ảnh phản chiếu mỗi 20 giây vẫn làm trong một hình. Đông người vẫn là cảnh nặng nhất vì mỗi người ở gần có 35 đến 42 nghìn tam giác; mức thấp hơn làm hở tóc nên giữ nguyên.

## Còn thiếu

- Tóc dựng bằng `Tools/art/chibi/hair.mjs` và `styles.mjs`. Mỗi vùng (mái, đỉnh, hai bên, gáy) là một tấm liền có rãnh lọn (`Groom.sheet`), không phải nhiều lọn rời, nên đỉnh đầu mượt và không hở. Tấm trên phải cao hơn tấm dưới ít nhất khoảng 1 cm (`lift`), nếu không hai tấm cắt vào nhau. Phần tóc bị che kín được bỏ trước khi giảm lưới (`seen`), nhờ vậy nhìn xa hay đội mũ không lộ đốm tối. Dựng lại: `node Tools/art/chibi/build.mjs toc_`, rồi `pictures.mjs hair-` cho ảnh chọn.
- Còn hạn chế: tóc dài đung đưa theo hai xương sau đầu, chưa va chạm với vai và lưng; ở mức xa nhất, nhìn phóng to vẫn thấy cạnh lưới.
- Quần áo chưa có nếp nhăn thay đổi theo tư thế.
- Kệ hàng trong tủ kính là hình vẽ, không phải đồ vật thật. Phần lớn cửa hàng trên phố lớn chỉ để ngắm.
- Xe: chưa có hành khách, cửa chưa mở được.
- Đổ bóng nhiều tầng, khử răng cưa theo thời gian và hiệu ứng hậu kỳ ngoài bóng góc khuất chưa có.

## Quần áo: dựng, đo và soi

Mẫu cắt nằm trong `Tools/art/chibi`: `clothes.mjs` là đồ thường, `luxe.mjs` là đồ VIP. Mỗi món là một khối đo theo khoảng cách tới thân người ở tư thế buông tay, rồi được dựng thành lưới và gắn xương.

**Lỗi dính nách** đến từ đó: vải dày hơn nửa khe giữa tay và hông thì hai mặt vải nhập làm một. Sửa ở ba chỗ:
- `armhole` và `crotch` trong `tailor.mjs` chừa khe thật dưới nách và giữa hai ống quần.
- `sleeveReach` trong `body.mjs` quyết định vải nào thuộc tay áo.
- `clothAt` trong `body.mjs` chia trọng số theo từng bên, chỉ hòa vào nhau sát lỗ nách.

**Quy trình cho một món mới**
1. Viết mẫu, chạy `node Tools/art/chibi/build.mjs <tên>`.
2. `node Tools/art/chibi/fit.mjs <tên>` đo trên bộ xương thật ở 67 tư thế. `web` (vải nối tay với hông) và `left` (tay áo không theo tay) phải bằng 0. Công cụ kết thúc bằng mã lỗi 1 nếu không đạt.
3. Soi bằng mắt: `/showcase.html?m=raise,spread,bow,sprint,sit&sets=1&u=0,0.5&v=front&wear=<món,món>/<món,món>`. Phép đo không thấy hết: chân xuyên váy, mảnh vải lơ lửng và cổ áo rách chỉ lộ khi nhìn.
4. Thêm vào `wardrobe.ts`, chạy `seed.mjs` và `pictures.mjs`.

Chất liệu nằm trong `material.ts`: màu, độ nhám, kim loại và vân nổi được tính trong shader, không dùng tệp ảnh. Đồ VIP có thêm len dạ, nhung, lụa và kim sa.
