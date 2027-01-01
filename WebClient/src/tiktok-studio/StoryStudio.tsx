import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { StoryComposer, type ExportResult } from './storyComposer';
import {
  base64ToBlob,
  buildCaption,
  DEFAULT_VOICES,
  deleteMedia,
  estimateSpeechSec,
  GENRE_PRESETS,
  getMedia,
  loadStoryStore,
  mediaKey,
  newId,
  parseImportedStore,
  putMedia,
  saveStoryStore,
  SCENE_MOODS,
  STARTER_IDEAS,
  STYLE_PRESETS,
  type StoryConfig,
  type StoryEpisode,
  type StoryMotion,
  type StoryScene,
  type StorySeries,
  type StoryStudioStore,
} from './storyTypes';

interface CreatorInfo {
  creatorAvatarUrl: string;
  creatorUsername: string;
  creatorNickname: string;
  privacyLevelOptions: string[];
  commentDisabled: boolean;
  duetDisabled: boolean;
  stitchDisabled: boolean;
  maxVideoPostDurationSec: number;
}

interface MeData {
  connected: boolean;
  config: { configured: boolean; redirectUri: string; scopes: string; missingConfig: string[] };
  profile: { openId: string; displayName: string; avatarUrl: string; username: string } | null;
  creatorInfo: CreatorInfo | null;
  scopes: string[];
  warning: string | null;
}

interface SceneMediaEntry {
  imgUrl?: string;
  audioBlob?: Blob;
  audioUrl?: string;
}

const PRIVACY_LABELS: Record<string, string> = {
  PUBLIC_TO_EVERYONE: 'Public (Mọi người)',
  MUTUAL_FOLLOW_FRIENDS: 'Bạn bè',
  FOLLOWER_OF_CREATOR: 'Người theo dõi',
  SELF_ONLY: 'Chỉ mình tôi (Riêng tư)',
};

