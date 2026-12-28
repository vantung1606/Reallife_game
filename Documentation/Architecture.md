# Kiến trúc

```
Trình duyệt ──HTTP──────► REALM API (ASP.NET Core, một tiến trình) ──► PostgreSQL (nguồn sự thật duy nhất)
     │                      ├─ tệp game đã build (WebClient/dist)
     └──WebSocket /ws─────► └─ WorldServer: mô phỏng 20 lần/giây, gửi vị trí 10 lần/giây
```

## Thay đổi khi chuyển sang web và bỏ Docker (25/12/2026)

| Trước | Nay | Lý do | Đánh đổi |
|---|---|---|---|
| Unity / Android | Three.js trong trình duyệt | Yêu cầu mới | – |
| Nakama | `WorldServer` trong API | Nakama trên Windows cần thêm một tiến trình và database; API đã có bản đồ va chạm | Tự viết đồng bộ; một thành phố chạy trên một tiến trình |
| Redis | `MemoryStore` khi `Realm:Redis` để trống | Windows không có bản Redis chính thức; một tiến trình không cần chia sẻ bộ đếm | Khởi động lại sẽ xóa bộ đếm giới hạn tần suất và vé 30 giây. Chạy nhiều tiến trình thì phải đặt lại Redis |
| Mailpit | Ghi email ra tệp khi có `Realm:MailDirectory` | Bớt một dịch vụ | Chỉ dùng khi phát triển |

Mã nối Nakama và cấu hình Docker vẫn được giữ.

| Quyết định | Lý do | Đánh đổi |
|---|---|---|
| ASP.NET Core, .NET 10 LTS | Hỗ trợ dài hạn, chạy thẳng trên Windows | SDK nằm trong `.runtime` |
| API là nơi duy nhất giữ danh tính và tài sản | Tiền và đất cần transaction SQL | – |
| Dapper + SQL viết tay | Giao dịch tiền cần kiểm soát khóa chính xác | Tự viết SQL |
| Monolith chia module (Auth, Characters, World, Land, Realtime) | Một transaction cho tiền + đất; dễ tách sau | Các module triển khai cùng nhau |
| Database tự chặn trạng thái sai (trigger, constraint, quyền) | Lỗi trong API không thể làm hỏng sổ cái | Logic bất biến nằm ở hai nơi, cần test cả hai |
| Migration tự viết, có checksum và khóa | Khoảng 60 dòng; phát hiện tệp bị sửa sau khi chạy | Không có rollback tự động: sửa lỗi bằng migration mới hoặc restore |

## Multiplayer

- Client xin vé dùng một lần (30 giây) qua API rồi mở `/ws`. Mỗi tài khoản một kết nối; kết nối mới thay kết nối cũ.
- Client chỉ gửi hướng và nhịp đi. Server tính tốc độ, va chạm nhà và ranh giới thành phố. Mỗi bước đi được "trả" bằng thời gian thật, nên gửi nhanh hơn không đi nhanh hơn.
- Mỗi người chỉ nhận người khác trong 110 m; chat trong 30 m, lưu vào `chat_messages`.
- Client chậm bị bỏ bớt gói cũ, không làm tăng bộ nhớ server.
- Mọi hành động có giá trị (mua, bán) đi qua API, không qua WebSocket.
- Đổi đồ hoặc ngoại hình: client kết nối lại để mọi người thấy.

Giao thức: client gửi `i` (bước đi), `e` (cử chỉ), `c` (chat), `u` (dùng cửa hoặc chỗ đang đứng), `w` (`start`/`stop` ca làm), `t` (nói với cư dân), `v` (`lock`/`horn` của xe). Server gửi `hello`, `s` (vị trí; `o` là xe của người chơi quanh đó, `c` là trạng thái chiếc xe đang ngồi), `car` (vừa lên hoặc xuống xe), `lock`, `actor`, `gone`, `chat`, `notice`, `bye`, `room`, `act`, `shift`, `paid`, `energy`, `money`, `talk`, `horn`, `incident` (một vụ trên phố: `open`, `coming`, `helping`, `over`), `say` (lời ai đó kêu lên). Vị trí xe nằm trong `v` của `s`; loại và màu xe gửi một lần trong `hello`.

