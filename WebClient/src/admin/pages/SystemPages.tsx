import { useEffect, useState } from 'preact/hooks';
import type { AdminApi } from '../api';
import { downloadJson, Drawer, EmptyState, ErrorBlock, fmtDate, fmtNum, fmtRc, gameClockText, KpiCard, LoadingBlock, PageHeader, Pager, ReasonModal, StatusBadge, UnsupportedBanner } from '../components';
import { Icon } from '../icons';

export function SimulationPage({ api, canWrite, onToast }: { api: AdminApi; canWrite: boolean; onToast: (tone: 'success' | 'error', text: string) => void }) {
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState('');
  const [advOpen, setAdvOpen] = useState(false);

  async function load() { setErr(''); try { setData(await api.get('/simulation')); } catch (e: any) { setErr(e.message); } }
  useEffect(() => { load(); const id = setInterval(load, 5000); return () => clearInterval(id); }, []);
  if (err && !data) return <ErrorBlock message={err} onRetry={load} />;
  if (!data) return <LoadingBlock />;

  return (
    <div>
      <PageHeader
        title="Thời gian & Mô phỏng"
        desc="Phân biệt rõ thời gian thực, thời gian trong game và hiệu năng vòng lặp mô phỏng (tự làm mới mỗi 5s)."
        actions={
          <>
            {canWrite && <button class="adm-btn primary" onClick={() => setAdvOpen(true)}><Icon name="clock" size={15} /> Chuyển sang ngày tiếp theo</button>}
            <button class="adm-btn" onClick={load}><Icon name="refresh" size={15} /> Làm mới</button>
          </>
        }
      />
      <UnsupportedBanner items={data.unsupported} />
      <div class="adm-grid-kpi">
        <KpiCard label="Ngày & Giờ trong game" value={`Ngày ${data.cityDay} · ${gameClockText(data.gameMinute)}`} sub={`Tốc độ: ${data.gameRate} phút game / giây thực (${Math.round(data.daySeconds)}s/ngày)`} icon="clock" />
        <KpiCard label="Thời gian thực (Server)" value={new Date(data.realTime).toLocaleTimeString('vi-VN')} sub={new Date(data.realTime).toLocaleDateString('vi-VN')} icon="calendar" />
        <KpiCard label="Thời gian xử lý Tick" value={`${data.tickUsualMs} ms`} sub={`Đỉnh cao nhất (Worst): ${data.tickWorstMs} ms · RAM: ${data.memoryMb} MB`} icon="bolt" />
        <KpiCard label="Thực thể đang chạy" value={`${data.onlinePlayers} online / ${fmtNum(data.npcTotal)} NPC`} sub={`Ngoài trời: ${fmtNum(data.npcOutdoors)} · Xe: ${data.trafficVehicles} + ${data.playerCarsActive}`} icon="users" />
      </div>

      {advOpen && (
        <ReasonModal
          title={`Chuyển từ Ngày ${data.cityDay} sang Ngày ${data.cityDay + 1}`}
          description="Thao tác sẽ chạy CityOffice.PassDayAsync(): cập nhật biến động dân số các phường, thu thuế ngày mới, ghi city_days và định giá lại đất công."
          danger
          confirmLabel="Chuyển ngày ngay"
          onCancel={() => setAdvOpen(false)}
          onConfirm={async reason => {
            const res = await api.post('/simulation/advance-day', { reason });
            onToast('success', `Đã chuyển sang Ngày ${res.day} (dân số: ${fmtNum(res.population)}).`);
            setAdvOpen(false); load();
          }}
        />
      )}
    </div>
  );
}

