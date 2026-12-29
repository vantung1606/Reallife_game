// A slow line in front of the server: everything takes so many milliseconds each way. Used by court-lag.mjs.
import net from 'node:net';
export function slowLine(port, each, to = 8090) {
  const late = (from, into) => { const queue = []; let timer = 0; const next = () => { timer = 0; while (queue.length && queue[0].at <= Date.now()) { const { d } = queue.shift(); if (d) { if (!into.destroyed) into.write(d); } else into.end(); } if (queue.length) timer = setTimeout(next, Math.max(1, queue[0].at - Date.now())); }, add = d => { queue.push({ d, at: Math.max(queue.at(-1)?.at ?? 0, Date.now() + each * (0.8 + Math.random() * 0.4)) }); timer ||= setTimeout(next, 1); }; from.on('data', add); from.on('close', () => add(null)); from.on('error', () => {}); };
  const s = net.createServer(a => { const b = net.connect(to, '127.0.0.1'); a.setNoDelay(true); b.setNoDelay(true); late(a, b); late(b, a); }); return new Promise(done => s.listen(port, '127.0.0.1', () => done(s)));
}
