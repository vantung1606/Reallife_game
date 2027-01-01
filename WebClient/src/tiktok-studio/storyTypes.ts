export type StoryMotion = 'zoom_in' | 'zoom_out' | 'pan_left' | 'pan_right';

export interface StoryVoiceInfo {
  id: string;
  label: string;
  gender: string;
  vibe: string;
}

export interface StoryQuotaInfo {
  cfQuotaExhausted: boolean;
  cfResetAtUtc: string | null;
  cfImagesToday: number;
  cfCircuitOpenUntilUtc: string | null;
  cfLastErrorCode: string | null;
  geminiScriptToday: number;
  geminiTtsToday: number;
  geminiExhaustedModels: string[];
}

export interface StoryConfig {
  configured: boolean;
  textModel: string;
  imageModel: string;
  ttsModel: string;
  voices: StoryVoiceInfo[];
  imageProvider?: string;
  quota?: StoryQuotaInfo | null;
}

export interface StoryScene {
  id: string;
  index: number;
  narration: string;
  subtitle: string;
  imagePrompt: string;
  motion: StoryMotion;
  /** Mood hue fallback when no image is generated yet (also tints crossfades) */
  mood: string;
  /** Estimated or actual measured duration in seconds */
  durationSec: number;
  hasImage: boolean;
  hasAudio: boolean;
}

export interface StoryEpisode {
  id: string;
  number: number;
  title: string;
  hook: string;
  cliffhanger: string;
  summary: string;
  caption: string;
  hashtags: string[];
  idea: string;
  scenes: StoryScene[];
  createdAt: number;
}

export interface StorySeries {
  id: string;
  title: string;
  genreId: string;
  styleId: string;
  voiceId: string;
  characterBible: string;
  episodes: StoryEpisode[];
  updatedAt: number;
}

export interface StoryStudioStore {
  version: 1;
  activeSeriesId: string;
  activeEpisodeId: string;
  series: StorySeries[];
}

export interface GenrePreset {
  id: string;
  label: string;
  prompt: string;
}

export interface StylePreset {
  id: string;
  label: string;
  prompt: string;
}

export const GENRE_PRESETS: GenrePreset[] = [
  {
    id: 'tam-ly-nhan-qua',
    label: 'Tâm lý · Nhân quả · Twist',
    prompt: 'Truyện tâm lý đời sống Việt Nam, yếu tố nhân quả sâu sắc, có cú lật plot-twist bất ngờ cuối tập',
  },
  {
    id: 'gia-dinh',
    label: 'Gia đình · Chữa lành',
    prompt: 'Truyện gia đình Việt Nam cảm động, tình thân, hối tiếc và chữa lành, dễ chạm cảm xúc người xem',
  },
  {
    id: 'bi-an',
    label: 'Bí ẩn · Đêm khuya',
    prompt: 'Truyện bí ẩn ly kỳ đời thường, không khí hồi hộp lúc nửa đêm, manh mối bất ngờ và kết mở',
  },
  {
    id: 'cong-so',
    label: 'Công sở · Phản đòn',
    prompt: 'Truyện công sở thực tế, bị coi thường rồi lật ngược tình thế thông minh và thỏa mãn',
  },
];

export const STYLE_PRESETS: StylePreset[] = [
  {
    id: 'cinematic-vn',
    label: 'Phim điện ảnh VN (Chân thực)',
    prompt: 'Realistic 35mm Vietnamese cinema film still photography, natural skin texture, authentic Vietnam home and street setting, warm practical lighting, shallow depth of field, movie photography, no anime, no cartoon, no illustration',
  },
  {
    id: 'painterly-2d',
    label: 'Phim đời sống sáng ấm',
    prompt: 'Natural daylight Vietnamese family drama movie still, authentic Vietnamese neighborhood and interior, soft warm film color grading, realistic photography, 35mm lens, candid emotion, no anime, no cartoon',
  },
  {
    id: 'moody-photo',
    label: 'Phim tâm lý đêm (Cảm xúc)',
    prompt: 'Moody evening Vietnamese cinema film still photography, subtle warm tungsten lamps and cool blue twilight, emotional realistic acting, shallow depth of field, 35mm Kodak Vision3 film look, no anime, no cartoon',
  },
  {
    id: 'retro-90s',
    label: 'Hoài cổ Việt Nam 90s (Film)',
    prompt: 'Nostalgic 1990s Vietnam movie film still photography, faded Kodak Portra film grain, authentic vintage Vietnamese wooden furniture and tiled floor, warm emotional tone, realistic photography, no anime, no cartoon',
  },
];