## Xe của người chơi

- `DrivenCar.cs` tính chuyển động, `Garage.cs` giữ mọi chiếc xe trong bộ nhớ và chỉ được đụng tới từ vòng mô phỏng (gọi từ API thì qua `Garage.Ask`).
- Client chỉ gửi vô lăng, ga và phanh tay; tốc độ và vị trí do server tính. Mỗi bước lái cũng phải "trả" bằng thời gian thật như bước đi.
- Xe thành phố coi viền xe người chơi như người đi bộ nên dừng lại phía sau. Xe người chơi tự dừng trước người đi bộ.
- Vị trí và khóa được ghi xuống database khi đỗ và khi server tắt. Mất mạng khi đang lái thì xe tự phanh.

## Bên trong nhà và việc làm

- `Interior.cs` sinh đồ đạc, vật cản và chỗ làm việc của từng phòng; client chỉ dựng hình theo danh sách đó. Phòng nằm đúng trong chân đế công trình.
- `InteriorFloors.cs` lo các tầng trên (văn phòng, phòng họp, căng tin, thư viện, phòng bệnh, lớp học, phòng ngủ, sân thượng), hai vế cầu thang song song và thang máy. Mỗi lúc người chơi ở đúng một tầng. Cầu thang là `Flight`: độ cao tính từ x, z bằng cùng một công thức ở server (`Interior.At`) và client (`riseAt` trong `floors.ts`); đi quá nửa vế thì server gửi tầng kế tiếp (`Interior.Passing`), vị trí giữ nguyên nên không bị giật.
- Người trong phòng và người ngoài phố là hai không gian: ngoài không thấy và không nghe được trong. Nhà của người chơi khác thì khóa cửa.
- Ca làm nằm trong bộ nhớ server. Server kiểm tra người chơi đứng đúng chỗ và tự tính giờ từng việc. Tiền chỉ trả cho việc đã xong, một lần cho mỗi ca (mã ca là khóa chống lặp của sổ cái).
- `WorkTasks.cs` ra đề cho từng nghề và giữ đáp án. Client chỉ nhận câu hỏi và các lựa chọn (`{t:'task'}`), gửi số thứ tự đã chọn (`{t:'answer'}`); trả lời sai thì server cho biết phần nào đúng.
- Người giao hàng đi ngoài phố: server chọn địa chỉ và giờ hẹn, và chỉ nhận hàng khi người chơi đứng trước đúng cửa.
- `Needs.cs` là phép tính nhu cầu, không đọc database. Vòng mô phỏng trừ dần, báo client vài giây một lần và lưu cùng vị trí.
- Rời phòng, mất mạng hay thoát game đều kết thúc ca và trả phần đã làm. Riêng ca giao hàng tiếp tục khi ra khỏi phòng. Nếu tiến trình server bị tắt đột ngột, ca đang dở mất và không được trả.

## Xây và sửa nhà

