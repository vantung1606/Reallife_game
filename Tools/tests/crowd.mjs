// Realtime load: N players on real sockets walk around the same square for a while.
// Usage: node Tools/tests/crowd.mjs [seconds] [n ...]     Needs a server started with raised sign-up limits (dev.ps1 start -LoadTest).
const base = process.env.REALM_URL ?? 'http://127.0.0.1:8090', [seconds = '10', ...sizes] = process.argv.slice(2), STEP = 50;
const post = async (path, body, token) => { const r = await fetch(base + '/api/v1' + path, { method: 'POST', headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) }, body: JSON.stringify(body) }), j = await r.json(); if (!j.success) throw new Error(`${path}: ${r.status} ${j.error.code}`); return j.data; };
const letters = n => Array.from({ length: n }, () => String.fromCharCode(97 + Math.random() * 26)).join(''), people = [];
const recruit = async () => { const u = 'load' + letters(10), t = (await post('/auth/register', { username: u, email: u + '@test.local', password: 'load-Password-1' })).accessToken, c = await post('/characters', { name: 'Tải ' + letters(12), age: 30, displayGender: 'female' }, t); people.push({ t, id: c.character.id }); };
const at = (list, p) => list.length ? list.sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * p))] : NaN;
for (const n of (sizes.length ? sizes : ['1', '10', '30', '50']).map(Number)) {
  while (people.length < n) await Promise.all(Array.from({ length: Math.min(5, n - people.length) }, recruit));
  const gaps = [], acks = []; let bytes = 0, closed = 0, wrong = 0;
  const bots = await Promise.all(people.slice(0, n).map(async (p, i) => { const { ticket } = await post('/realtime/tickets', { characterId: p.id }, p.t), s = new WebSocket(`${base.replace('http', 'ws')}/ws?ticket=${ticket}`), sent = new Map(); let last = 0, q = 0, seenQ = 0, timer; await new Promise((ok, no) => { s.onerror = no; s.onmessage = e => { const now = performance.now(), m = JSON.parse(e.data); bytes += e.data.length; if (m.t === 'hello') ok(); if (m.t === 's') { if (last) gaps.push(now - last); last = now; if (m.q > seenQ) { acks.push(now - sent.get(m.q)); seenQ = m.q; } if (!Number.isFinite(m.x)) wrong++; } }; }); s.onclose = () => closed++; timer = setInterval(() => { q++; sent.set(q, performance.now()); const a = q / 60 + i; s.send(JSON.stringify({ t: 'i', q, x: Math.cos(a), z: Math.sin(a), p: 2 })); }, STEP); return () => { clearInterval(timer); s.onclose = null; s.close(); }; }));
  bytes = 0; gaps.length = acks.length = 0; await new Promise(r => setTimeout(r, seconds * 1000)); const kb = bytes / 1024 / seconds / n; bots.forEach(stop => stop());
  console.log(`${String(n).padStart(3)} players: snapshot gap p50 ${at(gaps, 0.5).toFixed(0)} p95 ${at(gaps, 0.95).toFixed(0)} p99 ${at(gaps, 0.99).toFixed(0)} ms | input answered p50 ${at(acks, 0.5).toFixed(0)} p95 ${at(acks, 0.95).toFixed(0)} ms | ${kb.toFixed(1)} KB/s per player | dropped ${closed}, invalid ${wrong}`);
  await new Promise(r => setTimeout(r, 700));
}
