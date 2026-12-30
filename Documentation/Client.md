# Client web

Three.js 0.188, TypeScript, Vite, Preact cho giao diện. Mã nguồn: `WebClient/src`.

| Vì sao | |
|---|---|
| Three.js thay vì Babylon.js | Nhẹ hơn; thành phố cần vật liệu và lưới tự viết, không cần engine trọn gói |
| Không dùng React Three Fiber | Vòng lặp game chạy mỗi khung hình, không nên đi qua React |
| Preact chỉ cho giao diện | Bảng và form là DOM thật: gõ tiếng Việt, bàn phím và trình đọc màn hình hoạt động bình thường |

## Nhân vật (`src/people`)

Mọi người trong game là chibi 3D cao khoảng 2,8 đầu. Thân người dựng từ mẫu "Chibi Base Body" (CC-BY-4.0, ghi nguồn ở `/credits.html`), nắn lại tỷ lệ, bàn tay, bàn chân và gắn bộ xương riêng. Tóc, quần áo, giày, mũ, phụ kiện do dự án tự dựng.

- `Tools/art/chibi/build.mjs [tên…]` dựng mọi hình khối và ghi vào `WebClient/public/assets/chibi`: `body.mjs` là thân và xương, `styles.mjs` là các kiểu tóc, `cuts.mjs` và `clothes.mjs` là mẫu cắt quần áo, `things.mjs` là phụ kiện, `props.mjs` là đồ trong vườn của phòng tạo nhân vật. Mỗi món có ba mức chi tiết; mức gần nhất nằm trong tệp `.near.bin` và chỉ tải khi cần.
- `Tools/art/chibi/pictures.mjs [tên…]` chụp ảnh nhỏ của từng món bằng chính mô hình trong game (trang `pictures.html`, cần Vite đang chạy ở cổng 5199).
- `wardrobe.ts` là danh sách tóc và quần áo, `look.ts` là các thông số ngoại hình cùng giới hạn. `Tools/art/chibi/seed.mjs` sinh ra `Database/Seeds/0018_chibi_people.sql` từ hai tệp này; `tests/people.test.ts` báo lỗi khi hai bên lệch nhau.
- `face.ts` và `face-shader.ts` vẽ mắt, mày, mi, miệng, má hồng thẳng trên mặt bằng shader nên đổi biểu cảm và chớp mắt không cần thêm hình khối.
- `motions.ts` chứa các động tác tự viết (đứng, đi, chạy, nhảy, vẫy tay, ăn mừng, múa, ngủ, ngồi, làm việc…), `pose.ts` áp vào xương. Tốc độ bước khớp với quãng đường đi được.
- `dress.ts` ghép người với đồ mặc: phần da bị che kín thì không vẽ, tóc nép lại dưới mũ.
- `studio/` là phòng tạo nhân vật (vườn, ánh sáng, máy quay), `ui/creator/` là giao diện, dùng cho cả lúc tạo nhân vật và lúc mở tủ quần áo trong nhà.
- Trang `showcase.html` (chỉ khi phát triển) vẽ một người bất kỳ để soi.

## Thành phố (`src/world`)

- Vị trí đường, lô đất và chân đế nhà lấy từ `GET /world/map`, cùng dữ liệu server dùng để tính va chạm.
- Nhà được dựng bằng mã theo kiểu và số ngẫu nhiên cố định của từng thửa (`buildings.ts`, `facade.ts`): cửa sổ có chiều sâu, ban công, điều hòa, mái ngói, cột đá.
- Mỗi nhà có bản nhẹ luôn hiển thị (một `BatchedMesh` cho cả thành phố, cửa sổ tính trong shader) và bản đầy đủ chỉ dựng quanh người chơi, mỗi khung hình tối đa một nhà, đi xa thì giải phóng.
- Một vật liệu dùng chung với mảng texture: một tòa nhà là một lệnh vẽ. 14 bề mặt do `node Tools/art/chibi/surfaces.mjs` vẽ ra; cây do `node Tools/art/chibi/trees.mjs`.
- `world/story.ts` là bộ đồ nghề chung của kiểu truyện tranh: mái cong, cửa vòm, bồn hoa, bụi cây, tháp chuông. Nhà, đường, đồ đạc đều dựng từ đó.
- Xe: `cars/pod.ts` là vỏ tròn có cửa sổ bo góc, đèn mắt, lưới tản nhiệt hình nụ cười; `cars/toy.ts` là từng mẫu xe. Cây, đèn, ghế dùng instancing.

