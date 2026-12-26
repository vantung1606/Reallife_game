import type { Game } from '../game/game';

/** The buttons of a lift, the top floor first. */
export function Lift({ game, onClose }: { game: Game; onClose: () => void }) {
  const r = game.room, floors = r?.storeys ?? []; if (!r || floors.length < 2) return <p>Hãy đứng trước cửa thang máy.</p>;
  return <div class="lift" role="group" aria-label="Chọn tầng">{floors.map((name, n) => ({ name, n })).reverse().map(({ name, n }) => <button key={n} class={n === r.floor ? 'here' : ''} disabled={n === (r.floor ?? 0)} onClick={() => { game.ride(n); onClose(); }}><b>{name === 'Sân thượng' ? '★' : n + 1}</b><span>{name}{n === (r.floor ?? 0) && <small>bạn đang ở đây</small>}</span></button>)}</div>;
}
