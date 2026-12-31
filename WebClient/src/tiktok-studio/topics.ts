export type SceneTopicId = 'racing' | 'house' | 'pets' | 'billiards';

export interface SceneTopic {
  id: SceneTopicId;
  shortTitle: string;
  desc: string;
  tag: string;
  hook: string;
  cta: string;
  caption: string;
  defaultDuration: 12 | 18 | 24;
  accent: string;
}

export const SCENE_TOPICS: readonly SceneTopic[] = [
  {
    id: 'racing',
    shortTitle: '8 Siêu xe đua',
    desc: 'Quay bàn xoay 3D trọn bộ 8 xe đua',
    tag: 'CẬP NHẬT MỚI',
    hook: '8 siêu xe đua mở FREE\nSửa xe cũng 0 đồng!',
    cta: 'Vào Racing World thử ngay!',
    caption: 'Tin vui cho dân tốc độ REALM: toàn bộ 8 siêu xe đua giờ lái MIỄN PHÍ, phí sửa xe ở gara phố và đường đua cũng 0 đồng! Rủ hội vào đua ngay hôm nay. #REALM #GameViet #DuaXe #SieuXe #Free',
    defaultDuration: 18,
    accent: '#c76443',
  },
  {
    id: 'house',
    shortTitle: 'Nhà 4 tầng 3D',
    desc: 'Xoay ngoại thất, mở cửa & vào nội thất',
    tag: 'KIẾN TRÚC 3D',
    hook: 'Nhà hiện đại 4 tầng\nCầu thang & cửa mới!',
    cta: 'Thiết kế nhà mơ ước ở REALM!',
    caption: 'Từ ngoại thất 4 tầng tới nội thất bên trong khớp từng chi tiết: cửa bản lề đồng đóng/mở chủ động, cầu thang 2 chiều lên xuống cực mượt! #REALM #XayNha #Game3D #LifeSimulation',
    defaultDuration: 18,
    accent: '#5d84a6',
  },
  {
    id: 'pets',
    shortTitle: '10 Thú cưng 3D',
    desc: 'Corgi, Shiba, mèo, vẹt & thỏ chạy trên cỏ',
    tag: 'THÚ CƯNG 3D',
    hook: '10 thú cưng siêu cưng\nDắt dạo khắp công viên!',
    cta: 'Nhận nuôi bé cưng ở REALM!',
    caption: 'Corgi, Shiba, Golden, Poodle, Husky, 3 giống mèo, vẹt biết bay và thỏ bông — đủ 10 bé cưng 3D cho ăn, vuốt ve và dắt đi dạo mỗi ngày! #REALM #ThuCung #Cute #GameViet',
    defaultDuration: 18,
    accent: '#4f8a65',
  },
  {
    id: 'billiards',
    shortTitle: 'CLB Bi-a 8-bi',
    desc: 'Cú phá bi & combo vật lý bàn bi-a dọc',
    tag: 'CLB BI-A 4 TẦNG',
    hook: 'Quán bi-a 4 tầng 13 bàn\nChơi online hay đấu máy?',
    cta: 'Lập hội đánh 8-bi trong REALM!',
    caption: 'Chưa biết tối nay rủ bạn đi đâu? Ghé ngay CLB Bi-a & Bar 4 tầng trong REALM — 13 bàn 8-bi, vật lý chuẩn, chơi online hoặc đấu máy 3 mức siêu mượt! #REALM #Bia #GameOnline #GameViet',
    defaultDuration: 18,
    accent: '#856022',
  },
];

const LAST_KEY = 'realm.ttStudio.lastTopic';

export function getTopic(id: SceneTopicId): SceneTopic {
  return SCENE_TOPICS.find(t => t.id === id) ?? SCENE_TOPICS[0];
}

export function pickNextTopic(current?: SceneTopicId): SceneTopic {
  let prev = current;
  if (!prev) {
    try {
      const saved = localStorage.getItem(LAST_KEY) as SceneTopicId | null;
      if (saved && SCENE_TOPICS.some(t => t.id === saved)) prev = saved;
    } catch { /* ignore storage errors */ }
  }
  const idx = prev ? SCENE_TOPICS.findIndex(t => t.id === prev) : -1;
  return SCENE_TOPICS[(idx + 1) % SCENE_TOPICS.length];
}

export function rememberTopic(id: SceneTopicId) {
  try { localStorage.setItem(LAST_KEY, id); } catch { /* ignore storage errors */ }
}

