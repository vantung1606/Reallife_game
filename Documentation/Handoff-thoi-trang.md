# Bàn giao: thời trang VIP (dừng 28/12/2026)

Nhánh `claude/thoi-trang-vip`, tách từ `main` 365b27b. Chưa gộp vào `main`.

## Xong
- Lỗi nách, háng quần, cổ áo, cạp quần: `Tools/art/chibi/{body,tailor,cuts,clothes}.mjs`, `WebClient/src/people/assemble.ts`.
- Đo quần áo trên bộ xương thật: `node Tools/art/chibi/fit.mjs [tên]` (67 tư thế). Kết quả trên 44 món cũ: 34 món có màng nách-hông còn 0.
- Tư thế cực hạn để nhìn bằng mắt: `/showcase.html?m=raise,spread&wear=mã,mã/mã,mã&sets=1`.

## Dở dang
- `Tools/art/chibi/luxe.mjs`: 38 mẫu `vip_*` đã dựng ra tệp, CHƯA chụp soi, CHƯA chạy `fit.mjs`, CHƯA có trong game.
- Vật liệu mới (wool, velvet, silk, sequin) trong `material.ts`: CHƯA xem trên màn hình.
- Chưa chạy lại `tsc`, vitest và các bài kiểm thử khác sau các thay đổi này.

## Làm tiếp
1. Soi và đo 38 mẫu, sửa mẫu lỗi.
2. `wardrobe.ts`: thêm `way: 'vip'`, màu, giá (1 kim cương = 2.000 xu). `seed.mjs`: bỏ VIP khỏi 0018 (đã áp dụng, không được đổi), ghi seed mới; sửa `people.test.ts`.
3. Migration mới (từ 0041, kiểm tra số trống): bộ sưu tập, độ hiếm, thời hạn. Server: mua cả bộ một lần, VIP chỉ bán bằng kim cương.
4. Giao diện: cửa hàng VIP, so sánh trước/sau, đặt tên bộ đồ đã lưu. Phòng thử đồ 3D, mua từng món và nạp SePay đã có sẵn, không làm lại.
5. 18 bộ dự kiến: Black Luxury, Old Money, Urban Elite, Nightclub, White Prestige, Executive, Midnight Velvet, Leather Icon, Collegiate, Minimal Line, Sport Luxe, Autumn Trench, Evening, Tweed, Sequin, Di sản (áo ngũ thân), Áo dài gấm, Winter Limited.
6. Sau đó: Admin quản lý model, hướng dẫn theo địa điểm, nightclub, kiểm thử toàn diện.
