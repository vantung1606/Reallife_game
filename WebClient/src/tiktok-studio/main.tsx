import '../ui/baloo2.css';
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import '@fontsource/be-vietnam-pro/800.css';
import './studio.css';
import { render } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { StudioStage } from './scenes';
import { getTopic, pickNextTopic, rememberTopic, SCENE_TOPICS, type SceneTopicId } from './topics';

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

const PRIVACY_LABELS: Record<string, string> = {
  PUBLIC_TO_EVERYONE: 'Public (Mọi người)',
  MUTUAL_FOLLOW_FRIENDS: 'Bạn bè',
  FOLLOWER_OF_CREATOR: 'Người theo dõi',
  SELF_ONLY: 'Chỉ mình tôi (Riêng tư)',
};

function pickRecorderMime(): { mime: string; ext: 'mp4' | 'webm' } {
  const candidates: Array<{ mime: string; ext: 'mp4' | 'webm' }> = [
    { mime: 'video/webm;codecs=vp9', ext: 'webm' },
    { mime: 'video/mp4;codecs=avc1.42E01E', ext: 'mp4' },
    { mime: 'video/mp4', ext: 'mp4' },
    { mime: 'video/webm;codecs=vp8', ext: 'webm' },
    { mime: 'video/webm', ext: 'webm' },
  ];
  if (typeof MediaRecorder !== 'undefined') {
    for (const c of candidates) {
      try {
        if (MediaRecorder.isTypeSupported(c.mime)) return c;
      } catch { /* ignore */ }
    }
  }
  return { mime: 'video/webm', ext: 'webm' };
}