- `HomePlan.cs` là luật của bản vẽ: đồ không chồng nhau, không chắn cửa hay cầu thang, phòng nào cũng đi tới được.
- Mỗi lần bấm trả tiền gửi cả một tầng lên. `HomeWorks` khóa căn nhà, tính giá theo khác biệt với bản đang có, trừ tiền và ghi tất cả trong một transaction. Bán lại đồ theo tỷ lệ `ResalePercent`.
- Bảy cấp nhà, cao nhất năm tầng. `HomeRules.cs` xét điều kiện: số tầng quy hoạch cho phép (lô từ 700 m² được thêm một tầng), diện tích, tường trong đỡ tầng mới, cấp của người chơi, tiền. Server từ chối kèm lý do và cách khắc phục; màn hình chỉ hiện lại đúng danh sách đó.
- `HomePlan.Grow` quyết định thứ gì phải nhường chỗ cho cầu thang mới, trên mọi tầng: chỉ bức tường và món đồ chắn cầu thang, đồ thì vào kho. Cùng một hàm dùng để báo trước và để làm thật.
- Kiểu nhà (`home_styles`) tách khỏi cấp nhà nên nâng tầng không làm mất kiểu. Đổi kiểu cũng là một `home_works`, loại `style`.
- Tăng tốc (`SpeedUps.cs`): khóa dòng công trình, kiểm tra giờ xong còn đúng như người chơi thấy, trừ kim cương, dời `ends_at`, ghi `work_speedups`, tất cả trong một transaction. Bấm nhiều lần, kể cả bằng nhiều khóa, chỉ lần đầu thấy giờ xong chưa đổi. Giá: 1 kim cương cho 2 phút, đắt dần tới gấp đôi theo giá công trình.
- Nâng cấp chạy theo giờ thật và vẫn xong khi chủ nhà không chơi. Lúc xong, mọi người đang ở gần thấy nhà mới ngay. `Tools/dev.ps1 start -BuildSeconds 20` rút ngắn thời gian để thử.

## Quy hoạch và thành phố lớn lên

- `LandRules.cs` là luật xây dựng, `WardModel.cs` là phép tính của một phường: người ở, việc làm, sáu mạng hạ tầng, công viên, trường, bệnh viện → chất lượng sống → giá đất, tiền thuê, dân số ngày mai. Cả hai là hàm thuần, không đọc database.
- `Developments.cs` bắt đầu và hoàn thành công trình. Khi xây, `WorldMap` đổi công trình của lô thành công trường có rào; khi xong thì đổi thành nhà mới. Mọi client nhận `{t:'lots'}` và dựng lại đúng lô đó. Khởi động lại server thì tiếp tục từ database.
- `Proposals.cs`: không ai đổi thành phố một mình. Đề xuất được kiểm tra như thể làm ngay, rồi chờ phiếu. Khi hết giờ, luật và ngân sách được kiểm tra lại trước khi làm.
- `CityOffice.cs` là vòng lặp một giây: hoàn thành công trình tới hạn, đếm phiếu, qua ngày. Mỗi ngày nó làm nhiều nhất một việc, và ghi lý do bằng số liệu ngày đó. Đồng hồ này chỉ chạy khi có người chơi.
- Bậc quyền: cư dân (bỏ phiếu) → chủ đầu tư (có đất) → nhà phát triển (xây xong 2 công trình, đầu tư 5.000 RC) → quản lý (vai trò moderator, admin).
- `Lanes.cs` tìm cặp lô công tựa lưng nhau có thể mở đường. Đường xong thì `Footways` thêm lối đi và cư dân được tính lại đường đi. `TrafficFlow.cs` đo tốc độ xe trên từng đoạn cho bảng giao thông.
- Lô khởi đầu, địa danh có tên và lô của cư dân được bảo vệ, không ai xây đè.
- Rút ngắn thời gian để thử: `Tools/dev.ps1 start -BuildSeconds 20 -VoteSeconds 25 -DaySeconds 60`.

## Người quen

- `SocialService.cs` làm mọi thay đổi trong database, rồi báo người kia qua WebSocket (`{t:'social'}`). Người không online thấy khi mở điện thoại.
- Danh sách không nghe thấy nhau nằm trong bộ nhớ của từng kết nối, nạp lúc vào game; chat gần bỏ qua những người đó ở cả hai phía.
- `Guests.cs` giữ lời mời vào nhà trong bộ nhớ, hết hạn sau 30 phút. Khởi động lại server thì phải mời lại.

## Kinh doanh