export const DEFAULT_VOICES: StoryVoiceInfo[] = [
  { id: 'Aoede', label: 'Aoede — Nữ ấm áp, kể chuyện sâu lắng', gender: 'Nữ', vibe: 'Tâm lý / Đời sống' },
  { id: 'Kore', label: 'Kore — Nữ rõ nét, cuốn hút kịch tính', gender: 'Nữ', vibe: 'Drama / Plot-twist' },
  { id: 'Charon', label: 'Charon — Nam trầm ấm, từng trải', gender: 'Nam', vibe: 'Nhân quả / Đêm khuya' },
  { id: 'Puck', label: 'Puck — Nam trẻ trung, nhịp kể nhanh', gender: 'Nam', vibe: 'Hiện đại / Bất ngờ' },
  { id: 'Fenrir', label: 'Fenrir — Nam mạnh mẽ, hồi hộp', gender: 'Nam', vibe: 'Bí ẩn / Cao trào' },
];

export const STARTER_IDEAS: Array<{ label: string; text: string }> = [
  {
    label: 'Bữa cơm cuối của mẹ',
    text: 'Người con trai giàu có 3 năm không về quê, một ngày nhận tin nhắn lạ từ số điện thoại cũ của mẹ dặn tối nay nhớ mở nồi cơm trong bếp cũ.',
  },
  {
    label: 'Tờ vé số trả ơn',
    text: 'Anh shipper nghèo nhường áo mưa cho ông lão ướt sũng giữa đêm bão. Sáng hôm sau ông để lại phong bì vàng với lời dặn đừng mở trước 6 giờ tối.',
  },
  {
    label: 'Căn phòng khóa trái',
    text: 'Vợ mới cưới dọn vào nhà chồng và phát hiện phòng cuối hành lang luôn khóa kín. Mỗi đêm 2 giờ sáng lại có tiếng gõ nhẹ và mùi nhang thoảng qua.',
  },
  {
    label: 'Thực tập sinh bị đuổi',
    text: 'Bị sếp mới cướp bản thiết kế và đuổi việc trước cả công ty, cô thực tập sinh im lặng bước ra — không ngờ hôm sau chủ tịch đích thân gọi cô vào họp.',
  },
];

export const SCENE_MOODS = ['amber', 'rain', 'dusk', 'crimson', 'lantern', 'mist', 'dawn', 'gold'];

export function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function estimateSpeechSec(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  if (!words) return 6;
  return Math.max(4.5, Math.min(18, Math.round((words / 2.9 + 0.65) * 10) / 10));
}