function formatClock(sec: number) {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function App() {
  // TikTok account state
  const [me, setMe] = useState<MeData | null>(null);
  const [banner, setBanner] = useState<{ text: string; kind: 'ok' | 'err' | 'warn' } | null>(null);

  // Scene & recording state
  const [topicId, setTopicId] = useState<SceneTopicId>('racing');
  const [autoRotate, setAutoRotate] = useState(true);
  const [duration, setDuration] = useState<12 | 18 | 24>(18);
  const [quality, setQuality] = useState<'720' | '1080'>('720');
  const [tag, setTag] = useState(SCENE_TOPICS[0].tag);
  const [hook, setHook] = useState(SCENE_TOPICS[0].hook);
  const [cta, setCta] = useState(SCENE_TOPICS[0].cta);
  const [caption, setCaption] = useState(SCENE_TOPICS[0].caption);

  const [stageLoading, setStageLoading] = useState(true);
  const [stageError, setStageError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'live' | 'recorded'>('live');
  const [recording, setRecording] = useState(false);
  const [recElapsed, setRecElapsed] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<{ blob: Blob; url: string; name: string; ext: string } | null>(null);
  const [manualFile, setManualFile] = useState<File | null>(null);
  const [manualUrl, setManualUrl] = useState<string | null>(null);

  // TikTok publish options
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

  // Optional auto-loop while tab stays open
  const [loopOn, setLoopOn] = useState(false);
  const [loopMins, setLoopMins] = useState<30 | 60 | 180>(60);
  const [nextRunAt, setNextRunAt] = useState<number | null>(null);
  const [countdownSec, setCountdownSec] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<StudioStage | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const stopEarlyRef = useRef(false);
  const rafRef = useRef(0);
  const pollRef = useRef<number | null>(null);
  const overlayRef = useRef({ tag, hook, cta });
  const recStateRef = useRef({ recording: false, startMs: 0, durationSec: 18 });
  const busyRef = useRef(false);
  const runAutoPostRef = useRef<() => Promise<void>>(async () => {});

  overlayRef.current = { tag, hook, cta };
  busyRef.current = recording || uploading;

  const dims = quality === '1080' ? { w: 1080, h: 1920, bps: 5_500_000 } : { w: 720, h: 1280, bps: 3_000_000 };
  const canRecord = typeof MediaRecorder !== 'undefined' && typeof HTMLCanvasElement !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype;

  // Apply topic preset text cleanly
  const selectTopic = (id: SceneTopicId) => {
    const t = getTopic(id);
    setTopicId(id);
    setTag(t.tag);
    setHook(t.hook);
    setCta(t.cta);
    setCaption(t.caption);
    setViewMode('live');
  };

  // Load TikTok auth status
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('error')) setBanner({ text: params.get('error')!, kind: 'err' });
    else if (params.get('connected') === '1') setBanner({ text: 'Đã kết nối TikTok Production thành công!', kind: 'ok' });

    fetch('/api/tiktok-studio/me', { cache: 'no-store' })
      .then(r => r.json())
      .then(json => {
        const d = json?.data as MeData | undefined;
        if (!d) { setBanner({ text: 'Không kết nối được máy chủ.', kind: 'err' }); return; }
        setMe(d);
        if (d.warning) setBanner({ text: `Lưu ý: ${d.warning}`, kind: 'warn' });
      })
      .catch(() => setBanner({ text: 'Không kết nối được máy chủ.', kind: 'err' }));

    return () => {
      if (pollRef.current !== null) window.clearInterval(pollRef.current);
    };
  }, []);

  // Load 3D scene & run smooth live preview loop (also drives deterministic recording!)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;

    const boot = async () => {
      setStageLoading(true);
      setStageError(null);
      try {
        if (!stageRef.current) stageRef.current = new StudioStage(canvas);
        await stageRef.current.load(topicId, dims.w, dims.h);
        if (cancelled) return;
        setStageLoading(false);

        const previewStart = performance.now();
        // Draw frame 0 right away so the stage is never blank even for a single tick
        try {
          stageRef.current.drawFrame(0, 0, overlayRef.current);
        } catch (err) {
          setStageError(`Lỗi render cảnh 3D: ${err instanceof Error ? err.message : String(err)}`);
          return;
        }
        let lastUiTick = -1;
        const tick = (now: number) => {
          if (cancelled || !stageRef.current) return;
          try {
            if (recStateRef.current.recording) {
              const elapsed = Math.max(0, (now - recStateRef.current.startMs) / 1000);
              const prog = Math.min(1, elapsed / Math.max(1, recStateRef.current.durationSec));
              stageRef.current.drawFrame(elapsed, prog, overlayRef.current);
              const bucket = Math.floor(elapsed * 4);
              if (bucket !== lastUiTick) {
                lastUiTick = bucket;
                setRecElapsed(Math.min(recStateRef.current.durationSec, elapsed));
              }
            } else {
              const loopDur = duration;
              const t = Math.max(0, (now - previewStart) / 1000) % loopDur;
              stageRef.current.drawFrame(t, t / loopDur, overlayRef.current);
            }
          } catch (err) {
            setStageError(`Lỗi render: ${err instanceof Error ? err.message : String(err)}`);
            return;
          }
          rafRef.current = requestAnimationFrame(tick);
        };
        cancelAnimationFrame(rafRef.current);
        rafRef.current = requestAnimationFrame(tick);
      } catch (err) {
        if (!cancelled) {
          setStageLoading(false);
          setStageError(`Không tải được cảnh 3D: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
    };
    boot();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafRef.current);
    };
  }, [topicId, dims.w, dims.h, duration]);

  useEffect(() => {
    return () => {
      stageRef.current?.dispose();
      stageRef.current = null;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (recordedBlob?.url) URL.revokeObjectURL(recordedBlob.url);
    };
  }, [recordedBlob]);

  useEffect(() => {
    if (!manualFile) { setManualUrl(null); return; }
    const u = URL.createObjectURL(manualFile);
    setManualUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [manualFile]);

  // Privacy option sanitization when Branded Content toggled
  useEffect(() => {
    if (discloseOn && brandContent && privacyLevel === 'SELF_ONLY') {
      setPrivacyLevel('');
    }
  }, [discloseOn, brandContent, privacyLevel]);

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
          setBanner({ text: 'Video đã lên sóng TikTok thành công!', kind: 'ok' });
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

  const stopRecordingNow = () => {
    stopEarlyRef.current = true;
    const mr = recorderRef.current;
    if (mr && mr.state !== 'inactive') {
      try { mr.stop(); } catch { /* ignore */ }
    }
  };

  const recordClip = async (targetTopic: SceneTopicId, targetDuration: number): Promise<{ blob: Blob; url: string; name: string; ext: string } | null> => {
    const canvas = canvasRef.current;
    if (!canvas || !stageRef.current || !canRecord) {
      setBanner({ text: 'Trình duyệt này chưa hỗ trợ ghi video trực tiếp từ canvas (hãy dùng Chrome/Edge/Safari mới).', kind: 'err' });
      return null;
    }
    setManualFile(null);
    setViewMode('live');
    setRecording(true);
    setRecElapsed(0);
    stopEarlyRef.current = false;

    const { mime, ext } = pickRecorderMime();
    const stream = canvas.captureStream(30);
    const chunks: BlobPart[] = [];
    let mr: MediaRecorder;
    try {
      mr = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: dims.bps });
    } catch {
      mr = new MediaRecorder(stream);
    }
    const usedMime = (mr.mimeType || mime).split(';')[0];
    const usedExt = usedMime.includes('mp4') ? 'mp4' : ext;
    recorderRef.current = mr;

    return new Promise((resolve, reject) => {
      let finished = false;
      let watch = 0;
      const done = (result: { blob: Blob; url: string; name: string; ext: string } | null) => {
        if (finished) return;
        finished = true;
        if (watch) window.clearInterval(watch);
        recStateRef.current.recording = false;
        setRecording(false);
        recorderRef.current = null;
        stream.getTracks().forEach(tr => tr.stop());
        resolve(result);
      };

      mr.ondataavailable = e => { if (e.data && e.data.size > 0) chunks.push(e.data); };
      mr.onerror = () => {
        setBanner({ text: 'Lỗi khi quay video trong trình duyệt.', kind: 'err' });
        done(null);
        reject(new Error('MediaRecorder error'));
      };
      mr.onstop = () => {
        const totalSize = chunks.reduce((n, part) => n + (part instanceof Blob ? part.size : (part as ArrayBuffer).byteLength || 0), 0);
        if (!chunks.length || totalSize < 4096) {
          setBanner({ text: 'Không ghi được dữ liệu video — thử chuyển sang 720p hoặc trình duyệt Chrome mới.', kind: 'err' });
          done(null);
          return;
        }
        const blob = new Blob(chunks, { type: usedMime });
        const url = URL.createObjectURL(blob);
        const name = `realm-${targetTopic}-${Date.now()}.${usedExt}`;
        const pack = { blob, url, name, ext: usedExt };
        setRecordedBlob(prev => { if (prev?.url) URL.revokeObjectURL(prev.url); return pack; });
        setViewMode('recorded');
        done(pack);
      };

      recStateRef.current = { recording: true, startMs: performance.now(), durationSec: targetDuration };
      mr.start();

      watch = window.setInterval(() => {
        const elapsed = (performance.now() - recStateRef.current.startMs) / 1000;
        if (stopEarlyRef.current || elapsed >= targetDuration) {
          window.clearInterval(watch);
          if (mr.state !== 'inactive') {
            try { mr.stop(); } catch { /* ignore */ }
          }
        }
      }, 120);
    });
  };

  const publishBlob = async (fileBlob: Blob, fileName: string, capText: string) => {
    setUploading(true);
    setStatus({ title: 'Đang gửi video lên TikTok…', detail: `${fileName} · ${(fileBlob.size / 1e6).toFixed(2)} MB — giữ màn hình mở cho đến khi xong.` });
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

  const isDirect = postMode === 'direct';
  const privacyOk = !isDirect || Boolean(privacyLevel);
  const discloseOk = !isDirect || !discloseOn || brandOrganic || brandContent;
  const readyToPublish = Boolean(me?.connected) && privacyOk && discloseOk;

  const handleRecordOnly = async () => {
    if (busyRef.current || stageLoading || stageError) return;
    setBanner(null);
    const pack = await recordClip(topicId, duration);
    if (pack) {
      rememberTopic(topicId);
      setBanner({ text: `Đã quay xong! (${(pack.blob.size / 1e6).toFixed(2)} MB) — bấm xem thử hoặc đăng lên TikTok.`, kind: 'ok' });
    }
  };

  const handleRecordAndPublish = async () => {
    if (busyRef.current || stageLoading || stageError || !readyToPublish) return;
    setBanner(null);
    const pack = await recordClip(topicId, duration);
    if (!pack) return;
    rememberTopic(topicId);
    if (pack.blob.size > 50 * 1024 * 1024) {
      setBanner({ text: 'Video vượt quá 50 MB — hãy chuyển sang 720p hoặc 12s.', kind: 'err' });
      return;
    }
    const ok = await publishBlob(pack.blob, pack.name, caption);
    if (ok && autoRotate) {
      const next = pickNextTopic(topicId);
      selectTopic(next.id);
    }
  };

  const handlePublishExisting = async () => {
    if (busyRef.current || !readyToPublish) return;
    const blob = manualFile ?? recordedBlob?.blob;
    const name = manualFile?.name ?? recordedBlob?.name;
    if (!blob || !name) return;
    await publishBlob(blob, name, caption);
  };

  const handleDownload = () => {
    if (!recordedBlob) return;
    const a = document.createElement('a');
    a.href = recordedBlob.url;
    a.download = recordedBlob.name;
    a.click();
  };

  runAutoPostRef.current = async () => {
    if (busyRef.current || !readyToPublish) return;
    const next = pickNextTopic(topicId);
    selectTopic(next.id);
    await new Promise(r => window.setTimeout(r, 1200));
    const pack = await recordClip(next.id, duration);
    if (pack && pack.blob.size <= 50 * 1024 * 1024) {
      rememberTopic(next.id);
      await publishBlob(pack.blob, pack.name, next.caption);
    }
  };

  // Optional auto-loop countdown while tab stays open
  useEffect(() => {
    if (!loopOn || !readyToPublish) { setNextRunAt(null); setCountdownSec(0); return; }
    const target = Date.now() + loopMins * 60_000;
    setNextRunAt(target);
  }, [loopOn, loopMins, readyToPublish]);

  useEffect(() => {
    if (!loopOn || !nextRunAt) return;
    const id = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((nextRunAt - Date.now()) / 1000));
      setCountdownSec(left);
      if (left === 0 && !busyRef.current) {
        setNextRunAt(Date.now() + loopMins * 60_000);
        void runAutoPostRef.current();
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [loopOn, nextRunAt, loopMins]);

  const creatorInfo = me?.creatorInfo ?? null;
  const profile = me?.profile ?? null;
  const displayName = profile?.displayName || creatorInfo?.creatorNickname || creatorInfo?.creatorUsername || 'TikTok Creator';
  const username = creatorInfo?.creatorUsername || profile?.username || '';
  const privacyOpts = creatorInfo?.privacyLevelOptions?.length ? creatorInfo.privacyLevelOptions : ['SELF_ONLY'];
  const hasExisting = Boolean(manualFile || recordedBlob);
  const progressPct = Math.min(100, (recElapsed / Math.max(1, duration)) * 100);

  return (
    <div class="wrap">
      <header class="topbar">
        <div class="brand">
          <div class="logo" aria-hidden="true">R</div>
          <div style="min-width:0">
            <h1>REALM TikTok Studio</h1>
            <p class="sub">Tự quay cảnh 3D thật từ game &amp; đăng thẳng lên TikTok</p>
          </div>
        </div>
        <nav class="nav-links" aria-label="Điều hướng">
          <a href="/">Vào game</a>
          <a href="/terms">Điều khoản</a>
          <a href="/privacy">Bảo mật</a>
        </nav>
      </header>

      {banner && <div class={`banner ${banner.kind}`} role="status">{banner.text}</div>}

      {/* Account connection strip */}
      <section class="card">
        {!me?.connected ? (
          <div class="creator-bar">
            <div style="min-width:0">
              <div style="font-weight:800;font-size:0.96rem">Kết nối tài khoản TikTok (Production)</div>
              <p class="note">Bạn vẫn xem thử &amp; tự quay video 3D ngay bên dưới. Kết nối TikTok để bấm 1 nút đăng thẳng công khai.</p>
            </div>
            <a
              class="btn primary"
              href="/tiktok-studio/auth"
              style={me && !me.config.configured ? 'pointer-events:none;opacity:.5' : undefined}
            >
              Đăng nhập TikTok
            </a>
          </div>
        ) : (
          <>
            <div class="creator-bar">
              <div class="creator-id">
                <img
                  src={profile?.avatarUrl || creatorInfo?.creatorAvatarUrl || 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="44" height="44"/>'}
                  alt="Avatar TikTok"
                />
                <div style="min-width:0">
                  <div class="creator-name">{displayName}</div>
                  <div class="creator-meta">{username ? `@${username} · ` : ''}Tối đa {creatorInfo?.maxVideoPostDurationSec || 600}s</div>
                </div>
              </div>
              <div class="row-inline">
                <span class="pill">Đã kết nối</span>
                <button
                  type="button"
                  class="act danger"
                  style="min-height:38px;padding:0 12px;font-size:0.8rem"
                  onClick={async () => {
                    await fetch('/api/tiktok-studio/logout', { method: 'POST' });
                    location.href = '/tiktok-studio';
                  }}
                >
                  Ngắt kết nối
                </button>
              </div>
            </div>
            <div class="scopes">
              {(me.scopes || []).map(sc => <span class="scope-chip" key={sc}>{sc}</span>)}
            </div>
          </>
        )}
      </section>

      <div class="studio-grid">
        {/* LEFT (Top on mobile!): Live 9:16 3D Stage & Video Playback */}
        <div class="stage-col">
          <div class="card">
            <div class="mode-tabs" role="tablist">
              <button type="button" role="tab" class={viewMode === 'live' ? 'on' : ''} onClick={() => setViewMode('live')}>
                Xem trực tiếp 3D
              </button>
              <button
                type="button"
                role="tab"
                class={viewMode === 'recorded' ? 'on' : ''}
                disabled={!recordedBlob && !manualFile}
                onClick={() => setViewMode('recorded')}
              >
                Video đã quay
              </button>
            </div>

            <div class="row-inline" style="justify-content:center">
              <span class={`live-badge ${recording ? 'rec' : ''}`}>
                <span class="dot" />
                {viewMode === 'recorded'
                  ? 'VIDEO ĐÃ QUAY'
                  : recording
                    ? `ĐANG QUAY ${formatClock(recElapsed)}`
                    : `3D TRỰC TIẾP · ${dims.w}×${dims.h}`}
              </span>
            </div>

            <div class={`stage-shell ${recording ? 'recording' : ''}`}>
              <canvas
                ref={canvasRef}
                class="stage-canvas"
                style={{ display: viewMode === 'live' ? 'block' : 'none' }}
              />
              {viewMode === 'recorded' && (manualUrl || recordedBlob) && (
                <video
                  class="stage-video"
                  src={manualUrl ?? recordedBlob!.url}
                  controls
                  playsInline
                />
              )}
              {stageLoading && viewMode === 'live' && (
                <div class="stage-loading">Đang tải mô hình 3D thật từ game…</div>
              )}
              {stageError && viewMode === 'live' && (
                <div class="stage-loading">{stageError}</div>
              )}
            </div>

            {recording && (
              <div class="rec-progress">
                <div class="row-inline" style="font-size:0.8rem;font-weight:700">
                  <span>Đang ghi video 9:16…</span>
                  <span>{formatClock(recElapsed)} / {formatClock(duration)}</span>
                </div>
                <div class="rec-bar"><span style={{ width: `${progressPct}%` }} /></div>
              </div>
            )}

            <div style="display:grid;gap:8px">
              {!recording ? (
                <button
                  type="button"
                  class="act gold btn-block"
                  disabled={!readyToPublish || uploading || stageLoading || Boolean(stageError) || !canRecord}
                  onClick={handleRecordAndPublish}
                >
                  {uploading ? 'Đang đăng lên TikTok…' : `Quay ${duration}s & Đăng lên TikTok`}
                </button>
              ) : (
                <button
                  type="button"
                  class="act danger btn-block"
                  onClick={stopRecordingNow}
                >
                  Dừng quay ngay
                </button>
              )}

              <div class="btn-pair">
                <button
                  type="button"
                  class="act"
                  disabled={recording || uploading || stageLoading || Boolean(stageError) || !canRecord}
                  onClick={handleRecordOnly}
                >
                  Chỉ quay xem thử
                </button>
                <button
                  type="button"
                  class="act"
                  disabled={!recordedBlob || recording}
                  onClick={handleDownload}
                >
                  Tải video về
                </button>
              </div>

              {!me?.connected && (
                <p class="note" style="text-align:center">Đăng nhập TikTok ở trên để bật nút Quay &amp; Đăng thẳng.</p>
              )}
              {me?.connected && isDirect && !privacyLevel && (
                <p class="note" style="text-align:center;color:var(--coral);font-weight:700">
                  Chọn mục "Ai xem được video?" bên dưới trước khi bấm Quay &amp; Đăng.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT: Topic picker, duration/quality, TikTok settings, status */}
        <div class="controls-col">
          <section class="card">
            <div class="row-inline">
              <h2>1. Chọn cảnh 3D tự quay</h2>
              <button
                type="button"
                class={`chip ${autoRotate ? 'on' : ''}`}
                style="min-height:34px;font-size:0.76rem;padding:0 11px"
                onClick={() => setAutoRotate(v => !v)}
              >
                {autoRotate ? '↻ Tự đổi chủ đề: BẬT' : '↻ Tự đổi chủ đề: TẮT'}
              </button>
            </div>
            <div class="topic-grid">
              {SCENE_TOPICS.map(t => (
                <button
                  key={t.id}
                  type="button"
                  class={`topic-card ${topicId === t.id ? 'on' : ''}`}
                  style={{ '--accent': t.accent } as any}
                  disabled={recording || uploading}
                  onClick={() => selectTopic(t.id)}
                >
                  <strong>{t.shortTitle}</strong>
                  <span>{t.desc}</span>
                </button>
              ))}
            </div>

            <div class="split-2">
              <div class="field">
                <span class="title">Thời lượng</span>
                <div class="chip-row">
                  {([12, 18, 24] as const).map(sec => (
                    <button
                      key={sec}
                      type="button"
                      class={`chip ${duration === sec ? 'on' : ''}`}
                      disabled={recording || uploading}
                      onClick={() => setDuration(sec)}
                    >
                      {sec}s
                    </button>
                  ))}
                </div>
              </div>
              <div class="field">
                <span class="title">Chất lượng</span>
                <div class="chip-row">
                  <button
                    type="button"
                    class={`chip ${quality === '720' ? 'on' : ''}`}
                    disabled={recording || uploading}
                    onClick={() => setQuality('720')}
                  >
                    720p (Nhẹ, nhanh)
                  </button>
                  <button
                    type="button"
                    class={`chip ${quality === '1080' ? 'on' : ''}`}
                    disabled={recording || uploading}
                    onClick={() => setQuality('1080')}
                  >
                    1080p (Nét)
                  </button>
                </div>
              </div>
            </div>
          </section>

          <section class="card">
            <h2>2. Cài đặt đăng TikTok</h2>
            <div class="field">
              <label class="title" for="postMode">Chế độ đăng</label>
              <select id="postMode" value={postMode} onChange={e => setPostMode((e.target as HTMLSelectElement).value as 'direct' | 'inbox')}>
                <option value="direct">Đăng thẳng lên kênh (Direct Post)</option>
                <option value="inbox">Lưu bản nháp Hộp thư (Draft)</option>
              </select>
            </div>

            <div class="field">
              <label class="title" for="caption">Caption &amp; Hashtags ({caption.length}/2200)</label>
              <textarea id="caption" maxLength={2200} value={caption} onInput={e => setCaption((e.target as HTMLTextAreaElement).value)} />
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
                        Thương hiệu của bạn (game REALM)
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
                : 'Video sẽ được gửi vào Hộp thư TikTok (video.upload) để bạn kiểm tra, ghép nhạc rồi đăng trên app.'}
            </p>

            {hasExisting && (
              <button
                type="button"
                class="act primary btn-block"
                disabled={!readyToPublish || uploading || recording}
                onClick={handlePublishExisting}
              >
                {uploading ? 'Đang gửi lên TikTok…' : `Đăng video hiện có (${manualFile ? manualFile.name : `${(recordedBlob!.blob.size / 1e6).toFixed(2)} MB`})`}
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
            <summary>Tùy chỉnh chữ hiện trên video (Hook / CTA)</summary>
            <div class="fold-body">
              <div class="field">
                <label class="title" for="tagInput">Nhãn trên cùng</label>
                <input id="tagInput" type="text" maxLength={32} value={tag} onInput={e => setTag((e.target as HTMLInputElement).value)} />
              </div>
              <div class="field">
                <label class="title" for="hookInput">Tiêu đề Hook (tối đa 2 dòng)</label>
                <textarea id="hookInput" style="min-height:68px" maxLength={80} value={hook} onInput={e => setHook((e.target as HTMLTextAreaElement).value)} />
              </div>
              <div class="field">
                <label class="title" for="ctaInput">Nút kêu gọi cuối clip</label>
                <input id="ctaInput" type="text" maxLength={46} value={cta} onInput={e => setCta((e.target as HTMLInputElement).value)} />
              </div>
            </div>
          </details>

          <details class="fold">
            <summary>Chế độ tự lặp lại theo lịch (khi đang mở tab)</summary>
            <div class="fold-body">
              <p class="note">Giữ tab trình duyệt này mở, hệ thống tự đổi chủ đề → tự quay → tự đăng TikTok đều đặn.</p>
              <label class="check">
                <input type="checkbox" checked={loopOn} disabled={!readyToPublish} onChange={e => setLoopOn((e.target as HTMLInputElement).checked)} />
                Bật tự động quay &amp; đăng lặp lại
              </label>
              <div class="chip-row">
                {([30, 60, 180] as const).map(m => (
                  <button key={m} type="button" class={`chip ${loopMins === m ? 'on' : ''}`} onClick={() => setLoopMins(m)}>
                    Mỗi {m} phút
                  </button>
                ))}
              </div>
              {loopOn && countdownSec > 0 && (
                <div class="note" style="font-weight:700;color:var(--sage)">
                  Lần tự quay &amp; đăng tiếp theo sau: {formatClock(countdownSec)}
                </div>
              )}
            </div>
          </details>

          <details class="fold">
            <summary>Hoặc chọn video có sẵn từ máy</summary>
            <div class="fold-body">
              <input
                type="file"
                accept=".mp4,.mov,.webm,video/mp4,video/quicktime,video/webm"
                onChange={e => {
                  const f = (e.target as HTMLInputElement).files?.[0] ?? null;
                  setManualFile(f);
                  if (f) setViewMode('recorded');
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

render(<App />, document.getElementById('app')!);
