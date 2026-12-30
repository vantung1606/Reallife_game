# Database

PostgreSQL 17, schema `realm`. Mã nguồn là các tệp trong `Database/Migrations`; tài liệu này chỉ ghi điều không đọc ra được từ SQL.

## Quy ước

- Tiền là `bigint`, đơn vị cent (100 = 1 RC). Không dùng số thực.
- Tọa độ là mét trong hệ NOVA CITY, tương ứng X và Z của Unity.
- Không sửa tệp migration đã chạy: migrator so checksum và dừng lại. Hãy thêm tệp mới.

## Bất biến do database bảo vệ

| Bất biến | Cơ chế |
|---|---|
| Mọi giao dịch sổ cái có tổng bằng 0 | constraint trigger kiểm tra lúc commit |
| Số dư chỉ đổi khi có bút toán; ví không âm | trigger `apply_ledger_entry`, `ck_sufficient_funds` |
| Nguồn cung tiền có trần | `min_balance` của tài khoản `ISSUANCE`; xem view `money_supply` |
| Mỗi lô đất luôn có đúng một chủ | unique index một phần + trigger lúc commit |
| Lô đất không chồng nhau, không xóa, không đổi mã hay hình dạng | `EXCLUDE USING gist`, `protect_parcel` |
| Bán đất phải gắn với bút toán tiền | CHECK trên `property_transactions` |
| Sổ cái, lịch sử, bằng chứng, phiếu bầu, audit chỉ được thêm | `forbid_mutation` |
| Mỗi nhân vật có tối đa một hợp đồng lao động đang hiệu lực | unique index một phần trên `employment` |
| Một phiếu cho mỗi tài khoản, không theo nhân vật | khóa chính của `election_votes` |
| Tên cũ của địa chỉ vẫn tìm được | `record_rename` ghi lịch sử và alias |

## Vai trò

`realm_owner` sở hữu schema và chỉ chạy migration. `realm_app` (API) đọc được các bảng nhưng chỉ ghi phần đang dùng; không sửa được số dư, thuế, vai trò hay thêm đất. Module mới phải tự cấp quyền trong migration của nó.

## Khác với danh sách yêu cầu

Bổ sung: `refresh_tokens`, `password_reset_tokens`, `roles`, `ledger_accounts`, `ledger_transactions`, `npc_acquaintances`, `appearance_parameters`, `stat_definitions`, `election_votes`, `office_terms`, `property_leases`, `inheritance_designations` và các bảng nối.
Tài sản, nợ, tiền phạt là chỉ số *derived*: tính từ bảng gốc, không lưu lần thứ hai.

## Giới hạn hiện tại

