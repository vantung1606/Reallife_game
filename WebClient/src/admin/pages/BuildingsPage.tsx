import { useEffect, useState } from 'preact/hooks';
import type { AdminApi } from '../api';
import { Drawer, EmptyState, ErrorBlock, fmtDate, fmtRc, LoadingBlock, PageHeader, Pager, StatusBadge, UnsupportedBanner } from '../components';
import { Icon } from '../icons';

export function BuildingsPage({ api }: { api: AdminApi }) {
  const [data, setData] = useState<any>(null);
  const [q, setQ] = useState('');
  const [style, setStyle] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [err, setErr] = useState('');
  const [detail, setDetail] = useState<any>(null);

  async function load(p = page) {
    setErr('');
    const sp = new URLSearchParams({ page: String(p), limit: '25' });
    if (q.trim()) sp.set('q', q.trim());
    if (style) sp.set('style', style);
    if (status) sp.set('status', status);
    try { setData(await api.get(`/buildings?${sp.toString()}`)); }
    catch (e: any) { setErr(e.message); }
  }

  async function openDetail(id: string) {
    try { setDetail(await api.get(`/buildings/${id}`)); }
    catch (e: any) { setErr(e.message); }
  }

  useEffect(() => { load(page); }, [page, style, status]);

  if (err && !data) return <ErrorBlock message={err} onRetry={() => load(page)} />;
  if (!data) return <LoadingBlock />;

  return (
    <div>
      <PageHeader
        title="Công trình & Cơ sở hạ tầng"
        desc="Quản lý toàn bộ tòa nhà, công trình công cộng và các công trường đang thi công trên WorldMap."
        actions={<button class="adm-btn" onClick={() => load(page)}><Icon name="refresh" size={15} /> Làm mới</button>}
      />

      <UnsupportedBanner items={['Phá dỡ / tạm ngừng công trình cưỡng chế từ Admin (để bảo toàn tài sản người chơi, mọi xây mới đi qua CityOffice & đề xuất quy hoạch)', 'Chỉ số xuống cấp & bảo trì vật lý']} />

      <div class="adm-card">
        <div class="adm-toolbar">
          <input class="adm-input" placeholder="Tìm tên, địa chỉ, loại công trình..." value={q} onInput={e => setQ((e.target as HTMLInputElement).value)} onKeyDown={e => { if (e.key === 'Enter') { setPage(1); load(1); } }} />
          <button class="adm-btn sm" onClick={() => { setPage(1); load(1); }}><Icon name="search" size={14} /> Tìm</button>
          <select class="adm-select" value={style} onChange={e => { setStyle((e.target as HTMLSelectElement).value); setPage(1); }}>
            <option value="">Tất cả kiến trúc</option>
            {(data.styles ?? []).map((s: string) => <option key={s} value={s}>{s}</option>)}
          </select>
          <select class="adm-select" value={status} onChange={e => { setStatus((e.target as HTMLSelectElement).value); setPage(1); }}>
            <option value="">Mọi trạng thái</option>
            <option value="active">Đang hoạt động</option>
            <option value="constructing">Đang thi công</option>
          </select>
        </div>
        {data.items.length === 0 ? <EmptyState /> : (
          <>
            <div class="adm-table-wrap">
              <table class="adm-table">
                <thead>
                  <tr>
                    <th>Công trình</th>
                    <th>Kiến trúc / Loại</th>
                    <th>Khu vực</th>
                    <th class="right">Tọa độ</th>
                    <th class="right">Tầng</th>
                    <th class="right">Giá trị ước tính</th>
                    <th class="right">Dân / Việc</th>
                    <th>Trạng thái</th>
                    <th class="right">Chi tiết</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((b: any) => (
                    <tr key={b.id}>
                      <td><b>{b.name}</b><div class="mono" style="font-size:11px;color:var(--muted);">{b.code}</div></td>
                      <td><StatusBadge tone="neutral">{b.style}</StatusBadge> <span style="font-size:12px;color:var(--muted);">{b.kind}</span></td>
                      <td>{b.wardName}<div style="font-size:11px;color:var(--muted);">{b.zone}</div></td>
                      <td class="right mono" style="font-size:12px;">({b.x}, {b.z})</td>
                      <td class="right num">{b.floors}</td>
                      <td class="right num">{fmtRc(b.worthCents)}</td>
                      <td class="right num">{b.people} / {b.jobs}</td>
                      <td>
                        {b.status === 'constructing' ? <StatusBadge tone="warning">Đang xây</StatusBadge> : <StatusBadge tone="success">Hoạt động</StatusBadge>}
                        {b.isProtected && <div style="margin-top:3px;"><StatusBadge tone="info">Bảo vệ</StatusBadge></div>}
                      </td>
                      <td class="right"><button class="adm-btn sm" onClick={() => openDetail(b.id)}>Xem</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager page={data.meta.page} limit={data.meta.limit} total={data.meta.total} onPage={setPage} />
          </>
        )}
      </div>

      {detail && (
        <Drawer title={detail.name} onClose={() => setDetail(null)}>
          <dl class="adm-kv">
            <dt>Mã lô</dt><dd class="mono">{detail.code}</dd>
            <dt>Địa chỉ</dt><dd>{detail.address}</dd>
            <dt>Phường / Khu</dt><dd>{detail.wardName} ({detail.zone})</dd>
            <dt>Loại công trình</dt><dd>{detail.kind}</dd>
            <dt>Giá trị ước tính</dt><dd>{fmtRc(detail.worthCents)}</dd>
            <dt>Sức chứa ở / việc làm</dt><dd>{detail.people} cư dân / {detail.jobs} việc làm</dd>
            <dt>Trạng thái bảo vệ</dt><dd>{detail.isProtected ? 'Có (không được quy hoạch đè)' : 'Không'}</dd>
          </dl>
          <div style="border-top:1px solid var(--border);padding-top:12px;">
            <h3 style="font-size:13px;font-weight:700;margin-bottom:8px;">Lịch sử xây dựng (developments)</h3>
            {detail.developments.length === 0 ? <p style="font-size:12px;color:var(--muted);">Công trình khởi nguyên từ lúc lập thành phố.</p> : (
              detail.developments.map((d: any) => (
                <div key={d.id} style="padding:8px 0;border-bottom:1px solid var(--border);font-size:12px;">
                  <b>{d.typeCode} ({d.floors} tầng)</b> — {fmtRc(d.price)}
                  <div style="color:var(--muted);">{d.builder ?? 'Thành phố'} · {fmtDate(d.startedAt)}{d.reason ? ` · ${d.reason}` : ''}</div>
                </div>
              ))
            )}
          </div>
          <div style="border-top:1px solid var(--border);padding-top:12px;">
            <h3 style="font-size:13px;font-weight:700;margin-bottom:8px;">Lịch sử sở hữu (parcel_ownership)</h3>
            {detail.ownership.map((o: any, idx: number) => (
              <div key={idx} style="padding:6px 0;border-bottom:1px solid var(--border);font-size:12px;">
                <b>{o.ownerType === 'government' ? 'Thành phố' : (o.ownerName ?? 'Người chơi')}</b>
                <div style="color:var(--muted);">Từ {fmtDate(o.acquiredAt)}{o.releasedAt ? ` → ${fmtDate(o.releasedAt)}` : ' (hiện tại)'}</div>
              </div>
            ))}
          </div>
        </Drawer>
      )}
    </div>
  );
}
