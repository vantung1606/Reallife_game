import { useEffect, useState } from 'preact/hooks';
import type { AdminApi } from '../api';
import { EmptyState, ErrorBlock, fmtDate, fmtNum, fmtRc, KpiCard, LoadingBlock, PageHeader, ReasonModal, StatusBadge, UnsupportedBanner } from '../components';
import { Icon } from '../icons';

export function SafetyPage({ api, canWrite, onToast }: { api: AdminApi; canWrite: boolean; onToast: (tone: 'success' | 'error', text: string) => void }) {
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState('');
  const [resolveItem, setResolveItem] = useState<any>(null);
  async function load() { setErr(''); try { setData(await api.get('/safety')); } catch (e: any) { setErr(e.message); } }
  useEffect(() => { load(); }, []);
  if (err && !data) return <ErrorBlock message={err} onRetry={load} />;
  if (!data) return <LoadingBlock />;

  return (
    <div>
      <PageHeader
        title="An ninh & Cứu hộ"
        desc="Theo dõi sự cố công cộng, cuộc gọi khẩn cấp 113/114/115, vi phạm pháp luật và tiền phạt."
        actions={<button class="adm-btn" onClick={load}><Icon name="refresh" size={15} /> Làm mới</button>}
      />
      <div class="adm-grid-kpi">
        <KpiCard label="Sự cố đang diễn ra (Live)" value={fmtNum(data.liveIncidents)} sub={`Thời tiết: ${data.weather}`} icon="alert" />
        <KpiCard label="Tiền phạt chưa nộp" value={fmtRc(data.finesSummary.unpaidCents)} sub={`${data.finesSummary.unpaid} phiếu chưa thanh toán`} icon="wallet" />
        <KpiCard label="Tiền phạt đã thu" value={fmtRc(data.finesSummary.paidCents)} sub={`Tổng ${data.finesSummary.total} phiếu`} icon="check" />
        <KpiCard label="Cuộc gọi gần nhất" value={fmtNum(data.calls.length)} sub={`${data.violations.length} vi phạm ghi nhận`} icon="shield" />
      </div>

      <div class="adm-card" style="margin-bottom:18px;">
        <div class="adm-card-head"><div><h2>Sự cố công cộng (public_incidents)</h2></div></div>
        {data.incidents.length === 0 ? <EmptyState title="Chưa có sự cố nào được ghi nhận" /> : (
          <div class="adm-table-wrap">
            <table class="adm-table">
              <thead><tr><th>Loại</th><th class="right">Mức độ</th><th class="right">Tọa độ</th><th>Trạng thái</th><th>Thời gian</th><th class="right">Xử lý</th></tr></thead>
              <tbody>
                {data.incidents.map((i: any) => (
                  <tr key={i.id}>
                    <td><StatusBadge tone="neutral">{i.kind}</StatusBadge></td>
                    <td class="right num">Mức {i.severity}/5</td>
                    <td class="right mono" style="font-size:12px;">({Math.round(i.x)}, {Math.round(i.z)})</td>
                    <td><StatusBadge tone={i.status === 'resolved' ? 'success' : i.status === 'responding' ? 'info' : 'danger'}>{i.status}</StatusBadge></td>
                    <td style="font-size:12px;color:var(--muted);">{fmtDate(i.createdAt)}</td>
                    <td class="right">
                      {canWrite && i.status !== 'resolved' && <button class="adm-btn sm" onClick={() => setResolveItem(i)}>Đóng sự cố</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div class="adm-grid-2">
        <div class="adm-card">
          <div class="adm-card-head"><div><h2>Cuộc gọi khẩn cấp (113 / 114 / 115)</h2></div></div>
          {data.calls.length === 0 ? <EmptyState title="Chưa có cuộc gọi" /> : (
            <div class="adm-table-wrap">
              <table class="adm-table" style="min-width:400px;">
                <thead><tr><th>Dịch vụ</th><th>Người gọi</th><th>Trạng thái</th><th>Lúc</th></tr></thead>
                <tbody>
                  {data.calls.map((c: any) => (
                    <tr key={c.id}>
                      <td><StatusBadge tone="primary">{c.service}</StatusBadge></td>
                      <td>{c.callerName ?? 'NPC / ẩn danh'}</td>
                      <td>{c.status}</td>
                      <td style="font-size:12px;color:var(--muted);">{fmtDate(c.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <div class="adm-card">
          <div class="adm-card-head"><div><h2>Hồ sơ vi phạm (violations)</h2></div></div>
          {data.violations.length === 0 ? <EmptyState title="Chưa có vi phạm" /> : (
            <div class="adm-table-wrap">
              <table class="adm-table" style="min-width:400px;">
                <thead><tr><th>Luật</th><th>Đối tượng</th><th>Trạng thái</th><th>Thời gian</th></tr></thead>
                <tbody>
                  {data.violations.map((v: any) => (
                    <tr key={v.id}>
                      <td><b>{v.lawCode}</b><div style="font-size:11px;color:var(--muted);">{v.lawTitle}</div></td>
                      <td>{v.suspectName ?? '—'}</td>
                      <td>{v.status}</td>
                      <td style="font-size:12px;color:var(--muted);">{fmtDate(v.occurredAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {resolveItem && (
        <ReasonModal
          title="Đánh dấu hoàn tất sự cố"
          description={`Đóng sự cố ${resolveItem.kind} (mức ${resolveItem.severity}/5) trong bảng public_incidents.`}
          confirmLabel="Đóng sự cố"
          onCancel={() => setResolveItem(null)}
          onConfirm={async reason => {
            await api.post(`/incidents/${resolveItem.id}/resolve`, { reason });
            onToast('success', 'Đã đóng sự cố.');
            setResolveItem(null); load();
          }}
        />
      )}
    </div>
  );
}

export function PoliciesPage({ api, canSafetyWrite, canCityWrite, onToast }: {
  api: AdminApi; canSafetyWrite: boolean; canCityWrite: boolean;
  onToast: (tone: 'success' | 'error', text: string) => void;
}) {
  const [safety, setSafety] = useState<any>(null);
  const [city, setCity] = useState<any>(null);
  const [err, setErr] = useState('');
  const [editLaw, setEditLaw] = useState<any>(null);
  const [vetoProp, setVetoProp] = useState<any>(null);

  async function load() {
    setErr('');
    try {
      const [s, c] = await Promise.all([api.get('/safety'), api.get('/city')]);
      setSafety(s); setCity(c);
    } catch (e: any) { setErr(e.message); }
  }
  useEffect(() => { load(); }, []);
  if (err && !safety) return <ErrorBlock message={err} onRetry={load} />;
  if (!safety || !city) return <LoadingBlock />;

  return (
    <div>
      <PageHeader
        title="Chính sách & Luật pháp"
        desc="Điều chỉnh bộ luật thành phố (laws), theo dõi đề xuất quy hoạch đang biểu quyết và quyền phủ quyết của Admin."
        actions={<button class="adm-btn" onClick={load}><Icon name="refresh" size={15} /> Làm mới</button>}
      />

      <div class="adm-card" style="margin-bottom:18px;">
        <div class="adm-card-head"><div><h2>Bộ luật thành phố ({safety.laws.length})</h2></div></div>
        <div class="adm-table-wrap">
          <table class="adm-table">
            <thead><tr><th>Mã</th><th>Điều luật</th><th class="right">Mức độ</th><th class="right">Khung phạt (RC)</th><th class="right">Tạm giữ</th><th>Hiệu lực</th><th class="right">Thao tác</th></tr></thead>
            <tbody>
              {safety.laws.map((l: any) => (
                <tr key={l.code}>
                  <td class="mono"><b>{l.code}</b></td>
                  <td><b>{l.title}</b><div style="font-size:11px;color:var(--muted);">{l.description}</div></td>
                  <td class="right num">{l.severity}/5</td>
                  <td class="right num">{fmtRc(l.minFine)} – {fmtRc(l.maxFine)}</td>
                  <td class="right num">{l.maxDetentionMinutes} phút</td>
                  <td><StatusBadge tone={l.isActive ? 'success' : 'neutral'}>{l.isActive ? 'Đang áp dụng' : 'Tạm ngưng'}</StatusBadge></td>
                  <td class="right">{canSafetyWrite && <button class="adm-btn sm" onClick={() => setEditLaw({ ...l, minRc: String(l.minFine / 100), maxRc: String(l.maxFine / 100) })}>Sửa</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div class="adm-card">
        <div class="adm-card-head"><div><h2>Đề xuất quy hoạch & hạ tầng ({city.proposals.length})</h2><small>Nguồn: city_proposals</small></div></div>
        {city.proposals.length === 0 ? <EmptyState title="Chưa có đề xuất nào" /> : (
          <div class="adm-table-wrap">
            <table class="adm-table">
              <thead><tr><th>Tiêu đề</th><th>Phường</th><th>Người đề xuất</th><th class="right">Chi phí</th><th class="right">Phiếu (✓/✗)</th><th>Trạng thái</th><th class="right">Thao tác</th></tr></thead>
              <tbody>
                {city.proposals.map((p: any) => (
                  <tr key={p.id}>
                    <td><b>{p.title}</b><div style="font-size:11px;color:var(--muted);">{p.reason || p.kind}</div></td>
                    <td>{p.wardName}</td>
                    <td>{p.proposer ?? 'Văn phòng quy hoạch'}</td>
                    <td class="right num">{fmtRc(p.cost)}</td>
                    <td class="right num">{p.yes} / {p.no} (dân: {p.residentsYes}/20)</td>
                    <td><StatusBadge tone={p.status === 'accepted' ? 'success' : p.status === 'open' ? 'info' : p.status === 'vetoed' ? 'danger' : 'neutral'}>{p.status}</StatusBadge></td>
                    <td class="right">
                      {canCityWrite && p.status === 'open' && <button class="adm-btn sm danger" onClick={() => setVetoProp(p)}>Phủ quyết</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editLaw && (
        <ReasonModal
          title={`Chỉnh sửa luật ${editLaw.code}`}
          description={editLaw.title}
          confirmLabel="Lưu điều luật"
          extra={
            <div style="display:grid;gap:10px;">
              <label class="adm-role-check">
                <input type="checkbox" checked={editLaw.isActive} onChange={e => setEditLaw({ ...editLaw, isActive: (e.target as HTMLInputElement).checked })} />
                Đang áp dụng hiệu lực
              </label>
              <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;">
                <div class="adm-field"><label>Phạt tối thiểu (RC)</label><input type="number" class="adm-input" value={editLaw.minRc} onInput={e => setEditLaw({ ...editLaw, minRc: (e.target as HTMLInputElement).value })} /></div>
                <div class="adm-field"><label>Phạt tối đa (RC)</label><input type="number" class="adm-input" value={editLaw.maxRc} onInput={e => setEditLaw({ ...editLaw, maxRc: (e.target as HTMLInputElement).value })} /></div>
                <div class="adm-field"><label>Tạm giữ (phút)</label><input type="number" class="adm-input" value={editLaw.maxDetentionMinutes} onInput={e => setEditLaw({ ...editLaw, maxDetentionMinutes: Number((e.target as HTMLInputElement).value) })} /></div>
              </div>
            </div>
          }
          onCancel={() => setEditLaw(null)}
          onConfirm={async reason => {
            await api.patch(`/laws/${editLaw.code}`, {
              isActive: editLaw.isActive, minFine: Math.round(Number(editLaw.minRc) * 100),
              maxFine: Math.round(Number(editLaw.maxRc) * 100), maxDetentionMinutes: editLaw.maxDetentionMinutes, reason
            });
            onToast('success', `Đã cập nhật luật ${editLaw.code}.`);
            setEditLaw(null); load();
          }}
        />
      )}

      {vetoProp && (
        <ReasonModal
          title="Phủ quyết đề xuất quy hoạch"
          description={`Phủ quyết: "${vetoProp.title}". Thao tác này sẽ đóng biểu quyết ngay lập tức.`}
          danger
          confirmLabel="Phủ quyết"
          onCancel={() => setVetoProp(null)}
          onConfirm={async reason => {
            await api.post(`/proposals/${vetoProp.id}/veto`, { reason });
            onToast('success', 'Đã phủ quyết đề xuất.');
            setVetoProp(null); load();
          }}
        />
      )}
    </div>
  );
}

export function EventsPage({ api, canWrite, onToast }: { api: AdminApi; canWrite: boolean; onToast: (tone: 'success' | 'error', text: string) => void }) {
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [delItem, setDelItem] = useState<any>(null);
  const [form, setForm] = useState({ kind: 'festival', title: '', startsAt: '', endsAt: '', description: '' });

  async function load() { setErr(''); try { setData(await api.get('/events')); } catch (e: any) { setErr(e.message); } }
  useEffect(() => { load(); }, []);
  if (err && !data) return <ErrorBlock message={err} onRetry={load} />;
  if (!data) return <LoadingBlock />;

  const now = data.festivals?.now;
  return (
    <div>
      <PageHeader
        title="Sự kiện & Thiên tai"
        desc="Quản lý lịch sự kiện thành phố (city_events), lễ hội tự động và theo dõi thời tiết hiện tại."
        actions={
          <>
            {canWrite && (
              <button class="adm-btn primary" onClick={() => {
                const start = new Date(Date.now() + 3600_000).toISOString().slice(0, 16);
                const end = new Date(Date.now() + 7200_000).toISOString().slice(0, 16);
                setForm({ kind: 'festival', title: '', startsAt: start, endsAt: end, description: '' });
                setCreateOpen(true);
              }}><Icon name="plus" size={15} /> Lên lịch sự kiện</button>
            )}
            <button class="adm-btn" onClick={load}><Icon name="refresh" size={15} /> Làm mới</button>
          </>
        }
      />
      <UnsupportedBanner items={data.unsupported} />

      <div class="adm-grid-kpi">
        <KpiCard label="Thời tiết hiện tại" value={String(data.weather)} sub="Theo Weather.At thời gian thực" icon="sun" />
        <KpiCard label="Lễ hội đang diễn ra" value={now ? now.title : 'Không có'} sub={now ? (data.festivals.paused ? 'Tạm hoãn do mưa' : 'Đang mở tại công viên') : 'Chờ lịch lễ hội tiếp theo'} icon="calendar" />
        <KpiCard label="Sự kiện đã lên lịch" value={fmtNum(data.scheduled.length)} sub="Bảng city_events" icon="list" />
      </div>

      <div class="adm-card">
        <div class="adm-card-head"><div><h2>Lịch sự kiện đã tạo ({data.scheduled.length})</h2></div></div>
        {data.scheduled.length === 0 ? <EmptyState title="Chưa có sự kiện nào trong city_events" /> : (
          <div class="adm-table-wrap">
            <table class="adm-table">
              <thead><tr><th>Tiêu đề</th><th>Loại</th><th>Bắt đầu</th><th>Kết thúc</th><th class="right">Thao tác</th></tr></thead>
              <tbody>
                {data.scheduled.map((ev: any) => (
                  <tr key={ev.id}>
                    <td><b>{ev.title}</b></td>
                    <td><StatusBadge tone="primary">{ev.kind}</StatusBadge></td>
                    <td style="font-size:12px;">{fmtDate(ev.startsAt)}</td>
                    <td style="font-size:12px;">{fmtDate(ev.endsAt)}</td>
                    <td class="right">{canWrite && <button class="adm-btn sm danger" onClick={() => setDelItem(ev)}>Xóa</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {createOpen && (
        <ReasonModal
          title="Tạo sự kiện thành phố mới"
          description="Sự kiện được lưu vào city_events sau khi Admin xác nhận."
          confirmLabel="Tạo sự kiện"
          extra={
            <div style="display:grid;gap:10px;">
              <div class="adm-field"><label>Tiêu đề sự kiện</label><input class="adm-input" value={form.title} onInput={e => setForm({ ...form, title: (e.target as HTMLInputElement).value })} /></div>
              <div class="adm-field"><label>Loại</label><input class="adm-input" value={form.kind} onInput={e => setForm({ ...form, kind: (e.target as HTMLInputElement).value })} /></div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                <div class="adm-field"><label>Bắt đầu</label><input type="datetime-local" class="adm-input" value={form.startsAt} onInput={e => setForm({ ...form, startsAt: (e.target as HTMLInputElement).value })} /></div>
                <div class="adm-field"><label>Kết thúc</label><input type="datetime-local" class="adm-input" value={form.endsAt} onInput={e => setForm({ ...form, endsAt: (e.target as HTMLInputElement).value })} /></div>
              </div>
              <div class="adm-field"><label>Mô tả</label><input class="adm-input" value={form.description} onInput={e => setForm({ ...form, description: (e.target as HTMLInputElement).value })} /></div>
            </div>
          }
          onCancel={() => setCreateOpen(false)}
          onConfirm={async reason => {
            await api.post('/events', {
              kind: form.kind, title: form.title,
              startsAt: new Date(form.startsAt).toISOString(),
              endsAt: new Date(form.endsAt).toISOString(),
              description: form.description, reason
            });
            onToast('success', 'Đã tạo sự kiện thành phố.');
            setCreateOpen(false); load();
          }}
        />
      )}

      {delItem && (
        <ReasonModal
          title={`Xóa sự kiện "${delItem.title}"`}
          description="Thao tác xóa vĩnh viễn sự kiện khỏi bảng city_events."
          danger
          confirmLabel="Xóa sự kiện"
          onCancel={() => setDelItem(null)}
          onConfirm={async reason => {
            await api.del(`/events/${delItem.id}?reason=${encodeURIComponent(reason)}`);
            onToast('success', 'Đã xóa sự kiện.');
            setDelItem(null); load();
          }}
        />
      )}
    </div>
  );
}