- `Realm.Domain/Trade.cs` là luật buôn bán thuần, có unit test: khách ghé, khả năng mua theo giá, sức phục vụ.
- `ShopService.cs` làm mọi thay đổi trong database; `ShopOffice` cho một giờ buôn bán trôi qua mỗi khi đồng hồ thành phố điểm giờ, chỉ khi có người chơi.
- Tiền của cư dân, nhà buôn sỉ và nhân viên đi qua tài khoản `ISSUANCE`; tiền thuê và giấy phép vào ngân sách.
- `Shops.cs` giữ trong bộ nhớ lô đất nào đang có cửa hàng, để đổi nội thất và biển hiệu. Bản đồ không đổi, nên dân số và việc làm của phường cũng không đổi.
- Đất đang có cửa hàng không xây lại, không mở đường qua và không bán được. Người thuê vẫn mua được chính ngôi nhà đó.
- Thử nhanh: `Tools/dev.ps1 start -ShopSeconds 4 -Hour 9`, rồi `node Tools/tests/business.mjs anh- chrome`.

## Thời tiết

- `Realm.Domain/Weather.cs` suy ra thời tiết từ giờ, như đồng hồ thành phố; không lưu gì trong database. `WorldServer` báo cho mọi màn hình khi đổi (`{t:'weather'}`).
- `world/weather.ts` chuyển dần sang trạng thái mới và giữ độ ướt của mặt đường. Độ bám của bánh xe phải giống nhau ở `Weather.cs` và `GRIP` trong `game.ts`.
- Thử một kiểu thời tiết: `Tools/dev.ps1 start -Weather storm`.

## Sự kiện

- `Realm.Domain/Festival.cs` suy ra sự kiện từ ngày và giờ của thành phố, không lưu lịch trong database. `Events/Festivals.cs` mở, đóng và ghi ai đã tham gia (`event_visits`). `WorldServer.Celebrate` gọi mỗi giây và báo `{t:'festival'}` khi có thay đổi.
- Sân khấu là vật cản: `FestivalGround.PushOut` ở server và `aroundStage` trong `world/festival.ts` phải giống nhau, tầm với để nhặt rác cũng vậy.
- Cư dân gần công viên lên đường trước giờ diễn 60 phút trong game. Khi không có người chơi, thành phố ngủ; lúc thức dậy, ai đủ thời gian đi bộ thì đã có mặt.
- Đèn sân khấu là một uniform chung (`nightLight.stageLight`) mà mọi vật liệu đọc, không phải đèn của Three.js.
- Thử một sự kiện: `Tools/dev.ps1 start -Festival music -Hour 20 -Weather clear`, rồi `node Tools/tests/events.mjs anh- chrome`. `start` không build; sửa server xong phải chạy `Tools/dev.ps1 build` trước.

## Thành tựu và cấp độ

- `Realm.Domain/Feats.cs` là danh sách thành tựu và cách tính cấp, có unit test. `GrowthService` xét người đang chơi mỗi 8 giây từ dữ liệu có sẵn; client không gửi gì để đạt thành tựu.
- Mỗi thành tựu chỉ ghi một lần (khóa chính là nhân vật và mã), quà kèm theo được trao trong cùng transaction.

## NPC

- `npc_profiles.arrival` là thứ tự chuyển đến. Server lấy N người đầu (`Realm:Residents`, mặc định 150), nên ai cũng giữ tên, mặt và ký ức khi đổi N.
- `Population.cs` tính nhà, chỗ làm và lịch trong ngày từ số thứ tự và bản đồ, không lưu vào database. Cùng một số luôn ra cùng một cuộc sống. Mọi người đi bộ nên chỗ làm cách nhà không quá 620 m.
- `Footways.cs` dựng mạng vỉa hè và vạch qua đường từ danh sách đường; `Stroll.cs` là một chuyến đi: chờ đèn, tránh người, không xuyên xe. `RoomWays.cs` tìm đường trong phòng, `Parks.cs` giữ ghế và chỗ đứng (phải khớp vị trí ghế trong `props.ts`).
- `Neighbours.cs` chạy tất cả trong vòng mô phỏng. Không có người chơi thì không ai được tính; khi có người vào lại, mỗi người được đặt đúng chỗ theo giờ, kể cả đang đi giữa đường.
- Người ở nhà hoặc ở phòng trong có `Space = -1` và không được gửi cho ai.

