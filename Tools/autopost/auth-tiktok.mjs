#!/usr/bin/env node
import { execFile } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { loadConfig, parseEnvFile, TOOL_DIR } from './lib/config.mjs';

const args = process.argv.slice(2);
const has = flag => args.includes(flag);
const valueOf = flag => {
  const i = args.indexOf(flag);
  return i >= 0 && i + 1 < args.length ? args[i + 1] : null;
};

const envPath = valueOf('--env') ?? join(TOOL_DIR, '.env');
if (!existsSync(envPath) && existsSync(join(TOOL_DIR, '.env.example'))) {
  copyFileSync(join(TOOL_DIR, '.env.example'), envPath);
}

const config = loadConfig(envPath);
const envMap = existsSync(envPath) ? parseEnvFile(readFileSync(envPath, 'utf8')) : {};
const port = Math.max(1024, Math.min(65535, Number(valueOf('--port') ?? '3456') || 3456));
const redirectUri = valueOf('--redirect') || process.env.TIKTOK_REDIRECT_URI || envMap.TIKTOK_REDIRECT_URI || `http://127.0.0.1:${port}/callback`;
const scope = valueOf('--scope') || 'video.publish,video.upload';
const usePkce = has('--pkce');

function updateEnvVar(filePath, key, value) {
  const content = existsSync(filePath) ? readFileSync(filePath, 'utf8') : '';
  const lines = content.split(/\r?\n/);
  let found = false;
  const next = lines.map(line => {
    if (new RegExp(`^\\s*${key}\\s*=`).test(line)) {
      found = true;
      return `${key}=${value}`;
    }
    return line;
  });
  if (!found) next.push(`${key}=${value}`);
  mkdirSync(dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp-${process.pid}-${Date.now()}`;
  writeFileSync(tmp, next.join('\n').replace(/\n*$/, '\n'), 'utf8');
  renameSync(tmp, filePath);
}

function saveTokensAtomic(filePath, data) {
  mkdirSync(dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp-${process.pid}-${Date.now()}`;
  writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', 'utf8');
  renameSync(tmp, filePath);
}

function extractCode(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  if (s.includes('code=')) {
    try {
      const u = new URL(s.startsWith('http') ? s : `http://local/?${s.replace(/^\?/, '')}`);
      return u.searchParams.get('code') || '';
    } catch {
      const m = /[?&]code=([^&]+)/.exec(s);
      return m ? decodeURIComponent(m[1]) : '';
    }
  }
  return s;
}

function buildAuthUrl({ clientKey, state, codeChallenge }) {
  const u = new URL('https://www.tiktok.com/v2/auth/authorize/');
  u.searchParams.set('client_key', clientKey);
  u.searchParams.set('scope', scope);
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('redirect_uri', redirectUri);
  u.searchParams.set('state', state);
  if (codeChallenge) {
    u.searchParams.set('code_challenge', codeChallenge);
    u.searchParams.set('code_challenge_method', 'S256');
  }
  return u.toString();
}

async function exchangeCode(code, codeVerifier) {
  const body = new URLSearchParams({
    client_key: config.tiktokClientKey,
    client_secret: config.tiktokClientSecret,
    code,
    grant_type: 'authorization_code',
    redirect_uri: redirectUri,
  });
  if (codeVerifier) body.set('code_verifier', codeVerifier);

  const res = await fetch(`${config.tiktokApiBase}/v2/oauth/token/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.error || !data?.access_token || !data?.refresh_token) {
    const msg = data?.error_description || data?.error || `HTTP ${res.status}`;
    throw new Error(`TikTok token exchange failed: ${msg}`);
  }
  const tokenRecord = {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    open_id: data.open_id ?? null,
    scope: data.scope ?? scope,
    expires_at: Date.now() + Math.max(60, Number(data.expires_in ?? 86400) - 120) * 1000,
    updated_at: new Date().toISOString(),
  };
  saveTokensAtomic(config.tokenFile, tokenRecord);
  updateEnvVar(envPath, 'TIKTOK_REFRESH_TOKEN', data.refresh_token);
  console.log(`[OK] Đã lấy token TikTok thành công! (open_id=${tokenRecord.open_id ?? 'ok'}, scope=${tokenRecord.scope})`);
  console.log(`[OK] Đã lưu an toàn vào ${config.tokenFile} và cập nhật TIKTOK_REFRESH_TOKEN trong ${envPath} (không in secret).`);
}

function openBrowser(url) {
  if (process.platform === 'win32') {
    execFile('cmd.exe', ['/c', 'start', '', url], () => {});
  } else if (process.platform === 'darwin') {
    execFile('open', [url], () => {});
  } else {
    execFile('xdg-open', [url], () => {});
  }
}

async function main() {
  if (has('--help') || has('-h')) {
    console.log(`REALM TikTok OAuth Helper

Cách dùng:
  1) Điền TIKTOK_CLIENT_KEY và TIKTOK_CLIENT_SECRET vào Tools\\autopost\\.env
  2) Chạy: node Tools\\autopost\\auth-tiktok.mjs
     → Tự mở trình duyệt, bắt callback ở ${redirectUri}, tự lưu refresh_token vào .env

Tuỳ chọn:
  --redirect <url>   Dùng Redirect URI khác (ví dụ URL https của bạn)
  --scope <scopes>   Mặc định: video.publish,video.upload
  --print-url        Chỉ in link cấp quyền (không mở trình duyệt/server)
  --code <code|url>  Đổi trực tiếp code hoặc URL callback đã copy sau khi cấp quyền
  --pkce             Bật PKCE S256 (nếu TikTok yêu cầu cho Desktop/Web app)
  --port <num>       Cổng callback nội bộ (mặc định 3456)`);
    return;
  }

  if (!config.tiktokClientKey || !config.tiktokClientSecret) {
    console.error(`[THIẾU CẤU HÌNH] Hãy mở file:\n  ${envPath}\nvà điền:\n  TIKTOK_CLIENT_KEY=...\n  TIKTOK_CLIENT_SECRET=...\nSau đó chạy lại lệnh này.`);
    process.exit(1);
  }

  const state = randomBytes(16).toString('hex');
  let codeVerifier = '';
  let codeChallenge = '';
  if (usePkce) {
    codeVerifier = randomBytes(48).toString('base64url').slice(0, 64);
    // TikTok Desktop OAuth uniquely requires lowercase HEX(SHA256(code_verifier)), not base64url.
    codeChallenge = createHash('sha256').update(codeVerifier).digest('hex');
  }

  const rawCode = valueOf('--code');
  if (rawCode) {
    const code = extractCode(rawCode);
    if (!code) throw new Error('Không tìm thấy tham số code trong chuỗi bạn truyền vào.');
    await exchangeCode(code, valueOf('--verifier') || '');
    return;
  }

  const authUrl = buildAuthUrl({ clientKey: config.tiktokClientKey, state, codeChallenge });
  if (has('--print-url')) {
    console.log(authUrl);
    if (codeVerifier) console.log(`PKCE verifier: ${codeVerifier}`);
    return;
  }

  let cbUrl;
  try {
    cbUrl = new URL(redirectUri);
  } catch {
    throw new Error(`Redirect URI không hợp lệ: ${redirectUri}`);
  }
  if (cbUrl.hostname !== '127.0.0.1' && cbUrl.hostname !== 'localhost') {
    console.log('Bạn đang dùng Redirect URI ngoài localhost. Hãy mở link sau trên trình duyệt:\n');
    console.log(authUrl);
    console.log('\nSau khi bấm Đồng ý, copy toàn bộ URL trình duyệt chuyển tới (hoặc giá trị code=...) rồi chạy:');
    console.log(`  node Tools\\autopost\\auth-tiktok.mjs --redirect "${redirectUri}" --code "<PASTE_URL_HOAC_CODE>"`);
    return;
  }

  const server = createServer(async (req, res) => {
    const u = new URL(req.url || '/', `http://127.0.0.1:${port}`);
    if (u.pathname !== cbUrl.pathname) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const err = u.searchParams.get('error');
    if (err) {
      const desc = u.searchParams.get('error_description') || err;
      res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`<h2>TikTok từ chối cấp quyền</h2><p>${desc}</p>`);
      console.error(`[TỪ CHỐI] ${desc}`);
      server.close();
      process.exit(1);
    }
    const gotState = u.searchParams.get('state');
    const code = u.searchParams.get('code');
    if (!code || gotState !== state) {
      res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<h2>Sai state hoặc thiếu code</h2><p>Hãy đóng tab và chạy lại lệnh.</p>');
      console.error('[LỖI] Sai state hoặc thiếu code từ TikTok callback.');
      server.close();
      process.exit(1);
    }

    try {
      await exchangeCode(code, codeVerifier);
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<h2>Kết nối TikTok thành công!</h2><p>Bạn có thể đóng tab này và quay lại REALM AutoPost Dashboard.</p>');
      server.close();
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`<h2>Lỗi đổi token</h2><p>${e.message}</p>`);
      console.error(`[LỖI] ${e.message}`);
      server.close();
      process.exit(1);
    }
  });

  server.listen(Number(cbUrl.port || port), '127.0.0.1', () => {
    console.log(`Đang chờ TikTok callback tại: ${redirectUri}`);
    console.log(`Mở link sau nếu trình duyệt không tự mở:\n${authUrl}\n`);
    if (!has('--no-open')) openBrowser(authUrl);
  });
}

main().catch(e => {
  console.error(`[FATAL] ${e.message}`);
  process.exit(1);
});