const MOTION_LABELS: Record<StoryMotion, string> = {
  zoom_in: 'Phóng vào nhẹ',
  zoom_out: 'Lùi ra nhẹ',
  pan_left: 'Lia sang trái',
  pan_right: 'Lia sang phải',
};

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function StoryStudio() {
  // TikTok & Gemini status
  const [me, setMe] = useState<MeData | null>(null);
  const [aiConfig, setAiConfig] = useState<StoryConfig | null>(null);
  const [banner, setBanner] = useState<{ text: string; kind: 'ok' | 'err' | 'warn' } | null>(null);

  // Story store (text metadata persisted in localStorage)
  const [store, setStore] = useState<StoryStudioStore>(() => loadStoryStore());
  const [mediaMap, setMediaMap] = useState<Record<string, SceneMediaEntry>>({});
  const [mediaLoadedFor, setMediaLoadedFor] = useState<string>('');

  // Generation settings
  const [sceneCount, setSceneCount] = useState<6 | 8 | 9 | 10>(9);
  const [quality, setQuality] = useState<'720' | '1080'>('720');
  const [bgmEnabled, setBgmEnabled] = useState(true);
  const [bgmVolume, setBgmVolume] = useState(0.14);

  // Busy states
  const [scriptBusy, setScriptBusy] = useState(false);
  const [batchBusy, setBatchBusy] = useState(false);
  const [batchNote, setBatchNote] = useState('');
  const [sceneBusy, setSceneBusy] = useState<Record<string, 'img' | 'tts' | undefined>>({});
  const batchStopRef = useRef(false);

  // Composer / stage state
  const [viewMode, setViewMode] = useState<'preview' | 'exported'>('preview');
  const [isPlaying, setIsPlaying] = useState(false);
  const [playSec, setPlaySec] = useState(0);
  const [totalSec, setTotalSec] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [exportElapsed, setExportElapsed] = useState(0);
  const [exportTotal, setExportTotal] = useState(0);
  const [exported, setExported] = useState<ExportResult | null>(null);
  const [manualFile, setManualFile] = useState<File | null>(null);
  const [manualUrl, setManualUrl] = useState<string | null>(null);

  // TikTok publish state
  const [postMode, setPostMode] = useState<'direct' | 'inbox'>('direct');
  const [privacyLevel, setPrivacyLevel] = useState('');
  const [allowComment, setAllowComment] = useState(false);
  const [allowDuet, setAllowDuet] = useState(false);
  const [allowStitch, setAllowStitch] = useState(false);
  const [discloseOn, setDiscloseOn] = useState(false);
  const [brandOrganic, setBrandOrganic] = useState(false);
  const [brandContent, setBrandContent] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [status, setStatus] = useState<{ title: string; detail: string; linkUrl?: string; linkLabel?: string } | null>(null);

  // Import/export feedback
  const [importOpen, setImportOpen] = useState(false);
  const [playingAudioScene, setPlayingAudioScene] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const composerRef = useRef<StoryComposer | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const pollRef = useRef<number | null>(null);
  const mediaUrlsRef = useRef<string[]>([]);

  const activeSeries: StorySeries = useMemo(() => {
    return store.series.find(s => s.id === store.activeSeriesId) ?? store.series[0];
  }, [store]);

  const activeEpisode: StoryEpisode = useMemo(() => {
    return activeSeries.episodes.find(e => e.id === store.activeEpisodeId) ?? activeSeries.episodes[activeSeries.episodes.length - 1];
  }, [activeSeries, store.activeEpisodeId]);

  const previousEpisode: StoryEpisode | null = useMemo(() => {
    const idx = activeSeries.episodes.findIndex(e => e.id === activeEpisode.id);
    return idx > 0 ? activeSeries.episodes[idx - 1] : null;
  }, [activeSeries, activeEpisode]);

  const genrePreset = useMemo(() => GENRE_PRESETS.find(g => g.id === activeSeries.genreId) ?? GENRE_PRESETS[0], [activeSeries.genreId]);
  const stylePreset = useMemo(() => STYLE_PRESETS.find(s => s.id === activeSeries.styleId) ?? STYLE_PRESETS[0], [activeSeries.styleId]);
  const voices = aiConfig?.voices?.length ? aiConfig.voices : DEFAULT_VOICES;
  const dims = quality === '1080' ? { w: 1080, h: 1920, bps: 3_800_000 } : { w: 720, h: 1280, bps: 2_200_000 };
  const canExport = typeof MediaRecorder !== 'undefined' && typeof HTMLCanvasElement !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype;

  // Save text store cleanly to localStorage
  useEffect(() => {
    saveStoryStore(store);
  }, [store]);

  // Helper updaters for series/episode/scene
  const updateActiveSeries = (fn: (s: StorySeries) => StorySeries) => {
    setStore(prev => ({
      ...prev,
      series: prev.series.map(s => (s.id === activeSeries.id ? { ...fn(s), updatedAt: Date.now() } : s)),
    }));
  };

  const updateActiveEpisode = (fn: (ep: StoryEpisode) => StoryEpisode) => {
    updateActiveSeries(s => ({
      ...s,
      episodes: s.episodes.map(e => (e.id === activeEpisode.id ? fn(e) : e)),
    }));
  };

  const updateScene = (sceneId: string, fn: (sc: StoryScene) => StoryScene) => {
    updateActiveEpisode(ep => ({
      ...ep,
      scenes: ep.scenes.map(sc => (sc.id === sceneId ? fn(sc) : sc)),
    }));
  };

  // Load auth & Gemini config on mount
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('error')) setBanner({ text: params.get('error')!, kind: 'err' });
    else if (params.get('connected') === '1') setBanner({ text: 'Đã kết nối TikTok Production thành công!', kind: 'ok' });

    fetch('/api/tiktok-studio/me', { cache: 'no-store' })
      .then(r => r.json())
      .then(json => {
        const d = json?.data as MeData | undefined;
        if (!d) { setBanner({ text: 'Không kết nối được máy chủ TikTok Studio.', kind: 'err' }); return; }
        setMe(d);
        if (d.warning) setBanner({ text: `Lưu ý: ${d.warning}`, kind: 'warn' });
      })
      .catch(() => setBanner({ text: 'Không kết nối được máy chủ.', kind: 'err' }));

    fetch('/api/tiktok-studio/story/config', { cache: 'no-store' })
      .then(r => r.json())
      .then(json => {
        const c = json?.data as StoryConfig | undefined;
        if (c) setAiConfig(c);
      })
      .catch(() => { /* silently ignore if offline */ });

    return () => {
      if (pollRef.current !== null) window.clearInterval(pollRef.current);
      composerRef.current?.dispose();
      composerRef.current = null;
      audioElRef.current?.pause();
    };
  }, []);

  // Load IndexedDB media blobs whenever activeEpisode changes
  useEffect(() => {
    let cancelled = false;
    const epId = activeEpisode.id;
    const scenes = activeEpisode.scenes;

    const load = async () => {
      // Revoke old URLs before replacing
      for (const u of mediaUrlsRef.current) URL.revokeObjectURL(u);
      mediaUrlsRef.current = [];

      const next: Record<string, SceneMediaEntry> = {};
      for (const sc of scenes) {
        const entry: SceneMediaEntry = {};
        const imgBlob = await getMedia(mediaKey(epId, sc.id, 'img'));
        if (imgBlob) {
          const u = URL.createObjectURL(imgBlob);
          entry.imgUrl = u;
          mediaUrlsRef.current.push(u);
        }
        const audioBlob = await getMedia(mediaKey(epId, sc.id, 'audio'));
        if (audioBlob) {
          const u = URL.createObjectURL(audioBlob);
          entry.audioBlob = audioBlob;
          entry.audioUrl = u;
          mediaUrlsRef.current.push(u);
        }
        next[sc.id] = entry;
      }
      if (!cancelled) {
        setMediaMap(next);
        setMediaLoadedFor(epId);
        setPlaySec(0);
        setIsPlaying(false);
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [activeEpisode.id, activeEpisode.scenes.length]);

  // Revoke exported & manual URLs cleanly
  useEffect(() => () => { if (exported?.url) URL.revokeObjectURL(exported.url); }, [exported]);
  useEffect(() => {
    if (!manualFile) { setManualUrl(null); return; }
    const u = URL.createObjectURL(manualFile);
    setManualUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [manualFile]);

  // Branded Content cannot be SELF_ONLY
  useEffect(() => {
    if (discloseOn && brandContent && privacyLevel === 'SELF_ONLY') {
      setPrivacyLevel('');
    }
  }, [discloseOn, brandContent, privacyLevel]);

  // Prepare canvas composer whenever active episode, media, BGM or dimensions change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || mediaLoadedFor !== activeEpisode.id || exporting) return;
    let cancelled = false;

    const sync = async () => {
      try {
        if (!composerRef.current) composerRef.current = new StoryComposer(canvas);
        const composer = composerRef.current;
        composer.stopPreview();
        setIsPlaying(false);

        const inputs = activeEpisode.scenes.map(sc => ({
          scene: sc,
          imageUrl: mediaMap[sc.id]?.imgUrl ?? null,
          audioBlob: mediaMap[sc.id]?.audioBlob ?? null,
        }));
        const total = await composer.prepare(inputs, {
          seriesTitle: activeSeries.title,
          episodeNumber: activeEpisode.number,
          episodeTitle: activeEpisode.title,
          width: dims.w,
          height: dims.h,
          videoBps: dims.bps,
          bgmEnabled,
          bgmVolume,
          ctaEnding: `Theo dõi để xem Tập ${activeEpisode.number + 1} →`,
        });
        if (!cancelled) {
          setTotalSec(total);
          composer.drawAt(Math.min(Math.max(0, playSec), Math.max(0, total - 0.05)));
        }
      } catch (err) {
        if (!cancelled) setBanner({ text: `Lỗi khởi tạo khung video: ${err instanceof Error ? err.message : String(err)}`, kind: 'err' });
      }
    };
    void sync();
    return () => { cancelled = true; };
  }, [activeEpisode, activeSeries.title, mediaMap, mediaLoadedFor, dims.w, dims.h, dims.bps, bgmEnabled, bgmVolume, exporting]);

  const togglePlayPreview = () => {
    const composer = composerRef.current;
    if (!composer || exporting) return;
    if (isPlaying) {
      composer.stopPreview();
      setIsPlaying(false);
      return;
    }
    setViewMode('preview');
    const startAt = playSec >= totalSec - 0.2 ? 0 : playSec;
    setIsPlaying(true);
    composer.startPreview(
      startAt,
      sec => setPlaySec(sec),
      () => setIsPlaying(false),
    );
  };

  const jumpToScene = (index: number) => {
    const composer = composerRef.current;
    if (!composer || exporting) return;
    composer.stopPreview();
    setIsPlaying(false);
    setViewMode('preview');
    const sec = Math.min(composer.getTotalDuration() - 0.1, composer.getSceneStart(index) + 0.52);
    setPlaySec(sec);
    composer.drawAt(sec);
  };

  const fullCaptionText = useMemo(() => buildCaption(activeEpisode.caption, activeEpisode.hashtags), [activeEpisode.caption, activeEpisode.hashtags]);
  const estimatedTotalSec = useMemo(
    () => totalSec > 0 ? totalSec : activeEpisode.scenes.reduce((n, sc) => n + (sc.durationSec || estimateSpeechSec(sc.narration)), 0),
    [totalSec, activeEpisode.scenes],
  );
  const readyImageCount = activeEpisode.scenes.filter(sc => Boolean(mediaMap[sc.id]?.imgUrl)).length;
  const readyAudioCount = activeEpisode.scenes.filter(sc => Boolean(mediaMap[sc.id]?.audioBlob)).length;
  const hitsCreatorRewards = estimatedTotalSec >= 60;

  const aiReady = Boolean(aiConfig?.configured);
  const canCallAi = Boolean(me?.connected && aiReady);

  // ---------- Series / Episode Management ----------

  const createNewSeries = () => {
    const sId = newId('series');
    const eId = newId('ep');
    const scId = newId('sc');
    const freshEp: StoryEpisode = {
      id: eId,
      number: 1,
      title: 'Tập 1 (Chưa đặt tên)',
      hook: '',
      cliffhanger: '',
      summary: '',
      caption: '',
      hashtags: ['truyentamly', 'nhanqua', 'ketcauchuyen', 'tap1'],
      idea: '',
      scenes: [
        {
          id: scId,
          index: 1,
          narration: 'Hãy nhập ý tưởng phía trên rồi bấm "Tạo kịch bản AI" để AI tự viết 9 cảnh chuẩn 60–75 giây.',
          subtitle: 'Nhập ý tưởng và bấm "Tạo kịch bản AI" để bắt đầu.',
          imagePrompt: 'Atmospheric warm Vietnamese evening street scene, cinematic vertical 9:16 storytelling frame',
          motion: 'zoom_in',
          mood: 'amber',
          durationSec: 7.5,
          hasImage: false,
          hasAudio: false,
        },
      ],
      createdAt: Date.now(),
    };
    const freshSeries: StorySeries = {
      id: sId,
      title: 'Series Mới',
      genreId: GENRE_PRESETS[0].id,
      styleId: STYLE_PRESETS[0].id,
      voiceId: 'Aoede',
      characterBible: '',
      episodes: [freshEp],
      updatedAt: Date.now(),
    };
    setStore(prev => ({
      version: 1,
      activeSeriesId: sId,
      activeEpisodeId: eId,
      series: [freshSeries, ...prev.series],
    }));
    setExported(null);
    setViewMode('preview');
    setBanner({ text: 'Đã tạo series mới! Nhập ý tưởng (hoặc chọn gợi ý) rồi bấm "Tạo kịch bản AI".', kind: 'ok' });
  };

  const createNextEpisode = () => {
    const nextNum = Math.max(...activeSeries.episodes.map(e => e.number)) + 1;
    const prev = activeSeries.episodes[activeSeries.episodes.length - 1];
    const eId = newId('ep');
    const freshEp: StoryEpisode = {
      id: eId,
      number: nextNum,
      title: `Tập ${nextNum} (Nối tiếp Tập ${prev.number})`,
      hook: prev.cliffhanger || '',
      cliffhanger: '',
      summary: '',
      caption: `Tập ${nextNum} — Tiếp nối câu chuyện "${activeSeries.title}"!\n\nTheo dõi để xem tập kế tiếp.`,
      hashtags: [...new Set([...prev.hashtags.filter(t => !/^tap\d+$/i.test(t)), `tap${nextNum}`])],
      idea: prev.cliffhanger
        ? `Tiếp nối trực tiếp nút thắt cuối Tập ${prev.number}: "${prev.cliffhanger}". Đẩy cao mâu thuẫn và tiết lộ bí mật mới.`
        : `Tiếp nối Tập ${prev.number} của series "${activeSeries.title}".`,
      scenes: [
        {
          id: newId('sc'),
          index: 1,
          narration: `Bấm "Tạo kịch bản AI" để AI tự viết tiếp Tập ${nextNum}, giữ nguyên ngoại hình nhân vật từ Tập ${prev.number}.`,
          subtitle: `Sẵn sàng tạo kịch bản Tập ${nextNum} giữ nguyên nhân vật.`,
          imagePrompt: 'Dramatic continuation scene, warm moody cinematic Vietnamese storytelling vertical 9:16',
          motion: 'zoom_in',
          mood: 'dusk',
          durationSec: 7.5,
          hasImage: false,
          hasAudio: false,
        },
      ],
      createdAt: Date.now(),
    };
    updateActiveSeries(s => ({ ...s, episodes: [...s.episodes, freshEp] }));
    setStore(prevStore => ({ ...prevStore, activeEpisodeId: eId }));
    setExported(null);
    setViewMode('preview');
    setBanner({ text: `Đã mở Tập ${nextNum}! Đã tự động giữ hồ sơ nhân vật & nút thắt Tập ${prev.number} — bấm "Tạo kịch bản AI" nhé.`, kind: 'ok' });
  };

  // ---------- AI Generation Calls ----------

  const postStoryJson = async <T,>(url: string, payload: unknown, retryOn429 = false): Promise<T> => {
    const attempt = async (): Promise<Response> =>
      fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

    let res = await attempt();
    if (res.status === 429 && retryOn429) {
      await new Promise(r => window.setTimeout(r, 3800));
      res = await attempt();
    }
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json?.success) {
      throw new Error(json?.error?.message || `Lỗi máy chủ (HTTP ${res.status})`);
    }
    return json.data as T;
  };

  const handleGenerateScript = async () => {
    if (!canCallAi || scriptBusy || batchBusy || exporting) return;
    if (!activeEpisode.idea.trim()) {
      setBanner({ text: 'Hãy nhập ý tưởng câu chuyện (hoặc bấm 1 gợi ý nhanh).', kind: 'warn' });
      return;
    }
    setScriptBusy(true);
    setBanner(null);
    try {
      const data = await postStoryJson<{
        seriesTitle: string;
        episodeNumber: number;
        episodeTitle: string;
        hook: string;
        characterBible: string;
        cliffhanger: string;
        episodeSummary: string;
        tiktokCaption: string;
        hashtags: string[];
        scenes: Array<{ index: number; narration: string; subtitle: string; imagePrompt: string; motion: StoryMotion }>;
      }>('/api/tiktok-studio/story/script', {
        idea: activeEpisode.idea,
        genre: genrePreset.prompt,
        visualStyle: stylePreset.prompt,
        sceneCount,
        seriesTitle: activeSeries.title,
        episodeNumber: activeEpisode.number,
        previousSummary: previousEpisode?.summary || '',
        previousCliffhanger: previousEpisode?.cliffhanger || '',
        characterBible: activeSeries.characterBible || '',
      });

      // Clear old media for this episode because script scenes changed
      for (const oldSc of activeEpisode.scenes) {
        await deleteMedia(mediaKey(activeEpisode.id, oldSc.id, 'img'));
        await deleteMedia(mediaKey(activeEpisode.id, oldSc.id, 'audio'));
      }
      for (const u of mediaUrlsRef.current) URL.revokeObjectURL(u);
      mediaUrlsRef.current = [];
      setMediaMap({});

      const newScenes: StoryScene[] = data.scenes.map((sc, i) => ({
        id: newId(`sc${i + 1}`),
        index: i + 1,
        narration: sc.narration,
        subtitle: sc.subtitle,
        imagePrompt: sc.imagePrompt,
        motion: sc.motion,
        mood: SCENE_MOODS[i % SCENE_MOODS.length],
        durationSec: estimateSpeechSec(sc.narration),
        hasImage: false,
        hasAudio: false,
      }));

      setStore(prev => ({
        ...prev,
        series: prev.series.map(s =>
          s.id !== activeSeries.id
            ? s
            : {
                ...s,
                title: activeEpisode.number === 1 && data.seriesTitle ? data.seriesTitle : s.title,
                characterBible: data.characterBible || s.characterBible,
                updatedAt: Date.now(),
                episodes: s.episodes.map(e =>
                  e.id !== activeEpisode.id
                    ? e
                    : {
                        ...e,
                        title: data.episodeTitle || e.title,
                        hook: data.hook || e.hook,
                        cliffhanger: data.cliffhanger || e.cliffhanger,
                        summary: data.episodeSummary || e.summary,
                        caption: data.tiktokCaption || e.caption,
                        hashtags: data.hashtags?.length ? data.hashtags : e.hashtags,
                        scenes: newScenes,
                      },
                ),
              },
        ),
      }));
      setExported(null);
      setPlaySec(0);
      setViewMode('preview');
      setBanner({ text: `Đã viết xong ${newScenes.length} cảnh! Tiếp theo bấm "Tạo tất cả ảnh & giọng đọc".`, kind: 'ok' });
    } catch (err) {
      setBanner({ text: err instanceof Error ? err.message : String(err), kind: 'err' });
    } finally {
      setScriptBusy(false);
    }
  };

  const generateImageForScene = async (sc: StoryScene, retryOn429 = false): Promise<boolean> => {
    setSceneBusy(p => ({ ...p, [sc.id]: 'img' }));
    try {
      const res = await postStoryJson<{ mimeType: string; dataBase64: string }>(
        '/api/tiktok-studio/story/image',
        {
          prompt: sc.imagePrompt,
          stylePrompt: stylePreset.prompt,
          characterBible: activeSeries.characterBible,
        },
        retryOn429,
      );
      const blob = base64ToBlob(res.dataBase64, res.mimeType || 'image/png');
      await putMedia(mediaKey(activeEpisode.id, sc.id, 'img'), blob);
      const url = URL.createObjectURL(blob);
      mediaUrlsRef.current.push(url);
      setMediaMap(prev => ({ ...prev, [sc.id]: { ...prev[sc.id], imgUrl: url } }));
      updateScene(sc.id, s => ({ ...s, hasImage: true }));
      return true;
    } catch (err) {
      setBanner({ text: `Cảnh ${sc.index} (ảnh): ${err instanceof Error ? err.message : String(err)}`, kind: 'err' });
      return false;
    } finally {
      setSceneBusy(p => ({ ...p, [sc.id]: undefined }));
    }
  };

  const generateTtsForScene = async (sc: StoryScene, retryOn429 = false): Promise<boolean> => {
    setSceneBusy(p => ({ ...p, [sc.id]: 'tts' }));
    try {
      const res = await postStoryJson<{ mimeType: string; dataBase64: string; durationSec: number }>(
        '/api/tiktok-studio/story/tts',
        {
          text: sc.narration,
          voice: activeSeries.voiceId,
          styleNote: genrePreset.label,
        },
        retryOn429,
      );
      const blob = base64ToBlob(res.dataBase64, res.mimeType || 'audio/wav');
      await putMedia(mediaKey(activeEpisode.id, sc.id, 'audio'), blob);
      const url = URL.createObjectURL(blob);
      mediaUrlsRef.current.push(url);
      setMediaMap(prev => ({ ...prev, [sc.id]: { ...prev[sc.id], audioBlob: blob, audioUrl: url } }));
      updateScene(sc.id, s => ({ ...s, hasAudio: true, durationSec: res.durationSec || s.durationSec }));
      return true;
    } catch (err) {
      setBanner({ text: `Cảnh ${sc.index} (giọng đọc): ${err instanceof Error ? err.message : String(err)}`, kind: 'err' });
      return false;
    } finally {
      setSceneBusy(p => ({ ...p, [sc.id]: undefined }));
    }
  };

  const handleGenerateAllAssets = async () => {
    if (!canCallAi || batchBusy || scriptBusy || exporting) return;
    setBatchBusy(true);
    batchStopRef.current = false;
    setBanner(null);
    let okCount = 0;
    const total = activeEpisode.scenes.length;

    try {
      for (let i = 0; i < total; i++) {
        if (batchStopRef.current) break;
        const sc = activeEpisode.scenes[i];
        const hasImg = Boolean(mediaMap[sc.id]?.imgUrl);
        const hasAud = Boolean(mediaMap[sc.id]?.audioBlob);

        if (!hasImg) {
          setBatchNote(`Đang tạo ảnh 9:16 cảnh ${i + 1}/${total}…`);
          const ok = await generateImageForScene(sc, true);
          if (!ok && batchStopRef.current) break;
          if (ok) okCount++;
        }
        if (batchStopRef.current) break;
        if (!hasAud) {
          setBatchNote(`Đang tạo giọng đọc cảnh ${i + 1}/${total}…`);
          const ok = await generateTtsForScene(sc, true);
          if (!ok && batchStopRef.current) break;
          if (ok) okCount++;
        }
      }
      if (batchStopRef.current) {
        setBanner({ text: `Đã tạm dừng. Đã tạo thành công ${okCount} mục — bấm lại để làm tiếp phần còn thiếu.`, kind: 'warn' });
      } else {
        setBanner({ text: 'Hoàn tất tạo ảnh 9:16 & giọng đọc tiếng Việt! Bấm Xem thử hoặc Xuất video & Đăng TikTok.', kind: 'ok' });
      }
    } finally {
      setBatchBusy(false);
      setBatchNote('');
    }
  };

  const handleUploadSceneImage = async (sc: StoryScene, file: File) => {
    await putMedia(mediaKey(activeEpisode.id, sc.id, 'img'), file);
    const url = URL.createObjectURL(file);
    mediaUrlsRef.current.push(url);
    setMediaMap(prev => ({ ...prev, [sc.id]: { ...prev[sc.id], imgUrl: url } }));
    updateScene(sc.id, s => ({ ...s, hasImage: true }));
    setBanner({ text: `Đã thay ảnh cho cảnh ${sc.index}.`, kind: 'ok' });
  };

  const playSceneVoice = (sceneId: string) => {
    const url = mediaMap[sceneId]?.audioUrl;
    if (!url) return;
    if (audioElRef.current) {
      audioElRef.current.pause();
      if (playingAudioScene === sceneId) {
        setPlayingAudioScene(null);
        return;
      }
    }
    const a = new Audio(url);
    audioElRef.current = a;
    setPlayingAudioScene(sceneId);
    a.onended = () => setPlayingAudioScene(null);
    a.onerror = () => setPlayingAudioScene(null);
    void a.play().catch(() => setPlayingAudioScene(null));
  };

  // ---------- Video Export & TikTok Publish ----------

  const pollStatus = async (publishId: string, mode: 'direct' | 'inbox') => {
    if (pollRef.current !== null) window.clearInterval(pollRef.current);
    let tries = 0;
    const uname = me?.creatorInfo?.creatorUsername;

    const tick = async () => {
      tries++;
      try {
        const res = await fetch(`/api/tiktok-studio/status/${encodeURIComponent(publishId)}`, { cache: 'no-store' });
        const json = await res.json();
        if (!res.ok || !json.success) {
          setStatus({ title: 'Lỗi kiểm tra trạng thái', detail: json?.error?.message || `HTTP ${res.status}` });
          if (pollRef.current !== null) window.clearInterval(pollRef.current);
          return;
        }
        const s = json.data;
        if (s.status === 'PUBLISH_COMPLETE') {
          if (pollRef.current !== null) window.clearInterval(pollRef.current);
          const postId = s.publicPostIds?.[0];
          const url = uname && postId
            ? `https://www.tiktok.com/@${encodeURIComponent(uname)}/video/${encodeURIComponent(postId)}`
            : (uname ? `https://www.tiktok.com/@${encodeURIComponent(uname)}` : 'https://www.tiktok.com/');
          setStatus({ title: 'Đã đăng công khai lên TikTok!', detail: `publish_id: ${publishId}`, linkUrl: url, linkLabel: 'Xem trên TikTok' });
          setBanner({ text: 'Tập truyện đã lên sóng TikTok thành công!', kind: 'ok' });
          return;
        }
        if (s.status === 'SEND_TO_USER_INBOX') {
          if (pollRef.current !== null) window.clearInterval(pollRef.current);
          setStatus({
            title: 'Đã gửi vào Hộp thư TikTok!',
            detail: `publish_id: ${publishId} — Mở app TikTok mục Hộp thư để hoàn tất đăng.`,
            linkUrl: 'https://www.tiktok.com/',
            linkLabel: 'Mở TikTok',
          });
          setBanner({ text: 'Đã gửi bản nháp vào Hộp thư TikTok!', kind: 'ok' });
          return;
        }
        if (s.status === 'FAILED') {
          if (pollRef.current !== null) window.clearInterval(pollRef.current);
          setStatus({ title: 'TikTok xử lý thất bại', detail: `${s.failReason || 'FAILED'} (${publishId})` });
          setBanner({ text: `TikTok từ chối video: ${s.failReason || 'FAILED'}`, kind: 'err' });
          return;
        }
        setStatus({
          title: mode === 'inbox' ? `Đang lưu bản nháp (${s.status})…` : `TikTok đang xử lý video (${s.status})…`,
          detail: `publish_id: ${publishId} · Lần kiểm tra ${tries}`,
        });
      } catch {
        if (tries >= 36 && pollRef.current !== null) window.clearInterval(pollRef.current);
      }
      if (tries >= 36 && pollRef.current !== null) window.clearInterval(pollRef.current);
    };
    await tick();
    pollRef.current = window.setInterval(tick, 3000);
  };

  const publishBlob = async (fileBlob: Blob, fileName: string, capText: string): Promise<boolean> => {
    setUploading(true);
    setStatus({ title: 'Đang tải video lên TikTok…', detail: `${fileName} · ${(fileBlob.size / 1e6).toFixed(2)} MB — giữ màn hình mở đến khi xong.` });
    try {
      const fd = new FormData();
      fd.append('video', fileBlob, fileName);
      fd.append('mode', postMode);
      fd.append('caption', capText);
      fd.append('privacyLevel', privacyLevel);
      fd.append('allowComment', String(allowComment));
      fd.append('allowDuet', String(allowDuet));
      fd.append('allowStitch', String(allowStitch));
      fd.append('brandContentToggle', String(discloseOn && brandContent));
      fd.append('brandOrganicToggle', String(discloseOn && brandOrganic));

      const res = await fetch('/api/tiktok-studio/publish', { method: 'POST', body: fd });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        const msg = json?.error?.message || `Upload failed (HTTP ${res.status})`;
        setStatus({ title: 'Lỗi đăng TikTok', detail: msg });
        setBanner({ text: msg, kind: 'err' });
        return false;
      }
      await pollStatus(json.data.publishId, json.data.mode);
      return true;
    } catch (err) {
      const msg = String(err);
      setStatus({ title: 'Lỗi mạng', detail: msg });
      setBanner({ text: msg, kind: 'err' });
      return false;
    } finally {
      setUploading(false);
    }
  };

  const runExport = async (): Promise<ExportResult | null> => {
    const composer = composerRef.current;
    if (!composer || !canExport) {
      setBanner({ text: 'Trình duyệt chưa hỗ trợ xuất video trực tiếp (hãy dùng Chrome/Edge/Safari mới).', kind: 'err' });
      return null;
    }
    setManualFile(null);
    setViewMode('preview');
    setIsPlaying(false);
    setExporting(true);
    setExportElapsed(0);
    setExportTotal(composer.getTotalDuration() || estimatedTotalSec);
    setBanner(null);

    try {
      const res = await composer.exportVideo((elapsed, total) => {
        setExportElapsed(elapsed);
        setExportTotal(total);
      });
      if (!res) {
        setBanner({ text: 'Đã hủy xuất video.', kind: 'warn' });
        return null;
      }
      setExported(prev => { if (prev?.url) URL.revokeObjectURL(prev.url); return res; });
      setViewMode('exported');
      return res;
    } catch (err) {
      setBanner({ text: err instanceof Error ? err.message : String(err), kind: 'err' });
      return null;
    } finally {
      setExporting(false);
    }
  };

  const isDirect = postMode === 'direct';
  const privacyOk = !isDirect || Boolean(privacyLevel);
  const discloseOk = !isDirect || !discloseOn || brandOrganic || brandContent;
  const readyToPublish = Boolean(me?.connected) && privacyOk && discloseOk;

  const handleExportOnly = async () => {
    if (exporting || uploading || batchBusy) return;
    const res = await runExport();
    if (res) {
      setBanner({ text: `Đã xuất xong video ${res.durationSec}s (${(res.blob.size / 1e6).toFixed(2)} MB)!`, kind: 'ok' });
    }
  };

  const handleExportAndPublish = async () => {
    if (exporting || uploading || batchBusy || !readyToPublish) return;
    const res = await runExport();
    if (!res) return;
    if (res.blob.size > 50 * 1024 * 1024) {
      setBanner({ text: 'Video vượt quá 50 MB — hãy chuyển chất lượng sang 720p.', kind: 'err' });
      return;
    }
    await publishBlob(res.blob, res.name, fullCaptionText);
  };

  const handlePublishExisting = async () => {
    if (exporting || uploading || !readyToPublish) return;
    const blob = manualFile ?? exported?.blob;
    const name = manualFile?.name ?? exported?.name;
    if (!blob || !name) return;
    await publishBlob(blob, name, fullCaptionText);
  };

  const handleDownloadExported = () => {
    if (!exported) return;
    const a = document.createElement('a');
    a.href = exported.url;
    a.download = exported.name;
    a.click();
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(store, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `realm-story-series-${Date.now()}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleImportJson = async (file: File) => {
    const txt = await file.text();
    const parsed = parseImportedStore(txt);
    if (!parsed) {
      setBanner({ text: 'File JSON không đúng định dạng series Story Studio.', kind: 'err' });
      return;
    }
    setStore(parsed);
    setBanner({ text: 'Đã nhập bộ series & kịch bản JSON thành công!', kind: 'ok' });
    setImportOpen(false);
  };

  const creatorInfo = me?.creatorInfo ?? null;
  const profile = me?.profile ?? null;
  const displayName = profile?.displayName || creatorInfo?.creatorNickname || creatorInfo?.creatorUsername || 'TikTok Creator';
  const username = creatorInfo?.creatorUsername || profile?.username || '';
  const privacyOpts = creatorInfo?.privacyLevelOptions?.length ? creatorInfo.privacyLevelOptions : ['SELF_ONLY'];
  const hasExisting = Boolean(manualFile || exported);
  const exportPct = Math.min(100, (exportElapsed / Math.max(1, exportTotal)) * 100);

  return (
    <div class="wrap">
      <header class="topbar">
        <div class="brand">
          <div class="logo" aria-hidden="true">R</div>
          <div class="min-w-0">
            <h1>REALM Story Studio</h1>
            <p class="sub">Tạo kịch bản AI · Ảnh 9:16 · Giọng đọc VN · Đăng TikTok từng tập</p>
          </div>
        </div>
        <nav class="nav-links" aria-label="Điều hướng">
          <a href="/">Vào game</a>
          <a href="/terms">Điều khoản</a>
          <a href="/privacy">Bảo mật</a>
        </nav>
      </header>

      {banner && <div class={`banner ${banner.kind}`} role="status">{banner.text}</div>}

      {/* Account + AI Engine bar */}
      <section class="card">
        <div class="creator-bar">
          {!me?.connected ? (
            <div class="min-w-0" style="flex:1">
              <div style="font-weight:800;font-size:0.96rem">Kết nối TikTok Production</div>
              <p class="note">Bạn vẫn xem thử kịch bản mẫu &amp; xuất video ngay bên dưới. Đăng nhập TikTok để bật tạo AI &amp; đăng thẳng 1 nút.</p>
            </div>
          ) : (
            <div class="creator-id">
              <img
                src={profile?.avatarUrl || creatorInfo?.creatorAvatarUrl || 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="44" height="44"/>'}
                alt="Avatar TikTok"
              />
              <div class="min-w-0">
                <div class="creator-name">{displayName}</div>
                <div class="creator-meta">{username ? `@${username} · ` : ''}Tối đa {creatorInfo?.maxVideoPostDurationSec || 600}s</div>
              </div>
            </div>
          )}
          <div class="row-inline">
            <span class={`pill ${aiReady ? '' : 'warn'}`}>
              {aiReady ? 'AI Gemini: Sẵn sàng' : 'Chưa gắn GEMINI_API_KEY'}
            </span>
            {!me?.connected ? (
              <a
                class="btn primary"
                href="/tiktok-studio/auth"
                style={me && !me.config.configured ? 'pointer-events:none;opacity:.5' : undefined}
              >
                Đăng nhập TikTok
              </a>
            ) : (
              <button
                type="button"
                class="act danger"
                style="min-height:40px;padding:0 12px;font-size:0.8rem"
                onClick={async () => {
                  await fetch('/api/tiktok-studio/logout', { method: 'POST' });
                  location.href = '/tiktok-studio';
                }}
              >
                Ngắt kết nối
              </button>
            )}
          </div>
        </div>
        {!aiReady && (
          <p class="note">
            Mẹo: Đang dùng tập mẫu có sẵn để bạn xem bố cục &amp; thử xuất video ngay. Khi thêm biến <code>GEMINI_API_KEY</code> trên Railway, toàn bộ tính năng tự viết kịch bản, vẽ ảnh 9:16 và đọc giọng Việt Nam sẽ mở khóa.
          </p>
        )}
      </section>

      {/* Series & Episode Switcher */}
      <section class="card series-bar">
        <div class="series-top">
          <div class="field" style="flex:1;min-width:0">
            <label class="title" for="seriesSelect">Bộ truyện (Series)</label>
            <select
              id="seriesSelect"
              value={activeSeries.id}
              onChange={e => {
                const sid = (e.target as HTMLSelectElement).value;
                const found = store.series.find(s => s.id === sid);
                if (!found) return;
                setStore(prev => ({ ...prev, activeSeriesId: sid, activeEpisodeId: found.episodes[found.episodes.length - 1].id }));
                setExported(null);
              }}
            >
              {store.series.map(s => (
                <option key={s.id} value={s.id}>{s.title} ({s.episodes.length} tập)</option>
              ))}
            </select>
          </div>
          <div class="series-actions">
            <button type="button" class="act" onClick={createNewSeries}>+ Truyện mới</button>
            <button type="button" class="act primary" onClick={createNextEpisode}>+ Tập {activeSeries.episodes.length + 1}</button>
          </div>
        </div>

        <div class="chip-row" aria-label="Chọn tập">
          {activeSeries.episodes.map(ep => (
            <button
              key={ep.id}
              type="button"
              class={`chip ${ep.id === activeEpisode.id ? 'on' : ''}`}
              onClick={() => {
                setStore(prev => ({ ...prev, activeEpisodeId: ep.id }));
                setExported(null);
                setViewMode('preview');
              }}
            >
              Tập {ep.number}: {ep.title.length > 22 ? ep.title.slice(0, 22) + '…' : ep.title}
            </button>
          ))}
          <button
            type="button"
            class="chip"
            onClick={() => setImportOpen(v => !v)}
          >
            {importOpen ? 'Đóng đồng bộ' : 'Xuất / Nhập JSON'}
          </button>
        </div>

        {importOpen && (
          <div class="sync-box">
            <p class="note">Lưu toàn bộ kịch bản &amp; hồ sơ nhân vật thành file JSON để mang sang điện thoại hoặc máy tính khác (không bao gồm file ảnh/audio nặng).</p>
            <div class="btn-pair">
              <button type="button" class="act" onClick={handleExportJson}>Tải file kịch bản JSON</button>
              <label class="btn" style="cursor:pointer">
                Nhập file JSON
                <input
                  type="file"
                  accept="application/json,.json"
                  style="display:none"
                  onChange={e => {
                    const f = (e.target as HTMLInputElement).files?.[0];
                    if (f) void handleImportJson(f);
                  }}
                />
              </label>
            </div>
          </div>
        )}
      </section>

      <div class="studio-grid">
        {/* LEFT (Top on mobile): 9:16 Vertical Stage */}
        <div class="stage-col">
          <div class="card">
            <div class="mode-tabs" role="tablist">
              <button type="button" role="tab" class={viewMode === 'preview' ? 'on' : ''} onClick={() => setViewMode('preview')}>
                Xem trước
              </button>
              <button
                type="button"
                role="tab"
                class={viewMode === 'exported' ? 'on' : ''}
                disabled={!exported && !manualFile}
                onClick={() => setViewMode('exported')}
              >
                Video đã xuất
              </button>
            </div>

            <div class="row-inline" style="justify-content:center">
              <span class={`live-badge ${exporting ? 'rec' : ''}`}>
                <span class="dot" />
                {viewMode === 'exported'
                  ? 'VIDEO ĐÃ XUẤT'
                  : exporting
                    ? `ĐANG XUẤT ${formatClock(exportElapsed)}`
                    : `${dims.w}×${dims.h} · ${Math.round(estimatedTotalSec)}s`}
              </span>
              <span class={`pill ${hitsCreatorRewards ? '' : 'warn'}`}>
                {hitsCreatorRewards ? 'Đủ chuẩn ≥60s kiếm tiền' : `Còn thiếu ${Math.ceil(60 - estimatedTotalSec)}s`}
              </span>
            </div>

            <div class={`stage-shell ${exporting ? 'recording' : ''}`}>
              <canvas
                ref={canvasRef}
                class="stage-canvas"
                style={{ display: viewMode === 'preview' ? 'block' : 'none' }}
              />
              {viewMode === 'exported' && (manualUrl || exported) && (
                <video
                  class="stage-video"
                  src={manualUrl ?? exported!.url}
                  controls
                  playsInline
                />
              )}
            </div>

            {viewMode === 'preview' && (
              <div class="preview-controls">
                <button type="button" class="act" disabled={exporting} onClick={togglePlayPreview}>
                  {isPlaying ? 'Tạm dừng' : playSec > 0.2 && playSec < totalSec - 0.2 ? 'Phát tiếp' : 'Phát xem thử'}
                </button>
                <span class="note" style="font-weight:700">{formatClock(playSec)} / {formatClock(estimatedTotalSec)}</span>
              </div>
            )}

            {viewMode === 'preview' && activeEpisode.scenes.length > 1 && (
              <div class="scene-jump-row" aria-label="Nhảy nhanh tới cảnh">
                {activeEpisode.scenes.map((sc, i) => (
                  <button
                    key={sc.id}
                    type="button"
                    class={`jump-dot ${mediaMap[sc.id]?.imgUrl ? 'has-img' : ''}`}
                    title={`Cảnh ${sc.index}`}
                    disabled={exporting}
                    onClick={() => jumpToScene(i)}
                  >
                    {sc.index}
                  </button>
                ))}
              </div>
            )}

            {exporting && (
              <div class="rec-progress">
                <div class="row-inline" style="font-size:0.8rem;font-weight:700">
                  <span>Đang dựng &amp; ghép âm thanh…</span>
                  <span>{formatClock(exportElapsed)} / {formatClock(exportTotal)}</span>
                </div>
                <div class="rec-bar"><span style={{ width: `${exportPct}%` }} /></div>
              </div>
            )}

            <div class="stage-stats">
              <span>Ảnh AI: <strong>{readyImageCount}/{activeEpisode.scenes.length}</strong></span>
              <span>Giọng đọc: <strong>{readyAudioCount}/{activeEpisode.scenes.length}</strong></span>
            </div>

            <div style="display:grid;gap:8px">
              {!exporting ? (
                <button
                  type="button"
                  class="act gold btn-block"
                  disabled={!readyToPublish || uploading || batchBusy || !canExport}
                  onClick={handleExportAndPublish}
                >
                  {uploading ? 'Đang đăng lên TikTok…' : `Xuất video (${Math.round(estimatedTotalSec)}s) & Đăng TikTok`}
                </button>
              ) : (
                <button type="button" class="act danger btn-block" onClick={() => composerRef.current?.stopExport()}>
                  Hủy xuất video
                </button>
              )}

              <div class="btn-pair">
                <button
                  type="button"
                  class="act"
                  disabled={exporting || uploading || batchBusy || !canExport}
                  onClick={handleExportOnly}
                >
                  Xuất xem thử
                </button>
                <button
                  type="button"
                  class="act"
                  disabled={!exported || exporting}
                  onClick={handleDownloadExported}
                >
                  Tải video
                </button>
              </div>

              {!me?.connected && (
                <p class="note" style="text-align:center">Đăng nhập TikTok ở trên để bật tạo AI &amp; đăng thẳng lên kênh.</p>
              )}
              {me?.connected && isDirect && !privacyLevel && (
                <p class="note" style="text-align:center;color:var(--coral);font-weight:700">
                  Chọn mục "Ai xem được video?" ở Bước 3 trước khi bấm Xuất &amp; Đăng.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT: Script generator, Scene editor, BGM & TikTok Publish */}
        <div class="controls-col">
          {/* Step 1: Script & Series settings */}
          <section class="card">
            <h2>1. Tạo kịch bản AI (Tập {activeEpisode.number})</h2>

            <div class="split-2">
              <div class="field">
                <label class="title" for="seriesTitleInput">Tên Series</label>
                <input
                  id="seriesTitleInput"
                  type="text"
                  maxLength={80}
                  value={activeSeries.title}
                  onInput={e => updateActiveSeries(s => ({ ...s, title: (e.target as HTMLInputElement).value }))}
                />
              </div>
              <div class="field">
                <label class="title" for="epTitleInput">Tên Tập {activeEpisode.number}</label>
                <input
                  id="epTitleInput"
                  type="text"
                  maxLength={100}
                  value={activeEpisode.title}
                  onInput={e => updateActiveEpisode(ep => ({ ...ep, title: (e.target as HTMLInputElement).value }))}
                />
              </div>
            </div>

            <div class="field">
              <label class="title" for="ideaInput">Ý tưởng câu chuyện (hoặc diễn biến tập mới)</label>
              <textarea
                id="ideaInput"
                maxLength={800}
                placeholder="Ví dụ: Người con giàu có 3 năm không về quê, đêm mưa nhận tin nhắn từ số cũ của mẹ..."
                value={activeEpisode.idea}
                onInput={e => updateActiveEpisode(ep => ({ ...ep, idea: (e.target as HTMLTextAreaElement).value }))}
              />
              <div class="chip-row">
                {STARTER_IDEAS.map(s => (
                  <button
                    key={s.label}
                    type="button"
                    class="chip idea-chip"
                    onClick={() => updateActiveEpisode(ep => ({ ...ep, idea: s.text }))}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            <div class="split-2">
              <div class="field">
                <label class="title" for="genreSel">Thể loại</label>
                <select
                  id="genreSel"
                  value={activeSeries.genreId}
                  onChange={e => updateActiveSeries(s => ({ ...s, genreId: (e.target as HTMLSelectElement).value }))}
                >
                  {GENRE_PRESETS.map(g => <option key={g.id} value={g.id}>{g.label}</option>)}
                </select>
              </div>
              <div class="field">
                <label class="title" for="styleSel">Phong cách ảnh 9:16</label>
                <select
                  id="styleSel"
                  value={activeSeries.styleId}
                  onChange={e => updateActiveSeries(s => ({ ...s, styleId: (e.target as HTMLSelectElement).value }))}
                >
                  {STYLE_PRESETS.map(st => <option key={st.id} value={st.id}>{st.label}</option>)}
                </select>
              </div>
            </div>

            <div class="split-2">
              <div class="field">
                <label class="title" for="voiceSel">Giọng đọc tiếng Việt</label>
                <select
                  id="voiceSel"
                  value={activeSeries.voiceId}
                  onChange={e => updateActiveSeries(s => ({ ...s, voiceId: (e.target as HTMLSelectElement).value }))}
                >
                  {voices.map(v => <option key={v.id} value={v.id}>{v.label}</option>)}
                </select>
              </div>
              <div class="field">
                <span class="title">Số cảnh (khuyên 9 cảnh ≈ 65–75s)</span>
                <div class="chip-row count-row">
                  {([6, 8, 9, 10] as const).map(cnt => (
                    <button
                      key={cnt}
                      type="button"
                      class={`chip ${sceneCount === cnt ? 'on' : ''}`}
                      onClick={() => setSceneCount(cnt)}
                    >
                      {cnt}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div class="field">
              <span class="title">Chất lượng xuất video</span>
              <div class="chip-row">
                <button type="button" class={`chip ${quality === '720' ? 'on' : ''}`} onClick={() => setQuality('720')}>
                  720p (Nhanh, ~20 MB)
                </button>
                <button type="button" class={`chip ${quality === '1080' ? 'on' : ''}`} onClick={() => setQuality('1080')}>
                  1080p (Nét cao, ~34 MB)
                </button>
              </div>
            </div>

            <button
              type="button"
              class="act primary btn-block"
              disabled={!canCallAi || scriptBusy || batchBusy || exporting}
              onClick={handleGenerateScript}
            >
              {scriptBusy ? 'AI đang viết kịch bản…' : `Tạo kịch bản AI (${sceneCount} cảnh)`}
            </button>
            {!canCallAi && (
              <p class="note">
                {!me?.connected
                  ? 'Cần đăng nhập TikTok ở đầu trang để gọi AI.'
                  : 'Cần thêm biến GEMINI_API_KEY trên Railway để kích hoạt tạo kịch bản AI.'}
              </p>
            )}

            <details class="fold-inner">
              <summary>Hồ sơ nhân vật &amp; nối tiếp tập trước</summary>
              <div class="fold-inner-body">
                {previousEpisode && (
                  <p class="note">
                    <strong>Tóm tắt Tập {previousEpisode.number}:</strong> {previousEpisode.summary || '(trống)'}
                    <br />
                    <strong>Nút thắt:</strong> {previousEpisode.cliffhanger || '(trống)'}
                  </p>
                )}
                <div class="field">
                  <label class="title" for="charBible">Character Bible (tiếng Anh — giúp ảnh các tập giống nhau)</label>
                  <textarea
                    id="charBible"
                    style="min-height:76px"
                    value={activeSeries.characterBible}
                    onInput={e => updateActiveSeries(s => ({ ...s, characterBible: (e.target as HTMLTextAreaElement).value }))}
                  />
                </div>
                <div class="field">
                  <label class="title" for="cliffInput">Nút thắt cuối tập này (dùng cho Tập {activeEpisode.number + 1})</label>
                  <input
                    id="cliffInput"
                    type="text"
                    value={activeEpisode.cliffhanger}
                    onInput={e => updateActiveEpisode(ep => ({ ...ep, cliffhanger: (e.target as HTMLInputElement).value }))}
                  />
                </div>
              </div>
            </details>
          </section>

          {/* Step 2: Scene cards */}
          <section class="card">
            <div class="row-inline">
              <h2>2. Ảnh 9:16 &amp; Giọng đọc ({activeEpisode.scenes.length} cảnh)</h2>
              {batchBusy ? (
                <button type="button" class="act danger" style="min-height:40px;font-size:0.82rem" onClick={() => { batchStopRef.current = true; }}>
                  Dừng lại
                </button>
              ) : (
                <button
                  type="button"
                  class="act gold"
                  style="min-height:42px;font-size:0.84rem"
                  disabled={!canCallAi || scriptBusy || exporting}
                  onClick={handleGenerateAllAssets}
                >
                  Tạo tất cả ảnh &amp; giọng đọc
                </button>
              )}
            </div>

            {batchBusy && batchNote && (
              <div class="banner warn" role="status">{batchNote}</div>
            )}

            <div class="scene-list">
              {activeEpisode.scenes.map((sc, idx) => {
                const entry = mediaMap[sc.id];
                const busy = sceneBusy[sc.id];
                return (
                  <article class="scene-card" key={sc.id}>
                    <div class="scene-thumb-wrap" onClick={() => jumpToScene(idx)} title="Bấm để xem cảnh này trên màn hình">
                      {entry?.imgUrl ? (
                        <img src={entry.imgUrl} alt={`Cảnh ${sc.index}`} class="scene-thumb" />
                      ) : (
                        <div class={`scene-thumb placeholder mood-${sc.mood}`}>
                          <span>{String(sc.index).padStart(2, '0')}</span>
                        </div>
                      )}
                      <span class="scene-dur">{Math.round(sc.durationSec)}s</span>
                    </div>

                    <div class="scene-body">
                      <div class="scene-head">
                        <strong>Cảnh {sc.index}</strong>
                        <div class="scene-badges">
                          <span class={`mini-pill ${entry?.imgUrl ? 'ok' : ''}`}>{entry?.imgUrl ? 'Có ảnh' : 'Chưa ảnh'}</span>
                          <span class={`mini-pill ${entry?.audioBlob ? 'ok' : ''}`}>{entry?.audioBlob ? 'Có giọng' : 'Chưa giọng'}</span>
                        </div>
                      </div>

                      <div class="field">
                        <label class="mini-label" for={`nar-${sc.id}`}>Lời kể (AI đọc)</label>
                        <textarea
                          id={`nar-${sc.id}`}
                          class="scene-textarea"
                          value={sc.narration}
                          onInput={e => {
                            const val = (e.target as HTMLTextAreaElement).value;
                            updateScene(sc.id, s => ({
                              ...s,
                              narration: val,
                              durationSec: entry?.audioBlob ? s.durationSec : estimateSpeechSec(val),
                            }));
                          }}
                        />
                      </div>

                      <div class="field">
                        <label class="mini-label" for={`sub-${sc.id}`}>Phụ đề hiện trên video</label>
                        <input
                          id={`sub-${sc.id}`}
                          type="text"
                          value={sc.subtitle}
                          onInput={e => updateScene(sc.id, s => ({ ...s, subtitle: (e.target as HTMLInputElement).value }))}
                        />
                      </div>

                      <div class="scene-actions">
                        <button
                          type="button"
                          class="act sm"
                          disabled={!canCallAi || Boolean(busy) || batchBusy}
                          onClick={() => void generateImageForScene(sc)}
                        >
                          {busy === 'img' ? 'Đang vẽ…' : entry?.imgUrl ? 'Vẽ lại ảnh' : 'Tạo ảnh'}
                        </button>
                        <button
                          type="button"
                          class="act sm"
                          disabled={!canCallAi || Boolean(busy) || batchBusy}
                          onClick={() => void generateTtsForScene(sc)}
                        >
                          {busy === 'tts' ? 'Đang đọc…' : entry?.audioBlob ? 'Đọc lại' : 'Tạo giọng'}
                        </button>
                        {entry?.audioUrl && (
                          <button type="button" class="act sm" onClick={() => playSceneVoice(sc.id)}>
                            {playingAudioScene === sc.id ? 'Dừng nghe' : 'Nghe thử'}
                          </button>
                        )}
                        <label class="btn sm" style="cursor:pointer">
                          Up ảnh máy
                          <input
                            type="file"
                            accept="image/*"
                            style="display:none"
                            onChange={e => {
                              const f = (e.target as HTMLInputElement).files?.[0];
                              if (f) void handleUploadSceneImage(sc, f);
                            }}
                          />
                        </label>
                      </div>

                      <details class="fold-inner">
                        <summary>Chỉnh prompt ảnh &amp; chuyển động</summary>
                        <div class="fold-inner-body">
                          <div class="field">
                            <label class="mini-label" for={`pmt-${sc.id}`}>Mô tả ảnh (tiếng Anh)</label>
                            <textarea
                              id={`pmt-${sc.id}`}
                              class="scene-textarea"
                              value={sc.imagePrompt}
                              onInput={e => updateScene(sc.id, s => ({ ...s, imagePrompt: (e.target as HTMLTextAreaElement).value }))}
                            />
                          </div>
                          <div class="field">
                            <label class="mini-label" for={`mot-${sc.id}`}>Hiệu ứng Ken Burns</label>
                            <select
                              id={`mot-${sc.id}`}
                              value={sc.motion}
                              onChange={e => updateScene(sc.id, s => ({ ...s, motion: (e.target as HTMLSelectElement).value as StoryMotion }))}
                            >
                              {(Object.keys(MOTION_LABELS) as StoryMotion[]).map(m => (
                                <option key={m} value={m}>{MOTION_LABELS[m]}</option>
                              ))}
                            </select>
                          </div>
                        </div>
                      </details>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          {/* Step 3: BGM & TikTok Publish */}
          <section class="card">
            <h2>3. Nhạc nền &amp; Đăng TikTok</h2>

            <div class="bgm-box">
              <label class="check">
                <input type="checkbox" checked={bgmEnabled} onChange={e => setBgmEnabled((e.target as HTMLInputElement).checked)} />
                Nhạc nền piano trầm không bản quyền
              </label>
              {bgmEnabled && (
                <div class="field">
                  <label class="mini-label" for="bgmVol">Âm lượng nhạc nền: {Math.round(bgmVolume * 100)}%</label>
                  <input
                    id="bgmVol"
                    type="range"
                    min="0"
                    max="40"
                    value={Math.round(bgmVolume * 100)}
                    onInput={e => setBgmVolume(Number((e.target as HTMLInputElement).value) / 100)}
                  />
                </div>
              )}
            </div>

            <div class="field">
              <label class="title" for="postMode">Chế độ đăng</label>
              <select id="postMode" value={postMode} onChange={e => setPostMode((e.target as HTMLSelectElement).value as 'direct' | 'inbox')}>
                <option value="direct">Đăng thẳng lên kênh (Direct Post)</option>
                <option value="inbox">Lưu bản nháp Hộp thư (Draft)</option>
              </select>
            </div>

            <div class="field">
              <label class="title" for="caption">Caption &amp; Hashtags ({fullCaptionText.length}/2200)</label>
              <textarea
                id="caption"
                maxLength={2200}
                value={activeEpisode.caption}
                onInput={e => updateActiveEpisode(ep => ({ ...ep, caption: (e.target as HTMLTextAreaElement).value }))}
              />
              <input
                type="text"
                aria-label="Hashtags"
                placeholder="truyentamly, nhanqua, tap1"
                value={activeEpisode.hashtags.join(', ')}
                onInput={e => {
                  const arr = (e.target as HTMLInputElement).value.split(/[\s,]+/).map(t => t.replace(/^#+/, '').trim()).filter(Boolean);
                  updateActiveEpisode(ep => ({ ...ep, hashtags: arr }));
                }}
              />
            </div>

            {isDirect && (
              <>
                <div class="field">
                  <label class="title" for="privacyLevel">Ai xem được video? *</label>
                  <select id="privacyLevel" value={privacyLevel} onChange={e => setPrivacyLevel((e.target as HTMLSelectElement).value)}>
                    <option value="">-- Chọn quyền riêng tư --</option>
                    {privacyOpts.map(code => {
                      const dis = discloseOn && brandContent && code === 'SELF_ONLY';
                      return (
                        <option key={code} value={code} disabled={dis}>
                          {PRIVACY_LABELS[code] || code}{dis ? ' (Không dùng cho Branded Content)' : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div class="field">
                  <span class="title">Cho phép người xem</span>
                  <div class="row-inline" style="justify-content:flex-start;gap:16px">
                    <label class={`check ${creatorInfo?.commentDisabled ? 'disabled' : ''}`}>
                      <input type="checkbox" checked={allowComment} disabled={Boolean(creatorInfo?.commentDisabled)} onChange={e => setAllowComment((e.target as HTMLInputElement).checked)} />
                      Bình luận
                    </label>
                    <label class={`check ${creatorInfo?.duetDisabled ? 'disabled' : ''}`}>
                      <input type="checkbox" checked={allowDuet} disabled={Boolean(creatorInfo?.duetDisabled)} onChange={e => setAllowDuet((e.target as HTMLInputElement).checked)} />
                      Duet
                    </label>
                    <label class={`check ${creatorInfo?.stitchDisabled ? 'disabled' : ''}`}>
                      <input type="checkbox" checked={allowStitch} disabled={Boolean(creatorInfo?.stitchDisabled)} onChange={e => setAllowStitch((e.target as HTMLInputElement).checked)} />
                      Stitch
                    </label>
                  </div>
                </div>

                <div class="field">
                  <label class="check">
                    <input type="checkbox" checked={discloseOn} onChange={e => setDiscloseOn((e.target as HTMLInputElement).checked)} />
                    Gắn nhãn nội dung thương mại
                  </label>
                  {discloseOn && (
                    <div style="padding-left:26px;display:grid;gap:4px">
                      <label class="check">
                        <input type="checkbox" checked={brandOrganic} onChange={e => setBrandOrganic((e.target as HTMLInputElement).checked)} />
                        Thương hiệu của bạn
                      </label>
                      <label class="check">
                        <input type="checkbox" checked={brandContent} onChange={e => setBrandContent((e.target as HTMLInputElement).checked)} />
                        Nội dung tài trợ (không để Riêng tư)
                      </label>
                    </div>
                  )}
                </div>
              </>
            )}

            <p class="note">
              {isDirect
                ? <>Khi đăng, bạn đồng ý với <strong>Music Usage Confirmation</strong>{discloseOn && brandContent ? <> và <strong>Branded Content Policy</strong></> : null} của TikTok.</>
                : 'Video sẽ được gửi vào Hộp thư TikTok (video.upload) để bạn kiểm tra, chỉnh nhạc rồi đăng trên app.'}
            </p>

            {hasExisting && (
              <button
                type="button"
                class="act primary btn-block"
                disabled={!readyToPublish || uploading || exporting}
                onClick={handlePublishExisting}
              >
                {uploading ? 'Đang gửi lên TikTok…' : `Đăng video hiện có (${manualFile ? manualFile.name : `${(exported!.blob.size / 1e6).toFixed(2)} MB`})`}
              </button>
            )}

            {status && (
              <div class="status-box" role="status">
                <strong>{status.title}</strong>
                <div class="note">{status.detail}</div>
                {status.linkUrl && (
                  <a class="btn gold" href={status.linkUrl} target="_blank" rel="noopener noreferrer" style="width:fit-content">
                    {status.linkLabel || 'Mở TikTok'}
                  </a>
                )}
              </div>
            )}
          </section>

          <details class="fold">
            <summary>Hoặc tải video sẵn từ máy để đăng TikTok</summary>
            <div class="fold-body">
              <input
                type="file"
                accept=".mp4,.mov,.webm,video/mp4,video/quicktime,video/webm"
                onChange={e => {
                  const f = (e.target as HTMLInputElement).files?.[0] ?? null;
                  setManualFile(f);
                  if (f) setViewMode('exported');
                }}
              />
              {manualFile && <p class="note">Đã chọn: {manualFile.name} · {(manualFile.size / 1e6).toFixed(2)} MB</p>}
            </div>
          </details>
        </div>
      </div>
    </div>
  );
}