Hội thoại: `TalkRoles.cs` có 22 vai (người bán hàng, điều dưỡng, công an, người đi làm, người làm ruộng…), mỗi vai có lời chào và câu hỏi riêng. `Conversations.cs` xét vai từ chỗ người đó đang đứng, `Answers.cs` trả lời từ dữ liệu thật của thành phố và của chính người hỏi. Một câu trả lời có thể kèm chỉ đường (`goto`) hoặc trang nên mở (`open`).

Đồng phục nằm ở `Uniforms.cs`: vào quầy thì mặc, ra khỏi nơi làm thì thay lại đồ của mình.

### Công an và sự cố trên phố

- Cứ 23 cư dân có một công an khu vực (`Population.OfficerEvery`), chia ba ca. Trong ca họ đi hết cửa nhà này tới cửa nhà khác trong phường mình ở.
- `Safety/Incidents.cs` chạy trong vòng mô phỏng. Người chơi ở ngoài phố khoảng 7 phút thì gần đó xảy ra một việc: giật túi, cãi nhau, ngất, cháy thùng rác. Đang trong nhà, lái xe, làm việc hoặc theo hướng dẫn thì không bị làm phiền.
- Gọi đúng số trong vòng 60 m thì người tới giúp chạy bộ từ một cánh cửa gần đó, xử lý tại chỗ 9 giây rồi mọi người ra về. Bốn phút không ai gọi thì cư dân khác gọi.
- Thử nhanh: `Tools/dev.ps1 start -IncidentSeconds 12 -Incident fire`, rồi `node Tools/tests/safety.mjs anh- chrome phone`.

## Giao thông

- `Traffic.cs` và `TrafficNetwork.cs` (trong `Realm.Domain`) dựng làn đường từ danh sách đường của thành phố, đi bên phải. Khoảng cách giữa các xe theo Intelligent Driver Model.
- Đèn giao thông tính từ đồng hồ thành phố nên không cần gửi tin; quy tắc giống nhau ở `Signals.cs` và `traffic.ts`.
- Xe chỉ vào ngã tư khi đèn cho phép, không có xe cắt ngang và phía sau ngã tư còn chỗ, nên không khóa ngã tư.
- Gặp người đứng giữa đường: xe dừng, bấm còi sau 3 giây, lách qua trong làn sau 7 giây. Không có tai nạn hay thương tích.
- Mô phỏng tạm dừng khi không có ai chơi. Bảng cho các mức mô phỏng sâu hơn đã có trong database.

## Hướng dẫn người mới

Các bài và bước nằm trong `Realm.Domain/Tutorial.cs`. Mỗi bước chờ một "sự việc" (`walk`, `sit`, `paid`, `deposit`…). Mô phỏng, socket và API báo sự việc cho `TutorialService.Note`; chỉ bước hiện tại lắng nghe. Sự việc `in:…`, `out`, `shift` là trạng thái, đang đúng sẵn thì bước tự qua. Chỉ sự việc `ui:…` do trình duyệt báo, vì server không thấy màn hình; giả mạo chúng không có lợi gì ngoài một món quà vốn chỉ trả một lần. Tiến độ lưu trong `tutorial_progress`, quà đi qua sổ cái với khóa `tutorial:<bài>`.

Thêm bài: thêm vào cuối danh sách. Thêm loại sự việc: gọi `Note` ở nơi việc xảy ra và ghi tên vào `TutorialTests`.

## Câu cá

`Realm.Domain/Fishing.cs` giữ luật: cá nào ở nước nào, giờ nào, thích mồi gì, nặng bao nhiêu, dây căng ra sao. `Realtime/Angling.cs` chạy từng lượt câu trong nhịp mô phỏng; client chỉ gửi "quăng", "giật", "giữ", "thả". `WorldMap.WaterAt` và `CastAt` phải giống `WebClient/src/fishing/water.ts`; `WebClient/tests/cast.json` giữ 276 lần quăng mà cả hai bên cùng kiểm tra.

