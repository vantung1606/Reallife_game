import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { Icon } from './icons';

export const fmtNum = (n: number | null | undefined) => (n ?? 0).toLocaleString('vi-VN');
export const fmtRc = (cents: number | null | undefined) =>
  `${((cents ?? 0) / 100).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} RC`;
export const fmtPct = (v: number | null | undefined) => `${Math.round((v ?? 0) * 1000) / 10}%`;
export const fmtDate = (iso: string | null | undefined) => {
  if (!iso) return '—';
  try { return new Date(iso).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }); }
  catch { return iso; }
};
export const gameClockText = (minute: number) => {
  const m = ((Math.floor(minute) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

export const SVC_NAME: Record<string, string> = {
  power: 'Điện lực', water: 'Nước sạch', drainage: 'Thoát nước',
  waste: 'Thu gom rác', internet: 'Internet', lighting: 'Chiếu sáng',
  park: 'Công viên', school: 'Giáo dục', hospital: 'Y tế'
};

export function KpiCard({ label, value, sub, icon }: { label: string; value: string; sub?: string; icon: any }) {
  return (
    <div class="adm-kpi">
      <div class="adm-kpi-top">
        <span>{label}</span>
        <div class="adm-kpi-ic"><Icon name={icon} size={17} /></div>
      </div>
      <div class="adm-kpi-val">{value}</div>
      {sub && <div class="adm-kpi-sub">{sub}</div>}
    </div>
  );
}

export function StatusBadge({ tone = 'neutral', children }: { tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'primary'; children: ComponentChildren }) {
  return <span class={`adm-badge ${tone}`}>{children}</span>;
}

export function ProgressBar({ value }: { value: number }) {
  const pct = Math.max(0, Math.min(100, Math.round(value * 100)));
  const cls = pct >= 90 ? 'ok' : pct >= 65 ? 'warn' : 'bad';
  return (
    <div style="display:flex;align-items:center;gap:8px;min-width:104px;">
      <div class={`adm-bar ${cls}`} style="flex:1;"><i style={`width:${pct}%`} /></div>
      <span class="num" style="font-size:12px;font-weight:600;width:38px;text-align:right;">{pct}%</span>
    </div>
  );
}

export function LoadingBlock({ text = 'Đang tải dữ liệu thực từ máy chủ...' }: { text?: string }) {
  return (
    <div class="adm-card adm-state">
      <div class="adm-spin" />
      <span>{text}</span>
    </div>
  );
}

export function ErrorBlock({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div class="adm-card adm-state">
      <Icon name="alert" size={24} />
      <b>Không thể tải dữ liệu</b>
      <span>{message}</span>
      {onRetry && <button class="adm-btn sm" onClick={onRetry}><Icon name="refresh" size={14} /> Thử lại</button>}
    </div>
  );
}

export function EmptyState({ title = 'Chưa có dữ liệu', detail = 'Không tìm thấy bản ghi phù hợp với bộ lọc hiện tại.' }: { title?: string; detail?: string }) {
  return (
    <div class="adm-state">
      <Icon name="info" size={22} />
      <b>{title}</b>
      <span>{detail}</span>
    </div>
  );
}

export function UnsupportedBanner({ items, title = 'Giới hạn dữ liệu từ Backend hiện tại' }: { items: string[]; title?: string }) {
  if (!items || items.length === 0) return null;
  return (
    <div class="adm-banner warning">
      <Icon name="alert" size={18} />
      <div>
        <b>{title}</b>
        <div style="color:var(--text-2);font-size:12px;margin-top:2px;">
          Các mục sau chưa được backend mô phỏng nên giao diện ghi nhận trung thực thay vì hiển thị số liệu giả:{' '}
          {items.join(' · ')}.
        </div>
      </div>
    </div>
  );
}

export function PageHeader({ title, desc, actions }: { title: string; desc: string; actions?: ComponentChildren }) {
  return (
    <div class="adm-page-head">
      <div>
        <h1>{title}</h1>
        <p>{desc}</p>
      </div>
      {actions && <div class="adm-page-actions">{actions}</div>}
    </div>
  );
}

export function Pager({ page, limit, total, onPage }: { page: number; limit: number; total: number; onPage: (p: number) => void }) {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  return (
    <div class="adm-pager">
      <span class="num">Trang <b>{page}</b> / {totalPages} · Tổng {fmtNum(total)} bản ghi</span>
      <div style="display:flex;gap:6px;">
        <button class="adm-btn sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>Trước</button>
        <button class="adm-btn sm" disabled={page >= totalPages} onClick={() => onPage(page + 1)}>Sau</button>
      </div>
    </div>
  );
}

export function Drawer({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ComponentChildren; footer?: ComponentChildren }) {
  return (
    <div class="adm-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div class="adm-drawer" role="dialog" aria-label={title}>
        <div class="adm-panel-head">
          <h2>{title}</h2>
          <button class="adm-icon-btn" onClick={onClose} aria-label="Đóng"><Icon name="x" size={18} /></button>
        </div>
        <div class="adm-panel-body">{children}</div>
        {footer && <div class="adm-panel-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function ReasonModal({
  title, description, confirmLabel = 'Xác nhận thực hiện', danger = false,
  extra, onCancel, onConfirm
}: {
  title: string; description: string; confirmLabel?: string; danger?: boolean;
  extra?: ComponentChildren; onCancel: () => void; onConfirm: (reason: string) => Promise<void>;
}) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const valid = reason.trim().length >= 10;

  async function submit(e: Event) {
    e.preventDefault();
    if (!valid) { setErr('Vui lòng nhập lý do ít nhất 10 ký tự để ghi nhật ký quản trị.'); return; }
    setBusy(true); setErr('');
    try { await onConfirm(reason.trim()); }
    catch (ex: any) { setErr(ex?.message ?? 'Thao tác thất bại.'); }
    finally { setBusy(false); }
  }

  return (
    <div class="adm-overlay center" onClick={e => { if (e.target === e.currentTarget && !busy) onCancel(); }}>
      <form class="adm-modal" onSubmit={submit}>
        <div class="adm-panel-head">
          <h2>{title}</h2>
          <button type="button" class="adm-icon-btn" onClick={onCancel} disabled={busy}><Icon name="x" size={18} /></button>
        </div>
        <div class="adm-panel-body">
          <p style="color:var(--text-2);font-size:13px;">{description}</p>
          {extra}
          <div class="adm-field">
            <label>Lý do thao tác (bắt buộc ghi nhật ký) *</label>
            <textarea class="adm-textarea" value={reason} onInput={e => setReason((e.target as HTMLTextAreaElement).value)} placeholder="Ví dụ: Điều chỉnh theo phản ánh quá tải hạ tầng phường 1..." />
            <small>{reason.trim().length}/10 ký tự tối thiểu</small>
          </div>
          {err && <div class="adm-banner danger" style="margin:0;"><Icon name="alert" size={16} /><div>{err}</div></div>}
        </div>
        <div class="adm-panel-foot">
          <button type="button" class="adm-btn" onClick={onCancel} disabled={busy}>Hủy</button>
          <button type="submit" class={`adm-btn ${danger ? 'danger' : 'primary'}`} disabled={busy || !valid}>
            {busy ? 'Đang xử lý...' : confirmLabel}
          </button>
        </div>
      </form>
    </div>
  );
}

export interface ToastItem { id: number; tone: 'info' | 'success' | 'error'; text: string }
export function ToastHost({ items, onDismiss }: { items: ToastItem[]; onDismiss: (id: number) => void }) {
  if (items.length === 0) return null;
  return (
    <div class="adm-toasts">
      {items.map(t => (
        <div key={t.id} class={`adm-toast ${t.tone}`}>
          <span>{t.text}</span>
          <button class="adm-btn ghost sm" style="min-height:22px;padding:0 4px;" onClick={() => onDismiss(t.id)}><Icon name="x" size={14} /></button>
        </div>
      ))}
    </div>
  );
}

export function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}