## Sông, cầu và đồng ruộng

- Server tính đường đi của sông và suối (`Waterway.Between`), cầu và chồng container, gửi cùng bản đồ (`waters`, `bridges`, `stacks`). Những dải chặn người ở mép nước nằm trong `walls`, nên hai bên va chạm giống nhau mà không cần luật riêng.
- `water.ts` khoét nước ra khỏi mặt đất (`cut`); `middle` phải khớp `Waterway.Middle`. `river.ts` vẽ mặt nước, bờ kè, bờ đất, cầu, rồng, container và cẩu.
- `fields.ts` vẽ ruộng; mỗi thửa giữ một loại lúa theo mã lô. Lúa quanh người chơi là thêm hai bản của `Grass`, theo mức "Cỏ" trong cài đặt đồ họa.
- `Ward.look` (`city`, `village`, `fields`, `new`, `works`) quyết định vỉa hè lát đá hay đường đất, có dừa hay cây phố.

## Nhà của người mới (`cottage.ts`)

Server gửi kiểu nhà cho mọi lô trống, nhưng nhà chỉ được dựng khi lô có chủ: danh sách nhà nằm trong tin `hello`, nhà mới lên thì có tin `home` (`City.showHome`, `Collision.add`). Phòng có vách ngăn: `partitions` và `doorways` được dựng riêng để ẩn khi chắn giữa camera và người chơi.

## Bảy cấp nhà và bản vẽ (`src/world/homes.ts`, `src/build`)

- `homes.ts` dựng ngoại thất từng cấp; `HOME_SHAPES` phải khớp `WorldMap.Raise`. Khi đang nâng cấp, nhà có giàn giáo. Xem mọi cấp và kiểu: `/architecture.html`.
- `styles.ts` là 12 kiểu nhà, mỗi kiểu một hàm dựng được từ một tới năm tầng; số thứ tự phải khớp `home_styles`. Thêm kiểu: thêm hàm, thêm dòng bằng migration mới.
- `plan.ts` kiểm tra bản vẽ và phải cho cùng kết quả với `HomePlan.cs`: cả hai đọc chung `tests/plan.json`. **Đổi luật thì đổi cả hai.** Server luôn kiểm tra lại và tự tính giá.
- `draft.ts` giữ bản nháp, hoàn tác và giá; `session.ts` nối bản nháp với cảnh 3D; `stage.ts` dựng cảnh; `src/ui/build.tsx` là bảng bên cạnh.
- `src/ui/house.tsx` là các trang Kiểu nhà, Nâng tầng, Tiến độ. `SpeedUp` dùng chung cho nhà mình và công trình trên đất mình.
- `src/ui/guides.ts` là lời của các hướng dẫn, `coach.tsx` vẽ vòng sáng quanh phần tử có `data-coach` và trang Sổ tay. Mã hướng dẫn phải có trong `GuideBook.Codes`; `styles.test.ts` báo lỗi khi hai bên lệch nhau.
- Bản nháp nằm trong localStorage cho tới khi trả tiền hoặc bấm Bỏ bản vẽ.

## Quy hoạch (`src/city`, `src/ui/city.tsx`)

- `rules.ts` phải cho cùng kết quả với `LandRules.cs`: cả hai đọc chung `tests/land.json`. **Đổi luật thì đổi cả hai.**
- `planner.ts` giữ phương án đang vẽ, mẫu xem trước và lớp màu trên bản đồ. Mẫu xem trước đi qua đúng `buildLot` mà thành phố dùng, nên thứ nhìn thấy là thứ sẽ mọc lên. Mỗi thay đổi là một bước hoàn tác được (`drafts.ts`); một lần kéo thanh trượt hay kéo nhà chỉ tính một bước. Bản vẽ dở nằm trong trình duyệt, khóa `realm.townplan.<mã lô>`, và chỉ mất khi bấm "Thôi" hoặc đã khởi công.
- `world/sites.ts` dựng công trường theo tiến độ. `city.ts` thay từng lô mà không dựng lại cả khu.

## Cửa sổ (`src/ui/window`)

Mọi cửa sổ đi qua một khung và một bộ quản lý. **Không tự dựng popup mới**: dùng `Window`, hoặc `useLayer` cho thứ nhỏ không có khung.

