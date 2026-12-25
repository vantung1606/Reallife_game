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

## Hệ thống nhân vật

- `Tools/art/build-characters.mjs` dựng gói nhân vật từ nguồn CC0 (MakeHuman, Mesh2Motion). `lib/detail.mjs` sinh da nổi, bản đồ độ bóng, lỗ chân lông và vải dệt.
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

Nhân vật chi tiết tốn khoảng 1,5 đến 4 ms. Bóng đổ là phần đắt nhất đo được. Gói nhân vật nặng 14,9 MB (trước đó 13,2 MB).

## Xe

Tám xe ngay trước mặt tốn thêm khoảng 2–4 ms mỗi khung hình và 220.000 tam giác (1280 × 720, cùng cách đo). Trang xem xe: `/vehicles.html`, chụp hàng loạt bằng `PAGE=vehicles node Tools/tests/showcase.mjs`.

## Còn thiếu

- Tóc là dải lưới, chưa bay theo gió hay chuyển động. Tóc xoăn ngắn nhìn sát vẫn thấy ô lưới.
- Quần áo chưa có nếp nhăn thay đổi theo tư thế. Chỉ có 22 món.
- Nhà, cây và đường vẫn ở mức cũ; nhà phố nhìn gần còn đơn giản.
- Xe: chưa có hành khách, cửa chưa mở được, mẫu xe do dự án tự dựng nên chưa sắc nét như mẫu quét từ xe thật.
- Kiểu hiển thị Ultra, đổ bóng nhiều tầng và khử răng cưa theo thời gian chưa có.