export function PlayersPage({ api, canWrite, canRoles, onToast }: {
  api: AdminApi; canWrite: boolean; canRoles: boolean;
  onToast: (tone: 'success' | 'error', text: string) => void;
}) {
  const [data, setData] = useState<any>(null);
  const [rolesList, setRolesList] = useState<any[]>([]);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [role, setRole] = useState('');
  const [page, setPage] = useState(1);
  const [err, setErr] = useState('');
  const [detail, setDetail] = useState<any>(null);
  const [statusModal, setStatusModal] = useState<{ user: any; next: string } | null>(null);
  const [roleModal, setRoleModal] = useState<{ user: any; picked: string[] } | null>(null);

  async function load(p = page) {
    setErr('');
    const sp = new URLSearchParams({ page: String(p), limit: '25' });
    if (q.trim()) sp.set('q', q.trim());
    if (status) sp.set('status', status);
    if (role) sp.set('role', role);
    try { setData(await api.get(`/players?${sp.toString()}`)); }
    catch (e: any) { setErr(e.message); }
  }
  async function openDetail(id: string) {
    try { setDetail(await api.get(`/players/${id}`)); }
    catch (e: any) { onToast('error', e.message); }
  }

  useEffect(() => { load(page); }, [page, status, role]);
  useEffect(() => { api.get('/roles').then(r => setRolesList(r.roles)).catch(() => {}); }, []);

  if (err && !data) return <ErrorBlock message={err} onRetry={() => load(page)} />;
  if (!data) return <LoadingBlock />;

  return (
    <div>
      <PageHeader
        title="Người chơi & Tài khoản"
        desc="Quản lý tài khoản, lịch sử đăng nhập, nhân vật và phân quyền. Tuyệt đối không hiển thị mật khẩu hay token."
        actions={<button class="adm-btn" onClick={() => load(page)}><Icon name="refresh" size={15} /> Làm mới</button>}
      />

      <div class="adm-card">
        <div class="adm-toolbar">
          <input class="adm-input" placeholder="Tìm username hoặc email..." value={q} onInput={e => setQ((e.target as HTMLInputElement).value)} onKeyDown={e => { if (e.key === 'Enter') { setPage(1); load(1); } }} />
          <button class="adm-btn sm" onClick={() => { setPage(1); load(1); }}><Icon name="search" size={14} /> Tìm</button>
          <select class="adm-select" value={status} onChange={e => { setStatus((e.target as HTMLSelectElement).value); setPage(1); }}>
            <option value="">Mọi trạng thái</option>
            <option value="active">Hoạt động</option>
            <option value="suspended">Tạm ngưng</option>
            <option value="banned">Đã khóa</option>
          </select>
          <select class="adm-select" value={role} onChange={e => { setRole((e.target as HTMLSelectElement).value); setPage(1); }}>
            <option value="">Mọi vai trò</option>
            {rolesList.map(r => <option key={r.code} value={r.code}>{r.code}</option>)}
          </select>
        </div>

        {data.items.length === 0 ? <EmptyState /> : (
          <>
            <div class="adm-table-wrap">
              <table class="adm-table">
                <thead><tr><th>Tài khoản</th><th>Vai trò</th><th class="right">Nhân vật</th><th class="right">Kim cương</th><th>Trạng thái</th><th>Đăng nhập gần nhất</th><th class="right">Thao tác</th></tr></thead>
                <tbody>
                  {data.items.map((u: any) => (
                    <tr key={u.id}>
                      <td><b>{u.username}</b><div style="font-size:11px;color:var(--muted);">{u.email}</div></td>
                      <td>
                        <div style="display:flex;gap:4px;flex-wrap:wrap;">
                          {(u.roles?.length ? u.roles : ['player']).map((rc: string) => (
                            <StatusBadge key={rc} tone={rc === 'admin' || rc === 'super_admin' ? 'primary' : 'neutral'}>{rc}</StatusBadge>
                          ))}
                        </div>
                      </td>
                      <td class="right num">{u.characterCount}/{u.maxCharacters}</td>
                      <td class="right num">{fmtNum(u.gems)}</td>
                      <td>
                        <StatusBadge tone={u.status === 'active' ? 'success' : u.status === 'suspended' ? 'warning' : 'danger'}>{u.status}</StatusBadge>
                      </td>
                      <td style="font-size:12px;color:var(--muted);">{fmtDate(u.lastLoginAt)}</td>
                      <td class="right"><button class="adm-btn sm" onClick={() => openDetail(u.id)}>Chi tiết</button></td>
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
        <Drawer
          title={`Tài khoản: ${detail.user.username}`}
          onClose={() => setDetail(null)}
          footer={
            <>
              {canRoles && <button class="adm-btn" onClick={() => setRoleModal({ user: detail.user, picked: [...(detail.user.roles ?? [])] })}>Phân quyền</button>}
              {canWrite && detail.user.status === 'active' && (
                <>
                  <button class="adm-btn" onClick={() => setStatusModal({ user: detail.user, next: 'suspended' })}>Tạm ngưng</button>
                  <button class="adm-btn danger" onClick={() => setStatusModal({ user: detail.user, next: 'banned' })}>Khóa vĩnh viễn</button>
                </>
              )}
              {canWrite && detail.user.status !== 'active' && detail.user.status !== 'deleted' && (
                <button class="adm-btn primary" onClick={() => setStatusModal({ user: detail.user, next: 'active' })}>Mở khóa</button>
              )}
            </>
          }
        >
          <dl class="adm-kv">
            <dt>ID</dt><dd class="mono" style="font-size:11px;">{detail.user.id}</dd>
            <dt>Email</dt><dd>{detail.user.email}</dd>
            <dt>Trạng thái</dt><dd><StatusBadge tone={detail.user.status === 'active' ? 'success' : 'danger'}>{detail.user.status}</StatusBadge></dd>
            <dt>Phiên đang mở</dt><dd>{detail.user.activeSessions}</dd>
            <dt>Kim cương</dt><dd>{fmtNum(detail.user.gems)} KC</dd>
            <dt>Vai trò</dt><dd>{(detail.user.roles ?? []).join(', ') || 'player'}</dd>
          </dl>

          <div style="border-top:1px solid var(--border);padding-top:12px;">
            <h3 style="font-size:13px;font-weight:700;margin-bottom:8px;">Nhân vật ({detail.characters.length})</h3>
            {detail.characters.length === 0 ? <p style="font-size:12px;color:var(--muted);">Chưa tạo nhân vật.</p> : detail.characters.map((c: any) => (
              <div key={c.id} style="padding:8px 0;border-bottom:1px solid var(--border);font-size:12px;display:flex;justify-content:space-between;gap:8px;">
                <div><b>{c.name}</b> <span style="color:var(--muted);">({c.age}t · {c.displayGender})</span><div class="mono" style="font-size:10px;color:var(--muted);">{c.id}</div></div>
                <div style="text-align:right;"><b>{fmtRc(c.cashCents)}</b><div style="color:var(--muted);">{c.parcelCount} lô đất</div></div>
              </div>
            ))}
          </div>

          <div style="border-top:1px solid var(--border);padding-top:12px;">
            <h3 style="font-size:13px;font-weight:700;margin-bottom:8px;">Lịch sử đăng nhập gần đây</h3>
            {detail.logins.map((l: any, i: number) => (
              <div key={i} style="font-size:12px;padding:4px 0;display:flex;justify-content:space-between;gap:8px;">
                <span class="mono">{l.action}</span>
                <span style="color:var(--muted);">{l.ip ?? '—'} · {fmtDate(l.createdAt)}</span>
              </div>
            ))}
          </div>
        </Drawer>
      )}

      {statusModal && (
        <ReasonModal
          title={`Đổi trạng thái ${statusModal.user.username} → ${statusModal.next}`}
          description="Khi tạm ngưng hoặc khóa, toàn bộ phiên đăng nhập (sessions) đang mở sẽ bị thu hồi ngay lập tức."
          danger={statusModal.next !== 'active'}
          onCancel={() => setStatusModal(null)}
          onConfirm={async reason => {
            await api.patch(`/players/${statusModal.user.id}/status`, { status: statusModal.next, reason });
            onToast('success', `Đã cập nhật trạng thái tài khoản thành ${statusModal.next}.`);
            setStatusModal(null); load(page); openDetail(statusModal.user.id);
          }}
        />
      )}

      {roleModal && (
        <ReasonModal
          title={`Phân quyền: ${roleModal.user.username}`}
          description="Các thay đổi vai trò có hiệu lực ngay lập tức vì backend kiểm tra user_roles trực tiếp trên mỗi request."
          danger
          confirmLabel="Lưu phân quyền"
          extra={
            <div style="display:flex;flex-wrap:wrap;gap:8px;">
              {rolesList.map(r => {
                const checked = roleModal.picked.includes(r.code);
                return (
                  <label key={r.code} class="adm-role-check">
                    <input type="checkbox" checked={checked} onChange={() => {
                      const next = checked ? roleModal.picked.filter(x => x !== r.code) : [...roleModal.picked, r.code];
                      setRoleModal({ ...roleModal, picked: next });
                    }} />
                    <span><b>{r.code}</b></span>
                  </label>
                );
              })}
            </div>
          }
          onCancel={() => setRoleModal(null)}
          onConfirm={async reason => {
            await api.put(`/players/${roleModal.user.id}/roles`, { roles: roleModal.picked, reason });
            onToast('success', 'Đã cập nhật vai trò người dùng.');
            setRoleModal(null); load(page); openDetail(roleModal.user.id);
          }}
        />
      )}
    </div>
  );
}

export function AuditPage({ api }: { api: AdminApi }) {
  const [data, setData] = useState<any>(null);
  const [q, setQ] = useState('');
  const [sourceType, setSourceType] = useState('');
  const [severity, setSeverity] = useState('');
  const [page, setPage] = useState(1);
  const [err, setErr] = useState('');
  const [picked, setPicked] = useState<any>(null);

  async function load(p = page) {
    setErr('');
    const sp = new URLSearchParams({ page: String(p), limit: '30' });
    if (q.trim()) sp.set('q', q.trim());
    if (sourceType) sp.set('sourceType', sourceType);
    if (severity) sp.set('severity', severity);
    try { setData(await api.get(`/audit?${sp.toString()}`)); }
    catch (e: any) { setErr(e.message); }
  }
  useEffect(() => { load(page); }, [page, sourceType, severity]);

  if (err && !data) return <ErrorBlock message={err} onRetry={() => load(page)} />;
  if (!data) return <LoadingBlock />;

  return (
    <div>
      <PageHeader
        title="Nhật ký hệ thống"
        desc="Lưu vết bất biến (immutable trigger) mọi hành động quản trị (admin_actions + audit_logs với dữ liệu trước/sau)."
        actions={
          <button class="adm-btn" onClick={async () => {
            const exp = await api.get('/export/audit');
            downloadJson('realm-audit-logs.json', exp);
          }}><Icon name="download" size={15} /> Xuất JSON</button>
        }
      />

      <div class="adm-card">
        <div class="adm-toolbar">
          <input class="adm-input" placeholder="Tìm action, admin, mã đối tượng..." value={q} onInput={e => setQ((e.target as HTMLInputElement).value)} onKeyDown={e => { if (e.key === 'Enter') { setPage(1); load(1); } }} />
          <button class="adm-btn sm" onClick={() => { setPage(1); load(1); }}><Icon name="search" size={14} /> Tìm</button>
          <select class="adm-select" value={sourceType} onChange={e => { setSourceType((e.target as HTMLSelectElement).value); setPage(1); }}>
            <option value="">Tất cả nguồn</option>
            <option value="admin">Thao tác Admin</option>
            <option value="system">Sự kiện người chơi / Auth</option>
          </select>
          <select class="adm-select" value={severity} onChange={e => { setSeverity((e.target as HTMLSelectElement).value); setPage(1); }}>
            <option value="">Mọi mức độ</option>
            <option value="info">Info</option>
            <option value="warning">Warning</option>
            <option value="critical">Critical</option>
          </select>
        </div>

        {data.items.length === 0 ? <EmptyState /> : (
          <>
            <div class="adm-table-wrap">
              <table class="adm-table">
                <thead><tr><th>Thời gian</th><th>Người thực hiện</th><th>Hành động</th><th>Đối tượng</th><th>IP</th><th class="right">Chi tiết</th></tr></thead>
                <tbody>
                  {data.items.map((a: any) => {
                    let sev = '';
                    try { sev = JSON.parse(a.data || '{}').severity ?? ''; } catch {}
                    return (
                      <tr key={a.id}>
                        <td style="font-size:12px;color:var(--muted);white-space:nowrap;">{fmtDate(a.createdAt)}</td>
                        <td><b>{a.actor ?? 'Hệ thống'}</b></td>
                        <td>
                          <span class="mono" style="font-size:12px;">{a.action}</span>
                          {sev && <span style="margin-left:6px;"><StatusBadge tone={sev === 'critical' ? 'danger' : sev === 'warning' ? 'warning' : 'info'}>{sev}</StatusBadge></span>}
                        </td>
                        <td style="font-size:12px;">{a.entityType}: <span class="mono">{a.entityId ?? '—'}</span></td>
                        <td class="mono" style="font-size:11px;color:var(--muted);">{a.ip ?? '—'}</td>
                        <td class="right"><button class="adm-btn sm" onClick={() => setPicked(a)}>JSON</button></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pager page={data.meta.page} limit={data.meta.limit} total={data.meta.total} onPage={setPage} />
          </>
        )}
      </div>

      {picked && (
        <Drawer title={`Log #${picked.id} — ${picked.action}`} onClose={() => setPicked(null)}>
          <dl class="adm-kv">
            <dt>Người thực hiện</dt><dd>{picked.actor ?? 'Hệ thống'}</dd>
            <dt>Thời gian</dt><dd>{fmtDate(picked.createdAt)}</dd>
            <dt>Đối tượng</dt><dd>{picked.entityType} / <span class="mono">{picked.entityId}</span></dd>
            <dt>IP</dt><dd class="mono">{picked.ip ?? '—'}</dd>
          </dl>
          <div>
            <b style="display:block;font-size:12px;margin-bottom:6px;">Payload (trước / sau / lý do):</b>
            <pre class="adm-pre">{(() => { try { return JSON.stringify(JSON.parse(picked.data || '{}'), null, 2); } catch { return picked.data; } })()}</pre>
          </div>
        </Drawer>
      )}
    </div>
  );
}

export function RolesPage({ api }: { api: AdminApi }) {
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState('');
  useEffect(() => { api.get('/roles').then(setData).catch(e => setErr(e.message)); }, []);
  if (err && !data) return <ErrorBlock message={err} />;
  if (!data) return <LoadingBlock />;

  return (
    <div>
      <PageHeader
        title="Phân quyền Admin (RBAC)"
        desc="Ma trận quyền hạn được kiểm tra trực tiếp trên Backend PostgreSQL ở mỗi yêu cầu API (không chỉ ẩn nút ở giao diện)."
      />
      <div class="adm-card">
        <div class="adm-table-wrap">
          <table class="adm-table">
            <thead><tr><th>Mã vai trò</th><th>Mô tả</th><th class="right">Số tài khoản</th><th>Phạm vi quyền (Scopes)</th></tr></thead>
            <tbody>
              {data.roles.map((r: any) => (
                <tr key={r.code}>
                  <td class="mono"><b>{r.code}</b></td>
                  <td>{r.description}</td>
                  <td class="right num"><b>{r.users}</b></td>
                  <td>
                    {r.scopes.length === 0 ? <span style="font-size:12px;color:var(--muted);">Không có quyền Admin</span> : (
                      <div style="display:flex;flex-wrap:wrap;gap:4px;">
                        {r.scopes.length === data.allScopes.length
                          ? <StatusBadge tone="primary">Toàn quyền ({r.scopes.length} scopes)</StatusBadge>
                          : r.scopes.map((s: string) => <StatusBadge key={s} tone="neutral">{s}</StatusBadge>)}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function SettingsPage({ api, canWrite, onToast }: { api: AdminApi; canWrite: boolean; onToast: (tone: 'success' | 'error', text: string) => void }) {
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState('');
  const [edit, setEdit] = useState<any>(null);
  async function load() { setErr(''); try { setData(await api.get('/settings')); } catch (e: any) { setErr(e.message); } }
  useEffect(() => { load(); }, []);
  if (err && !data) return <ErrorBlock message={err} onRetry={load} />;
  if (!data) return <LoadingBlock />;

  const ig = data.integrity;
  return (
    <div>
      <PageHeader
        title="Cài đặt hệ thống & Toàn vẹn dữ liệu"
        desc="Cấu hình system_configs, kiểm tra tính toàn vẹn sổ cái kép và xuất báo cáo JSON."
        actions={
          <>
            <button class="adm-btn" onClick={async () => downloadJson('realm-wards.json', await api.get('/export/wards'))}><Icon name="download" size={14} /> Xuất phường</button>
            <button class="adm-btn" onClick={async () => downloadJson('realm-economy.json', await api.get('/export/economy'))}><Icon name="download" size={14} /> Xuất kinh tế</button>
          </>
        }
      />

      <div class="adm-grid-kpi">
        <KpiCard label="Trạng thái toàn vẹn" value={ig.healthy ? 'Khỏe mạnh' : 'Cần kiểm tra'} sub={`${ig.migrations} migration đã chạy`} icon="check" />
        <KpiCard label="Giao dịch lệch cân đối" value={fmtNum(ig.unbalancedTx)} sub="Kiểm tra sum(amount) = 0" icon="scale" />
        <KpiCard label="Ví/NH bị âm số dư" value={fmtNum(ig.negativeWallets)} sub="Ràng buộc ck_sufficient_funds" icon="wallet" />
        <KpiCard label="Phiên đăng nhập hoạt động" value={fmtNum(ig.activeSessions)} sub="Bảng user_sessions chưa thu hồi" icon="lock" />
      </div>

      <div class="adm-card">
        <div class="adm-card-head"><div><h2>Tham số hệ thống (system_configs)</h2></div></div>
        <div class="adm-table-wrap">
          <table class="adm-table">
            <thead><tr><th>Khóa (key)</th><th>Giá trị JSON</th><th>Mô tả</th><th>Cập nhật</th><th class="right">Thao tác</th></tr></thead>
            <tbody>
              {data.configs.map((c: any) => (
                <tr key={c.key}>
                  <td class="mono"><b>{c.key}</b></td>
                  <td class="mono" style="font-size:12px;">{c.value}</td>
                  <td style="font-size:12px;color:var(--muted);">{c.description}</td>
                  <td style="font-size:12px;color:var(--muted);">{fmtDate(c.updatedAt)}</td>
                  <td class="right">{canWrite && <button class="adm-btn sm" onClick={() => setEdit({ ...c })}>Sửa</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {edit && (
        <ReasonModal
          title={`Sửa cấu hình: ${edit.key}`}
          description={'Giá trị bắt buộc phải là JSON hợp lệ (ví dụ: "NOVA-01", 500000, true).'}
          danger
          confirmLabel="Lưu cấu hình"
          extra={
            <div style="display:grid;gap:10px;">
              <div class="adm-field"><label>Giá trị JSON</label><input class="adm-input mono" value={edit.value} onInput={e => setEdit({ ...edit, value: (e.target as HTMLInputElement).value })} /></div>
              <div class="adm-field"><label>Mô tả</label><input class="adm-input" value={edit.description} onInput={e => setEdit({ ...edit, description: (e.target as HTMLInputElement).value })} /></div>
            </div>
          }
          onCancel={() => setEdit(null)}
          onConfirm={async reason => {
            await api.patch(`/settings/${encodeURIComponent(edit.key)}`, { valueJson: edit.value, description: edit.description, reason });
            onToast('success', `Đã cập nhật cấu hình ${edit.key}.`);
            setEdit(null); load();
          }}
        />
      )}
    </div>
  );
}
