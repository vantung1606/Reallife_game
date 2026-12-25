// End-to-end check of the running development stack. Usage: node Tools/tests/smoke.mjs
import { readFileSync } from 'node:fs';
const env = Object.fromEntries(readFileSync(new URL('../../.env', import.meta.url), 'utf8').split(/\r?\n/).filter(l => /^\w+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
const host = env.BIND_ADDRESS === '0.0.0.0' ? '127.0.0.1' : env.BIND_ADDRESS;
const api = `http://${host}:${env.API_PORT}`, nakama = `http://${host}:${env.NAKAMA_PORT}`, mail = `http://127.0.0.1:${env.MAILPIT_PORT}`;
let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + detail}`); if (!ok) failed++; };
const call = async (url, { method = 'GET', body, headers = {} } = {}) => {
  const r = await fetch(url, { method, headers: { 'content-type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(10000) });
  const text = await r.text(); let json; try { json = JSON.parse(text); } catch { json = null; }
  return { status: r.status, json, text };
};
const ready = await call(`${api}/health/ready`);
check('API ready (PostgreSQL + Redis)', ready.status === 200, ready.text);
const login = await call(`${api}/api/v1/auth/login`, { method: 'POST', body: { identifier: 'test_player1', password: env.TEST_ACCOUNT_PASSWORD } });
check('development account signs in', login.status === 200, login.text);
const auth = { authorization: `Bearer ${login.json?.data?.accessToken}` };
let list = await call(`${api}/api/v1/characters`, { headers: auth });
if (list.json?.data?.length === 0) {
  const made = await call(`${api}/api/v1/characters`, { method: 'POST', headers: auth, body: { name: 'Nguyễn Kiểm Thử', age: 25, displayGender: 'male', appearance: { 'body.height_cm': 175, 'body.weight_kg': 70 } } });
  check('character is created', made.status === 201, made.text);
  list = await call(`${api}/api/v1/characters`, { headers: auth });
}
const characterId = list.json?.data?.[0]?.id;
check('character is stored', Boolean(characterId), list.text);
const search = await call(`${api}/api/v1/addresses/search?q=${encodeURIComponent('Bệnh viện')}`, { headers: auth });
check('address search with Vietnamese accents', search.json?.data?.[0]?.kind === 'hospital', search.text);
const basic = { authorization: 'Basic ' + Buffer.from(`${env.NAKAMA_SERVER_KEY}:`).toString('base64') };
const nk = (path, body) => call(`${nakama}/v2/account/authenticate/${path}?create=true`, { method: 'POST', headers: basic, body });
const ticket = (await call(`${api}/api/v1/realtime/tickets`, { method: 'POST', headers: auth, body: { characterId } })).json?.data?.ticket;
const session = await nk('custom', { id: ticket });
check('Nakama accepts an API ticket', session.status === 200 && Boolean(session.json?.token), session.text);
const account = await call(`${nakama}/v2/account`, { headers: { authorization: `Bearer ${session.json?.token}` } });
check('Nakama identity is the character ID', account.json?.custom_id === characterId, account.text);
const refresh = await call(`${nakama}/v2/account/session/refresh`, { method: 'POST', headers: basic, body: { token: session.json?.refresh_token } });
check('Nakama session cannot be refreshed without the API', refresh.status >= 400, refresh.text);
const reused = await nk('custom', { id: ticket }); check('used ticket is refused', reused.status >= 400, reused.text);
const forged = await nk('custom', { id: characterId ?? 'x'.repeat(20) }); check('raw character ID is refused', forged.status >= 400, forged.text);
const device = await nk('device', { id: 'some-device-id-123' }); check('Nakama device login is disabled', device.status >= 400, device.text);
const internal = await call(`${api}/internal/realtime/redeem`, { method: 'POST', body: { ticket: 'x' } }); check('internal endpoint hides without key', internal.status === 404, internal.text);
const before = (await call(`${mail}/api/v1/messages`)).json?.total ?? 0;
await call(`${api}/api/v1/auth/forgot-password`, { method: 'POST', body: { email: 'test_player1@test.realm.local' } });
let after = before; for (let i = 0; i < 20 && after === before; i++) { await new Promise(r => setTimeout(r, 250)); after = (await call(`${mail}/api/v1/messages`)).json?.total ?? 0; }
check('password reset email is delivered', after > before);
console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed'); process.exit(failed ? 1 : 0);
