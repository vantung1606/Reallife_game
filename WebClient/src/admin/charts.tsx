import { EmptyState } from './components';

export function LineAreaChart({
  data, color = '#4f46e5', format = (v: number) => String(Math.round(v)), label = 'Giá trị'
}: {
  data: { x: string; y: number }[]; color?: string; format?: (v: number) => string; label?: string;
}) {
  if (!data || data.length === 0) {
    return <EmptyState title="Chưa có dữ liệu lịch sử" detail="Khi các ngày trong game trôi qua, biểu đồ sẽ tự cập nhật từ bảng city_days." />;
  }
  const W = 640, H = 220, padL = 78, padR = 18, padT = 16, padB = 30;
  const ys = data.map(d => d.y);
  const min = Math.min(...ys), max = Math.max(...ys);
  const span = Math.max(1e-6, max - min);
  const yLow = min - span * 0.12, yHigh = max + span * 0.12;
  const sx = (i: number) => data.length === 1 ? padL + (W - padL - padR) / 2 : padL + (i / (data.length - 1)) * (W - padL - padR);
  const sy = (y: number) => padT + (1 - (y - yLow) / Math.max(1e-6, yHigh - yLow)) * (H - padT - padB);
  const pts = data.map((d, i) => `${sx(i).toFixed(1)},${sy(d.y).toFixed(1)}`).join(' ');
  const area = `${sx(0).toFixed(1)},${H - padB} ${pts} ${sx(data.length - 1).toFixed(1)},${H - padB}`;
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const step = Math.max(1, Math.ceil(data.length / 6));

  return (
    <div class="adm-chart-wrap">
      <svg viewBox={`0 0 ${W} ${H}`} style="width:100%;height:auto;display:block;min-width:300px;" role="img" aria-label={label}>
        {ticks.map(t => {
          const val = yLow + (yHigh - yLow) * t;
          const y = sy(val);
          return (
            <g key={t}>
              <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="var(--border)" stroke-dasharray="3 3" />
              <text x={padL - 8} y={y + 4} text-anchor="end" fill="var(--muted)" font-size="12">{format(val)}</text>
            </g>
          );
        })}
        <polygon points={area} fill={color} opacity="0.12" />
        <polyline points={pts} fill="none" stroke={color} stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" />
        {data.map((d, i) => (
          <g key={i}>
            <circle cx={sx(i)} cy={sy(d.y)} r={data.length > 24 ? 2.2 : 3.5} fill={color}>
              <title>{`${d.x}: ${format(d.y)}`}</title>
            </circle>
            {(i % step === 0 || i === data.length - 1) && (
              <text x={sx(i)} y={H - 10} text-anchor="middle" fill="var(--muted)" font-size="12">{d.x}</text>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}

export function DualBarChart({
  data, aLabel = 'Nhà ở', bLabel = 'Việc làm', aColor = '#4f46e5', bColor = '#10b981'
}: {
  data: { x: string; a: number; b: number }[]; aLabel?: string; bLabel?: string; aColor?: string; bColor?: string;
}) {
  if (!data || data.length === 0) return <EmptyState title="Chưa có dữ liệu so sánh" />;
  const W = 640, H = 220, padL = 52, padR = 16, padT = 18, padB = 34;
  const max = Math.max(1, ...data.flatMap(d => [d.a, d.b]));
  const bw = Math.max(4, ((W - padL - padR) / data.length) * 0.36);
  const groupW = (W - padL - padR) / data.length;
  const step = Math.max(1, Math.ceil(data.length / 8));
  const sy = (v: number) => padT + (1 - v / (max * 1.1)) * (H - padT - padB);

  return (
    <div class="adm-chart-wrap">
      <div style="display:flex;gap:14px;font-size:12.5px;color:var(--muted);margin-bottom:6px;padding-left:8px;">
        <span style="display:inline-flex;align-items:center;gap:5px;"><i style={`width:10px;height:10px;border-radius:2px;background:${aColor};display:inline-block`} />{aLabel}</span>
        <span style="display:inline-flex;align-items:center;gap:5px;"><i style={`width:10px;height:10px;border-radius:2px;background:${bColor};display:inline-block`} />{bLabel}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} style="width:100%;height:auto;display:block;min-width:300px;">
        {[0, 0.5, 1].map(t => {
          const val = max * 1.1 * t;
          const y = sy(val);
          return (
            <g key={t}>
              <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="var(--border)" stroke-dasharray="3 3" />
              <text x={padL - 8} y={y + 4} text-anchor="end" fill="var(--muted)" font-size="12">{Math.round(val).toLocaleString('vi-VN')}</text>
            </g>
          );
        })}
        {data.map((d, i) => {
          const cx = padL + i * groupW + groupW / 2;
          return (
            <g key={i}>
              <rect x={cx - bw - 1} y={sy(d.a)} width={bw} height={Math.max(1, H - padB - sy(d.a))} fill={aColor} rx="2">
                <title>{`${d.x} · ${aLabel}: ${Math.round(d.a).toLocaleString('vi-VN')}`}</title>
              </rect>
              <rect x={cx + 1} y={sy(d.b)} width={bw} height={Math.max(1, H - padB - sy(d.b))} fill={bColor} rx="2">
                <title>{`${d.x} · ${bLabel}: ${Math.round(d.b).toLocaleString('vi-VN')}`}</title>
              </rect>
              {(i % step === 0 || i === data.length - 1) && (
                <text x={cx} y={H - 12} text-anchor="middle" fill="var(--muted)" font-size="12">{d.x}</text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

const ZONE_COLOR: Record<string, string> = {
  R1: '#22c55e', RM: '#84cc16', R2: '#15803d',
  C1: '#3b82f6', O1: '#2563eb', S1: '#0ea5e9', E1: '#6366f1',
  I1: '#f59e0b', A1: '#a3e635', P1: '#14b8a6'
};

export function CitySvgMap({
  bounds, lots, roads, lakes, wards, onSelectLot
}: {
  bounds: { minX: number; minZ: number; maxX: number; maxZ: number };
  lots: { id: string; x0: number; z0: number; x1: number; z1: number; zone: string; built: boolean; kind: string }[];
  roads: { x0: number; z0: number; x1: number; z1: number; width: number }[];
  lakes: { name: string; x: number; z: number; rx: number; rz: number }[];
  wards?: { name: string; bounds: { x0: number; z0: number; x1: number; z1: number } }[];
  onSelectLot?: (id: string) => void;
}) {
  const vw = bounds.maxX - bounds.minX;
  const vh = bounds.maxZ - bounds.minZ;
  return (
    <div>
      <div class="adm-map-wrap">
        <svg viewBox={`${bounds.minX} ${bounds.minZ} ${vw} ${vh}`} style="width:100%;height:auto;display:block;max-height:460px;">
          <rect x={bounds.minX} y={bounds.minZ} width={vw} height={vh} fill="var(--bg)" />
          {lakes.map((l, i) => (
            <ellipse key={i} cx={l.x} cy={l.z} rx={l.rx} ry={l.rz} fill="#38bdf8" opacity="0.55">
              <title>{l.name}</title>
            </ellipse>
          ))}
          {roads.map((r, i) => (
            <line key={i} x1={r.x0} y1={r.z0} x2={r.x1} y2={r.z1} stroke="#64748b" stroke-width={Math.max(4, r.width)} opacity="0.45" />
          ))}
          {lots.map(l => (
            <rect
              key={l.id} x={l.x0} y={l.z0} width={Math.max(2, l.x1 - l.x0)} height={Math.max(2, l.z1 - l.z0)}
              fill={ZONE_COLOR[l.zone] ?? '#94a3b8'} opacity={l.built ? 0.92 : 0.38}
              stroke="#0f172a" stroke-width="0.6"
              style={onSelectLot ? 'cursor:pointer' : undefined}
              onClick={() => onSelectLot?.(l.id)}
            >
              <title>{`${l.zone} · ${l.kind}${l.built ? ' (đã xây)' : ' (đất trống)'}`}</title>
            </rect>
          ))}
          {wards?.map((w, i) => (
            <g key={i} style="pointer-events:none">
              <rect x={w.bounds.x0} y={w.bounds.z0} width={w.bounds.x1 - w.bounds.x0} height={w.bounds.z1 - w.bounds.z0} fill="none" stroke="var(--text)" stroke-width="3" stroke-dasharray="14 8" opacity="0.5" />
              <text x={(w.bounds.x0 + w.bounds.x1) / 2} y={w.bounds.z0 + 50} text-anchor="middle" fill="var(--text)" stroke="var(--surface)" stroke-width="14" stroke-linejoin="round" paint-order="stroke" font-size="36" font-weight="800">{w.name}</text>
            </g>
          ))}
        </svg>
      </div>
      <div class="adm-map-legend">
        <span><i style="background:#22c55e" /> Dân cư (R1/RM/R2)</span>
        <span><i style="background:#3b82f6" /> Thương mại (C1/O1/S1/E1)</span>
        <span><i style="background:#f59e0b" /> Công nghiệp (I1)</span>
        <span><i style="background:#14b8a6" /> Công cộng (P1)</span>
        <span><i style="background:#38bdf8" /> Sông hồ</span>
        <span>Nhạt = đất trống · Đậm = đã xây</span>
      </div>
    </div>
  );
}

export function TrafficSvgMap({
  bounds, roads, stretches
}: {
  bounds?: { minX: number; minZ: number; maxX: number; maxZ: number };
  roads: { x0: number; z0: number; x1: number; z1: number; width: number }[];
  stretches: { x0: number; z0: number; x1: number; z1: number; vehicles: number; speed: number; congested: boolean }[];
}) {
  const bx = (bounds?.minX ?? -60) - 30, bz = (bounds?.minZ ?? -420) - 30;
  const bw = ((bounds?.maxX ?? 2420) - (bounds?.minX ?? -60)) + 60;
  const bh = ((bounds?.maxZ ?? 1700) - (bounds?.minZ ?? -420)) + 60;
  return (
    <div>
      <div class="adm-map-wrap">
        <svg viewBox={`${bx} ${bz} ${bw} ${bh}`} style="width:100%;height:auto;display:block;max-height:420px;">
          <rect x={bx} y={bz} width={bw} height={bh} fill="#0f172a" rx="18" />
          {roads.map((r, i) => (
            <line key={i} x1={r.x0} y1={r.z0} x2={r.x1} y2={r.z1} stroke="#334155" stroke-width={Math.max(8, r.width)} stroke-linecap="round" />
          ))}
          {stretches.map((s, i) => {
            const color = s.congested ? '#ef4444' : s.vehicles >= 1 && s.speed < 8 ? '#f59e0b' : '#22c55e';
            return (
              <line key={i} x1={s.x0} y1={s.z0} x2={s.x1} y2={s.z1} stroke={color} stroke-width="14" stroke-linecap="round" opacity="0.88">
                <title>{`${s.vehicles} xe · ${s.speed} m/s`}</title>
              </line>
            );
          })}
        </svg>
      </div>
      <div class="adm-map-legend">
        <span><i style="background:#22c55e" /> Thông thoáng</span>
        <span><i style="background:#f59e0b" /> Đông xe</span>
        <span><i style="background:#ef4444" /> Chậm / ùn ứ (&lt;4.5 m/s)</span>
        <span><i style="background:#334155" /> Chưa có lưu lượng đo</span>
      </div>
    </div>
  );
}

