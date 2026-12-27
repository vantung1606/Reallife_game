import { useEffect, useState } from 'preact/hooks';
import type { AdminApi } from '../api';
import { CitySvgMap } from '../charts';
import { EmptyState, ErrorBlock, fmtDate, fmtNum, fmtPct, KpiCard, LoadingBlock, PageHeader, ProgressBar, ReasonModal, StatusBadge, SVC_NAME } from '../components';
import { Icon } from '../icons';

export function CityPage({ api, canWrite, canRaise, onToast, onCityRenamed }: {
  api: AdminApi; canWrite: boolean; canRaise: boolean;
  onToast: (tone: 'success' | 'error', text: string) => void;
  onCityRenamed: (name: string, code: string) => void;
}) {
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState('');
  const [renameOpen, setRenameOpen] = useState(false);
  const [cityName, setCityName] = useState('');
  const [cityCode, setCityCode] = useState('');

  async function load() {
    setErr('');
    try {
      const res = await api.get('/city');
      setData(res); setCityName(res.name); setCityCode(res.code);
    } catch (e: any) { setErr(e.message); }
  }
  useEffect(() => { load(); }, []);

  if (err && !data) return <ErrorBlock message={err} onRetry={load} />;
  if (!data) return <LoadingBlock />;

  return (
    <div>
      <PageHeader
        title={`Quản lý thành phố — ${data.name}`}
        desc={`Mã định danh ${data.code} · Ngày ${data.day} · Toàn bộ khu vực, ranh giới phường và lịch sử phát triển.`}
        actions={
          <>
            {canWrite && <button class="adm-btn primary" onClick={() => setRenameOpen(true)}><Icon name="edit" size={15} /> Chỉnh sửa tên / mã</button>}
            <button class="adm-btn" onClick={load}><Icon name="refresh" size={15} /> Làm mới</button>
          </>
        }
      />

      <div class="adm-grid-kpi">
        <KpiCard label="Tổng diện tích lô đất" value={`${fmtNum(data.totalAreaM2)} m²`} icon="map" />
        <KpiCard label="Đã xây dựng" value={`${fmtNum(data.developedAreaM2)} m²`} sub={`${Math.round((data.developedAreaM2 / Math.max(1, data.totalAreaM2)) * 100)}% diện tích`} icon="building" />
        <KpiCard label="Chưa khai thác" value={`${fmtNum(data.vacantAreaM2)} m²`} icon="city" />
        <KpiCard label="Số phường" value={fmtNum(data.wards.length)} sub={`${data.roads.length} tuyến đường · ${data.lakes.length} hồ`} icon="dashboard" />
      </div>

      <div class="adm-card" style="margin-bottom:18px;">
        <div class="adm-card-head">
          <div><h2>Bản đồ tổng thể thành phố</h2><small>Vẽ trực tiếp từ tọa độ lô đất, đường và ranh giới phường trong PostgreSQL</small></div>
        </div>
        <CitySvgMap bounds={data.bounds} lots={data.mapLots} roads={data.roads} lakes={data.lakes} wards={data.wards} />
      </div>

      <div class="adm-card" style="margin-bottom:18px;">
        <div class="adm-card-head">
          <div><h2>Danh sách phường ({data.wards.length})</h2><small>Dân số, diện tích, giá trị đất, tỷ lệ lấp đầy và chất lượng sống</small></div>
        </div>
        <div class="adm-table-wrap">
          <table class="adm-table">
            <thead>
              <tr>
                <th>Phường / Quận</th>
                <th>Loại</th>
                <th class="right">Diện tích</th>
                <th class="right">Dân số</th>
                <th class="right">Công trình</th>
                <th class="right">Lô công / tư</th>
                <th class="right">Hệ số giá đất</th>
                <th>Chất lượng sống</th>
              </tr>
            </thead>
            <tbody>
              {data.wards.map((w: any) => (
                <tr key={w.id}>
                  <td><b>{w.name}</b><div style="font-size:11px;color:var(--muted);">{w.district}</div></td>
                  <td><StatusBadge tone="neutral">{w.look}</StatusBadge></td>
                  <td class="right num">{fmtNum(w.areaM2)} m²</td>
                  <td class="right num"><b>{fmtNum(w.population)}</b><div style="font-size:11px;color:var(--muted);">/{fmtNum(w.housing)}</div></td>
                  <td class="right num">{fmtNum(w.buildingCount)}/{fmtNum(w.parcelCount)}</td>
                  <td class="right num">{w.cityOwned} / {w.privateOwned}</td>
                  <td class="right num">×{w.landValueIndex.toFixed(2)}</td>
                  <td><ProgressBar value={w.quality} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div class="adm-card">
        <div class="adm-card-head">
          <div><h2>Bản tin phát triển đô thị gần đây</h2><small>Nguồn: bảng city_news</small></div>
        </div>
        {data.news.length === 0 ? <EmptyState title="Chưa có bản tin" /> : (
          <div>
            {data.news.slice(0, 15).map((n: any) => (
              <div class="adm-alert-item" key={n.id}>
                <div>
                  <div style="font-size:13px;">{n.body}</div>
                  <p>{fmtDate(n.createdAt)}</p>
                </div>
                {canRaise && <span />}
              </div>
            ))}
          </div>
        )}
      </div>

      {renameOpen && (
        <ReasonModal
          title="Chỉnh sửa thông tin thành phố"
          description="Cập nhật tên và mã thành phố lưu trong bảng system_configs và ghi nhật ký quản trị."
          confirmLabel="Lưu thay đổi"
          extra={
            <>
              <div class="adm-field">
                <label>Tên thành phố</label>
                <input class="adm-input" value={cityName} onInput={e => setCityName((e.target as HTMLInputElement).value)} />
              </div>
              <div class="adm-field">
                <label>Mã thành phố</label>
                <input class="adm-input mono" value={cityCode} onInput={e => setCityCode((e.target as HTMLInputElement).value)} />
              </div>
            </>
          }
          onCancel={() => setRenameOpen(false)}
          onConfirm={async reason => {
            const res = await api.patch('/city/config', { name: cityName, code: cityCode, reason });
            onCityRenamed(res.name, res.code);
            onToast('success', 'Đã cập nhật thông tin thành phố.');
            setRenameOpen(false);
            load();
          }}
        />
      )}
    </div>
  );
}
export { fmtPct, SVC_NAME };

