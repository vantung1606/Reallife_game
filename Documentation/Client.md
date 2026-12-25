# Thiết kế client 3D (chưa triển khai)

Chưa có dòng code hay tài nguyên 3D nào. Các con số dưới đây là **ngân sách thiết kế ban đầu**, chưa phải kết quả đo.

## Phong cách

Realistic PBR, ánh sáng ban ngày ấm, kiến trúc đô thị Việt Nam đương đại pha tương lai gần. Lightmap và probe nướng sẵn cho phần tĩnh, một đèn hướng thời gian thực có bóng; không dùng GI thời gian thực trên mobile.

## Nhân vật

- Một topology chung cho mỗi dáng cơ thể. Khuôn mặt dùng blend shape, cơ thể dùng scale xương có bù; khóa trùng với `appearance_parameters` trên server.
- Trang phục skin theo cùng bộ xương, che phần da bên dưới để tránh xuyên mesh.
- Humanoid rig, Animator với blend tree, foot IK chỉ ở LOD0.

| LOD | Tam giác | Xương | Animation |
|---|---|---|---|
| 0 | 25.000–35.000 | đủ, có ngón tay và mặt | mỗi khung hình, có IK |
| 1 | 10.000–15.000 | bỏ mặt | mỗi khung hình |
| 2 | 3.000–5.000 | rút gọn | giảm tần suất |
| 3 | 500–1.000 | tối thiểu hoặc impostor | rất thấp |

## Tài nguyên

Nguồn dự kiến phải được kiểm tra giấy phép tại thời điểm tải, và ghi vào `Documentation/Assets.csv`: nguồn, giấy phép, định dạng, tam giác, texture, shader, dung lượng, LOD, trạng thái (`placeholder` hoặc `final`). Tài nguyên không có dòng tương ứng thì không được vào build.

## Camera

Một state machine với tham số zoom liên tục: nhân vật → nhóm/tòa nhà → đường phố → khu vực → toàn thành phố.
Ở mức gần: orbit, sphere-cast chống xuyên tường. Từ mức khu vực: chuyển dần sang bản đồ 3D với HLOD, ẩn nhân vật và thay bằng ký hiệu.

## Streaming và hiệu năng

Mỗi phường là một nhóm Addressables; tải phường hiện tại và phường liền kề. Mục tiêu 30 FPS chuẩn, 60 FPS mức cao trên Redmi K90; chỉ công bố sau khi đo trên máy thật.
