import { useEffect, useState } from 'preact/hooks';
import { type AdminApi, makeKey } from '../api';
import { LineAreaChart } from '../charts';
import { EmptyState, ErrorBlock, fmtDate, fmtNum, fmtRc, KpiCard, LoadingBlock, PageHeader, ReasonModal, StatusBadge } from '../components';
import { Icon } from '../icons';

export function EconomyPage({ api, canWrite, canTreasury, onToast }: {
  api: AdminApi; canWrite: boolean; canTreasury: boolean;
  onToast: (tone: 'success' | 'error', text: string) => void;
}) {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState('');
  const [editTax, setEditTax] = useState<any>(null);
  const [toggleBiz, setToggleBiz] = useState<any>(null);
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [deltaRc, setDeltaRc] = useState('1000');

  async function load(d = days) {
    setErr('');
    try { setData(await api.get(`/economy?days=${d}`)); }
    catch (e: any) { setErr(e.message); }
  }
  useEffect(() => { load(days); }, [days]);

  if (err && !data) return <ErrorBlock message={err} onRetry={() => load(days)} />;
  if (!data) return <LoadingBlock />;

  const treasury = data.accounts.find((a: any) => a.code === 'CITY_TREASURY')?.balance ?? 0;
  const reserve = data.accounts.find((a: any) => a.code === 'BANK_RESERVE')?.balance ?? 0;

  return (
    <div>
      <PageHeader
        title="Kinh tế & Tài chính"
        desc="Sổ cái kép (double-entry ledger), cung tiền hệ thống, thuế suất, doanh nghiệp người chơi và báo cáo ngân sách."
        actions={
          <>
            <div class="adm-seg">
              {[7, 30, 90].map(d => (
                <button key={d} class={days === d ? 'active' : ''} onClick={() => setDays(d)}>{d} ngày</button>
              ))}
            </div>
            {canTreasury && (
              <button class="adm-btn primary" onClick={() => setAdjustOpen(true)}><Icon name="wallet" size={15} /> Điều chỉnh ngân sách</button>
            )}
            <button class="adm-btn" onClick={() => load(days)}><Icon name="refresh" size={15} /> Làm mới</button>
          </>
        }
      />

      <div class="adm-grid-kpi">
        <KpiCard label="Ngân sách CITY_TREASURY" value={fmtRc(treasury)} sub={`Dự trữ NH: ${fmtRc(reserve)}`} icon="wallet" />
        <KpiCard label="Cung tiền đã phát hành" value={fmtRc(data.supply.issuedCents)} sub={`Trần: ${fmtRc(data.supply.capCents)}`} icon="scale" />
        <KpiCard label="Tiền trong dân (Ví / NH)" value={fmtRc(data.totals.playerCashTotal)} sub={`Gửi NH: ${fmtRc(data.totals.bankDepositTotal)}`} icon="users" />
        <KpiCard label="Kim cương & Nợ vay" value={`${fmtNum(data.totals.totalGems)} KC`} sub={`${data.loans.active} khoản vay · Dư nợ ${fmtRc(data.loans.totalOutstanding)}`} icon="dashboard" />
      </div>

      <div class="adm-grid-2">
        <div class="adm-card">
          <div class="adm-card-head"><div><h2>Biểu đồ ngân sách thành phố</h2><small>{days} ngày gần nhất từ city_days</small></div></div>
          <LineAreaChart data={data.history.map((h: any) => ({ x: `N${h.day}`, y: h.treasury / 100 }))} color="#059669" format={v => v >= 1_000_000 ? `${(v / 1_000_000).toFixed(3)}M` : `${fmtNum(Math.round(v))}`} />
        </div>
        <div class="adm-card">
          <div class="adm-card-head"><div><h2>Dòng tiền kho bạc theo nghiệp vụ</h2><small>Tổng hợp trực tiếp từ ledger_entries ({days} ngày)</small></div></div>
          {data.treasuryFlow.length === 0 ? <EmptyState title="Chưa có giao dịch kho bạc" /> : (
            <div class="adm-table-wrap">
              <table class="adm-table" style="min-width:420px;">
                <thead><tr><th>Loại giao dịch</th><th class="right">Số GD</th><th class="right">Thu vào</th><th class="right">Chi ra</th></tr></thead>
                <tbody>
                  {data.treasuryFlow.map((f: any) => (
                    <tr key={f.kind}>
                      <td class="mono">{f.kind}</td>
                      <td class="right num">{fmtNum(f.count)}</td>
                      <td class="right num" style="color:var(--success);">{fmtRc(f.inflow)}</td>
                      <td class="right num" style="color:var(--danger);">{fmtRc(f.outflow)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <div class="adm-card" style="margin-bottom:18px;">
        <div class="adm-card-head"><div><h2>Biểu thuế thành phố</h2><small>Mọi thay đổi thuế suất đều ghi nhật ký quản trị</small></div></div>
        <div class="adm-table-wrap">
          <table class="adm-table">
            <thead><tr><th>Mã</th><th>Tên loại thuế</th><th class="right">Thuế suất</th><th>Cập nhật lúc</th><th class="right">Thao tác</th></tr></thead>
            <tbody>
              {data.taxes.map((t: any) => (
                <tr key={t.code}>
                  <td class="mono"><b>{t.code}</b></td>
                  <td>{t.name}</td>
                  <td class="right num"><b>{(t.rateBps / 100).toFixed(2)}%</b></td>
                  <td style="font-size:12px;color:var(--muted);">{fmtDate(t.updatedAt)}</td>
                  <td class="right">{canWrite && <button class="adm-btn sm" onClick={() => setEditTax({ ...t, pct: String(t.rateBps / 100) })}>Điều chỉnh</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div class="adm-card">
        <div class="adm-card-head"><div><h2>Doanh nghiệp & Cửa hàng ({data.businesses.length})</h2><small>Nguồn: bảng businesses + business_days</small></div></div>
        {data.businesses.length === 0 ? <EmptyState title="Chưa có doanh nghiệp người chơi nào" /> : (
          <div class="adm-table-wrap">
            <table class="adm-table">
              <thead><tr><th>Doanh nghiệp</th><th>Chủ</th><th>Ngành / Lô</th><th class="right">Quỹ</th><th class="right">Doanh thu</th><th class="right">Chi phí</th><th>Trạng thái</th><th class="right">Thao tác</th></tr></thead>
              <tbody>
                {data.businesses.map((b: any) => (
                  <tr key={b.id}>
                    <td><b>{b.name}</b><div style="font-size:11px;color:var(--muted);">{b.staff} NV</div></td>
                    <td>{b.ownerName ?? '—'}</td>
                    <td>{b.style}<div class="mono" style="font-size:11px;color:var(--muted);">{b.parcelCode ?? '—'}</div></td>
                    <td class="right num">{fmtRc(b.balance)}</td>
                    <td class="right num" style="color:var(--success);">{fmtRc(b.totalRevenue)}</td>
                    <td class="right num">{fmtRc(b.totalCost)}</td>
                    <td>
                      <StatusBadge tone={b.status === 'active' ? 'success' : b.status === 'suspended' ? 'warning' : 'neutral'}>
                        {b.status === 'active' ? 'Hoạt động' : b.status === 'suspended' ? 'Tạm ngưng' : 'Đã đóng'}
                      </StatusBadge>
                    </td>
                    <td class="right">
                      {canWrite && b.status !== 'closed' && (
                        <button class="adm-btn sm" onClick={() => setToggleBiz(b)}>
                          {b.status === 'active' ? 'Tạm ngưng' : 'Mở lại'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editTax && (
        <ReasonModal
          title={`Điều chỉnh ${editTax.name}`}
          description="Thuế suất hợp lệ từ 0% đến 50%."
          confirmLabel="Cập nhật thuế"
          extra={
            <div class="adm-field">
              <label>Thuế suất mới (%)</label>
              <input type="number" step="0.1" min="0" max="50" class="adm-input" value={editTax.pct} onInput={e => setEditTax({ ...editTax, pct: (e.target as HTMLInputElement).value })} />
            </div>
          }
          onCancel={() => setEditTax(null)}
          onConfirm={async reason => {
            const bps = Math.round(Number(editTax.pct) * 100);
            await api.patch(`/taxes/${editTax.code}`, { rateBps: bps, reason });
            onToast('success', `Đã đổi ${editTax.name} thành ${(bps / 100).toFixed(2)}%.`);
            setEditTax(null); load(days);
          }}
        />
      )}

      {toggleBiz && (
        <ReasonModal
          title={`${toggleBiz.status === 'active' ? 'Tạm ngưng' : 'Khôi phục'} ${toggleBiz.name}`}
          description="Thay đổi trạng thái kinh doanh của cửa hàng và ghi nhận vào nhật ký."
          danger={toggleBiz.status === 'active'}
          onCancel={() => setToggleBiz(null)}
          onConfirm={async reason => {
            const next = toggleBiz.status === 'active' ? 'suspended' : 'active';
            await api.patch(`/businesses/${toggleBiz.id}/status`, { status: next, reason });
            onToast('success', `Đã chuyển ${toggleBiz.name} sang ${next}.`);
            setToggleBiz(null); load(days);
          }}
        />
      )}

      {adjustOpen && (
        <ReasonModal
          title="Điều chỉnh ngân sách thành phố (Bút toán kép)"
          description="Giao dịch ghi qua ISSUANCE ↔ CITY_TREASURY với Idempotency-Key chống gửi lặp. Số dương để cộng thêm, số âm để khấu trừ."
          danger={Number(deltaRc) < 0}
          confirmLabel="Ghi sổ cái"
          extra={
            <div class="adm-field">
              <label>Số tiền điều chỉnh (RC)</label>
              <input type="number" step="1" class="adm-input" value={deltaRc} onInput={e => setDeltaRc((e.target as HTMLInputElement).value)} />
              <small>Tương ứng {fmtRc(Math.round(Number(deltaRc || 0) * 100))}</small>
            </div>
          }
          onCancel={() => setAdjustOpen(false)}
          onConfirm={async reason => {
            const cents = Math.round(Number(deltaRc) * 100);
            await api.post('/treasury/adjust', { amountCents: cents, reason }, makeKey('treasury'));
            onToast('success', `Đã ghi bút toán điều chỉnh ${fmtRc(cents)}.`);
            setAdjustOpen(false); load(days);
          }}
        />
      )}
    </div>
  );
}

