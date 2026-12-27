import { useEffect, useState } from 'preact/hooks';
import type { AdminApi } from '../api';
import { TrafficSvgMap } from '../charts';
import { EmptyState, ErrorBlock, fmtNum, fmtRc, KpiCard, LoadingBlock, PageHeader, ProgressBar, ReasonModal, StatusBadge, SVC_NAME, UnsupportedBanner } from '../components';
import { Icon } from '../icons';

export function TrafficPage({ api }: { api: AdminApi }) {
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState('');
  async function load() { setErr(''); try { setData(await api.get('/traffic')); } catch (e: any) { setErr(e.message); } }
  useEffect(() => { load(); }, []);
  if (err && !data) return <ErrorBlock message={err} onRetry={load} />;
  if (!data) return <LoadingBlock />;

  return (
    <div>
      <PageHeader
        title="Giao thông đô thị"
        desc="Lưu lượng phương tiện mô phỏng thời gian thực từ TrafficFlow và danh sách xe của người chơi."
        actions={<button class="adm-btn" onClick={load}><Icon name="refresh" size={15} /> Làm mới</button>}
      />
      <UnsupportedBanner items={data.unsupported} />
      <div class="adm-grid-kpi">
        <KpiCard label="Tuyến đường / Cầu" value={`${data.roadCount} / ${data.bridgeCount}`} sub={`Tổng chiều dài: ${fmtNum(data.totalRoadLengthM)} m`} icon="map" />
        <KpiCard label="Xe mô phỏng lưu thông" value={fmtNum(data.simulatedVehicles)} sub={`${data.taxiStandCount} trạm taxi`} icon="car" />
        <KpiCard label="Xe người chơi sở hữu" value={fmtNum(data.ownedVehicles)} sub={`${data.activePlayerCars} xe đang trên bản đồ`} icon="users" />
        <KpiCard label="Tốc độ TB / Đoạn chậm" value={`${data.avgSpeed} m/s`} sub={`${data.congestedCount} đoạn dưới 4.5 m/s`} icon="alert" />
      </div>
      <div class="adm-card" style="margin-bottom:18px;">
        <div class="adm-card-head"><div><h2>Bản đồ mật độ giao thông</h2><small>Màu sắc đo trực tiếp từ tốc độ và số xe từng đoạn giữa hai giao lộ</small></div></div>
        <TrafficSvgMap bounds={data.bounds} roads={data.roads} stretches={data.stretches} />
      </div>
      <div class="adm-grid-2">
        <div class="adm-card">
          <div class="adm-card-head"><div><h2>Các đoạn đường có lưu lượng ({data.stretches.length})</h2></div></div>
          {data.stretches.length === 0 ? <EmptyState title="Chưa có dữ liệu lưu lượng" detail="Lưu lượng chỉ được đo khi có ít nhất 1 người chơi online trong thành phố." /> : (
            <div class="adm-table-wrap">
              <table class="adm-table" style="min-width:420px;">
                <thead><tr><th>Tọa độ đoạn</th><th class="right">Số xe</th><th class="right">Tốc độ</th><th>Tình trạng</th></tr></thead>
                <tbody>
                  {data.stretches.slice(0, 30).map((s: any, i: number) => (
                    <tr key={i}>
                      <td class="mono" style="font-size:11px;">({s.x0},{s.z0}) → ({s.x1},{s.z1})</td>
                      <td class="right num">{s.vehicles}</td>
                      <td class="right num">{s.speed} m/s</td>
                      <td><StatusBadge tone={s.congested ? 'danger' : 'success'}>{s.congested ? 'Ùn ứ' : 'Thông thoáng'}</StatusBadge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <div class="adm-card">
          <div class="adm-card-head"><div><h2>Xe người chơi theo mẫu</h2></div></div>
          {data.byModel.length === 0 ? <EmptyState title="Chưa có người chơi mua xe" /> : (
            <div class="adm-table-wrap">
              <table class="adm-table" style="min-width:300px;">
                <thead><tr><th>Mẫu xe</th><th class="right">Số lượng</th></tr></thead>
                <tbody>{data.byModel.map((m: any) => <tr key={m.model}><td class="mono">{m.model}</td><td class="right num">{fmtNum(m.count)}</td></tr>)}</tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function UtilitiesPage({ api, mode, canRaise, onToast }: {
  api: AdminApi; mode: 'energy' | 'environment'; canRaise: boolean;
  onToast: (tone: 'success' | 'error', text: string) => void;
}) {
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState('');
  const [target, setTarget] = useState<{ wardId: string; wardName: string; service: string } | null>(null);
  async function load() { setErr(''); try { setData(await api.get('/utilities')); } catch (e: any) { setErr(e.message); } }
  useEffect(() => { load(); }, []);
  if (err && !data) return <ErrorBlock message={err} onRetry={load} />;
  if (!data) return <LoadingBlock />;

  const keys = mode === 'energy' ? ['power', 'lighting', 'internet'] : ['water', 'drainage', 'waste'];
  return (
    <div>
      <PageHeader
        title={mode === 'energy' ? 'Điện lực & Năng lượng' : 'Nước & Môi trường'}
        desc={mode === 'energy' ? 'Công suất mạng lưới điện, chiếu sáng công cộng và internet từng phường.' : 'Hệ thống cấp nước, thoát nước, thu gom rác và diện tích công viên / hồ tự nhiên.'}
        actions={<button class="adm-btn" onClick={load}><Icon name="refresh" size={15} /> Làm mới</button>}
      />
      <UnsupportedBanner items={data.unsupported} />
      <div class="adm-grid-kpi">
        {keys.map(k => (
          <KpiCard key={k} label={`Độ phủ TB: ${SVC_NAME[k]}`} value={`${Math.round((data.averages[k] ?? 0) * 100)}%`} sub={`Tối đa ${data.wards[0]?.maxLevel ?? 20} cấp · Chi phí nâng: ${fmtRc(data.wards[0]?.levelCost ?? 250000)}`} icon={mode === 'energy' ? 'bolt' : 'drop'} />
        ))}
        {mode === 'environment' && <KpiCard label="Tổng diện tích công viên" value={`${fmtNum(data.totalParksM2)} m²`} sub={`${data.lakes.length} hồ tự nhiên`} icon="heart" />}
      </div>

      <div class="adm-card">
        <div class="adm-card-head"><div><h2>Mạng lưới hạ tầng theo phường</h2><small>Mỗi cấp phục vụ {fmtNum(data.wards[0]?.capacityPerLevel ?? 800)} người dùng</small></div></div>
        <div class="adm-table-wrap">
          <table class="adm-table">
            <thead>
              <tr>
                <th>Phường</th>
                <th class="right">Người dùng</th>
                {keys.map(k => <th key={k}>{SVC_NAME[k]}</th>)}
                {canRaise && <th class="right">Nâng cấp nhanh</th>}
              </tr>
            </thead>
            <tbody>
              {data.wards.map((w: any) => (
                <tr key={w.id}>
                  <td><b>{w.name}</b><div style="font-size:11px;color:var(--muted);">{w.district}</div></td>
                  <td class="right num">{fmtNum(w.users)}</td>
                  {keys.map(k => (
                    <td key={k}>
                      <div style="font-size:11px;color:var(--muted);margin-bottom:3px;">Cấp {w.levels[k]}/{w.maxLevel}</div>
                      <ProgressBar value={w.coverage[k]} />
                    </td>
                  ))}
                  {canRaise && (
                    <td class="right">
                      <div style="display:flex;gap:4px;justify-content:flex-end;flex-wrap:wrap;">
                        {keys.map(k => (
                          <button key={k} class="adm-btn sm" disabled={w.levels[k] >= w.maxLevel} onClick={() => setTarget({ wardId: w.id, wardName: w.name, service: k })}>
                            + {SVC_NAME[k]}
                          </button>
                        ))}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {target && (
        <ReasonModal
          title={`Nâng cấp ${SVC_NAME[target.service]} — ${target.wardName}`}
          description="Tăng 1 cấp mạng lưới hạ tầng trong DB và bộ nhớ CityState, thông báo tức thì cho người chơi đang online."
          confirmLabel="Nâng cấp ngay"
          onCancel={() => setTarget(null)}
          onConfirm={async reason => {
            const res = await api.post(`/wards/${target.wardId}/services/${target.service}/raise`, { reason });
            onToast('success', `Đã nâng ${SVC_NAME[target.service]} ${target.wardName}: cấp ${res.before} → ${res.after}.`);
            setTarget(null); load();
          }}
        />
      )}
    </div>
  );
}

export function ServicesPage({ api }: { api: AdminApi }) {
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState('');
  async function load() { setErr(''); try { setData(await api.get('/services')); } catch (e: any) { setErr(e.message); } }
  useEffect(() => { load(); }, []);
  if (err && !data) return <ErrorBlock message={err} onRetry={load} />;
  if (!data) return <LoadingBlock />;

  return (
    <div>
      <PageHeader
        title="Dịch vụ công cộng"
        desc="Độ phủ y tế, giáo dục, công viên theo từng phường và thống kê công trình công cộng, cuộc gọi khẩn cấp."
        actions={<button class="adm-btn" onClick={load}><Icon name="refresh" size={15} /> Làm mới</button>}
      />
      <div class="adm-grid-kpi">
        <KpiCard label="Cuộc gọi khẩn cấp mở" value={fmtNum(data.openCalls)} sub={`${data.openIncidents} sự cố đang mở`} icon="shield" />
        {(data.civicBuildings ?? []).slice(0, 3).map((b: any) => (
          <KpiCard key={b.kind} label={`Công trình: ${b.kind}`} value={fmtNum(b.count)} icon="building" />
        ))}
      </div>
      <div class="adm-card" style="margin-bottom:18px;">
        <div class="adm-card-head"><div><h2>Mức độ đáp ứng dịch vụ theo phường</h2></div></div>
        <div class="adm-table-wrap">
          <table class="adm-table">
            <thead><tr><th>Phường</th><th class="right">Dân số</th><th>Công viên</th><th>Trường học</th><th>Bệnh viện</th><th>CL sống</th></tr></thead>
            <tbody>
              {data.wards.map((w: any) => (
                <tr key={w.id}>
                  <td><b>{w.name}</b><div style="font-size:11px;color:var(--muted);">{w.district}</div></td>
                  <td class="right num">{fmtNum(w.population)}</td>
                  <td><div style="font-size:11px;color:var(--muted);">{fmtNum(w.parksM2)} m²</div><ProgressBar value={w.parkCoverage} /></td>
                  <td><div style="font-size:11px;color:var(--muted);">{fmtNum(w.schoolPlaces)} chỗ</div><ProgressBar value={w.schoolCoverage} /></td>
                  <td><div style="font-size:11px;color:var(--muted);">{fmtNum(w.hospitalCapacity)} suất</div><ProgressBar value={w.hospitalCoverage} /></td>
                  <td><ProgressBar value={w.quality} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

