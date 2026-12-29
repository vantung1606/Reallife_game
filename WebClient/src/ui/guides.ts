/** The handbook: every guide is a walk through the screen it explains. The codes are known to the server (GuideBook.Codes), which remembers how far a player came. */
export interface GuideStep { /** Value of data-coach of the thing to point at; without it, or while it is not there, the card stands in the middle. */ at?: string; /** The page of the drawing board that has to be open. */ tab?: string; title: string; text: string; /** Goes on by itself when the thing is pressed. */ press?: boolean }
export interface GuideText { code: string; title: string; about: string; steps: GuideStep[] }

export const GUIDES: GuideText[] = [
  { code: 'build', title: 'Dùng bản vẽ nhà', about: 'Kê đồ, xoay, dời, hoàn tác và trả tiền.', steps: [
    { at: 'tabs', title: 'Các mục của bản vẽ', text: 'Mỗi mục lo một việc: đồ đạc, tường cửa, màu sơn, bên ngoài, kiểu nhà, nâng tầng và tiến độ.' },
    { at: 'goods', tab: 'things', title: 'Chọn một món đồ', text: 'Chọn nhóm phòng rồi chạm vào món bạn thích. Món đó hiện ngay trong nhà, chưa mất tiền.', press: true },
    { at: 'piece', title: 'Dời, xoay, cất', text: 'Kéo món đồ trên sàn để dời. Các nút ở đây để xoay, thêm một cái, cất kho hoặc bán.' },
    { at: 'undo', title: 'Đổi ý thì hoàn tác', text: 'Hai nút này lùi lại hoặc làm lại từng bước.' },
    { at: 'pay', title: 'Trả tiền khi đã ưng', text: 'Tổng tiền hiện ở cuối bảng. Bấm Làm luôn thì mới trả tiền. Thoát ra mà chưa trả thì bản vẽ được giữ lại.' }
  ] },
  { code: 'style', title: 'Đổi kiểu nhà', about: 'Mười ba kiểu kiến trúc, xem trước 3D rồi mới gọi thợ.', steps: [
    { at: 'tab-style', title: 'Mở mục Kiểu nhà', text: 'Chạm vào đây để xem các kiểu nhà.', press: true },
    { at: 'style-find', tab: 'style', title: 'Tìm kiểu bạn thích', text: 'Gõ tên, chọn nhóm hoặc sắp theo giá.' },
    { at: 'style-list', tab: 'style', title: 'Chạm để xem trước', text: 'Căn nhà ngoài kia đổi ngay sang kiểu bạn chạm, đúng số tầng và màu sơn của bạn. Xem trước không mất tiền.', press: true },
    { at: 'angles', tab: 'style', title: 'Ngắm từ mọi phía', text: 'Kéo trên màn hình để xoay, hai ngón hoặc lăn chuột để phóng. Các nút này đổi nhanh góc nhìn.' },
    { at: 'style-order', tab: 'style', title: 'Gọi thợ', text: 'Giá và thời gian tính theo số tầng. Đồ đạc, tường và màu sơn trong nhà giữ nguyên.' }
  ] },
  { code: 'floor', title: 'Nâng tầng', about: 'Từ nhà một tầng lên năm tầng: điều kiện, vật liệu, tiến độ.', steps: [
    { at: 'tab-level', title: 'Mở mục Nâng tầng', text: 'Chạm vào đây để xem các cấp nhà.', press: true },
    { at: 'level-next', tab: 'level', title: 'Xem thiết kế tầng mới', text: 'Chạm vào cấp kế tiếp. Căn nhà ngoài kia hiện đúng dáng sẽ xây, theo kiểu nhà bạn đang có.', press: true },
    { at: 'level-checks', tab: 'level', title: 'Kiểm tra điều kiện', text: 'Dấu tích là đã đạt. Dòng đỏ cho biết còn thiếu gì và phải làm gì. Dòng cuối báo trước thứ nào trong nhà phải dời.' },
    { at: 'level-materials', tab: 'level', title: 'Vật liệu', text: 'Thợ mang vật liệu tới, tiền đã nằm trong giá.' },
    { at: 'level-order', tab: 'level', title: 'Xác nhận', text: 'Bấm nút này là trả tiền và thợ bắt đầu dựng giàn giáo. Bạn cứ đi chơi hoặc thoát game, thợ vẫn làm.' },
    { at: 'tab-works', title: 'Theo dõi tiến độ', text: 'Mục này cho biết còn bao lâu và cho dùng kim cương nếu bạn muốn xong sớm.' }
  ] },
  { code: 'speed', title: 'Tăng tốc bằng kim cương', about: 'Rút ngắn thời gian xây, xem giá và số dư trước khi đồng ý.', steps: [
    { at: 'tab-works', title: 'Mở mục Tiến độ', text: 'Công trình đang xây nằm ở đây.', press: true },
    { at: 'speed-meter', tab: 'works', title: 'Thời gian còn lại', text: 'Thanh này chạy theo giờ của máy chủ, nên vẫn đúng khi bạn thoát ra rồi quay lại.' },
    { at: 'speed-options', tab: 'works', title: 'Chọn mức tăng tốc', text: 'Bớt 25%, 50%, 75% thời gian còn lại, hoặc xong ngay. Càng gần xong thì càng rẻ.' },
    { title: 'Xem kỹ rồi mới trả', text: 'Trước khi trừ kim cương, game luôn hỏi lại và cho biết bạn có bao nhiêu, tốn bao nhiêu, còn bao nhiêu. Kim cương kiếm được từ nhiệm vụ tuần và nhiệm vụ ngày.' }
  ] },
  { code: 'vip', title: 'Phòng thử đồ VIP', about: 'Mặc thử cả bộ, so sánh, xem giá rồi mới mua.', steps: [
    { at: 'vip-tab', title: 'Mục VIP', text: 'Các bộ sưu tập có thiết kế riêng nằm ở đây. Quần áo thường vẫn ở mục Trang phục.' },
    { at: 'vip-sets', title: 'Chạm để mặc thử', text: 'Nhân vật mặc ngay cả bộ. Mặc thử không mất kim cương, thoát ra là trở lại đồ cũ.', press: true },
    { title: 'Ngắm từ mọi phía', text: 'Kéo trên người nhân vật để xoay 360 độ, hai ngón hoặc lăn chuột để phóng. Nút Động tác cho đi, chạy, nhảy thử trong bộ đồ.' },
    { at: 'vip-compare', title: 'So với bộ đang mặc', text: 'Giữ nút này để thấy lại bộ cũ, thả ra để thấy bộ mới.' },
    { at: 'vip-buy', title: 'Xem giá rồi mới mua', text: 'Món nào đã có thì không tính tiền nữa. Mua các món còn thiếu cùng lúc rẻ hơn mua lẻ. Game luôn hỏi lại trước khi trừ kim cương.' }
  ] },
  { code: 'park', title: 'Dạo công viên', about: 'Chạy bộ tính giờ, tập thể dục, xích đu, nghỉ chân.', steps: [
    { title: 'Tìm đường vào', text: 'Cổng chính ở Phố Mới Nova, giữa quán cà phê và tiệm tạp hóa. Cổng sau thông ra Đại lộ Nova.' },
    { title: 'Dùng các món trong công viên', text: 'Tới gần máy tập, xích đu, vòi nước hay ghế, nút của món đó sẽ hiện ra. Muốn dừng thì cứ bước đi.' },
    { title: 'Chạy bộ tính giờ', text: 'Chạy trên đường màu cam. Qua góc đầu tiên đồng hồ bắt đầu, chạy đủ bốn cạnh là xong một vòng.' },
    { title: 'Đêm nhạc', text: 'Khoảng 18:30 mỗi tối có nhạc ở sân khấu phía nam. Đứng nghe một lúc thì vui hơn.' }
  ] },
  { code: 'badminton', title: 'Đánh cầu lông', about: 'Thuê vợt, chọn sân, giao cầu và ghi điểm.', steps: [
    { title: 'Thuê vợt', text: 'Quầy mái xanh cạnh sân. Vợt của sân 15 RC cho 30 phút, kèm cầu.' },
    { title: 'Chọn đối thủ', text: 'Đấu với máy ba mức, hoặc mở sân rồi mời bạn bè vào.' },
    { title: 'Giao cầu', text: 'Khi hiện "Tới lượt bạn giao cầu", bấm Giao ngắn hoặc Giao dài. Cầu phải rơi vào ô chéo bên kia.' },
    { title: 'Đánh trả', text: 'Vòng vàng dưới đất là chỗ cầu sẽ rơi. Chạy tới đó rồi bấm Đập, Cao sâu hoặc Bỏ nhỏ. Giữ hướng nào, cầu bay về hướng đó.' },
    { title: 'Ghi điểm', text: 'Lượt nào thắng cũng được một điểm và được giao cầu tiếp. Với xa hay chạy quá nhanh thì đánh kém chính xác.' }
  ] },
  { code: 'petrol', title: 'Đổ xăng', about: 'Xem đồng hồ xăng, tìm trạm, đổ xăng, làm gì khi hết.', steps: [
    { title: 'Đồng hồ xăng', text: 'Thanh vàng dưới số km/h là xăng còn trong bình. Một bình đầy chạy được hơn 12 km. Thanh đỏ là sắp hết.' },
    { title: 'Tới trạm', text: 'Trạm xăng Nova nằm ở cuối phía đông Đại lộ Nova. Vào lối bên trái, dừng sát cột bơm.' },
    { title: 'Đổ xăng', text: 'Bấm nút Đổ xăng, chọn mức muốn đổ rồi trả tiền. Đợi vài giây cho xăng vào bình.' },
    { title: 'Lỡ hết xăng', text: 'Xe vẫn lết được thật chậm. Mở Quản lý, mục Xăng, gọi người mang một can tới tận nơi.' }
  ] },
  { code: 'bus', title: 'Đi xe buýt', about: 'Năm tuyến từ Bến xe Nova, rẻ hơn taxi.', steps: [
    { title: 'Ra bến', text: 'Bến xe Nova ở cuối phía đông Đại lộ Nova, đối diện trạm xăng. Mỗi tuyến có một chỗ đỗ riêng.' },
    { title: 'Chọn tuyến và chờ', text: 'Tới quầy vé hoặc chỗ đỗ, chọn tuyến rồi đứng đợi. Cứ 40 giây có một chuyến. Xe chạy mới trừ tiền vé.' },
    { title: 'Đổi ý', text: 'Bấm Thôi trên bảng chờ, hoặc đi khỏi bến. Bạn không mất đồng nào.' },
    { title: 'Đi về', text: 'Xuống xe ở đâu thì bảng trạm ở ngay đó. Tới gần bảng, bấm Đi xe buýt để về lại bến.' }
  ] },
  { code: 'flat', title: 'Chung cư', about: 'Thuê hoặc mua căn hộ, vào nhà, mời bạn, bán lại.', steps: [
    { title: 'Chọn tòa nhà', text: 'Có 27 tòa chung cư ở phố Kỹ Sư và Đổi Mới. Chọn một tòa ở đây, hoặc hỏi quầy lễ tân ngay trong sảnh.' },
    { title: 'Thuê hay mua', text: 'Thuê tính theo ngày thật, có cọc và được trả lại khi hết hợp đồng. Mua thì ở mãi, có giấy chứng nhận, mỗi ngày tốn một ít phí điện nước.' },
    { title: 'Lên nhà', text: 'Vào sảnh, bấm thang máy và chọn tầng. Số trên cửa cho biết tầng và căn: 0501 là tầng 5, căn 1. Bấm nút ở cửa để vào.' },
    { title: 'Mời bạn', text: 'Đưa chìa cho người tin cậy, hoặc mở cửa đón khách khi có tiệc. Người lạ chỉ bấm chuông được thôi.' },
    { title: 'Bán hoặc cho thuê', text: 'Chủ nhà treo biển bán hay cho thuê bao nhiêu tùy ý. Tiền thuê về ví của bạn sau khi trừ 10% thuế.' }
  ] },
  { code: 'hotel', title: 'Khách sạn', about: 'Nhận phòng, thời gian thuê, trả phòng, tự mở khách sạn.', steps: [
    { title: 'Chọn hạng phòng', text: 'Phòng thường, cao cấp, gia đình, VIP và phòng tổng thống. Phòng càng rộng, càng ở tầng cao thì càng đắt.' },
    { title: 'Nhận phòng', text: 'Chọn số đêm rồi trả tiền ở quầy lễ tân hoặc ngay trên điện thoại. Một đêm dài 48 phút, bằng một ngày trong thành phố.' },
    { title: 'Vào phòng', text: 'Đi thang máy lên đúng tầng, tìm số phòng trên cửa. Khách sạn cho thêm bốn chìa cho người đi cùng.' },
    { title: 'Trả phòng', text: 'Hết giờ phòng tự trả. Muốn ở thêm thì gia hạn trước khi hết giờ. Trả sớm không được hoàn tiền.' },
    { title: 'Mở khách sạn', text: 'Có đất thương mại đủ rộng thì xây được khách sạn. Khách thuê phòng nào, tiền về ví bạn sau khi trừ 10% thuế.' }
  ] },
  { code: 'casino', title: 'Casino', about: 'Nhận chip, luật từng trò, giới hạn mỗi ngày.', steps: [
    { title: 'Chip để chơi cho vui', text: 'Quầy chip phát miễn phí một lần mỗi ngày. Chip không mua được bằng tiền và không đổi ra tiền hay quà.' },
    { title: 'Năm trò', text: 'Poker, xì dách, roulette, xúc xắc và máy kéo. Tới bàn nào thì bấm nút ở bàn đó.' },
    { title: 'Xem trước cơ hội thắng', text: 'Trò nào cũng ghi rõ tỷ lệ thắng và số chip nhận về. Kết quả do máy chủ rút, mọi ván đều nằm trong lịch sử.' },
    { title: 'Dừng đúng lúc', text: 'Mỗi ngày có số ván tối đa. Tính lâu dài thì nhà cái luôn lợi hơn, nên hãy coi đây là trò giải trí.' }
  ] },
  { code: 'club', title: 'Hội nhóm', about: 'Lập hội, nhận người, quỹ chung, phòng trò chuyện.', steps: [
    { title: 'Vào hoặc lập hội', text: 'Tìm một hội đang mở rồi bấm Vào hội. Muốn làm trưởng hội thì lập hội mới, tốn 500 RC.' },
    { title: 'Trò chuyện', text: 'Mỗi hội có phòng riêng trong Tin nhắn. Tin nhắn còn đó để người vắng mặt đọc sau.' },
    { title: 'Quỹ hội', text: 'Ai cũng góp được. Chỉ trưởng hội lấy quỹ ra thưởng cho mọi người, và ai góp bao nhiêu đều hiện tên.' },
    { title: 'Giúp việc', text: 'Trưởng hội chọn phó hội để cùng duyệt người xin vào. Trao chức trưởng hội trước khi muốn rời đi.' }
  ] },
  { code: 'market', title: 'Chợ người chơi', about: 'Bán cá, nông sản, đồ dùng; tặng quà cho bạn.', steps: [
    { title: 'Mua', text: 'Chạm vào giá, rồi chạm lần nữa để trả. Món vào túi, giỏ cá hoặc kho nông trại của bạn ngay.' },
    { title: 'Bán', text: 'Chọn món trong túi và đặt giá. Món rời túi lúc đem rao, nên không ai mua hụt. Lấy lại lúc nào cũng được.' },
    { title: 'Để riêng cho bạn bè', text: 'Chọn tên bạn thì chỉ người đó thấy và mua được. Đây là cách trao đổi an toàn: trả tiền xong mới nhận đồ.' },
    { title: 'Tặng quà', text: 'Chọn bạn rồi đánh dấu Tặng. Quà tới ngay, không mất phí, mỗi ngày tối đa 30 lần.' }
  ] },
  { code: 'garden', title: 'Vườn sau nhà', about: 'Ra sân sau trồng rau, tưới nước, thu hoạch và bán nông sản.', steps: [
    { title: 'Đi ra vườn sau nhà', text: 'Từ cửa chính, đi vòng qua hông nhà (lối đỗ xe) ra hàng rào phía sau là thấy 6 luống đất. Hoặc bấm “Chỉ đường tới vườn” / chạm trực tiếp vào một luống ở bảng này.' },
    { title: 'Đứng sát luống và gieo hạt', text: 'Đứng trước một luống trống cho tới khi hiện nút “Gieo hạt”, rồi mở mục Hạt giống và bấm Gieo. Các nhân vật cùng tài khoản dùng chung một mảnh vườn.' },
    { title: 'Tưới nước hoặc đợi trời mưa', text: 'Gieo xong phải tưới nước thì cây mới lớn. Đất khô cây chỉ tạm dừng chứ không héo; trời mưa cả vườn tự ẩm. Bạn bè cũng sang tưới giúp được.' },
    { title: 'Thu hoạch và bán nông sản', text: 'Khi trên luống hiện ngôi sao vàng là cây đã chín, bấm “Thu hoạch”. Nông sản dùng để ăn, nấu ăn trong bếp nhà mình hoặc bán cho xe thu mua ngay tại sân nhà.' }
  ] },
  { code: 'billiards', title: 'Bi-a 4 tầng', about: 'CLB Bi-a & Bar với 13 bàn 8-bi chơi online hoặc đấu với máy.', steps: [
    { title: 'Chọn tầng và bàn', text: 'Tới CLB Bi-a & Bar (4 tầng: Sảnh Bar, Phổ thông, Đấu hạng, VIP). Lại gần bàn bất kỳ nhấn E, hoặc mở Menu → Bi-a 4 tầng để chọn bàn trực tiếp.' },
    { title: 'Đấu online hoặc với máy', text: 'Chọn mức máy Dễ / Vừa / Khó để tập luyện, hoặc mở bàn online mời bạn bè vào đánh. Bàn đang đấu có thể vào Xem trực tiếp.' },
    { title: 'Ngắm, chỉnh xoáy và ra cơ', text: 'Kéo trực tiếp trên bàn để xoay hướng ngắm (đường đỏ là bi sai nhóm). Chỉnh lực đánh và điểm xoáy trên bi cái, chạm nút Đánh để ra cơ.' },
    { title: 'Luật 8-bi cơ bản', text: 'Sau cú phá bi hợp lệ, bi đầu tiên rơi vào lỗ sẽ chia nhóm bi trơn / sọc. Đánh hết nhóm bi của mình rồi mới đưa bi số 8 vào lỗ để thắng.' }
  ] }
];
/** The guide that opens by itself with a page of the drawing board. */
export const GUIDE_OF: Record<string, string> = { things: 'build', style: 'style', level: 'floor', works: 'speed' };
export const STATUS_NAMES = { new: 'Chưa xem', active: 'Đang xem dở', done: 'Đã xem', skipped: 'Đã bỏ qua' } as const;
