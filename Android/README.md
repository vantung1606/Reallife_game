# Ứng dụng Android

Vỏ Android mở trang web của game trên toàn màn hình. Game vẫn nằm ở server, nên cập nhật game thì không phải phát hành APK mới; cần mạng mới chơi được.

Vỏ lo những việc trang web trong ứng dụng không tự làm được: xoay ngang khi vào thành phố, lưu ảnh vào `Pictures/Nova City`, phím quay lại (đóng cửa sổ trên cùng, nhấn hai lần để thoát), giữ sáng màn hình, màn báo mất kết nối, mở liên kết ngoài bằng trình duyệt.

## Dựng

Cần JDK 17 trở lên và Android SDK 35 (`ANDROID_HOME`).

```
./gradlew assembleRelease -PnovaServer=https://ten-mien-cua-ban
```

Kết quả: `app/build/outputs/apk/release/app-release.apk`. Bỏ `-PnovaServer` thì ứng dụng hỏi địa chỉ một lần khi mở lần đầu. Mỗi lần phát hành tăng `versionCode`.

## Khóa ký

`key.properties` (không đưa lên git) gồm ba dòng `file=`, `password=`, `alias=`. Mất khóa thì không phát hành được bản cập nhật cài đè lên bản cũ. Không có tệp này thì bản release không được ký và không cài được.

## Kiểm thử

- `node Tools/tests/app.mjs <tiền tố ảnh>` chạy các đoạn mã mà vỏ đưa vào trang, trên game thật trong Chrome.
- Máy ảo Android 14 không tăng tốc: cài được, màn hỏi địa chỉ và màn mất kết nối hiện đúng. Tiến trình web của máy ảo này tự sập (Chrome trên cùng máy cũng vậy) nên **chưa chạy được game bên trong APK**; chưa thử trên điện thoại thật.