- Lô đất là hình chữ nhật (`box`). Lô hình đa giác cần migration sang PostGIS hoặc `polygon`.
- 1.214 lô trong seed là địa chính ban đầu (1.024 lô bắc sông, 190 lô ở khu Nam Sông từ seed 0017); mô hình 3D của thành phố phải dựng theo tọa độ này.
- `starter_plots` là các lô để cấp cho người mới, `starter_grants` ghi mỗi tài khoản nhận một lần và không sửa được. `homes` là cấp và màu của căn nhà, `character_furniture` là từng món đồ người chơi sở hữu.
- `home_layouts` chỉ có dòng cho tầng mà chủ nhà đã sửa tường; tầng khác dùng phòng mẫu theo cấp. `home_works` là lần nâng cấp: tiền trả lúc bắt đầu, `homes.level` chỉ đổi khi xong. Giá và thời gian nằm trong `home_levels`.
- `clothing_items.vip` là món chỉ bán bằng kim cương; `sold_until` là ngày cuối còn bán (giờ Việt Nam), ai đã có thì giữ. `fashion_collections` và `fashion_collection_items` là các bộ sưu tập, `fashion_purchases` là lịch sử mua. Bảng do `Tools/art/chibi/seed.mjs` viết ra; khi `0025` đã lên máy chủ thì mẫu mới phải vào seed mới.
- `home_styles` là các kiểu nhà; giá và phút tính cho một tầng. `work_speedups` ghi mỗi lần tăng tốc, gắn với đúng một dòng `gem_entries` loại `speed`, chỉ được thêm. `guide_progress` không có dòng nghĩa là chưa xem.
- `developments` là từng lần xây trên một lô; công trình đang đứng là dòng mới nhất chưa có `replaced_at`. `land_parcels.founded_as` giữ loại khu ban đầu để tính giá sau khi đổi quy hoạch.
- `city_days` có một dòng cho mỗi ngày trong game. Tiền của thành phố nằm trong sổ cái như mọi tài khoản khác; không có cột ngân sách riêng.
- `vehicle_models` là giá và mô tả; cách xe chạy nằm trong mã (`CarModel`). `vehicles` có một xe chưa bán cho mỗi nhân vật (unique index một phần); xe đã bán giữ lại với `sold_at`. Tiền bán lại dùng loại giao dịch `vehicle_sale`.
- `npc_profiles.arrival`: 0–999 theo thứ tự chuyển đến, không trùng. `npc_schedules` và `work_location_id` chưa dùng vì lịch do server tính.
- `friendships` có một dòng cho mỗi cặp, `character_a` nhỏ hơn `character_b`; khi bị chặn thì `requested_by` là người chặn. Tin nhắn riêng nằm trong `chat_messages`, kênh `dm:<a>:<b>`; `message_reads` giữ tin cuối đã đọc.
- `goods` là danh mục hàng, chỉ đổi bằng migration; `character_goods` là số đang mang. Bốn nhu cầu nằm trong `character_stats`, loại `needs`, được lưu cùng lúc với vị trí.
- Một đường mới là hai dòng `developments` loại `lane`, mỗi lô một nửa; đường thông khi cả hai xong.
- Migration và seed có checksum, mỗi file chỉ chạy một lần. Muốn đổi dữ liệu thì thêm file mới.
- `businesses` là cửa hàng của người chơi; mỗi lô một cửa hàng đang mở và tên không trùng trong số đang mở (unique index một phần). Tiền nằm trong tài khoản sổ cái loại `business`. `business_goods` giữ giá và tồn kho, `business_days` cộng dồn từng ngày trong game.
- `character_achievements` có một dòng cho mỗi thành tựu đã đạt; `characters.title_code` chỉ trỏ tới thành tựu của chính nhân vật đó (khóa ngoại kép). `event_visits` có một dòng cho mỗi sự kiện đã tham gia trong một ngày.
- `path_steps` có một dòng cho mỗi chương đã xong, gắn với giao dịch trả thưởng. Thưởng việc trong ngày không có bảng riêng: khóa giao dịch `daily:<ngày>:<việc>` của tài khoản bảo đảm chỉ trả một lần. `plan_signatures` ghi đề xuất mà kiến trúc sư trưởng đã ký, mỗi người một dòng mỗi ngày.
- `public_incidents` ghi mỗi vụ trên phố, `emergency_calls` ghi mỗi cuộc gọi của người chơi. Cuộc gọi không có việc gì mang trạng thái `false_alarm`; từ lần thứ hai trong 24 giờ thì có thêm một dòng ở `violations` và `fines` (luật `ORD-01`), tiền phạt đi qua sổ cái như mọi khoản khác. Thưởng người báo tin dùng khóa giao dịch `incident:<mã vụ>`, nên chỉ trả một lần.
- `fish_species` và `fishing_gear` là danh mục, đổi bằng migration hoặc seed mới. `character_fishing_gear` là đồ câu đang có, `fish_catches` là từng con đã bắt (còn trong giỏ, đã bán hay đã thả), `fish_book` giữ số lần bắt và con lớn nhất của mỗi loài.
- `football_goods`, `pitches`, `pitch_rates` là danh mục và giá, đổi ở `Seeds/0021_football.sql`. `character_football_goods` là đồ đã mua hoặc thuê tới lúc nào, `football_kits` là bộ đang chọn. `pitch_bookings` cấm chồng giờ trên cùng sân. `football_matches` và `football_match_players` giữ kết quả từng trận.

