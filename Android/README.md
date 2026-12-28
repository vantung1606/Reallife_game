# Ứng dụng Android

Toàn bộ game (`WebClient/dist`) nằm trong APK. Phần vẽ chạy bằng bộ máy web của điện thoại; chỉ thế giới chung (tài khoản, người chơi khác, tiền) lấy từ server, nên vẫn cần mạng.

- **Cập nhật** (`Store.java`): lúc mở, app đọc `files.json` của server (do `vite.config.ts` ghi khi build), so mã SHA-256 và chỉ tải tệp đã đổi, có thanh tiến độ. Đẩy game mới lên `main` không cần phát hành APK mới. Server chưa có `files.json` thì app dùng tệp trong máy nếu trang đầu giống hệt, không thì lấy hết từ mạng.
- **Hình ảnh**: lần đầu chọn Mượt, Cân bằng hoặc Đẹp; app gợi ý theo RAM. Sau đó đổi trong Cài đặt của game. Trước nhà lúc 13 giờ, Chrome vẽ bằng CPU, 844×390: mức Vừa của web 177 đến 215 ms, 248 lệnh vẽ, 644 nghìn tam giác; Mượt 75 ms, 48 lệnh, 170 nghìn; Cân bằng 129 ms, 77 lệnh, 197 nghìn. Chỉ để so các mức với nhau.
- **Việc của điện thoại** (`MainActivity.java`): xoay ngang trong thành phố, lưu ảnh vào `Pictures/Nova City`, phím quay lại đóng cửa sổ trên cùng (nhấn hai lần để thoát), giữ sáng màn hình, màn mất kết nối.

## Dựng

Cần JDK 17 trở lên và Android SDK 35 (`ANDROID_HOME`).

```
cd WebClient && npm ci && npm run build && cd ../Android
./gradlew assembleRelease
```

Kết quả: `app/build/outputs/apk/release/app-release.apk`. Địa chỉ game (`https://realm.uno`) nằm ở `novaServer` trong `gradle.properties`. Mỗi lần phát hành tăng `versionCode`.

## Khóa ký

`key.properties` (không đưa lên git) gồm ba dòng `file=`, `password=`, `alias=`. Mất khóa thì không phát hành được bản cập nhật cài đè lên bản cũ. Không có tệp này thì bản release không được ký và không cài được.

## Kiểm thử

- `node Tools/tests/app.mjs <tiền tố ảnh>` chạy các đoạn mã mà vỏ đưa vào trang, trên game thật trong Chrome.
- Máy ảo Android 13 không tăng tốc: màn chọn hình ảnh, tải cập nhật (6 tệp đổi trong 841) và màn mất kết nối chạy đúng. Tiến trình web của máy ảo này luôn sập (Chrome trên máy ảo Android 14 cũng vậy), nên **chưa chạy được game bên trong APK**; chưa thử trên điện thoại thật.