- `manager.ts`: mỗi lúc một cửa sổ. `page` là trang trong Quản lý, `card` nói về một người, thửa đất hay nơi đang đứng, `dialog` là câu hỏi phải trả lời trước. Mở cái mới thì cái cũ đóng; cái đã thu nhỏ chờ thành thẻ (`Chips`).
- `window.tsx`: từ dưới lên khi điện thoại dựng dọc, bên cạnh khi nằm ngang, ở giữa trên máy tính (kéo bằng tiêu đề, đổi cỡ ở góc). Tiêu đề, nút đóng, tab và hàng nút dưới đứng yên, chỉ phần giữa cuộn.
- Không có lớp phủ sau cửa sổ. Chạm ra ngoài đi thẳng vào khung cảnh, `Input` hỏi `Windows.outside()`. Đang gửi tiền hoặc có chữ chưa gửi trong form thì cửa sổ chỉ rung, không đóng.
- Cửa sổ mở thì cần điều khiển nghỉ (`input.lock = 'stick'`), camera vẫn xoay được; hộp hỏi thì khóa cả hai. Đóng là trả lại hết.
- `states.tsx`: đang tải, lỗi, không có gì.
- `workplace.tsx`: một cửa sổ cho mọi nơi làm việc. Lần đầu vào thì tự mở, lần sau chỉ hiện thẻ.
- Kiểm tra: `tests/windows.test.ts` và `node Tools/tests/windows.mjs <ảnh-> [390x844]`.

## Quản lý, trước là điện thoại (`src/ui/phone.tsx`)

Mỗi ứng dụng là một component trong `Window`. Chỉ thêm biểu tượng khi ứng dụng đã làm được việc thật.

## Việc làm, nhu cầu và túi đồ

- `ui/task.tsx` là thẻ việc: chạm để chọn, đủ số món thì tự gửi. Sai thì phần đúng vẫn sáng. Đi khỏi chỗ làm thì thẻ đóng.
- `ui/goods.tsx` gồm vạch nhu cầu trên màn hình, túi đồ và quầy bán hàng trong điện thoại. Phím I mở túi.

## Nội thất

`furniture.ts` chứa mẫu đồ vật, `interior.ts` dựng tường, cửa sổ và va chạm của phòng. `RoomCollision` phải giống `Interior.Resolve` trên server. `floors.ts` vẽ cầu thang, lỗ sàn, thang máy và sân thượng; `ui/lift.tsx` là bảng chọn tầng. Xem nhanh một phòng khi phát triển: trang preview với `?room=<mã lô>&side=-1&hour=21`.

## Xe cộ

Năm mẫu xe: sedan, hatchback, SUV, xe tải nhỏ, xe buýt. Hình khối do `src/world/cars` dựng, rồi `node Tools/art/build-vehicles.mjs` đóng thành `public/assets/world/vehicles.bin` (1,8 MB). **Sửa hình xe thì phải chạy lại lệnh này.** Kích thước phải khớp `Traffic.Kinds` trên server; sedan và hatchback là cùng một loại với server.

| Khoảng cách | Vẽ gì |
|---|---|
| dưới 15 m | 21.000–32.000 tam giác: nội thất, đèn, biển số |
| 15–65 m | 8.000–10.000 tam giác, vẫn có kính, bánh và đèn |
| xa hơn | một khối cho mỗi loại (`vehicles.ts`) |

- Đèn phanh và xi nhan theo tín hiệu server gửi (`Vehicle.Lamps`: 1 trái, 2 phải, 4 phanh).
- Thân xe chúi khi phanh, nghiêng khi rẽ, bánh trước xoay theo hướng đi.
- Người lái là nhân vật thật của game, tối đa bốn người cho các xe gần nhất trong 24 m.
- Mỗi đỉnh chỉ lưu số vật liệu; màu, độ nhám và loại đèn nằm trong `LOOKS` (`shell.ts`).

Trang xem xe: `/vehicles.html`. `pushOut` và `signalAt` phải giống bản trên server. Xem trên phố: `city.html?cars=1&yaw=2`.

## Lái xe (`src/game/driving.ts`)

`step` phải giống `DrivenCar.Step` trên server. Hai bên cùng so với một file `WebClient/tests/drive.json`; đổi cách lái thì xóa file đó và chạy lại unit test server để tạo bản mới.

