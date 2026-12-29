import { useEffect, useState } from 'preact/hooks';
import type { CourtMode } from '../../football/place';
import type { PlayedMatch } from '../../net/api';
import type { Inner } from './page';
import { Report } from './report';
import { dayOf, hourOf, MODE_WORDS } from './words';
import { Failed, Loading } from '../window/states';

/** The last matches; each opens with everything that happened. */
export function History({ api, id, info }: Inner) {
  const [list, setList] = useState<PlayedMatch[] | null>(null), [error, setError] = useState(''), [open, setOpen] = useState<string | null>(null); useEffect(() => { let live = true; api.matches(id).then(m => live && setList(m), e => live && setError((e as Error).message)); return () => { live = false; }; }, []);
  if (open) return <><button class="to-book" onClick={() => setOpen(null)}>Về lịch sử</button><Report api={api} id={id} match={open} /></>; if (!list) return error ? <Failed text={error} /> : <Loading />; if (!list.length) return <p>Bạn chưa đá trận nào. Đá xong một trận thì kết quả nằm ở đây.</p>;
  return <><dl class="career"><div><dt>Trận</dt><dd>{info.total.matches}</dd></div><div><dt>Thắng</dt><dd>{info.total.won}</dd></div><div><dt>Bàn</dt><dd>{info.total.goals}</dd></div><div><dt>Kiến tạo</dt><dd>{info.total.assists}</dd></div><div><dt>Cứu thua</dt><dd>{info.total.saves}</dd></div><div><dt>Xuất sắc</dt><dd>{info.total.best}</dd></div></dl><ul class="played">{list.map(m => { const how = m.winner < 0 ? 'draw' : m.winner === m.team ? 'won' : 'lost'; return <li key={m.id}><button class={how} onClick={() => setOpen(m.id)}><i>{{ draw: 'Hòa', won: 'Thắng', lost: 'Thua' }[how]}</i><b>{m.score[0]} : {m.score[1]}{m.spots[0] + m.spots[1] > 0 ? ` (${m.spots[0]}-${m.spots[1]})` : ''}</b><span>{MODE_WORDS[m.mode as CourtMode]?.[0]}<small>{hourOf(m.endedAt)} {dayOf(m.endedAt)}{m.goals ? `, ${m.goals} bàn` : ''}{m.assists ? `, ${m.assists} kiến tạo` : ''}{m.saves ? `, ${m.saves} cứu thua` : ''}{m.best ? ', xuất sắc nhất' : ''}</small></span></button></li>; })}</ul></>;
}