export function buildCaption(caption: string, hashtags: string[]): string {
  const clean = caption.trim();
  const tags = hashtags
    .map(t => t.trim().replace(/^#+/, '').replace(/\s+/g, ''))
    .filter(Boolean)
    .map(t => `#${t}`);
  if (!tags.length) return clean;
  const missing = tags.filter(t => !clean.toLowerCase().includes(t.toLowerCase()));
  return missing.length ? `${clean}\n\n${missing.join(' ')}`.trim() : clean;
}

export function createDemoStore(): StoryStudioStore {
  const seriesId = 'series-demo-me';
  const epId = 'ep-demo-me-1';
  const rawScenes: Array<{
    narration: string;
    subtitle: string;
    imagePrompt: string;
    motion: StoryMotion;
    mood: string;
  }> = [
    {
      narration: 'Ba năm liền lên phố làm ăn, Minh chưa từng một lần quay lại căn nhà cấp bốn cuối ngõ, cho đến tối mưa tháng Mười một ấy.',
      subtitle: 'Ba năm không về quê, cho đến tối mưa tháng Mười một ấy...',
      imagePrompt: 'Solitary Vietnamese man in dark tailored coat standing in a rainy quiet alley at night, holding a glowing smartphone, warm window light far behind, moody cinematic framing',
      motion: 'zoom_in',
      mood: 'rain',
    },
    {
      narration: 'Điện thoại rung lên hai tiếng. Là tin nhắn từ số cũ của mẹ — số máy đã tắt suốt tám tháng kể từ ngày bà nằm viện.',
      subtitle: 'Tin nhắn bất ngờ từ số máy đã tắt của mẹ suốt 8 tháng.',
      imagePrompt: 'Close-up of a man hand holding a wet phone screen glowing amber in dim blue rain, tense expression partially blurred in background, Vietnamese street night',
      motion: 'pan_left',
      mood: 'dusk',
    },
    {
      narration: 'Nội dung chỉ vỏn vẹn bảy chữ: Về nhà đi con, cơm còn nóng. Minh tưởng ai trêu ác, nhưng tay vẫn run khi gọi taxi ngay trong đêm.',
      subtitle: '"Về nhà đi con, cơm còn nóng." — Anh run tay gọi xe ngay trong đêm.',
      imagePrompt: 'Car interior at rainy night looking through windshield streaks, city lights dissolving into golden bokeh, silhouette of passenger gripping his knee anxiously',
      motion: 'zoom_out',
      mood: 'mist',
    },
    {
      narration: 'Cánh cửa gỗ cũ kỹ hé mở theo tiếng cót két quen thuộc. Mùi khói bếp củi và mùi cá kho tiêu bỗng ập vào lồng ngực lạnh ngắt của anh.',
      subtitle: 'Cánh cửa hé mở, mùi cá kho tiêu quen thuộc ập vào lồng ngực.',
      imagePrompt: 'Old modest Vietnamese wooden house doorway slightly open at night, soft warm golden kitchen light spilling onto wet courtyard tiles, nostalgic atmosphere',
      motion: 'zoom_in',
      mood: 'lantern',
    },
    {
      narration: 'Trên chiếc bàn gỗ bạc màu là mâm cơm đúng ba món Minh thích nhất hồi nhỏ. Dưới đáy chén đặt một mảnh giấy gấp làm tư đã ố vàng.',
      subtitle: 'Mâm cơm ba món anh thích nhất, kèm mảnh giấy gấp ố vàng.',
      imagePrompt: 'Simple rustic Vietnamese dinner table lit by a single warm hanging bulb, bowl of steaming rice, clay pot braised fish, a folded yellowed paper note beside chopsticks',
      motion: 'pan_right',
      mood: 'amber',
    },
    {
      narration: 'Nét chữ run rẩy của mẹ viết: Cô Hoa hàng xóm hứa sẽ nấu cho con nếu một ngày con về. Mẹ gửi sẵn tiền gạo đủ mười năm rồi.',
      subtitle: 'Mẹ đã gửi sẵn tiền gạo 10 năm cho hàng xóm nấu chờ anh về.',
      imagePrompt: 'Close-up of trembling handwritten note on aged paper resting beside a ceramic bowl under soft amber lamp light, shallow depth of field, deeply moving tone',
      motion: 'zoom_in',
      mood: 'gold',
    },
    {
      narration: 'Minh bật khóc nức nở. Nhưng đúng lúc anh lật mặt sau tờ giấy, giọng nói lạnh toát vang lên sau lưng: Đọc nốt dòng cuối đi anh.',
      subtitle: 'Lật mặt sau tờ giấy, một giọng nói vang lên sau lưng anh...',
      imagePrompt: 'Dramatic silhouette of an unfamiliar Vietnamese woman standing in the shadowed kitchen doorway behind a seated crying man, high contrast suspense lighting',
      motion: 'zoom_out',
      mood: 'crimson',
    },
    {
      narration: 'Trên mặt sau chỉ ghi một cái tên và số tiền năm trăm triệu. Vì sao mẹ lại giữ bí mật đó suốt đời? Theo dõi ngay để xem Tập 2.',
      subtitle: 'Mặt sau ghi cái tên và khoản nợ 500 triệu. Đón xem Tập 2!',
      imagePrompt: 'Dramatic vertical close-up of a folded note edge catching warm golden light in dark shadows, lingering mysterious mood, cinema cliffhanger frame',
      motion: 'pan_left',
      mood: 'dawn',
    },
  ];

  const scenes: StoryScene[] = rawScenes.map((s, i) => ({
    id: `sc-demo-${i + 1}`,
    index: i + 1,
    narration: s.narration,
    subtitle: s.subtitle,
    imagePrompt: s.imagePrompt,
    motion: s.motion,
    mood: s.mood,
    durationSec: estimateSpeechSec(s.narration),
    hasImage: false,
    hasAudio: false,
  }));

  const ep: StoryEpisode = {
    id: epId,
    number: 1,
    title: 'Bữa cơm cuối cùng của mẹ',
    hook: 'Tin nhắn lúc nửa đêm từ số máy đã tắt suốt 8 tháng của mẹ.',
    cliffhanger: 'Mặt sau mảnh giấy ghi một cái tên lạ và khoản tiền 500 triệu đồng.',
    summary: 'Minh 3 năm không về quê, nhận tin nhắn từ số cũ của mẹ nên trở về nhà cũ. Hàng xóm giữ lời nấu mâm cơm nóng nhưng tiết lộ bí mật ở mặt sau lá thư.',
    caption: 'Ba năm không về, đêm mưa nhận được tin nhắn lạ từ số cũ của mẹ... Xem đến giây cuối nổi da gà!\n\nBấm Theo dõi để xem Tập 2 giải mã bí mật 500 triệu!',
    hashtags: ['truyentamly', 'chuyencuadoi', 'nhanqua', 'ketcauchuyen', 'tap1'],
    idea: STARTER_IDEAS[0].text,
    scenes,
    createdAt: Date.now(),
  };

  const series: StorySeries = {
    id: seriesId,
    title: 'Bữa Cơm Đêm Mưa',
    genreId: 'tam-ly-nhan-qua',
    styleId: 'cinematic-vn',
    voiceId: 'Aoede',
    characterBible: 'Minh: 32-year-old Vietnamese man, neat short black hair, tired expressive eyes, dark navy trench coat over white shirt. Mother house: modest rural Vietnamese kitchen with aged wooden table, warm bare tungsten bulb, clay braised fish pot.',
    episodes: [ep],
    updatedAt: Date.now(),
  };

  return {
    version: 1,
    activeSeriesId: seriesId,
    activeEpisodeId: epId,
    series: [series],
  };
}

const STORE_KEY = 'realm.storyStudio.v1';

export function loadStoryStore(): StoryStudioStore {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return createDemoStore();
    const parsed = JSON.parse(raw) as StoryStudioStore;
    if (parsed && parsed.version === 1 && Array.isArray(parsed.series) && parsed.series.length > 0) {
      return parsed;
    }
  } catch { /* ignore */ }
  return createDemoStore();
}

export function saveStoryStore(store: StoryStudioStore): void {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(store));
  } catch { /* ignore quota */ }
}

