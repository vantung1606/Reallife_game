// API read load at 1, 10, 30 and 50 virtual players, 12 s each. It does NOT measure position sync or FPS.
// Start the API with REQUESTS_PER_MINUTE raised, otherwise the rate limiter is what gets measured.
import { readFileSync } from 'node:fs';
const env = Object.fromEntries(readFileSync(new URL('../../.env', import.meta.url), 'utf8').split(/\r?\n/).filter(l => /^\w+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
const api = `http://127.0.0.1:${env.API_PORT}/api/v1`, seconds = 12, thinkMs = 100;
const login = await fetch(`${api}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ identifier: 'test_player2', password: env.TEST_ACCOUNT_PASSWORD }) });
if (!login.ok) { console.error('login failed', login.status, await login.text()); process.exit(1); }
const headers = { authorization: `Bearer ${(await login.json()).data.accessToken}` };
const paths = ['/account', '/characters', '/addresses/search?q=ho%C3%A0ng', '/addresses/search?q=ven%20s%C3%B4ng', '/addresses/search?q=NVC-D01-W01-000001'];
console.log('players  requests  req/s   p50ms  p95ms  p99ms  errors');
for (const players of [1, 10, 30, 50]) {
  const times = []; let errors = 0; const end = performance.now() + seconds * 1000;
  await Promise.all(Array.from({ length: players }, async (_, p) => {
    for (let n = p; performance.now() < end; n++) {
      const start = performance.now();
      try { const r = await fetch(api + paths[n % paths.length], { headers }); await r.arrayBuffer(); if (!r.ok) errors++; } catch { errors++; }
      times.push(performance.now() - start); await new Promise(r => setTimeout(r, thinkMs));
    }
  }));
  times.sort((a, b) => a - b); const q = x => times[Math.min(times.length - 1, Math.floor(times.length * x))].toFixed(1);
  console.log([String(players).padEnd(8), String(times.length).padEnd(9), (times.length / seconds).toFixed(1).padEnd(7), q(.5).padEnd(6), q(.95).padEnd(6), q(.99).padEnd(6), errors].join(' '));
}
