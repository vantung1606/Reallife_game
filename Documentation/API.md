# API v1

Gốc: `/api/v1`. Mọi phản hồi có dạng `{ success, data, error: { code, message, details }, meta }`. Tiền tính bằng cent.
Trừ các mục đánh dấu ○, request cần `Authorization: Bearer <accessToken>`. Access token sống 10 phút; refresh token xoay vòng sau mỗi lần dùng.

| Method | Đường dẫn | Ghi chú |
|---|---|---|
| POST ○ | `/auth/register` | `username, email, password` |
| POST ○ | `/auth/login` | `identifier` (username hoặc email), `password` |
| POST ○ | `/auth/refresh` | `refreshToken`; dùng lại token cũ sẽ hủy phiên |
| POST ○ | `/auth/forgot-password`, `/auth/reset-password` | mã gửi qua email, hiệu lực 30 phút |
| POST | `/auth/logout`, `/auth/change-password` | có hiệu lực ngay |
| GET, PATCH | `/account`, `/account/profile` | |
| GET ○ | `/character-creator/parameters` | giới hạn cho giao diện Character Creator |
| GET, POST | `/characters` | tối đa 3 nhân vật mỗi tài khoản |
| GET | `/characters/{id}` | ngoại hình và 15 chỉ số |
| PUT | `/characters/{id}/look` | đổi ngoại hình và đồ đang mặc trong một lần; chỉ mặc được đồ mình có |
| GET | `/characters/{id}/wardrobe` | |
| GET, PUT, DELETE | `/character-creator/looks`, `/character-creator/looks/{place}` | sáu chỗ lưu kiểu nhân vật của tài khoản, có tên tùy chọn (tối đa 24 ký tự) |
| GET | `/characters/{id}/fashion` | bộ sưu tập VIP, món đã có, giá các món còn thiếu, lịch sử mua |
| POST | `/characters/{id}/fashion/{code}` | mua mọi món còn thiếu của một bộ: `expected` là giá kim cương đã thấy, cần `Idempotency-Key`. Món lẻ mua qua `/characters/{id}/outfits/shop`; món VIP chỉ nhận kim cương |
| GET | `/characters/{id}/wallet?before=` | số dư và 50 bút toán gần nhất |
| GET | `/characters/{id}/work` | danh sách nghề, bậc cần có, bậc nghề, số ca đã làm hôm nay |
| GET | `/characters/{id}/contacts` | bạn bè, lời mời, người đang chặn, tin cuối và số tin chưa đọc |
| GET | `/characters/{id}/people?name=` | tìm đúng tên đầy đủ, không phân biệt hoa thường |
| POST, DELETE | `/characters/{id}/friends`, `/friends/{other}` | mời hoặc đồng ý; hủy, từ chối hoặc rút lời mời |
| POST, DELETE | `/characters/{id}/blocks`, `/blocks/{other}` | |
| GET, POST | `/characters/{id}/messages/{other}?before=` | 40 tin mỗi trang; chỉ giữa bạn bè, tối đa 300 ký tự |
| POST, DELETE | `/characters/{id}/invitations` | mời một người bạn đang chơi tới nhà; xóa là tiễn hết khách |
| POST | `/characters/{id}/reports` | `category`: `insult`, `spam`, `cheating`, `name`, `other` |
| GET, POST | `/moderation/reports`, `/moderation/reports/{id}` | chỉ `moderator` và `admin` |
| GET | `/characters/{id}/bag` | mọi món hàng, giá, tác dụng và số đang mang |
| POST | `/characters/{id}/bag` | `{items: [{code, quantity}], expectedTotal}`, cần `Idempotency-Key`; nhân vật phải đang đứng trong nơi bán. Trong cửa hàng của người chơi, giá và số còn lại (`stock`) là của cửa hàng đó |
| GET | `/characters/{id}/business` | cửa hàng của mình (quỹ, hàng, giá, 7 ngày gần nhất) và mặt bằng còn trống |
| POST | `/characters/{id}/business` | `{parcelId, name, style: cafe hoặc shop, capital, expectedCost}`, cần `Idempotency-Key` |
| POST | `/business/{id}/order`, `/money` | nhập hàng `{items, expectedTotal}`; `{amount}` dương là góp vốn, âm là rút; cần `Idempotency-Key` |
| POST | `/business/{id}/price`, `/staff`, `/close` | `{code, price}`; `{staff}`; đóng cửa, hoàn quỹ và nửa tiền hàng |
| GET | `/addresses/search?q=&owner=&page=&limit=` | không phân biệt dấu; `owner` chỉ tìm người cho phép công khai |
| GET | `/characters/{id}/home` | nhà khởi đầu: lô đất, khu, cấp nhà, cổng, đồ đạc; `null` nếu chưa có |
| GET | `/world/home-catalogue` | bảy cấp nhà, 13 kiểu nhà, đồ đạc và giá |
| POST | `/characters/{id}/home/design` | bản vẽ của một tầng: đồ, tường, cửa, màu; server tự tính giá, cần `Idempotency-Key` |
| POST | `/characters/{id}/home/upgrade` | `{expectedPrice}`, cần `Idempotency-Key`; nhà lên cấp khi thợ làm xong |
| GET | `/characters/{id}/home/works` | cấp kế tiếp với từng điều kiện (đạt hay chưa, thiếu gì, cách khắc phục), vật liệu, và lịch sử xây kèm các lần tăng tốc |
| POST | `/characters/{id}/home/style` | `{style, expectedPrice}`, cần `Idempotency-Key`; đổi kiểu nhà, xong theo giờ thật |
| GET, POST | `/characters/{id}/home/speed`, `/characters/{id}/estate/{parcel}/speed` | xem giá, hoặc dùng kim cương: `{percent: 25, 50, 75 hoặc 100, expectedGems, endsAt}`, cần `Idempotency-Key`. `endsAt` là giờ xong đang hiện; đã đổi thì trả `409 work_changed` và không trừ gì |
| GET, PUT | `/characters/{id}/guides`, `/guides/{code}` | sổ tay hướng dẫn: `{status: active, done hoặc skipped, step}` |
| GET | `/characters/{id}/bank?before= | số tài khoản, số dư, thu chi 7 ngày, 50 giao dịch |
| POST | `/characters/{id}/bank/deposit`, `/withdraw` | `{amount}` tính bằng xu, cần `Idempotency-Key` |
| POST | `/characters/{id}/bank/transfer` | `{accountNumber, amount, note}`, cần `Idempotency-Key` |
| GET | `/characters/{id}/vehicle` | các mẫu xe đang bán, xe của nhân vật (vị trí, khóa, giá bán lại) hoặc `null` |
| POST | `/characters/{id}/vehicle/buy` | `{model, color}`, cần `Idempotency-Key`; mỗi nhân vật một xe |
| POST | `/characters/{id}/vehicle/sell` | nhận 60% giá, cần `Idempotency-Key` |
| POST | `/characters/{id}/vehicle/fetch` | `{to: "home" \| "here"}`, cần `Idempotency-Key`; `here` tốn 5 RC |
| GET | `/city?character=` | dân số, ngân sách, phường, loại khu, loại công trình, đề xuất, 30 ngày gần nhất, tin tức, bậc quyền của người hỏi |
| GET | `/city/lots` | mỗi lô một dòng theo thứ tự của `/world/map`: `[chủ, giá đất, giá rao]`; chủ: 0 thành phố, 1 tư nhân, 2 của tôi, 3 dành cho người mới |
| GET | `/characters/{id}/estate/{parcel}` | giá đất, công trình, tiền thuê mỗi ngày và số đang chờ thu |
| POST | `/characters/{id}/estate/{parcel}/build` | loại, chân đế, số tầng, `expectedPrice`; cần `Idempotency-Key`. Server tự kiểm tra luật và tính giá |
| POST | `/characters/{id}/estate/{parcel}/rent` | thu tiền thuê, cần `Idempotency-Key` |
| GET | `/characters/{id}/growth` | cấp, điểm, danh hiệu đang đeo, từng thành tựu với tiến độ |
| GET | `/characters/{id}/journey` | ba việc hôm nay (đổi lúc 0 giờ Việt Nam), thưởng cả ngày, lộ trình 10 chương với tiến độ |
| POST | `/characters/{id}/journey/daily/{code}` | nhận RC của một việc trong ngày; mỗi tài khoản một lần mỗi ngày |
| POST | `/characters/{id}/journey/daily` | nhận kim cương khi xong cả ba việc |
| POST | `/characters/{id}/journey/path/{code}` | khép chương đang đi và nhận thưởng; phải theo thứ tự |
| GET | `/characters/{id}/emergency` | mức thưởng, mức phạt, số vụ đã giúp, các vụ trong ngày của thành phố |
| POST | `/characters/{id}/emergency` | gọi `police` (113), `fire` (114) hoặc `ambulance` (115). Server tự xét quanh người gọi có việc hay không; trả `coming`, `wait` (đang bận, sai số, đã có người tới), `warning` hoặc `fined` |
| POST | `/characters/{id}/title` | `{code}`, `null` để bỏ; chỉ đeo được danh hiệu đã đạt |
| GET | `/city/traffic` | số xe và tốc độ trung bình của từng đoạn phố |
| POST | `/city/proposals` | `kind`: `rezone`, `public`, `service` hoặc `lane`; lệ phí 50 RC, cần `Idempotency-Key` |
| POST | `/city/proposals/{id}/sign` | kiến trúc sư trưởng ký duyệt ngay một đề xuất, mỗi ngày một lần; vẫn phải đúng luật xây dựng và đủ ngân sách |
| POST | `/city/proposals/{id}/vote`, `/veto` | `{inFavour}`, mỗi tài khoản một phiếu; bác bỏ cần vai trò `moderator` hoặc `admin` |
| GET | `/parcels/{id}`, `/parcels/{id}/history` | |
| POST, DELETE | `/parcels/{id}/listings`, `/listings/{id}` | đăng bán, hủy đăng |
| POST | `/listings/{id}/purchase` | bắt buộc header `Idempotency-Key`; `expectedPrice` chống đổi giá |
| POST | `/realtime/tickets` | vé 30 giây, dùng làm `id` của Nakama `authenticate/custom`. Token Nakama sống 15 phút và không refresh được: hãy xin vé mới |

`GET /health/live`, `GET /health/ready` không cần đăng nhập. `/internal/*` chỉ dành cho Nakama; reverse proxy phải chặn khi triển khai.

## Bản đồ, đất sở hữu và thời gian thực

| | |
|---|---|
| `GET /world/map` | Công khai. Phường, đường, lô đất, chân đế công trình, điểm xuất phát |
| `GET /characters/{id}/parcels` | Đất của nhân vật; của người khác trả về danh sách rỗng |
| `owner.mine` trong thông tin thửa đất | `true` khi thuộc nhân vật của người đang hỏi. `owner.name` là `null` khi chủ không công khai tên |
| `GET /characters/{id}/favourites` | Mã các lô người chơi đã đánh dấu sao, tối đa 20 |
| `PUT`, `DELETE /characters/{id}/favourites/{parcelId}` | Đánh dấu, bỏ dấu. Gọi lặp lại không sao. Quá 20 nơi thì bị từ chối |
| `/ws?ticket=` | WebSocket, vé từ `POST /realtime/tickets`. Giao thức: Architecture.md |

## Câu cá

| | |
|---|---|
| `GET /characters/{id}/fishing` | Cấp câu, cần và mồi đang có, giá ở quầy, giỏ cá, sổ cá 24 loài |
| `GET /characters/{id}/fishing/ranks?by=count,size,rare,book` | Mười người đứng đầu và thứ hạng của mình |
| `POST .../fishing/gear` | Mua cần hoặc mồi. Phải đứng gần quầy ở bến câu; cần `Idempotency-Key` |
| `POST .../fishing/sales` | Bán cá trong giỏ. Phải đứng gần quầy; có giới hạn mỗi ngày |
| `POST .../fishing/releases` | Thả cá |
| `POST .../fishing/boasts` | Khoe một con với người đứng gần |
| WebSocket `fish` | Quăng, giật, giữ hoặc thả dây, thu cần. Server trả về từng giai đoạn: chờ, cá cắn, giằng, bắt được hoặc mất |
| `GET /characters/{id}/football` | Cấp bóng đá, thành tích, bộ đồ đang chọn, hàng ở cửa hàng kèm món đã mua hoặc đang thuê |
| `POST .../football/goods/{code}` | Mua hoặc thuê (`rent`) một món. Phải đứng ở sân bóng; cần `Idempotency-Key` |
| `PUT .../football/kit` | Chọn đồ và số áo; chỉ nhận đồ mình có |
| `GET .../football/matches`, `/matches/{match}` | Lịch sử và số liệu từng trận; chỉ người đã đá trận đó xem được |
| WebSocket `fb` | Lập phòng, vào phòng, chọn chỗ, sẵn sàng, mời, vào sân, sút, chuyền, xoạc, đổi người. Server trả `courts`, `froom`, `finvite`, `fin`, `fl`, `f`, `fm`, `fe`, `fend` |
| `GET /characters/{id}/garden`, `POST .../garden/sales` | Vườn sau nhà: hạt giống, nông sản; bán nông sản khi đứng ở vườn nhà mình, cần `Idempotency-Key` |
| `GET /characters/{id}/police` | Tiền phạt: đang bị giữ hay không, số còn thiếu, số giây chấp hành thay cho tiền, danh sách khoản phạt |
| `POST .../police/pay` `{fine}`, `POST .../police/serve` | Nộp một khoản (`null` là mọi khoản đang bị giữ) hoặc ngồi chờ thay cho nộp. Thiếu tiền thì không trừ gì |
| `GET /characters/{id}/vehicle/repair` | Sáu bộ phận của xe, mức hỏng, giá và thời gian sửa, các va chạm gần đây |
| `POST .../vehicle/repair` `{fast, expectedCost}`, `POST .../vehicle/repair/tow` | Sửa khi xe ở gara; kéo xe về gara. Cần `Idempotency-Key`; giá đổi giữa chừng thì bị từ chối |
| `GET /characters/{id}/vehicle/fuel` | Xăng còn (phần trăm, lít, quãng đường), giá một lít, xe có đứng cạnh cột bơm không |
| `POST .../vehicle/fuel` `{to, expectedCost, can}` | Đổ tới mức `to` (phần trăm) ở cột bơm; `can: true` là gọi mang xăng tới khi còn dưới 15%. Cần `Idempotency-Key` |
| `GET /characters/{id}/suites` | Căn của tôi, các chung cư và khách sạn, hợp đồng đã xong |
| `GET .../suites/{parcel}` và `.../{parcel}/{code}` | Mọi căn của một tòa; một căn với giá, hợp đồng, chìa khóa (chỉ người ở thấy) |
| `POST .../suites/{parcel}/{code}` `{do, expected, days, price, on, name, style}` | `do`: buy, rent, book, extend, end, sell, let, fees, lock, key, style, upgrade. Cần `Idempotency-Key`; `expected` là giá người chơi đã thấy |
| `POST .../{code}/ring`, `/look`, `/admit` `{guest}` | Bấm chuông, xem phòng trống 5 phút, mở cửa cho khách 30 phút |
| `GET`, `POST .../suites/{parcel}/{code}/layout` `{layout, items, expected}` | Bản vẽ đồ đạc; mỗi món là `from` (số thứ tự món đang có) hoặc `kind` (mua mới). `layout` cũ thì bị từ chối |
| `POST .../{code}/party`, `/park` | Mở cửa và mời bạn bè đang chơi; đưa ô tô vào chỗ đỗ của tòa nhà |
| `GET /characters/{id}/casino`, `POST .../gift` | Chip, giới hạn, tỷ lệ, lịch sử; nhận chip mỗi ngày |
| `POST .../casino/play` `{game, bets}` | Máy kéo, roulette, xúc xắc. Cùng `Idempotency-Key` thì trả lại đúng ván cũ |
| `POST .../casino/blackjack`, `/poker` `{do, bet}` | deal, hit, stand, double; sit, call, raise, fold, leave. Bàn poker báo qua tin `poker` |
| `GET`, `POST /characters/{id}/rooms/{city\|club}` `{text}` | Phòng chat cả thành phố và của hội; tin mới tới qua WebSocket `said` |
| `GET`, `POST .../clubs`, `POST .../clubs/{club}` `{do, who, amount, role}` | Lập hội (500 RC), xin vào, duyệt, rời, mời ra, đổi chức vụ, góp quỹ, thưởng từ quỹ |
| `GET`, `POST .../market` `{do, ...}` | Đăng bán, bán riêng cho bạn, tặng, mua, gỡ xuống. Thuế 5% |
| `GET .../rankings` | Năm bảng xếp hạng của tuần và giải tuần trước |
| `GET`, `POST .../holiday` | Ngày lễ đang diễn ra (hoặc `null`) và nhận quà của hôm nay, mỗi ngày một lần |
| `GET`, `POST .../hearts` | Nhà mình đang ghé và số tim (hoặc `null`); thả một tim mỗi tuần cho mỗi nhà, 10 tim một ngày |
| `POST .../vehicle/paint` `{category, color}` | Sơn lại xe, 30 RC |
| `GET`, `POST .../credit` `{do, amount}` | save, withdraw, borrow, repay |
| `POST .../vehicle/buy`, `/fetch`, `/sell` | Xe đạp, xe máy, ô tô; `category` là `bicycle`, `motorbike` hoặc `car` |
| WebSocket `v` `fares`, `drop`; tin `trip` | Nhận hoặc thôi chở khách, bỏ chuyến. Máy chủ gửi khách, nơi đón, nơi tới, tiền, số giây còn lại |
| `POST .../clubs/{club}` `{do: "goal"}` | Nhận thưởng mục tiêu tuần vào quỹ hội, mỗi tuần một lần |
| `GET /travel/bus`; `POST /characters/{id}/travel/bus` `{line}` | Giờ xe buýt; chờ chuyến tới của một tuyến, `line: null` là thôi chờ. Tiền vé trừ khi xe chạy |
| `GET /characters/{id}/pets`, `POST .../pets` `{breed, name}` | Thú cưng của mình và mười giống; nhận nuôi khi đang ở Trung tâm Thú cưng, cần `Idempotency-Key` |
| `POST .../pets/{pet}/name`, `/companion`, `/care`, `/walk`, `DELETE .../pets/walk` | Đặt tên, chọn bạn đồng hành, chăm sóc (`feed`, `water`, `wash`, `play`, `stroke`, `rest`), dắt đi dạo, gọi về |
| WebSocket `p`, `yield`, `post`, `pet` | Đấm theo hướng nhìn, hợp tác với công an, báo xe đâm cây hay cột, ra lệnh cho thú cưng. Dạng tin server trả về: `WebClient/src/net/street.ts` |
| `GET /characters/{id}/farm`, `GET .../farm/history?kind=&page=` | Nông trại của mình: đất, kho, hạt giống, cây, công trình, cấp độ, nhiệm vụ; lịch sử giao dịch (`land`, `trade`, `field`, `work`, `gift`). Lần gọi đầu cấp luôn khu khởi đầu |
| `POST .../farm/plots/{plot}/buy`, `.../sell` | Mua, bán đất nông trại. Phải đang ở khu nông trại; bán đất còn cây hay công trình cần `confirm: true`. Cần `Idempotency-Key`, như mọi lệnh `POST` của nông trại trừ `quests` |
| `POST .../farm/purchases`, `.../sales` | Mua hạt giống, phân, thuốc; bán nông sản ở Chợ nông sản hoặc ở nông trại có khu bán |
| `POST .../farm/works`, `.../works/{id}/upgrade`, `.../works/{id}/scrap` | Xây (`kind`, `plot`, `cell`), nâng cấp, tháo dỡ công trình |
| `POST .../farm/quests/{code}/claim`, `PUT .../farm/name` | Nhận thưởng nhiệm vụ, đổi tên nông trại |
| `GET /admin/farm`, `PATCH /admin/farm/crops/{code}`, `.../land/{kind}`, `.../works/{kind}/{level}` | Quản trị giá đất, hạt giống, nông sản, thời gian lớn, công trình; cần lý do, ghi nhật ký, có hiệu lực ngay |
| `GET /characters/{id}/seasons` | Điểm danh, các mùa với nhiệm vụ, huy hiệu, quà đổi, và phiếu xe chưa nhận |
| `POST .../seasons/login` | Quà của ngày, một lần cho mỗi tài khoản mỗi ngày |
| `POST .../seasons/{mùa}/tasks/{mã}`, `.../trades/{mã}` | Nhận huy hiệu; đổi huy hiệu (`expected` là giá đang thấy) |
| `POST .../seasons/vouchers/{id}` | Nhận xe từ phiếu với màu đã chọn (`color`) |
| `POST /characters/{id}/bag` với `deliver: true` | Giao đồ tận nơi, cộng 500 xu vào `expectedTotal` |
| `POST /characters/{id}/gems/orders` | `pack` nhận cả mã gói quà (`topUp.bundles`); đồ và phiếu xe thuộc về nhân vật đã đặt |
| `GET /characters/{id}/racing` | Cấp tay đua, tám xe với giá, hư hỏng và nâng cấp, kỷ lục, các cuộc đua gần đây |
| `POST .../racing/cars/{code}/...` | Mua, thuê, sửa, nâng cấp, đổi màu, mâm, cánh gió, tem (`decal`), phụ kiện (`charm`). Phải đứng ở Racing World và không ngồi trong xe; cần `Idempotency-Key` |
| WebSocket `rc`, `rd` | `rc`: lập, vào, chỉnh phòng, sẵn sàng, bắt đầu, về giữa đường, rời. `rd`: vô lăng, ga, phanh, nút. Server trả `races`, `rroom`, `rinvite`, `rin`, `rl`, `rf`, `rm`, `re`, `rend`; `rf.n` là số bước mỗi xe đã đi |
| WebSocket `door` | Server mở cửa trước của nhà cho người được vào, kèm các phòng phía sau; `lot: -1` là đóng lại |
| WebSocket `order` | Server báo một đơn tiền thật vừa được trả (`code`). Chi tiết lấy lại từ `GET .../gems` |