## Sân bóng

- `Realm.Domain/Football` giữ toàn bộ trận đấu, không biết gì về mạng hay cơ sở dữ liệu: `Pitch` (kích thước), `Ball` (trọng lực, nảy, xoáy, cột, lưới, rào, chia nhỏ bước để không xuyên), `Kicker` (chạy, thể lực), `Match` (luật, va chạm, tính bàn), `Match.Mind` (máy đá và thủ môn), `SportsGround` (vị trí mọi thứ trong khu sân).
- `Realtime/Matches.cs` giữ phòng và chạy trận trong nhịp mô phỏng. Client chỉ gửi hướng chạy và nút bấm. Tỉ số, số liệu và điểm kinh nghiệm do server tính rồi `FootballService.RecordAsync` ghi một lần; trận đấu không trả tiền.
- Tiền đi qua sổ cái như mọi giao dịch khác. Hai lượt thuê không thể chồng giờ vì bảng `pitch_bookings` có ràng buộc loại trừ, không chỉ vì mã kiểm tra trước.
- Chân và bóng: `Feet` là luật dẫn bóng. Bóng luôn tự lăn theo `Ball`; chỉ khi chân chạm được (0,66 m) nó mới đổi vận tốc, và mỗi lần chạm đẩy bóng tới chỗ chân kia sẽ tới sau vài bước. Sút và chuyền là một `Swing`: chân vung 0,2 hoặc 0,15 giây rồi bóng mới rời đi, từ đúng chỗ nó đang nằm. Bóng ngoài tầm thì người đá bước tới trước. `Match.Contact` đếm từng lần chạm.
- `football/feet.ts` lặp lại `Feet` và phần bay, lăn của `Ball` cho cầu thủ của mình, nên cú chạm hiện ngay chứ không chờ server; server trả lời thì chỉnh dần. Lệnh sút gửi kèm số thứ tự bước chạy (`q`) để hai bên vung chân cùng một bước. `football.json` giữ 24 bài dẫn bóng mà hai bên phải ra cùng kết quả. `view.ts` biết trước lần chạm kế tiếp và đưa bàn chân tới đúng quả bóng (`Puppet.meet`).
- `football/running.ts` lặp lại `Kicker.Run` để cầu thủ của mình chạy ngay khi bấm; `WebClient/tests/football.json` giữ kích thước, tên trạng thái và 48 cách chạy mà cả hai bên phải tính giống nhau.
- Người lễ tân, bán hàng, khán giả và người khởi động (`football/folk.ts`) chỉ để trang trí và chỉ có ở client.
- Thành phố đang chơi là các đường có `streets.is_open`; `WorldMap` suy ra trục đường, ranh giới, nước, bến câu và trạm taxi từ đó. Mã nào tra thửa đất từ cơ sở dữ liệu sang bản đồ phải dùng `WorldMap.Find`, vì thửa có thể nằm ở đường đang đóng. Khi còn dưới 12 lô cho người mới, `open_more_homes` mở thêm một đường nhà ở lúc server khởi động.
- `Realm.Domain/Racing` giữ toàn bộ cuộc đua như bóng đá: `RaceBody` (bốn bánh, hộp số, va chạm, hư hỏng), `RaceTrack`, `RaceMind` (đối thủ máy), `Race` (vòng, mốc, xếp hạng). `physics.ts` và `track.ts` là bản sao cho xe của mình; sửa một bên thì sửa bên kia và viết lại `WebClient/tests/racing.json`.
- Cửa nhà: `Doorway` là khe hở trong tường, có ở cả hai bên. `Threshold` trên server chọn tường của phố hay của phòng theo chỗ đứng, và `Activities.Cross` chỉ đổi `Space` khi đã qua ngưỡng, không đổi vị trí.

## Nông trại