export function parseImportedStore(raw: string): StoryStudioStore | null {
  try {
    const parsed = JSON.parse(raw) as Partial<StoryStudioStore>;
    if (parsed && Array.isArray(parsed.series) && parsed.series.length > 0) {
      const firstSeries = parsed.series[0];
      const firstEp = firstSeries?.episodes?.[0];
      if (!firstSeries || !firstEp) return null;
      return {
        version: 1,
        activeSeriesId: parsed.activeSeriesId && parsed.series.some(s => s.id === parsed.activeSeriesId) ? parsed.activeSeriesId : firstSeries.id,
        activeEpisodeId: parsed.activeEpisodeId || firstEp.id,
        series: parsed.series,
      };
    }
  } catch { /* ignore */ }
  return null;
}

// ---------- IndexedDB media storage (images & WAV voiceovers) ----------

const DB_NAME = 'realm-story-media';
const STORE_NAME = 'assets';

function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE_NAME)) {
        req.result.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function mediaKey(episodeId: string, sceneId: string, kind: 'img' | 'audio'): string {
  return `${episodeId}:${sceneId}:${kind}`;
}

export async function putMedia(key: string, value: Blob): Promise<void> {
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch { /* ignore private browsing quota */ }
}

export async function getMedia(key: string): Promise<Blob | null> {
  try {
    const db = await openMediaDb();
    const res = await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve((req.result as Blob) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return res;
  } catch {
    return null;
  }
}

export async function deleteMedia(key: string): Promise<void> {
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch { /* ignore */ }
}

export function base64ToBlob(base64: string, mimeType: string): Blob {
  const bin = atob(base64);
  const len = bin.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mimeType });
}