- `Driving` dự đoán xe của chính người chơi và sửa theo `c` trong snapshot. Xe người khác vẽ trễ 0,18 giây như người đi bộ.
- Đầu vào gửi qua tin `i` giống khi đi bộ: `x` là vô lăng, `z` là ga hoặc phanh, `p` bằng 2 là phanh tay. Thiếu tin quá 0,3 giây thì server phanh xe.
- Người ngồi trong xe là nhân vật thật, đặt vào ghế bằng `sitInCar` (`cars/drivers.ts`).
- Bảng lái: `src/ui/drive.tsx`. Vô lăng và bàn đạp chỉ hiện trên màn hình cảm ứng.
- Phím: `V` đổi góc máy, `H` còi, `L` khóa, `E` lên xuống.
- Lá cây nằm giữa máy quay và người chơi tự mờ đi (`seeThrough` trong `trees.ts`).
- Chỗ đỗ cạnh nhà: `driveway` (`cottage.ts`) phải khớp `WorldMap.DriveX`; hàng rào `fences` phải khớp `WorldMap.Fence`; lối vào công viên `parkGate` (`streets.ts`) phải khớp `WorldMap.ParkGate`.

## Máy quay (`src/game/camera.ts`)

Bốn kiểu nhìn: theo sau (mặc định), mắt nhân vật (`V`), điện ảnh (`K`), bay trên thành phố (`G`). Lăn chuột hết cỡ vào gần cũng chuyển sang mắt nhân vật. Khi bay, nhân vật đứng yên và phím đi lại dùng để di chuyển máy quay. Gặp tường, máy quay lại gần ngay; hết tường thì lùi ra từ từ. Trong phòng, mọi kiểu nhìn đều bị giữ bên trong tường.

Tùy chỉnh nằm ở Điện thoại → Cài đặt, lưu trong trình duyệt (`camera-settings.ts`, khóa `realm.camera`); giá trị hỏng hoặc ngoài khoảng được thay bằng mặc định. Khi ngồi xe có bốn góc riêng (`CAR_VIEWS`). Khi sửa nhà có chế độ `build`: xoay, phóng, trượt, nhìn nghiêng, từ trên và ngang. Kiểm tra trong game: `node Tools/tests/camera.mjs <ảnh->`.

## Di chuyển và mạng (`src/game`, `src/net`)

Client dự đoán bước đi bằng cùng quy tắc va chạm với server (`collision.ts` ↔ `WorldMap.Resolve`), rồi sửa theo vị trí server trả về. **Sửa một bên phải sửa cả hai.** Người khác được vẽ trễ 0,18 giây giữa hai vị trí đã biết.

- `route.ts` tìm đường đi bộ, chia nhỏ theo khung hình để không khựng; `autopilot.ts` đi theo đường đó và tìm lại khi bị chắn.
- `pick.ts` cho biết ngón tay chạm vào ai hoặc vật gì.
- `net/files.ts` tải tệp có thử lại; `net/socket.ts` nhận ra đường truyền chết mà không đóng. Cách xử lý mất mạng: Mobile.md.

## Hiệu năng

Bốn mức chất lượng và từng mục riêng trong Cài đặt (`graphics.ts`), cùng lựa chọn giữ đều 30 hình/giây (`pace.ts`). Độ phân giải tự giảm khi dưới 28 khung hình/giây và tự tăng lại khi còn dư. Số đo và cách đo: Graphics.md.

## Biển, câu cá, âm thanh

- `fishing/`: cần, dây, phao, 24 mô hình cá, ảnh cá; `ui/fishing/`: thanh căng dây, thẻ cá, sổ cá, quầy, xếp hạng.
- `football/`: sân, cỏ, lưới, khu nhà, bóng, đồ đá bóng, động tác, máy quay, hiệu ứng; `session.ts` là cửa vào duy nhất cho phần còn lại của game. `ui/football/`: vào sân và phòng chờ, cửa hàng, thử đồ, phòng chờ, màn hình trận đấu, kết quả, lịch sử.
- `world/coast.ts`: bờ cát và sóng; `world/offing.ts`: đảo, hải đăng, thuyền ở xa; `world/piers.ts`: cầu câu.
- `game/speaker.ts` giữ cho tiếng luôn bật trên điện thoại; `game/audio.ts` tạo từng tiếng. `Tools/tests/sound.mjs` đo tiếng thật ngay trước khi ra loa.

