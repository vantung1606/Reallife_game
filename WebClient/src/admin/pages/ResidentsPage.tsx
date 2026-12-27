import { useEffect, useState } from 'preact/hooks';
import type { AdminApi } from '../api';
import { EmptyState, ErrorBlock, fmtDate, fmtNum, fmtPct, fmtRc, KpiCard, LoadingBlock, PageHeader, Pager, ProgressBar, StatusBadge } from '../components';
import { Icon } from '../icons';

export function ResidentsPage({ api }: { api: AdminApi }) {
  const [data, setData] = useState<any>(null);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [err, setErr] = useState('');

  async function load(p = page) {
    setErr('');
    const sp = new URLSearchParams({ page: String(p), limit: '25' });
    if (q.trim()) sp.set('q', q.trim());
    try { setData(await api.get(`/residents?${sp.toString()}`)); }
    catch (e: any) { setErr(e.message); }
  }
  useEffect(() => { load(page); }, [page]);

  if (err && !data) return <ErrorBlock message={err} onRetry={() => load(page)} />;
  if (!data) return <LoadingBlock />;

  const cs = data.charactersSummary;
  return (
    <div>
      <PageHeader
        title="Dân cư & Nhân vật"
        desc="Thống kê dân số mô phỏng theo phường, trạng thái NPC thời gian thực và danh sách nhân vật người chơi."
        actions={<button class="adm-btn" onClick={() => load(page)}><Icon name="refresh" size={15} /> Làm mới</button>}
      />

      <div class="adm-grid-kpi">
        <KpiCard label="Dân số mô phỏng" value={fmtNum(data.simulatedPopulation)} sub={`Tỷ lệ có việc: ${fmtPct(data.employmentRate)}`} icon="users" />
        <KpiCard label="NPC đang mô phỏng" value={fmtNum(data.npcLive.total)} sub={`Ngoài đường: ${fmtNum(data.npcLive.outdoors)} · Trong nhà: ${fmtNum(data.npcLive.indoors)}`} icon="user" />
        <KpiCard label="Nhân vật người chơi" value={fmtNum(cs.total_characters)} sub={`Nam: ${cs.male} · Nữ: ${cs.female} · Khác: ${cs.unspecified}`} icon="heart" />
        <KpiCard label="Đang đi làm / Có đất" value={`${cs.employed_characters} / ${cs.homeowner_characters}`} sub={`18–24: ${cs.age_18_24} · 25–54: ${cs.age_25_54} · 55+: ${cs.age_55_plus}`} icon="building" />
      </div>

      <div class="adm-grid-2">
        <div class="adm-card">
          <div class="adm-card-head"><div><h2>Phân bố dân số theo phường</h2><small>Lấp đầy so với quỹ nhà ở</small></div></div>
          <div class="adm-table-wrap">
            <table class="adm-table" style="min-width:460px;">
              <thead><tr><th>Phường</th><th class="right">Dân số</th><th class="right">Nhà ở</th><th class="right">Việc làm</th><th>Lấp đầy</th></tr></thead>
              <tbody>
                {data.wards.map((w: any, i: number) => (
                  <tr key={i}>
                    <td><b>{w.name}</b><div style="font-size:11px;color:var(--muted);">{w.district}</div></td>
                    <td class="right num">{fmtNum(w.population)}</td>
                    <td class="right num">{fmtNum(w.housing)}</td>
                    <td class="right num">{fmtNum(w.jobs)}</td>
                    <td><ProgressBar value={w.occupancy} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div class="adm-card">
          <div class="adm-card-head"><div><h2>Mẫu NPC đang sống trong thành phố</h2><small>Trích trực tiếp từ WorldServer.Residents (24 NPC đầu)</small></div></div>
          <div class="adm-table-wrap">
            <table class="adm-table" style="min-width:420px;">
              <thead><tr><th>Tên</th><th>Hành động</th><th class="right">Tọa độ</th><th>Vị trí</th></tr></thead>
              <tbody>
                {data.npcLive.sample.map((n: any) => (
                  <tr key={n.id}>
                    <td><b>{n.name}</b></td>
                    <td><StatusBadge tone="neutral">{n.motion}</StatusBadge></td>
                    <td class="right mono" style="font-size:12px;">({n.x}, {n.z})</td>
                    <td>{n.space === 0 ? 'Ngoài trời' : `Trong nhà #${n.space}`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="adm-card">
        <div class="adm-card-head"><div><h2>Danh sách nhân vật người chơi</h2><small>Không hiển thị thông tin nhạy cảm / mật khẩu</small></div></div>
        <div class="adm-toolbar">
          <input class="adm-input" placeholder="Tìm tên nhân vật hoặc username..." value={q} onInput={e => setQ((e.target as HTMLInputElement).value)} onKeyDown={e => { if (e.key === 'Enter') { setPage(1); load(1); } }} />
          <button class="adm-btn sm" onClick={() => { setPage(1); load(1); }}><Icon name="search" size={14} /> Tìm</button>
        </div>
        {data.characters.length === 0 ? <EmptyState /> : (
          <>
            <div class="adm-table-wrap">
              <table class="adm-table">
                <thead><tr><th>Nhân vật</th><th>Tài khoản</th><th class="right">Tuổi</th><th>Nghề nghiệp</th><th class="right">Tiền mặt</th><th class="right">BĐS</th><th>Ngày tạo</th></tr></thead>
                <tbody>
                  {data.characters.map((c: any) => (
                    <tr key={c.id}>
                      <td><b>{c.name}</b><div style="font-size:11px;color:var(--muted);">{c.displayGender}</div></td>
                      <td>{c.username}</td>
                      <td class="right num">{c.age}</td>
                      <td>{c.jobTitle ?? <span style="color:var(--muted);">Chưa có</span>}</td>
                      <td class="right num">{fmtRc(c.cashCents)}</td>
                      <td class="right num">{c.parcelCount}</td>
                      <td style="font-size:12px;color:var(--muted);">{fmtDate(c.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager page={data.meta.page} limit={data.meta.limit} total={data.meta.total} onPage={setPage} />
          </>
        )}
      </div>
    </div>
  );
}

