// Does the game give back what it takes? The same round (indoors and out, phone apps, planning, leaving and entering the city) several times over.
// Usage: node Tools/tests/memory.mjs <screenshot-prefix> [chrome|msedge] [desktop|phone] [rounds] [match]
// With "match" every round is a football match against the machine: room, kick-off, all cameras, leaving.
import { place, play } from './player.mjs';
const [prefix, channel, screen, count = '6', what] = process.argv.slice(2), { p, check, leave, enter, run } = await play(prefix, channel, screen), wait = ms => p.waitForTimeout(ms);
const cdp = await p.context().newCDPSession(p); await cdp.send('HeapProfiler.enable');
const look = async () => { await cdp.send('HeapProfiler.collectGarbage'); await wait(300); await cdp.send('HeapProfiler.collectGarbage'); const { usedSize } = await cdp.send('Runtime.getHeapUsage'), { nodes, jsEventListeners } = await cdp.send('Memory.getDOMCounters'), d = await p.evaluate(() => window.realm.diagnostics); return { heap: usedSize / 1048576, nodes, listeners: jsEventListeners, geometries: d.geometries, textures: d.textures }; };
await run(async name => {
  const seen = [];
  if (what === 'match') { const s = await p.evaluate(() => window.realm.map.sports.stations.find(q => q.action === 'play' && q.pitch === 1)); await leave(); place(name, s.x, s.z + 1); await enter(); await wait(1500); }
  for (let k = 0; k < Number(count); k++) {
    if (what === 'match') {
      await p.evaluate(() => window.realm.football.open(1, 'ai')); await p.waitForFunction(() => window.realm.football.room, null, { timeout: 15000 }); await p.evaluate(() => window.realm.football.start()); await p.waitForFunction(() => window.realm.football.me, null, { timeout: 15000 }); await wait(9000);
      for (let n = 0; n < 4; n++) { await p.evaluate(() => { window.realm.football.lens.next(); }); await wait(700); }
      await p.evaluate(() => window.realm.football.leave()); await p.waitForFunction(() => !window.realm.football.me && !window.realm.football.room, null, { timeout: 15000 }); await wait(2500);
      const m = await look(); seen.push(m); console.log(`round ${k + 1}: ${m.heap.toFixed(1)} MB, ${m.nodes} nodes, ${m.listeners} listeners, ${m.geometries} geometries, ${m.textures} textures`); continue;
    }
    await p.keyboard.press('KeyE'); await p.waitForFunction(() => window.realm.room, null, { timeout: 15000 }); await wait(1200); await p.keyboard.press('KeyE'); await p.waitForFunction(() => !window.realm.room, null, { timeout: 15000 }); await wait(800);
    for (const app of ['Bản đồ', 'Ngân hàng', 'Thành tựu', 'Cài đặt']) { await p.keyboard.press('KeyP'); await p.locator('.app', { hasText: app }).click(); await wait(500); await p.keyboard.press('Escape'); await wait(200); if (await p.locator('.phone, .drawer').count()) await p.keyboard.press('KeyP'); await wait(200); }
    await p.evaluate(() => { const s = window.realm.startPlanning(); s.choose(window.realm.map.lots.find(l => l.zone === 'R1' && !l.name)); s.start('house'); }); await wait(1500); await p.evaluate(() => window.realm.stopPlanning()); await wait(500);
    await leave(); await enter(); await wait(2500); const m = await look(); seen.push(m); console.log(`round ${k + 1}: ${m.heap.toFixed(1)} MB, ${m.nodes} nodes, ${m.listeners} listeners, ${m.geometries} geometries, ${m.textures} textures`);
  }
  // The first two rounds fill caches. After that nothing may keep growing.
  const [a, b] = [seen[1], seen.at(-1)], rounds = seen.length - 2, per = k => (b[k] - a[k]) / rounds; check('the heap does not grow', per('heap') < 1.5, per('heap').toFixed(2) + ' MB a round'); check('neither do elements and listeners', per('nodes') < 60 && per('listeners') < 12, `${per('nodes').toFixed(0)} nodes, ${per('listeners').toFixed(0)} listeners a round`); check('neither do shapes and pictures on the graphics chip', per('geometries') < 6 && per('textures') < 3, `${per('geometries').toFixed(1)} geometries, ${per('textures').toFixed(1)} textures a round`);
});
