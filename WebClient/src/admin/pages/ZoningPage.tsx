import { useEffect, useState } from 'preact/hooks';
import type { AdminApi } from '../api';
import { EmptyState, ErrorBlock, fmtNum, LoadingBlock, PageHeader, Pager, ReasonModal, StatusBadge } from '../components';
import { Icon } from '../icons';

export function ZoningPage({ api, canWrite, onToast }: { api: AdminApi; canWrite: boolean; onToast: (tone: 'success' | 'error', text: string) => void }) {
  const [zoning, setZoning] = useState<any>(null);
  const [parcels, setParcels] = useState<any>(null);
  const [q, setQ] = useState('');
  const [zoneFilter, setZoneFilter] = useState('');
  const [ownerFilter, setOwnerFilter] = useState('');
  const [page, setPage] = useState(1);
  const [err, setErr] = useState('');
  const [editRule, setEditRule] = useState<any>(null);
  const [rezoneLot, setRezoneLot] = useState<any>(null);
  const [targetZone, setTargetZone] = useState('R1');

  async function loadRules() {
    try { setZoning(await api.get('/zoning')); }
    catch (e: any) { setErr(e.message); }
  }
  async function loadParcels(p = page) {
    const sp = new URLSearchParams({ page: String(p), limit: '20' });
    if (q.trim()) sp.set('q', q.trim());
    if (zoneFilter) sp.set('zone', zoneFilter);
    if (ownerFilter) sp.set('owner', ownerFilter);
    try { setParcels(await api.get(`/parcels?${sp.toString()}`)); }
    catch (e: any) { setErr(e.message); }
  }

  useEffect(() => { loadRules(); }, []);
  useEffect(() => { loadParcels(page); }, [page, zoneFilter, ownerFilter]);

  if (err && !zoning) return <ErrorBlock message={err} onRetry={() => { loadRules(); loadParcels(1); }} />;
  if (!zoning) return <LoadingBlock />;

  return (
    <div>
      <PageHeader
        title="Quy hoạch đô thị"
        desc="Quản lý quy chuẩn phân khu (zoning_rules), kiểm tra công trình vượt số tầng quy định và chuyển đổi quy hoạch từng lô đất."
        actions={<button class="adm-btn" onClick={() => { loadRules(); loadParcels(page); }}><Icon name="refresh" size={15} /> Làm mới</button>}
      />

      {zoning.mismatches?.length > 0 && (
        <div class="adm-banner warning">
          <Icon name="alert" size={18} />
          <div>
            <b>Phát hiện {zoning.mismatches.length} công trình vượt số tầng phân khu hiện tại</b>
            <div style="font-size:12px;color:var(--text-2);margin-top:4px;">
              Ví dụ: {zoning.mismatches.slice(0, 4).map((m: any) => `${m.address} (${m.zone}: ${m.floors}/${m.maxFloors} tầng)`).join(' · ')}
            </div>
          </div>
        </div>
      )}

      <div class="adm-card" style="margin-bottom:18px;">
        <div class="adm-card-head">
          <div><h2>Quy chuẩn phân khu ({zoning.rules.length})</h2><small>Thay đổi mật độ, tầng tối đa và hệ số giá trị đất</small></div>
        </div>
        <div class="adm-table-wrap">
          <table class="adm-table">
            <thead>
              <tr>
                <th>Mã</th>
                <th>Tên phân khu</th>
                <th>Nhóm đất</th>
                <th class="right">Số lô</th>
                <th class="right">Đã xây / Trống</th>
                <th class="right">Tầng tối đa</th>
                <th class="right">Mật độ</th>
                <th class="right">Hệ số giá</th>
                <th>Giao dịch</th>
                <th class="right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {zoning.rules.map((r: any) => {
                const st = zoning.stats[r.code] ?? { count: 0, built: 0, vacant: 0 };
                return (
                  <tr key={r.code}>
                    <td class="mono"><b>{r.code}</b></td>
                    <td><b>{r.name}</b><div style="font-size:11px;color:var(--muted);">{r.about}</div></td>
                    <td><StatusBadge tone="neutral">{r.landType}</StatusBadge></td>
                    <td class="right num">{fmtNum(st.count)}</td>
                    <td class="right num">{fmtNum(st.built)} / {fmtNum(st.vacant)}</td>
                    <td class="right num">{r.maxFloors}</td>
                    <td class="right num">{r.maxCoveragePct}%</td>
                    <td class="right num">{r.valuePct}%</td>
                    <td><StatusBadge tone={r.isTradable ? 'success' : 'warning'}>{r.isTradable ? 'Mở bán' : 'Đất công'}</StatusBadge></td>
                    <td class="right">
                      {canWrite && <button class="adm-btn sm" onClick={() => setEditRule({ ...r })}>Sửa</button>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div class="adm-card">
        <div class="adm-card-head">
          <div><h2>Danh sách lô đất quy hoạch</h2><small>Tìm kiếm, lọc theo phân khu/chủ sở hữu và đổi quy hoạch trực tiếp</small></div>
        </div>
        <div class="adm-toolbar">
          <input class="adm-input" placeholder="Tìm mã lô, địa chỉ, chủ sở hữu..." value={q} onInput={e => setQ((e.target as HTMLInputElement).value)} onKeyDown={e => { if (e.key === 'Enter') { setPage(1); loadParcels(1); } }} />
          <button class="adm-btn sm" onClick={() => { setPage(1); loadParcels(1); }}><Icon name="search" size={14} /> Tìm</button>
          <select class="adm-select" value={zoneFilter} onChange={e => { setZoneFilter((e.target as HTMLSelectElement).value); setPage(1); }}>
            <option value="">Tất cả phân khu</option>
            {zoning.rules.map((r: any) => <option key={r.code} value={r.code}>{r.code} — {r.name}</option>)}
          </select>
          <select class="adm-select" value={ownerFilter} onChange={e => { setOwnerFilter((e.target as HTMLSelectElement).value); setPage(1); }}>
            <option value="">Mọi chủ sở hữu</option>
            <option value="city">Đất thành phố</option>
            <option value="player">Người chơi sở hữu</option>
          </select>
        </div>
        {!parcels ? <div class="adm-state"><div class="adm-spin" /></div> : parcels.items.length === 0 ? <EmptyState /> : (
          <>
            <div class="adm-table-wrap">
              <table class="adm-table">
                <thead>
                  <tr>
                    <th>Mã lô</th>
                    <th>Địa chỉ</th>
                    <th>Phường</th>
                    <th>Phân khu</th>
                    <th class="right">Diện tích</th>
                    <th>Chủ sở hữu</th>
                    <th>Trạng thái</th>
                    <th class="right">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {parcels.items.map((l: any) => (
                    <tr key={l.id}>
                      <td class="mono" style="font-size:12px;">{l.code}</td>
                      <td><b>{l.placeName ?? l.address}</b>{l.placeName && <div style="font-size:11px;color:var(--muted);">{l.address}</div>}</td>
                      <td>{l.wardName}</td>
                      <td><StatusBadge tone="primary">{l.zone}</StatusBadge></td>
                      <td class="right num">{fmtNum(l.areaM2)} m²</td>
                      <td>{l.ownerType === 'government' ? 'Thành phố' : (l.ownerName ?? 'Người chơi')}</td>
                      <td>
                        {l.underConstruction ? <StatusBadge tone="warning">Đang xây</StatusBadge>
                          : l.built ? <StatusBadge tone="success">{l.floors} tầng</StatusBadge>
                          : <StatusBadge tone="neutral">Trống</StatusBadge>}
                      </td>
                      <td class="right">
                        {canWrite && (
                          <button class="adm-btn sm" onClick={() => { setRezoneLot(l); setTargetZone(l.zone); }}>Đổi khu</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager page={parcels.meta.page} limit={parcels.meta.limit} total={parcels.meta.total} onPage={setPage} />
          </>
        )}
      </div>

      {editRule && (
        <ReasonModal
          title={`Sửa quy chuẩn phân khu ${editRule.code}`}
          description="Thay đổi này áp dụng trực tiếp vào zoning_rules và ghi nhận lịch sử trước/sau."
          confirmLabel="Lưu quy chuẩn"
          extra={
            <div style="display:grid;gap:10px;">
              <div class="adm-field"><label>Tên phân khu</label><input class="adm-input" value={editRule.name} onInput={e => setEditRule({ ...editRule, name: (e.target as HTMLInputElement).value })} /></div>
              <div class="adm-field"><label>Mô tả</label><input class="adm-input" value={editRule.about ?? ''} onInput={e => setEditRule({ ...editRule, about: (e.target as HTMLInputElement).value })} /></div>
              <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;">
                <div class="adm-field"><label>Tầng tối đa</label><input type="number" class="adm-input" value={editRule.maxFloors} onInput={e => setEditRule({ ...editRule, maxFloors: Number((e.target as HTMLInputElement).value) })} /></div>
                <div class="adm-field"><label>Mật độ (%)</label><input type="number" class="adm-input" value={editRule.maxCoveragePct} onInput={e => setEditRule({ ...editRule, maxCoveragePct: Number((e.target as HTMLInputElement).value) })} /></div>
                <div class="adm-field"><label>Giá trị (%)</label><input type="number" class="adm-input" value={editRule.valuePct} onInput={e => setEditRule({ ...editRule, valuePct: Number((e.target as HTMLInputElement).value) })} /></div>
              </div>
              <label class="adm-role-check">
                <input type="checkbox" checked={editRule.isTradable} onChange={e => setEditRule({ ...editRule, isTradable: (e.target as HTMLInputElement).checked })} />
                Cho phép mua bán tư nhân
              </label>
            </div>
          }
          onCancel={() => setEditRule(null)}
          onConfirm={async reason => {
            await api.patch(`/zoning/${editRule.code}`, {
              name: editRule.name, about: editRule.about, maxFloors: editRule.maxFloors,
              maxCoveragePct: editRule.maxCoveragePct, valuePct: editRule.valuePct,
              isTradable: editRule.isTradable, reason
            });
            onToast('success', `Đã cập nhật phân khu ${editRule.code}.`);
            setEditRule(null); loadRules();
          }}
        />
      )}

      {rezoneLot && (
        <ReasonModal
          title={`Đổi phân khu — ${rezoneLot.address}`}
          description={`Hiện tại: ${rezoneLot.zone} (${rezoneLot.code}). Cập nhật sẽ đồng bộ xuống bản đồ thực tế của người chơi.`}
          confirmLabel="Xác nhận đổi khu"
          extra={
            <div class="adm-field">
              <label>Phân khu mới</label>
              <select class="adm-select" value={targetZone} onChange={e => setTargetZone((e.target as HTMLSelectElement).value)}>
                {zoning.rules.map((r: any) => <option key={r.code} value={r.code}>{r.code} — {r.name}</option>)}
              </select>
            </div>
          }
          onCancel={() => setRezoneLot(null)}
          onConfirm={async reason => {
            await api.patch(`/parcels/${rezoneLot.id}/zone`, { zoningCode: targetZone, reason });
            onToast('success', `Đã đổi ${rezoneLot.address} sang ${targetZone}.`);
            setRezoneLot(null); loadRules(); loadParcels(page);
          }}
        />
      )}
    </div>
  );
}

