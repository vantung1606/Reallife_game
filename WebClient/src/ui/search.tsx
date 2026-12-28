import { useEffect, useState } from 'preact/hooks';
import { money, type Api, type Parcel } from '../net/api';
import { Empty } from './window/states';

/** Finds an address by number, street or name. */
export function Search({ api, onPick }: { api: Api; onPick: (p: Parcel) => void }) {
  const [query, setQuery] = useState(''), [page, setPage] = useState(1), [found, setFound] = useState<{ data: Parcel[]; total: number } | null>(null), [error, setError] = useState('');
  useEffect(() => { if (query.trim().length < 2) { setFound(null); return; } let live = true; const t = setTimeout(() => api.search(query.trim(), page).then(r => { if (live) { setFound(r); setError(''); } }, e => live && setError(e.message)), 250); return () => { live = false; clearTimeout(t); }; }, [query, page]);
  return <><input autofocus type="search" placeholder="Số nhà, tên đường, bệnh viện…" value={query} onInput={e => { setQuery(e.currentTarget.value); setPage(1); }} />{error && <p class="error">{error}</p>}{found && (found.data.length ? <><ul class="rows">{found.data.map(p => <li key={p.parcelId}><button onClick={() => onPick(p)}><span>{p.placeName ?? p.address.split(',').slice(0, 1)}<small>{p.address}</small></span>{p.listing && <b>{money(p.listing.price)}</b>}</button></li>)}</ul><div class="pages"><button disabled={page === 1} onClick={() => setPage(page - 1)}>Trước</button><span>{page} / {Math.ceil(found.total / 8)}</span><button disabled={page * 8 >= found.total} onClick={() => setPage(page + 1)}>Sau</button></div></> : <Empty>Không có địa chỉ nào khớp. Thử tên đường ngắn hơn.</Empty>)}</>;
}