## Chỉ đường và địa điểm (`src/nav`, `src/ui/nav.tsx`)

GPS và taxi đọc chung một sổ địa điểm. **Không lấy tâm lô đất làm điểm đến**, và không tự tính cửa ở từng trang.

- Server: `World/Places.cs`. `EntranceResolver` tìm cửa hoặc cổng từ hướng mặt tiền đã có lúc quy hoạch (`Building.Facing`), `DropoffResolver` tìm chỗ taxi dừng trên vỉa hè trước mặt tiền và các chỗ dự phòng, `SafePosition` kiểm tra đất trống, ngoài lòng đường, đi bộ được tới cửa. `PlaceRegistry` giữ kết quả, chỉ tính lại khi thửa đất đổi. `GET /world/places` gửi cho trình duyệt.
- Taxi: `POST /characters/{id}/travel/taxi` nhận `place` (mã thửa đất, `stand-0`, `pier-0`, `sports`, `racing`), không nhận tọa độ. `stop` chọn một trong các chỗ dừng của server, vì ghế và cây chỉ trình duyệt biết.
- `places.ts` bản phía trình duyệt; `resolveTarget` (ui/map.tsx) đổi mọi đích thành cửa vào. Đích là đúng một điểm (xe đang đỗ, sự cố, luống rau) thì đặt `exact: true`.
- `graph.ts` mạng lưới đường và A*; `planner.ts` thêm đoạn từ chỗ đứng ra đường và từ đường vào cửa; không có đường thì trả `null`, không bao giờ vẽ đường thẳng. `navigator.ts` theo dõi, báo rẽ, tìm lại đường (lệch 11 m đi bộ hoặc 13 m lái xe quá 1 giây, cách nhau ít nhất 2,5 giây). `ribbon.ts` vẽ vạch trên mặt đất.
- Kiểm tra: `tests/nav.test.ts` chạy trên thành phố thật trong `tests/city.json.gz` (ghi lại bằng `node Tools/tests/citymap.mjs`), `TravelTests.cs`, `node Tools/tests/ways.mjs <ảnh-> chrome phone|desktop`.

HUD trên điện thoại cố ý nhỏ (mục "Small" cuối `mobile.css`): thanh trên cao 32 px, thanh dưới 38 đến 42 px, nút tròn 38 px, bảng ô đất rộng 164 px. Vùng chạm rộng hơn hình nhờ `::after`. Thêm bảng mới thì giữ cỡ này.

## Đấm, công an, xe hỏng, thú cưng (`src/game/street.ts`, `src/pets`)

- `ui/mobile/press.ts`: nút tác dụng ngay khi ngón tay chạm và nhớ ngón nào đang giữ. Không dùng `onClick` cho nút phải bấm lúc tay kia giữ cần, vì trình duyệt không gửi `click` cho ngón thứ hai.
- `Street` nhận mọi tin của phần này và giao cho `Character.strike`, `TrafficView.dent`, `Wreck` (khói, bụi, mảnh vỡ), `StreetSound` (còi hụ, động cơ, tiếng đấm, tiếng thú, đều tổng hợp bằng Web Audio).
- Vết móp, trầy, kính nứt, đèn vỡ và sọc xe công an nằm trong shader của `cars/material.ts`, đọc từ thuộc tính `dentState` của từng xe, nên không thêm lệnh vẽ.
- Thú cưng: `sculpt.ts` và `breeds.ts` nặn hình, `Tools/art/build-pets.mjs` ghi ra `pets.bin` (4,1 MB, chỉ tải khi có thú cưng cần vẽ), `pet.ts` cho chuyển động. Chân đi theo quãng đường thật. `tests/streetlife.test.ts` kiểm tra mười hình khác nhau và không lún đất.
- `PetStage` vẽ thú cưng trong menu bằng chính renderer của game, mỗi khung hình một ô.

## Trạm xăng và bến xe (`src/stations`)