## Nông trại (0041)

`farms` (mỗi nhân vật một nông trại, `estate` không trùng) → `farm_plots` (đất đã có chủ, khóa chính là số khu) → `farm_cells` (đất và cây từng ô). `farm_works` là công trình, `farm_items` hạt giống và vật tư, `farm_store` nông sản theo loại chất lượng, `farm_counters` và `farm_quest_claims` cho nhiệm vụ, `farm_log` là lịch sử chỉ ghi thêm. Giá nằm ở `farm_crops`, `farm_land_prices`, `farm_work_prices`; quản trị viên sửa được nên seed không ghi đè.

## Đấm, va chạm, thú cưng (0042)

`fines` thêm lý do, tạm giữ và đã chấp hành. `vehicles` thêm hư hỏng và giờ sửa xong. Bảng mới: va chạm xe, thú cưng. Seed `0025` đổi "Bãi đỗ xe Sáng Tạo" thành "Gara Sáng Tạo" và dùng một lô đất trống của thành phố làm "Trung tâm Thú cưng Nova".

## Xăng (0045)

`vehicles.fuel`: phần trăm bình xăng, 0–100, mặc định 100. Giá và mức hao nằm trong `Realm.Domain/PetrolGround.cs` và `CarModel`.

`suites`, `suite_ownership`, `suite_leases`, `suite_keys`: căn hộ và phòng khách sạn. Tòa nào có những căn nào tính từ `Realm.Domain/Suites.cs`; bảng chỉ giữ những gì người chơi đã làm. Hai chỉ mục duy nhất bảo đảm mỗi căn một chủ và một người thuê. `suites.items` là đồ chủ nhà đã tự kê (trống là còn như lúc nhận nhà), `suites.layout` tăng mỗi lần lưu. Tiền cọc nằm ở `CITY_TREASURY` tới khi hết hợp đồng.

`casino_chips`, `casino_rounds`: chip và từng ván. Không bảng nào nối với `ledger_*` hay kim cương, và phải giữ như vậy. Ván còn dở khi máy chủ tắt được trả lại chip lúc khởi động.

## Hội, chợ, bảng xếp hạng, tiết kiệm (0050, 0051)

`organizations` thêm huy hiệu và cách vào hội; mỗi hội có một tài khoản sổ cái loại `club`. `club_waiting`: người xin vào. `room_reads`: đã đọc tới đâu. `market_offers`: món đang bán, đã bán, đã tặng; đồ rời túi người bán ngay khi đăng. `weekly_prizes`, `weekly_closed`: giải tuần, mỗi tuần chốt đúng một lần. `bank_accounts.interest_since`: ngày bắt đầu tính lãi. 0051 mở bán ba mẫu xe máy.

0052: `trips` (chuyến chở khách và món đồ giao giúp đã trả tiền), `club_goals` (mục tiêu tuần đã nhận thưởng).

0053: `holiday_gifts`, mỗi nhân vật mỗi ngày một dòng. Ngày lễ tính ở `Realm.Domain/Holiday.cs`; ngày Tết và Trung thu là bảng ghi tay tới năm 2029, phải bổ sung trước năm 2030.

0054: `home_hearts` (chủ nhà, người thả, tuần); `realm_app` được sửa cột `vehicles.color`.

0057: `season_wallets`, `season_entries` (sổ huy hiệu, không sửa được, số dư không âm), `login_gifts` (một dòng mỗi tài khoản mỗi ngày), `vehicle_vouchers` (xe đã có mà chưa nhận), `gem_orders.character_id` (đơn gói quà cho một nhân vật). Ngày Tết trong `Realm.Domain/Season.cs` là bảng ghi tay tới năm 2029.
