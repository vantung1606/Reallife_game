namespace Realm.Api.TikTokStudio;

internal static class TikTokStudioAssets
{
    public const string PageHtml = """
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
  <title>REALM — TikTok Studio</title>
  <style>
    :root {
      --bg: #f4eee3;
      --card: #fcf9f2;
      --surface: #efe7d9;
      --ink: #3b2f24;
      --muted: #6e5d4e;
      --gold: #c9a15a;
      --gold-soft: #f5e9cf;
      --gold-deep: #856022;
      --sage: #457750;
      --sage-soft: #e2ede4;
      --coral: #b3483b;
      --coral-soft: #f6e2de;
      --line: rgba(59, 47, 36, 0.14);
      --shadow: 0 10px 26px rgba(42, 31, 20, 0.08);
      font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
    }
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; background: var(--bg); color: var(--ink); overflow-x: hidden; -webkit-font-smoothing: antialiased; }
    .wrap {
      width: 100%; max-width: 960px; margin: 0 auto;
      padding: max(16px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) max(48px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));
      display: grid; gap: 16px;
    }
    header {
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px;
      background: var(--card); border: 1px solid var(--line); border-radius: 22px; padding: 16px 20px; box-shadow: var(--shadow);
    }
    .brand { display: flex; align-items: center; gap: 12px; min-width: 0; }
    .logo {
      width: 44px; height: 44px; border-radius: 14px; flex: 0 0 auto; display: grid; place-items: center;
      background: var(--gold-soft); border: 1px solid var(--gold); color: var(--gold-deep); font-weight: 800; font-size: 1.1rem;
    }
    h1 { margin: 0; font-size: clamp(1.15rem, 2.5vw, 1.45rem); line-height: 1.2; }
    .sub { margin: 2px 0 0; font-size: 0.84rem; color: var(--muted); }
    .links { display: flex; flex-wrap: wrap; gap: 10px; font-size: 0.82rem; }
    .links a { color: var(--gold-deep); text-decoration: none; font-weight: 600; }
    .links a:hover { text-decoration: underline; }
    .card {
      background: var(--card); border: 1px solid var(--line); border-radius: 22px; padding: 20px;
      box-shadow: var(--shadow); display: grid; gap: 14px; min-width: 0;
    }
    .card h2 { margin: 0; font-size: 1.08rem; }
    .banner {
      display: none; padding: 12px 14px; border-radius: 14px; font-size: 0.9rem; font-weight: 600;
      border: 1px solid var(--line); background: var(--surface); overflow-wrap: anywhere;
    }
    .banner.on { display: block; }
    .banner.ok { background: var(--sage-soft); color: var(--sage); border-color: rgba(69,119,80,0.3); }
    .banner.err { background: var(--coral-soft); color: var(--coral); border-color: rgba(179,72,59,0.3); }
    .banner.warn { background: var(--gold-soft); color: var(--gold-deep); border-color: var(--gold); }
    .btn, button, select, textarea, input[type="file"] { font: inherit; }
    .btn, button {
      min-height: 44px; padding: 0 18px; border-radius: 12px; border: 1px solid var(--line);
      background: var(--surface); color: var(--ink); font-weight: 700; font-size: 0.92rem;
      cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 8px;
      text-decoration: none; transition: transform 100ms ease, opacity 120ms ease;
    }
    .btn:active:not(:disabled), button:active:not(:disabled) { transform: scale(0.98); }
    .btn.primary, button.primary { background: var(--ink); color: #fffdf9; border-color: var(--ink); }
    .btn.gold, button.gold { background: var(--gold-soft); color: var(--gold-deep); border-color: var(--gold); }
    button.danger { background: var(--coral-soft); color: var(--coral); border-color: rgba(179,72,59,0.28); }
    button:disabled { opacity: 0.5; cursor: not-allowed; }
    .creator {
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px;
      padding: 12px 14px; background: var(--surface); border: 1px solid var(--line); border-radius: 16px;
    }
    .creator-id { display: flex; align-items: center; gap: 12px; min-width: 0; }
    .creator-id img { width: 52px; height: 52px; border-radius: 50%; object-fit: cover; background: #ddd3c2; flex: 0 0 auto; }
    .creator-name { font-weight: 800; font-size: 1rem; overflow-wrap: anywhere; }
    .creator-meta { font-size: 0.8rem; color: var(--muted); overflow-wrap: anywhere; }
    .pill {
      display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 999px;
      font-size: 0.76rem; font-weight: 700; background: var(--sage-soft); color: var(--sage);
      border: 1px solid rgba(69,119,80,0.25);
    }
    .grid-2 { display: grid; grid-template-columns: 1fr; gap: 16px; }
    @media (min-width: 768px) { .grid-2 { grid-template-columns: 1fr 1.25fr; align-items: start; } }
    .field { display: grid; gap: 6px; }
    .field label.title { font-size: 0.85rem; font-weight: 700; }
    select, textarea {
      width: 100%; min-height: 44px; padding: 10px 12px; border-radius: 12px;
      border: 1px solid var(--line); background: #fffdf9; color: var(--ink); font-size: 0.92rem;
    }
    textarea { min-height: 98px; resize: vertical; line-height: 1.45; }
    .preview {
      width: 100%; max-width: 300px; aspect-ratio: 9 / 16; background: #19140f; border-radius: 16px;
      overflow: hidden; display: grid; place-items: center; color: #cfc2b2; font-size: 0.82rem; margin: 0 auto;
    }
    .preview video { width: 100%; height: 100%; object-fit: contain; display: block; }
    .check { display: flex; align-items: center; gap: 10px; font-size: 0.9rem; min-height: 34px; cursor: pointer; }
    .check input { width: 18px; height: 18px; accent-color: var(--ink); flex: 0 0 auto; }
    .check.disabled { opacity: 0.55; cursor: not-allowed; }
    .note { font-size: 0.78rem; color: var(--muted); line-height: 1.48; margin: 0; }
    .actions { display: flex; flex-wrap: wrap; gap: 10px; }
    .status-box {
      display: none; padding: 14px; border-radius: 14px; background: var(--surface);
      border: 1px solid var(--line); font-size: 0.88rem; overflow-wrap: anywhere;
    }
    .status-box.on { display: grid; gap: 6px; }
    .scopes { display: flex; flex-wrap: wrap; gap: 6px; }
    .scope-chip {
      padding: 4px 10px; border-radius: 999px; font-size: 0.76rem; font-weight: 700;
      background: var(--gold-soft); color: var(--gold-deep); border: 1px solid rgba(201,161,90,0.5);
    }
  </style>
</head>
<body>
  <div class="wrap">
    <header>
      <div class="brand">
        <div class="logo" aria-hidden="true">R</div>
        <div style="min-width:0">
          <h1>REALM TikTok Studio</h1>
          <p class="sub">Share gameplay clips to TikTok via Login Kit &amp; Content Posting API v2</p>
        </div>
      </div>
      <nav class="links" aria-label="Links">
        <a href="/">Play REALM</a>
        <a href="/terms">Terms</a>
        <a href="/privacy">Privacy</a>
      </nav>
    </header>

    <div id="banner" class="banner" role="status"></div>

    <section id="connectCard" class="card">
      <h2>1. Connect Your TikTok Account / Kết nối tài khoản TikTok</h2>
      <p class="note">Authorize REALM to read your basic TikTok profile (<code>user.info.basic</code>), publish gameplay videos directly to your TikTok account (<code>video.publish</code>), or save drafts to your TikTok inbox (<code>video.upload</code>). Tokens stay strictly on our server and can be disconnected anytime.</p>
      <div class="scopes">
        <span class="scope-chip">user.info.basic</span>
        <span class="scope-chip">video.publish</span>
        <span class="scope-chip">video.upload</span>
      </div>
      <div class="actions">
        <a id="btnConnect" class="btn primary" href="/tiktok-studio/auth">Continue with TikTok</a>
      </div>
      <p id="configHint" class="note" style="display:none"></p>
    </section>

    <section id="studioCard" class="card" style="display:none">
      <div class="creator">
        <div class="creator-id">
          <img id="creatorAvatar" alt="TikTok avatar">
          <div style="min-width:0">
            <div id="creatorName" class="creator-name">—</div>
            <div id="creatorMeta" class="creator-meta">—</div>
          </div>
        </div>
        <div class="actions">
          <span class="pill">Connected</span>
          <button id="btnDisconnect" type="button" class="danger">Disconnect</button>
        </div>
      </div>

      <div id="scopeChips" class="scopes"></div>

      <div class="grid-2">
        <div class="field">
          <label class="title" for="videoFile">Select Video (.mp4 / .mov / .webm, max 50 MB)</label>
          <input id="videoFile" type="file" accept=".mp4,.mov,.webm,video/mp4,video/quicktime,video/webm">
          <div class="preview" id="previewBox">No video selected</div>
          <p id="fileMeta" class="note"></p>
        </div>

        <form id="publishForm" style="display:grid;gap:12px">
          <div class="field">
            <label class="title" for="postMode">Posting Method / Chế độ đăng</label>
            <select id="postMode">
              <option value="direct">Direct Post to TikTok Profile (video.publish)</option>
              <option value="inbox">Save as Draft in TikTok Inbox (video.upload)</option>
            </select>
          </div>

          <div class="field">
            <label class="title" for="caption">Caption / Title (<span id="charCount">0</span>/2200)</label>
            <textarea id="caption" maxlength="2200" placeholder="Write your caption &amp; hashtags for TikTok..."></textarea>
          </div>

          <div id="directFields" style="display:grid;gap:12px">
            <div class="field">
              <label class="title" for="privacyLevel">Who can view this video? *</label>
              <select id="privacyLevel">
                <option value="">-- Select privacy level --</option>
              </select>
            </div>

            <div class="field">
              <span class="title">Allow users to</span>
              <label id="lblComment" class="check"><input id="allowComment" type="checkbox"> Comment</label>
              <label id="lblDuet" class="check"><input id="allowDuet" type="checkbox"> Duet</label>
              <label id="lblStitch" class="check"><input id="allowStitch" type="checkbox"> Stitch</label>
            </div>

            <div class="field">
              <span class="title">Commercial Content Disclosure</span>
              <label class="check"><input id="discloseOn" type="checkbox"> Disclose commercial content (Your brand or branded content)</label>
              <div id="discloseSub" style="display:none;padding-left:28px;gap:4px">
                <label class="check"><input id="brandOrganic" type="checkbox"> Your Brand (promoting your own product/game)</label>
                <label class="check"><input id="brandContent" type="checkbox"> Branded Content (paid partnership — cannot be Private)</label>
              </div>
            </div>
          </div>

          <p id="consentNote" class="note">By posting, you agree to TikTok's <strong>Music Usage Confirmation</strong>. If you disclose Branded Content, you also agree to TikTok's <strong>Branded Content Policy</strong>.</p>

          <div class="actions">
            <button id="btnPublish" type="submit" class="primary" disabled>Publish to TikTok</button>
          </div>

          <div id="statusBox" class="status-box" role="status">
            <div id="statusTitle" style="font-weight:800"></div>
            <div id="statusDetail" class="note"></div>
            <div id="statusLink"></div>
          </div>
        </form>
      </div>
    </section>
  </div>
  <script src="/tiktok-studio/app.js"></script>
</body>
</html>
""";