- Bản vẽ ở server: `PetrolGround`, `BusGround`, gửi trong `GET /world/map` mục `petrol` và `bus`. `plan.ts` giữ các luật dùng chung hai bên (`atPump`, `waitFor`), lối xe vào, cây và đèn; `place.ts` dựng hình và người đứng quầy. Đổi chỗ một món thì chạy `StationTests` (xe to nhất phải tới được mọi cột bơm, người phải tới được mọi quầy).
- Biển trạm ở xa không được nằm trên đường đi bộ (mép đường + 3 m), nếu không `nav.test.ts` sẽ báo đường đi xuyên vật cản.
- Tin nhắn từ server: `fuel` (`left`, `range`, `filling`), `bus` (`state`: `wait`, `ride`, `there`, `missed`, `off`). Hết xăng thì server gửi `tune` với tốc độ thấp, nên phép đoán của client vẫn khớp.
- Thử nhanh: chạy server với `Realm__Thirst=60` (chỉ ở môi trường phát triển) rồi `Tools/tests/stations.mjs`.

## Đánh bài (`src/cards`, `src/ui/cards`)

- `cards/session.ts` nhận `tl` (bàn như người chơi thấy), `tls` (danh sách bàn), `tlinvite`, `tlsay`; gửi `{t:'tl', a, n, text}`. `cards/rules.ts` chỉ để gợi ý và bật nút, máy chủ quyết định.
- `Game.resting`: đặt khi có thứ che kín màn hình, cảnh 3D được vẽ thưa đi.
- Lớp CSS đều bắt đầu bằng `tl-` hoặc `is-`: các tên ngắn như `.top`, `.mine` đã có trang khác dùng.

## Công viên và cầu lông (`src/park`, `src/badminton`)

- Server giữ bản vẽ: `ParkGround` (Realm.Domain) sinh từ thửa đất và cổng, gửi trong `GET /world/map` mục `park`. `plan.ts` thêm lối đi, cây, cỏ, ánh đèn; `shapes.ts` dựng hình; `place.ts` ghép vào thành phố. Đổi chỗ một món thì sửa ở server, rồi chạy `ParkTests` (mọi món phải đi tới được, không món nào chồng nhau).
- Trong trận, người chơi vẫn là người đi bộ bình thường; chỉ phần sân được đứng bị giới hạn bởi cùng một luật ở hai bên: `RallyCourt.Hold` và `Badminton.hold`. Phần sân đó là cả nửa sân của mình, kể cả lúc giao cầu.
- Cầu bay về phía mình được vẽ sớm hơn `Badminton.lag` giây để cú bấm tới máy chủ đúng lúc.
- Mời người chơi: `ui/invite.tsx`, dùng chung cho đua xe, cầu lông, bóng đá.
- `Badminton.film` giữ vị trí camera riêng (`eye`), vì camera thường ghi đè vị trí mỗi khung hình. `Game.match` làm nhẹ hình khi vào trận và trả lại khi hết trận.
- Cú đập có nhịp bật nhảy: `Match.Leap`, `Match.Jumping` ở máy chủ; `leap` và `hopped` ở máy khách.
- Server gửi mỗi cú đánh một lần (`bh`: chỗ và vận tốc). `flight.ts` tính lại đường bay bằng đúng phép tính của `Shuttle.cs`; `tests/badminton.json` do server ghi, hai bên cùng kiểm.
- Tin nhắn: client gửi `bd` (`open`, `join`, `leave`, `hit`, `pause`, `go`, `again`, `invite`); server gửi `bcourts`, `bplay`, `bm`, `bh`, `bs`, `be`, `binvite`, `bend`, và `lap` cho đường chạy.

## Căn hộ, khách sạn, casino

- `ui/suites.tsx`: tòa nhà, từng căn, căn của tôi, thẻ chuông cửa. Máy chủ mở trang bằng tin `open` với `panel` là `suites` hoặc `suite` (`tab` là lô đất, `pitch` là số căn) và `casino` (`tab` là trò).
- `ui/casino.tsx`: hình ảnh chỉ chạy sau khi máy chủ đã trả kết quả. `ui/primer.tsx`: bài hướng dẫn ngắn đầu trang, dùng được cho mọi trang có bài trong `guides.ts`.
- `world/interior.ts`: cửa căn hộ, tranh, hộp thư và biển số treo trên vách nào thì ẩn cùng vách đó. Căn hộ chỉ có cửa sổ và ban công ở mặt trước.

## Hội, chợ, xe máy

