import { useEffect, useRef, useState } from 'preact/hooks';
import { ApiError, money, type Api, type Bank as Account, type Wallet } from '../net/api';
import { Credit } from './community';
import { Empty, Failed, Loading } from './window/states';

const WAYS = [['deposit', 'Gửi tiền'], ['withdraw', 'Rút tiền'], ['transfer', 'Chuyển khoản'], ['credit', 'Tiết kiệm, vay']] as const;
/** Everything shown here is what the server's ledger says; the forms only ask it to move money. */
export function Bank({ api, id, wallet, onChange, onCash }: { /** The player looks at where the cash went. */ onCash: () => void; api: Api; id: string; wallet: Wallet | null; onChange: () => void | Promise<void> }) {
  const [account, setAccount] = useState<Account | null>(null), [way, setWay] = useState<(typeof WAYS)[number][0]>('deposit'), [error, setError] = useState(''), [note, setNote] = useState(''), [busy, setBusy] = useState(false), [book, setBook] = useState<'bank' | 'cash'>('bank'), [more, setMore] = useState(true), key = useRef(crypto.randomUUID());
  const load = () => api.bank(id).then(a => { setAccount(a); setMore(a.entries.length === 50); }, e => setError(e.message)); useEffect(() => { void load(); }, [wallet?.balance]);
  // Without an answer the money may have moved, so a second try keeps the key and the server counts it once.
  const submit = async (e: Event) => {
    e.preventDefault(); const form = e.currentTarget as HTMLFormElement, f = new FormData(form), amount = Math.round(Number(f.get('amount')) * 100); setBusy(true); setError(''); setNote('');
    try { if (way === 'transfer') { const to = await api.transfer(id, String(f.get('to')), amount, String(f.get('note') ?? ''), key.current); setNote(`Đã chuyển ${money(amount)} cho ${to}.`); } else { await api.moveMoney(id, way === 'withdraw' ? 'withdraw' : 'deposit', amount, key.current); setNote(way === 'deposit' ? `Đã gửi ${money(amount)} vào tài khoản.` : `Đã rút ${money(amount)} tiền mặt.`); } key.current = crypto.randomUUID(); form.reset(); await Promise.all([load(), onChange()]); }
    catch (x) { setError((x as Error).message); if (!(x instanceof ApiError && x.status === 0)) key.current = crypto.randomUUID(); } finally { setBusy(false); }
  };
  if (!account) return error ? <Failed text={error} /> : <Loading />;
  const entries = book === 'bank' ? account.entries : wallet?.entries ?? [], older = async () => { const next = await api.bank(id, account.entries[account.entries.length - 1].id).catch(() => null); if (!next) return; setMore(next.entries.length === 50); setAccount({ ...account, entries: [...account.entries, ...next.entries] }); };
  return <>
    <div class="account"><small>Tài khoản</small><p class="big">{money(account.balance)}</p><p class="number">{account.accountNumber.replace(/(\d{4})(?=\d)/g, '$1 ')}</p></div>
    <dl class="sums"><dt>Tiền mặt</dt><dd>{wallet ? money(wallet.balance) : '…'}</dd><dt>Thu 7 ngày</dt><dd class="in">{money(account.week.income)}</dd><dt>Chi 7 ngày</dt><dd class="out">{money(account.week.spending)}</dd></dl>
    <div class="choice" role="radiogroup" aria-label="Giao dịch">{WAYS.map(([k, n]) => <button key={k} role="radio" aria-checked={way === k} onClick={() => { setWay(k); setError(''); setNote(''); key.current = crypto.randomUUID(); }}>{n}</button>)}</div>
    {way === 'credit' ? <Credit api={api} id={id} onChange={() => void onChange()} /> : <form class="pay" onSubmit={submit}>{way === 'transfer' && <><label>Số tài khoản nhận<input name="to" inputMode="numeric" autocomplete="off" required /></label><label>Lời nhắn<input name="note" maxLength={80} autocomplete="off" /></label></>}<label>Số tiền (RC)<input name="amount" type="number" min={1} step="0.01" required /></label><button class="primary" disabled={busy}>{WAYS.find(w => w[0] === way)![1]}</button></form>}
    {note && <p class="note" role="status">{note}</p>}{error && <p class="error" role="alert">{error}</p>}
    <div class="tabs" role="tablist">{([['bank', 'Tài khoản'], ['cash', 'Tiền mặt']] as const).map(([k, n]) => <button key={k} role="tab" aria-selected={book === k} onClick={() => { setBook(k); if (k === 'cash') onCash(); }}>{n}</button>)}</div>
    {entries.length ? <ul class="rows">{entries.map(e => <li key={e.id}><span>{e.description}<small>{new Date(e.createdAt).toLocaleString('vi-VN')}</small></span><b class={e.amount < 0 ? 'out' : 'in'}>{e.amount > 0 ? '+' : ''}{money(e.amount)}</b></li>)}</ul> : <Empty>Chưa có giao dịch nào.</Empty>}
    {book === 'bank' && more && entries.length > 0 && <button onClick={older}>Xem cũ hơn</button>}
  </>;
}