- `Realm.Domain/Farming` là luật thuần: `FarmGround` (đất, đường, hàng rào, ô 2,5 m), `FarmPlant` (một cây lớn lên thế nào), `FarmRules` (cấp, giá, công trình, nhiệm vụ). Bản đồ gửi `FarmGround.View()` cho client, nên chỉ có một bộ số.
- 56 nông trại, mỗi nông trại một hàng rào với 5 khu (100, 150, 200, 300, 500 m²), và 32 cánh đồng mở ai đến trước mua trước. Số của nông trại đi theo cột về phía tây: tăng `EstateColumns` là có thêm đất mà không đổi số của ai.
- Khóa chính của `farm_plots` là thứ ngăn hai người mua cùng một khu. Mỗi thay đổi khóa hàng `farms` trước, và mọi khoản tiền đi qua sổ cái với khóa chống lặp.
- Cây không cần ai đang chơi: hàng trong `farm_cells` ghi trạng thái ở một thời điểm (`since`), phần sau tính từ đồng hồ. `farm/plant.ts` là bản sao của `FarmPlant.At`; sửa một bên thì sửa bên kia rồi chạy `REALM_WRITE_CASES=1 dotnet test --filter FarmTests` để viết lại `WebClient/tests/farm.json`.
- `Realtime/Farms.cs` giữ mọi nông trại trong bộ nhớ, xếp hàng các thay đổi, và chỉ gửi cây của khu đất trong vòng 105 m, mỗi nửa giây nhiều nhất 4 khu. Client chỉ gửi "cuốc", "gieo", "tưới"; server tự xem người chơi đứng trước ô nào và đất của ai.
- Client: `farm/models.ts` có 20 cây × 8 giai đoạn × 3 mức chi tiết, dựng lần đầu khi cần; `farm/field.ts` vẽ mỗi hình một `InstancedMesh`; `farm/place.ts` dựng đất, nhà, hàng rào, biển tên khi tới gần và trả bộ nhớ khi đi xa.
- Thêm cây: một dòng trong migration mới cho `farm_crops` và một mục trong `KINDS`. Thêm công trình: `FarmWork.All`, giá trong `farm_work_prices`, hình trong `farm/works.ts` và kích thước trong `WORK_SIZE`.

## Đấm, công an, va chạm, thú cưng

- Luật thuần nằm ở `Realm.Domain`: `Fists.cs` (tầm với, góc, mức khó chịu, tiền phạt, tìm đường đi bộ), `Crash.cs` (sáu bộ phận xe, lỗi thuộc về ai), `Pets.cs` (giống và nhu cầu). Chạy trong vòng lặp thế giới: `Safety/Brawls.cs`, `Safety/Police.cs`, `Vehicles/Crashes.cs`, `Pets/Walks.cs`.
- Client chỉ gửi "đấm về hướng này". Server tự xét khoảng cách, hướng, tường và thời gian nghỉ giữa hai cú, rồi báo cho người đứng gần.
- Xe công an là xe của `Traffic`: chạy trên đường thật, xuất phát ngoài tầm nhìn của người chơi, các xe khác nhường đường. Công an xuống xe đi bộ bằng `FootSearch`. Không ai được dịch chuyển trước mắt người chơi, trừ lúc màn hình tối khi về đồn.
- Tiền phạt, sửa xe, đền bù và nhận nuôi đều qua sổ cái. Mỗi vụ va chạm chỉ thanh toán một lần; nhận bồi thường có giới hạn mỗi ngày để không ai cố ý đâm xe kiếm tiền.
- Cây, cột đèn chỉ có ở client. Khi xe mình lái đâm vào, client gửi `post` kèm vị trí; server kiểm tra tốc độ và chỗ đứng của xe rồi mới tính hư hỏng.
- `driving.ts` là bản sao của `DrivenCar.Step`, kể cả xe hỏng (tốc độ tối đa, sức kéo, lệch lái). Sửa một bên thì sửa cả bên kia.