- `ui/community.tsx`: phòng chat, hội, chợ, bảng xếp hạng, tiết kiệm và vay. Sự kiện `app` của `Game` mở một ứng dụng trong điện thoại từ nơi khác.
- `world/moto.ts`: ba mẫu xe máy dựng bằng khối tròn, cùng chỗ nắm tay và yên với xe đạp nên dùng chung `poseBicycleRider`. `BIKE_MODELS` trong `game/bicycle.ts` phải cùng thứ tự với `BikeModel.All` ở máy chủ; `tests/bicycle.test.ts` kiểm tra điều đó.
- `ui/whatsnew.tsx`: bảng giới thiệu chức năng mới, hiện mỗi lần đăng nhập ở màn hình chọn nhân vật (`main.tsx`). Các bài thử khác đặt `localStorage` khóa `realm.whatsnew` là `off` để không bị bảng che.

## Nhà bông và không khí thành phố

- `world/puffy.ts`: `cottonHouse` (chung cư) và `cakeHotel` (khách sạn), dựng từ `pillow` (một tầng phồng), `cord`, `lid`, `dollop`. Trên 7 tầng thì hai tầng chung một gối. Nhìn xa dùng cùng khối với cửa sổ vẽ trong shader. `MARSHMALLOW` và `CAKE` là bảng màu, `city-blueprint.ts` lấy màu lan can từ đó. Tấm biển chỉ có khi tòa nhà có tên.
- Màu trời và ánh sáng ở `daylight.ts`, mây ở `sky.ts`, màu đường và vỉa hè ở `material.ts`, tán cây tròn và cây hoa hồng ở `trees.ts`, đèn và bồn hoa gốc cây ở `props.ts`.
- Trang `city.html` nhận thêm `rain=0.7` để xem trời mưa.
- `world/sweets.ts`: các tòa lớn còn lại, dùng chung khối của `puffy.ts`. `pile` chồng các tầng phồng và cửa sổ, `loaf` là mái bánh mì, `softRoof` là mái bến xe và trạm xăng. Lá cờ ở `world/flag.ts`.
- Bên trong: `world/cozy.ts` vẽ chi tiết trang trí, `world/cozy-looks.ts` giữ bảng màu theo loại phòng (`SWEETS`). Phòng không có trong bảng (bar, bi-a) dùng kiểu cũ trong `LOOKS`. Mọi trang trí nằm sát tường, sát sàn hoặc trên đầu nên không cần va chạm.

## Trang toàn màn hình (`src/ui/stage`)

- `stage.tsx`: khung chung (`Stage`), màn nhận quà (`celebrate`, `Party`). `art.tsx`: hình vẽ SVG cho ngăn, huy hiệu, mây Bông, nhãn 12+. Trang: `events.tsx`, `mall.tsx`, `bag.tsx`, `guide.tsx`, `tour.tsx`. `hud.tsx` mở chúng qua `AppName` như các trang khác, không đi qua `Phone`.
- Chuyến bay giới thiệu: `game.flyTo(stop)` và `game.endTour()`; nhân vật đứng yên trong lúc bay. Bài kiểm thử đặt `realm.whatsnew=off` nên không thấy chuyến bay và tin mới.
- `ui/cute.css` nạp sau cùng, chỉ đổi vẻ ngoài. Không đặt vị trí hay kích thước cửa sổ ở đó.
- Đồ sự kiện là khuôn đồ có sẵn với màu riêng (`mesh` trong `wardrobe.ts`), phải khớp `Database/Seeds/0032_season_wear.sql` (có test). Hiệu ứng chọn theo món trong `BY` của `people/effects.ts`; tối đa 7 người, một lần vẽ.
- Ảnh xe: `node Tools/art/chibi/pictures.mjs ride-`. Kiểm thử: `Tools/tests/season.mjs`.

## Bơi, nhảy, đứng yên

- `world/swim.ts` biết chỗ nước sâu (`Shallows`), cùng luật với `WorldMap.Deep` ở máy chủ. Bơi chậm bằng 0,55 lần đi. `game/actors.ts` giữ kiểu nhảy (`LEAPS`) và cử động lúc rảnh (`fidget`); động tác ở `people/motions.ts`, phải lặp khép kín theo `u`.
- Mặt đất ngoài trời: `sweetGround` và `pavers` trong `world/material.ts` tính màu theo tọa độ thành phố, màu đỉnh vẫn nhân vào. Đổi màu cỏ thì đổi cả `LAWN.color` trong `grass.ts`. Chi tiết nhỏ (hoa, khe gạch) tự tắt khi nhìn xa để không nhấp nháy; bản nhẹ (`PLAIN`) bỏ bớt mảng cỏ.
