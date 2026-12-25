// Usage: node Tools/tests/cost.mjs <screenshot-prefix>  - milliseconds per frame, measured by drawing the same picture repeatedly and waiting for the GPU.
import { play } from './player.mjs';
const { p, shot, run } = await play(process.argv[2] ?? 'cost-');
const measure = (name, before = '') => p.evaluate(([name, before]) => {
  const g = window.realm, r = g.renderer, gl = r.getContext(), px = new Uint8Array(4); r.setAnimationLoop(null); const undo = before ? new Function('g', before)(g) : null;
  const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px), draw = () => { r.render(g.world, g.view.camera); }; r.setPixelRatio(1); r.setSize(innerWidth, innerHeight, false); for (let i = 0; i < 4; i++) draw(); sync();
  const times = []; for (let k = 0; k < 5; k++) { const t = performance.now(); for (let i = 0; i < 6; i++) draw(); sync(); times.push((performance.now() - t) / 6); } times.sort((a, b) => a - b); const i = r.info.render; undo?.(); g.view.camera.updateProjectionMatrix(); r.setAnimationLoop(t => g.frame(t / 1000));
  return `${name.padEnd(34)} ${times[2].toFixed(1)} ms  ${i.calls} calls  ${(i.triangles / 1000).toFixed(0)}k triangles`;
}, [name, before]);
const HIDE = 'const o = g.self.object; o.visible = false; return () => { o.visible = true; };', OTHERS = 'const o = g.actors.object; o.visible = false; return () => { o.visible = true; };', SHADOW = 'g.renderer.shadowMap.enabled = false; return () => { g.renderer.shadowMap.enabled = true; };';
await run(async () => {
await p.waitForTimeout(5000);
console.log(await p.evaluate(() => JSON.stringify(window.realm.diagnostics)).then(s => s.slice(0, 200)));
for (const [zoom, label] of [[4.2, 'behind the player'], [1.1, 'face close-up']]) {
  await p.evaluate(d => window.realm.zoomTo(d), zoom); await p.waitForTimeout(1500); await shot(zoom < 2 ? 'face' : 'body');
  console.log(await measure(label)); console.log(await measure('  without the own character', HIDE)); console.log(await measure('  without other people', OTHERS)); console.log(await measure('  without shadows', SHADOW));
}
});