    public const string AppJs = """
(() => {
  const PRIVACY_LABELS = {
    PUBLIC_TO_EVERYONE: 'Public (Everyone)',
    MUTUAL_FOLLOW_FRIENDS: 'Friends (Followers you follow back)',
    FOLLOWER_OF_CREATOR: 'Followers',
    SELF_ONLY: 'Only me (Private)'
  };

  const $ = id => document.getElementById(id);
  const banner = $('banner');
  const connectCard = $('connectCard');
  const studioCard = $('studioCard');
  const postMode = $('postMode');
  const directFields = $('directFields');
  const privacyLevel = $('privacyLevel');
  const allowComment = $('allowComment');
  const allowDuet = $('allowDuet');
  const allowStitch = $('allowStitch');
  const discloseOn = $('discloseOn');
  const discloseSub = $('discloseSub');
  const brandOrganic = $('brandOrganic');
  const brandContent = $('brandContent');
  const caption = $('caption');
  const charCount = $('charCount');
  const videoFile = $('videoFile');
  const previewBox = $('previewBox');
  const fileMeta = $('fileMeta');
  const btnPublish = $('btnPublish');
  const statusBox = $('statusBox');
  const statusTitle = $('statusTitle');
  const statusDetail = $('statusDetail');
  const statusLink = $('statusLink');

  let creatorInfo = null;
  let previewUrl = null;
  let pollTimer = null;
  let uploading = false;

  function showBanner(msg, kind = 'warn') {
    if (!msg) { banner.className = 'banner'; banner.textContent = ''; return; }
    banner.className = `banner on ${kind}`;
    banner.textContent = msg;
  }

  function updateConsentNote() {
    const note = $('consentNote');
    if (postMode.value === 'inbox') {
      note.textContent = 'This video will be sent as a draft to your TikTok Inbox (video.upload). You can finish editing, add music/caption, and publish inside the TikTok mobile app.';
    } else if (brandContent.checked && discloseOn.checked) {
      note.innerHTML = 'By posting, you agree to TikTok\'s <strong>Branded Content Policy</strong> and <strong>Music Usage Confirmation</strong>.';
    } else {
      note.innerHTML = 'By posting, you agree to TikTok\'s <strong>Music Usage Confirmation</strong>.';
    }
  }

  function syncPrivacyOptions() {
    const prev = privacyLevel.value;
    privacyLevel.innerHTML = '<option value="">-- Select privacy level --</option>';
    const opts = creatorInfo?.privacyLevelOptions?.length ? creatorInfo.privacyLevelOptions : ['SELF_ONLY'];
    for (const code of opts) {
      const opt = document.createElement('option');
      opt.value = code;
      opt.textContent = PRIVACY_LABELS[code] || code;
      if (discloseOn.checked && brandContent.checked && code === 'SELF_ONLY') {
        opt.disabled = true;
        opt.textContent += ' (Disabled for Branded Content)';
      }
      privacyLevel.appendChild(opt);
    }
    if (prev && [...privacyLevel.options].some(o => o.value === prev && !o.disabled)) {
      privacyLevel.value = prev;
    } else {
      privacyLevel.value = '';
    }
  }

  function syncSubmitState() {
    const isDirect = postMode.value === 'direct';
    directFields.style.display = isDirect ? 'grid' : 'none';
    discloseSub.style.display = discloseOn.checked ? 'grid' : 'none';
    const hasFile = Boolean(videoFile.files && videoFile.files[0]);
    const privacyOk = !isDirect || Boolean(privacyLevel.value);
    const discloseOk = !isDirect || !discloseOn.checked || brandOrganic.checked || brandContent.checked;
    btnPublish.disabled = uploading || !hasFile || !privacyOk || !discloseOk;
    btnPublish.textContent = uploading
      ? 'Uploading to TikTok...'
      : isDirect
        ? 'Publish to TikTok (Direct Post)'
        : 'Save Draft to TikTok Inbox';
    updateConsentNote();
  }

  function renderProfile(data) {
    creatorInfo = data.creatorInfo;
    const p = data.profile || {};
    const name = p.displayName || creatorInfo?.creatorNickname || creatorInfo?.creatorUsername || 'TikTok Creator';
    const username = creatorInfo?.creatorUsername || p.username || '';
    const avatar = p.avatarUrl || creatorInfo?.creatorAvatarUrl || '';
    $('creatorAvatar').src = avatar || 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="52" height="52"/>';
    $('creatorName').textContent = name;
    $('creatorMeta').textContent = `${username ? '@' + username + ' · ' : ''}Max duration: ${creatorInfo?.maxVideoPostDurationSec || 600}s`;

    const chips = $('scopeChips');
    chips.innerHTML = '';
    for (const sc of (data.scopes || [])) {
      const span = document.createElement('span');
      span.className = 'scope-chip';
      span.textContent = sc;
      chips.appendChild(span);
    }

    const bindToggle = (input, lblId, disabled) => {
      input.checked = false;
      input.disabled = Boolean(disabled);
      $(lblId).classList.toggle('disabled', Boolean(disabled));
    };
    bindToggle(allowComment, 'lblComment', creatorInfo?.commentDisabled);
    bindToggle(allowDuet, 'lblDuet', creatorInfo?.duetDisabled);
    bindToggle(allowStitch, 'lblStitch', creatorInfo?.stitchDisabled);
    syncPrivacyOptions();
    syncSubmitState();
  }

  async function loadMe() {
    const params = new URLSearchParams(location.search);
    if (params.get('error')) showBanner(params.get('error'), 'err');
    else if (params.get('connected') === '1') showBanner('Connected to TikTok successfully!', 'ok');

    const res = await fetch('/api/tiktok-studio/me', { cache: 'no-store' });
    const json = await res.json().catch(() => ({}));
    const d = json.data;
    if (!d) return showBanner('Failed to reach server.', 'err');

    if (!d.config?.configured) {
      $('btnConnect').style.pointerEvents = 'none';
      $('btnConnect').style.opacity = '0.5';
      $('configHint').style.display = 'block';
      $('configHint').textContent = `Server missing config: ${(d.config?.missingConfig || []).join(', ')}. Redirect URI: ${d.config?.redirectUri || ''}`;
    }

    if (d.connected) {
      connectCard.style.display = 'none';
      studioCard.style.display = 'grid';
      renderProfile(d);
      if (d.warning) showBanner(`Warning: ${d.warning}`, 'warn');
    } else {
      connectCard.style.display = 'grid';
      studioCard.style.display = 'none';
    }
  }

  function showStatus(title, detail, linkUrl = '', linkLabel = '') {
    statusBox.classList.add('on');
    statusTitle.textContent = title;
    statusDetail.textContent = detail;
    statusLink.innerHTML = '';
    if (linkUrl) {
      const a = document.createElement('a');
      a.className = 'btn gold';
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.href = linkUrl;
      a.textContent = linkLabel || 'Open TikTok';
      statusLink.appendChild(a);
    }
  }

  async function pollStatus(publishId, mode) {
    if (pollTimer) clearInterval(pollTimer);
    let tries = 0;
    const tick = async () => {
      tries++;
      try {
        const res = await fetch(`/api/tiktok-studio/status/${encodeURIComponent(publishId)}`, { cache: 'no-store' });
        const json = await res.json();
        if (!res.ok || !json.success) {
          showStatus('Status Check Error', json.error?.message || `HTTP ${res.status}`);
          clearInterval(pollTimer);
          return;
        }
        const s = json.data;
        if (s.status === 'PUBLISH_COMPLETE') {
          clearInterval(pollTimer);
          const uname = creatorInfo?.creatorUsername;
          const postId = s.publicPostIds?.[0];
          const url = uname && postId ? `https://www.tiktok.com/@${encodeURIComponent(uname)}/video/${encodeURIComponent(postId)}` : (uname ? `https://www.tiktok.com/@${encodeURIComponent(uname)}` : 'https://www.tiktok.com/');
          showStatus(
            'Published to TikTok! (PUBLISH_COMPLETE)',
            `publish_id: ${publishId}`,
            url,
            'View on TikTok'
          );
          showBanner('Video published directly to TikTok!', 'ok');
          return;
        }
        if (s.status === 'SEND_TO_USER_INBOX') {
          clearInterval(pollTimer);
          showStatus(
            'Sent to TikTok Inbox! (SEND_TO_USER_INBOX)',
            `publish_id: ${publishId} — Open your TikTok mobile app Inbox to review and finish posting.`,
            'https://www.tiktok.com/',
            'Open TikTok'
          );
          showBanner('Draft delivered to your TikTok Inbox!', 'ok');
          return;
        }
        if (s.status === 'FAILED') {
          clearInterval(pollTimer);
          showStatus('TikTok Processing Failed (FAILED)', `${s.failReason || 'Unknown reason'} (publish_id: ${publishId})`);
          showBanner(`TikTok rejected the post: ${s.failReason || 'FAILED'}`, 'err');
          return;
        }
        showStatus(
          mode === 'inbox' ? `Uploading Draft (${s.status})...` : `Processing Video (${s.status})...`,
          `publish_id: ${publishId} · Check ${tries}`
        );
      } catch (e) {
        if (tries > 30) clearInterval(pollTimer);
      }
      if (tries >= 36) clearInterval(pollTimer);
    };
    await tick();
    pollTimer = setInterval(tick, 3000);
  }

  videoFile.onchange = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    const f = videoFile.files && videoFile.files[0];
    if (!f) {
      previewBox.textContent = 'No video selected';
      fileMeta.textContent = '';
    } else {
      previewUrl = URL.createObjectURL(f);
      previewBox.innerHTML = '';
      const v = document.createElement('video');
      v.src = previewUrl;
      v.controls = true;
      v.playsInline = true;
      previewBox.appendChild(v);
      fileMeta.textContent = `${f.name} · ${(f.size / 1e6).toFixed(2)} MB`;
    }
    syncSubmitState();
  };

  caption.oninput = () => { charCount.textContent = String(caption.value.length); };
  postMode.onchange = syncSubmitState;
  privacyLevel.onchange = syncSubmitState;
  discloseOn.onchange = () => { syncPrivacyOptions(); syncSubmitState(); };
  brandContent.onchange = () => { syncPrivacyOptions(); syncSubmitState(); };
  brandOrganic.onchange = syncSubmitState;

  $('btnDisconnect').onclick = async () => {
    await fetch('/api/tiktok-studio/logout', { method: 'POST' });
    location.href = '/tiktok-studio';
  };

  $('publishForm').onsubmit = async e => {
    e.preventDefault();
    const f = videoFile.files && videoFile.files[0];
    if (!f || uploading) return;
    uploading = true;
    syncSubmitState();
    showBanner('', 'warn');
    showStatus('Uploading video to TikTok...', 'Please keep this page open until upload finishes.');

    try {
      const fd = new FormData();
      fd.append('video', f);
      fd.append('mode', postMode.value);
      fd.append('caption', caption.value);
      fd.append('privacyLevel', privacyLevel.value);
      fd.append('allowComment', String(allowComment.checked));
      fd.append('allowDuet', String(allowDuet.checked));
      fd.append('allowStitch', String(allowStitch.checked));
      fd.append('brandContentToggle', String(discloseOn.checked && brandContent.checked));
      fd.append('brandOrganicToggle', String(discloseOn.checked && brandOrganic.checked));

      const res = await fetch('/api/tiktok-studio/publish', { method: 'POST', body: fd });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        const msg = json.error?.message || `Upload failed (HTTP ${res.status})`;
        showStatus('Upload Error', msg);
        showBanner(msg, 'err');
      } else {
        const { publishId, mode } = json.data;
        await pollStatus(publishId, mode);
      }
    } catch (err) {
      showStatus('Network Error', String(err));
      showBanner(String(err), 'err');
    } finally {
      uploading = false;
      syncSubmitState();
    }
  };

  loadMe();
})();
""";
}
