import { useEffect, useState } from 'preact/hooks';
import type { AdminApi } from '../api';
import { DualBarChart, LineAreaChart } from '../charts';
import { EmptyState, ErrorBlock, fmtNum, fmtPct, fmtRc, KpiCard, LoadingBlock, PageHeader, StatusBadge } from '../components';
import { Icon } from '../icons';

const RANGES = [
  { id: '24h', label: '24 giờ' },
  { id: '7d', label: '7 ngày' },
  { id: '30d', label: '30 ngày' },
  { id: '90d', label: '90 ngày' },
  { id: 'all', label: 'Toàn bộ' }
];

export function OverviewPage({ api, onGo, onAlerts }: { api: AdminApi; onGo: (tab: string) => void; onAlerts: (a: any[]) => void }) {
  const [range, setRange] = useState('30d');
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(true);

  async function load(r = range) {
    setLoading(true); setErr('');
    try {
      const res = await api.get(`/overview?range=${r}`);
      setData(res);
      onAlerts(res.alerts ?? []);
    } catch (e: any) { setErr(e.message); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(range); }, [range]);

  if (loading && !data) return <LoadingBlock />;
  if (err && !data) return <ErrorBlock message={err} onRetry={() => load(range)} />;

  const k = data.kpis;
  const hist: any[] = data.history ?? [];
  const alerts: any[] = data.alerts ?? [];

  return (
    <div>
      <PageHeader
        title="Tổng quan thành phố"
        desc={`Dữ liệu trực tiếp từ PostgreSQL & mô phỏng thời gian thực · Ngày ${data.city.day} trong game · ${k.onlinePlayers} người chơi đang online.`}
        actions={
          <>
            <div class="adm-seg">
              {RANGES.map(r => (
                <button key={r.id} class={range === r.id ? 'active' : ''} onClick={() => setRange(r.id)}>{r.label}</button>
              ))}
            </div>
            <button class="adm-btn" onClick={() => load(range)}><Icon name="refresh" size={15} /> Làm mới</button>
          </>
        }
      />

      <div class="adm-grid-kpi">
        <KpiCard label="Tổng dân số mô phỏng" value={fmtNum(k.population)} sub={`${fmtNum(k.npcResidents)} NPC active · ${fmtNum(k.activeCharacters)} nhân vật thật`} icon="users" />
        <KpiCard label="Hộ sở hữu đất" value={fmtNum(k.households)} sub={`Tổng ${fmtNum(k.totalParcels)} lô đất trên bản đồ`} icon="user" />
        <KpiCard label="Công trình hiện hữu" value={fmtNum(k.buildings)} sub={`${fmtNum(k.openDevelopments)} đang thi công · ${fmtNum(k.residentialCount)}R / ${fmtNum(k.commercialCount)}C / ${fmtNum(k.industrialCount)}I`} icon="building" />
        <KpiCard label="Diện tích quy hoạch" value={`${fmtNum(k.totalAreaM2)} m²`} sub={`Đã xây dựng: ${fmtNum(k.developedAreaM2)} m²`} icon="map" />
        <KpiCard label="Ngân sách thành phố" value={fmtRc(k.treasuryCents)} sub={`Thu: ${fmtRc(k.revenueCents)} · Chi: ${fmtRc(k.spendingCents)}`} icon="wallet" />
        <KpiCard label="Tỷ lệ thất nghiệp" value={fmtPct(k.unemploymentRate)} sub={`${fmtNum(k.jobs)} việc làm / ${fmtNum(k.housing)} chỗ ở`} icon="scale" />
        <KpiCard label="Mức độ hài lòng / CL sống" value={fmtPct(k.quality)} sub="Tính theo WardModel từ dịch vụ & công viên" icon="heart" />
        <KpiCard label="Giao thông & An ninh" value={`${k.avgTrafficSpeed} m/s`} sub={`${k.congestedStretches} đoạn chậm · ${k.openIncidents} sự cố mở`} icon="car" />
      </div>

      <div class="adm-grid-2">
        <div class="adm-card">
          <div class="adm-card-head">
            <div><h2>Biến động dân số</h2><small>Nguồn: bảng city_days ({range})</small></div>
          </div>
          <LineAreaChart data={hist.map(h => ({ x: `N${h.day}`, y: h.population }))} color="#4f46e5" format={v => fmtNum(Math.round(v))} label="Biến động dân số" />
        </div>
        <div class="adm-card">
          <div class="adm-card-head">
            <div><h2>Ngân sách thành phố (RC)</h2><small>Số dư CITY_TREASURY cuối mỗi ngày</small></div>
          </div>
          <LineAreaChart data={hist.map(h => ({ x: `N${h.day}`, y: h.treasury / 100 }))} color="#059669" format={v => v >= 1_000_000 ? `${(v / 1_000_000).toFixed(3)}M` : `${fmtNum(Math.round(v))}`} label="Ngân sách" />
        </div>
      </div>

      <div class="adm-grid-2">
        <div class="adm-card">
          <div class="adm-card-head">
            <div><h2>Chất lượng sống cư dân (%)</h2><small>Chỉ số quality (0–100%)</small></div>
          </div>
          <LineAreaChart data={hist.map(h => ({ x: `N${h.day}`, y: h.quality * 100 }))} color="#0284c7" format={v => `${v.toFixed(1)}%`} label="Chất lượng sống" />
        </div>
        <div class="adm-card">
          <div class="adm-card-head">
            <div><h2>Nhà ở vs Việc làm</h2><small>So sánh năng lực tiếp nhận toàn thành phố</small></div>
          </div>
          <DualBarChart data={hist.map(h => ({ x: `N${h.day}`, a: h.housing, b: h.jobs }))} aLabel="Chỗ ở" bLabel="Việc làm" />
        </div>
      </div>

      <div class="adm-card">
        <div class="adm-card-head">
          <div>
            <h2>Cảnh báo cần chú ý ({alerts.length})</h2>
            <small>Phát hiện tự động từ độ phủ hạ tầng, giao thông, ngân sách và sự cố đang mở</small>
          </div>
          <StatusBadge tone={alerts.some(a => a.severity === 'critical') ? 'danger' : alerts.length > 0 ? 'warning' : 'success'}>
            {alerts.length === 0 ? 'Thành phố ổn định' : `${alerts.length} cảnh báo`}
          </StatusBadge>
        </div>
        {alerts.length === 0 ? (
          <EmptyState title="Không có cảnh báo nghiêm trọng" detail="Tất cả chỉ số hạ tầng, ngân sách và sự cố hiện ở ngưỡng an toàn." />
        ) : (
          <div>
            {alerts.map(a => (
              <div class="adm-alert-item" key={a.id}>
                <div>
                  <div style="display:flex;align-items:center;gap:8px;margin-bottom:3px;flex-wrap:wrap;">
                    <StatusBadge tone={a.severity === 'critical' ? 'danger' : a.severity === 'warning' ? 'warning' : 'info'}>
                      {a.severity === 'critical' ? 'Nghiêm trọng' : a.severity === 'warning' ? 'Cảnh báo' : 'Thông tin'}
                    </StatusBadge>
                    <b>{a.title}</b>
                  </div>
                  <p>{a.detail}</p>
                </div>
                <button class="adm-btn sm" onClick={() => onGo(a.module)}>Xem chi tiết</button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

