import { useEffect, useState } from 'preact/hooks';
import type { AdminApi } from '../api';
import { ErrorBlock, fmtNum, LoadingBlock, PageHeader, ReasonModal } from '../components';
import { Icon } from '../icons';

const FAMILIES: Record<string, string> = { rau: 'Rau củ', qua: 'Cây ăn quả', congnghiep: 'Cây công nghiệp', quy: 'Cây quý hiếm' };
const rc = (cents: number) => `${fmtNum(cents / 100)} RC`;
type Edit = { path: string; title: string; fields: { key: string; label: string; money?: boolean }[]; values: Record<string, number> };

/** Prices, times and levels of the farm land. Changes count at once for everybody who is playing. */
export function FarmPage({ api, canWrite, onToast }: { api: AdminApi; canWrite: boolean; onToast: (tone: 'success' | 'error', text: string) => void }) {
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState('');
  const [edit, setEdit] = useState<Edit | null>(null);
  async function load() {
    try { setData(await api.get('/farm')); setErr(''); }
    catch (e: any) { setErr(e.message); }
  }
  useEffect(() => { load(); }, []);
  if (err && !data) return <ErrorBlock message={err} onRetry={load} />;
  if (!data) return <LoadingBlock />;

  const LEVEL = { key: 'minLevel', label: 'Cấp mở khóa' }, PRICE = { key: 'price', label: 'Giá (RC)', money: true }, MINUTES = { key: 'minutes', label: 'Thời gian (phút)' };
  const cell = (onClick: () => void) => <td class="right">{canWrite && <button class="adm-btn sm" onClick={onClick}>Sửa</button>}</td>;
  return (
    <div>
      <PageHeader
        title="Nông trại"
        desc="Giá đất, giá hạt giống, giá nông sản, thời gian lớn và cấp mở khóa. Thay đổi có hiệu lực ngay, đất và cây đã có không bị ảnh hưởng."
        actions={<button class="adm-btn" onClick={load}><Icon name="refresh" size={15} /> Làm mới</button>}
      />
      <p>{fmtNum(data.totals.farms)}/{fmtNum(data.estates)} nông trại đã có chủ, {fmtNum(data.totals.plots)} khu đất đã bán, {fmtNum(data.totals.planted)} ô đang trồng. Chợ đã trả {rc(Number(data.totals.sold))} trong 24 giờ qua.</p>

      <div class="adm-card" style="margin-bottom:18px;">
        <div class="adm-card-head"><div><h2>Giá đất</h2><small>Người mới luôn nhận khu khởi đầu miễn phí</small></div></div>
        <div class="adm-table-wrap"><table class="adm-table"><thead><tr><th>Loại đất</th><th class="right">Giá</th><th class="right">Cấp</th><th class="right">Thao tác</th></tr></thead>
          <tbody>{data.land.map((l: any) => <tr key={l.kind}><td><b>{l.name}</b></td><td class="right num">{rc(l.price)}</td><td class="right num">{l.minLevel}</td>{cell(() => setEdit({ path: `/farm/land/${l.kind}`, title: l.name, fields: [PRICE, LEVEL], values: { price: l.price, minLevel: l.minLevel } }))}</tr>)}</tbody></table></div>
      </div>

      <div class="adm-card" style="margin-bottom:18px;">
        <div class="adm-card-head"><div><h2>Cây trồng ({data.crops.length})</h2><small>Giá bán là giá một phần loại thường; loại tốt nhân 1,2 và hảo hạng nhân 1,5</small></div></div>
        <div class="adm-table-wrap"><table class="adm-table"><thead><tr><th>Cây</th><th>Nhóm</th><th class="right">Cấp</th><th class="right">Hạt giống</th><th class="right">Giá bán</th><th class="right">Thời gian lớn</th><th class="right">Sản lượng</th><th class="right">Số lứa</th><th class="right">Thao tác</th></tr></thead>
          <tbody>{data.crops.map((c: any) => <tr key={c.code}><td><b>{c.name}</b></td><td>{FAMILIES[c.family]}</td><td class="right num">{c.minLevel}</td><td class="right num">{rc(c.seedPrice)}</td><td class="right num">{rc(c.price)}</td><td class="right num">{fmtNum(c.minutes)} phút</td><td class="right num">{c.least}–{c.most}</td><td class="right num">{c.harvests}</td>{cell(() => setEdit({ path: `/farm/crops/${c.code}`, title: c.name, fields: [{ key: 'seedPrice', label: 'Giá hạt (RC)', money: true }, PRICE, MINUTES, LEVEL], values: { seedPrice: c.seedPrice, price: c.price, minutes: c.minutes, minLevel: c.minLevel } }))}</tr>)}</tbody></table></div>
      </div>

      <div class="adm-card">
        <div class="adm-card-head"><div><h2>Công trình</h2><small>Giá và thời gian xây từng cấp</small></div></div>
        <div class="adm-table-wrap"><table class="adm-table"><thead><tr><th>Công trình</th><th class="right">Cấp công trình</th><th class="right">Giá</th><th class="right">Thời gian</th><th class="right">Cấp nông nghiệp</th><th class="right">Thao tác</th></tr></thead>
          <tbody>{data.works.map((w: any) => <tr key={`${w.kind} ${w.level}`}><td><b>{w.name}</b></td><td class="right num">{w.level}</td><td class="right num">{rc(w.price)}</td><td class="right num">{fmtNum(w.minutes)} phút</td><td class="right num">{w.minLevel}</td>{cell(() => setEdit({ path: `/farm/works/${w.kind}/${w.level}`, title: `${w.name} cấp ${w.level}`, fields: [PRICE, MINUTES, LEVEL], values: { price: w.price, minutes: w.minutes, minLevel: w.minLevel } }))}</tr>)}</tbody></table></div>
      </div>

      {edit && (
        <ReasonModal
          title={`Sửa ${edit.title}`}
          description="Giá mới áp dụng ngay cho mọi người chơi và được ghi vào nhật ký."
          confirmLabel="Lưu thay đổi"
          extra={<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">{edit.fields.map(f => <div class="adm-field" key={f.key}><label>{f.label}</label><input type="number" min={0} step={f.money ? 0.01 : 1} class="adm-input" value={f.money ? edit.values[f.key] / 100 : edit.values[f.key]} onChange={e => { const v = Number((e.target as HTMLInputElement).value); setEdit({ ...edit, values: { ...edit.values, [f.key]: Math.round(f.money ? v * 100 : v) } }); }} /></div>)}</div>}
          onCancel={() => setEdit(null)}
          onConfirm={async reason => { await api.patch(edit.path, { ...edit.values, reason }); onToast('success', `Đã cập nhật ${edit.title}.`); setEdit(null); await load(); }}
        />
      )}
    </div>
  );
}
