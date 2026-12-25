import { useState } from 'preact/hooks';

/** One series over the days, with the value under the pointer. The numbers are also there as a table for screen readers. */
export function LineChart({ title, points, format }: { title: string; points: [day: number, value: number][]; format: (v: number) => string }) {
  const [at, setAt] = useState<number | null>(null), W = 300, H = 84, P = 8, low = Math.min(...points.map(p => p[1])), high = Math.max(...points.map(p => p[1])), span = high - low || Math.abs(high) * 0.02 || 1, x = (i: number) => P + i / (points.length - 1) * (W - 2 * P), y = (v: number) => (high === low ? H / 2 : H - P - (v - low) / span * (H - 2 * P)), k = at ?? points.length - 1, [day, value] = points[Math.min(k, points.length - 1)];
  const move = (e: PointerEvent) => { const r = (e.currentTarget as Element).getBoundingClientRect(); setAt(Math.round(Math.min(1, Math.max(0, ((e.clientX - r.left) / r.width * W - P) / (W - 2 * P))) * (points.length - 1))); };
  return <figure class="chart"><figcaption>{title}<b>{format(value)}</b><small>ngày {day}</small></figcaption>
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title}: từ ${format(points[0][1])} đến ${format(points[points.length - 1][1])}`} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)}><path class="base" d={`M${P} ${H - P}H${W - P}`} />{at !== null && <path class="base" d={`M${x(k)} ${P}V${H - P}`} />}<path class="line" d={points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p[1]).toFixed(1)}`).join('')} /><circle cx={x(Math.min(k, points.length - 1))} cy={y(value)} r="4.5" /></svg>
    <table>{points.map(p => <tr key={p[0]}><th>Ngày {p[0]}</th><td>{format(p[1])}</td></tr>)}</table></figure>;
}
