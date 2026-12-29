import { useState } from 'preact/hooks';

/** Five digits to find a room by, also a locked one. */
export function FindRoom({ onFind }: { onFind: (code: string) => void }) {
  const [text, setText] = useState(''), go = (e: Event) => { e.preventDefault(); if (text.length === 5) { onFind(text); setText(''); } };
  return <form class="find-room" onSubmit={go}><input inputMode="numeric" autocomplete="off" maxLength={5} placeholder="Nhập mã phòng" aria-label="Mã phòng" value={text} onInput={e => setText(e.currentTarget.value.replace(/\D/g, '').slice(0, 5))} /><button class="primary" disabled={text.length !== 5}>Vào phòng</button></form>;
}
/** The number of the own room, large enough to read out, and copied with one press. */
export function RoomCode({ code }: { code: string }) {
  const [done, setDone] = useState(false), copy = async () => { try { await navigator.clipboard.writeText(code); setDone(true); setTimeout(() => setDone(false), 1800); } catch { /* it can still be read out */ } };
  return <div class="room-code"><span>Mã phòng</span><b>{code}</b><button type="button" onClick={() => void copy()}>{done ? 'Đã chép' : 'Chép mã'}</button></div>;
}
