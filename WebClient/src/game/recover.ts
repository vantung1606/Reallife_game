const KEY = 'realm.back', AGAIN = 60_000;
export interface Back { character: string; at: number }
/** What was left for the page that opens next. Notes from long ago count for nothing. */
export function readBack(text: string | null, now: number): Back | null {
  try { const b = JSON.parse(text ?? 'null') as Back | null; return b && typeof b.character === 'string' && b.character && typeof b.at === 'number' && now - b.at >= 0 && now - b.at < 10 * AGAIN ? { character: b.character, at: b.at } : null; } catch { return null; }
}
/**
 * The graphics chip was taken away, which phones do to pages in the background. The pictures of the city are only on that chip,
 * so the page is opened anew and the player continues where they were. Not twice within a minute: then something else is wrong.
 */
export function mayReopen(last: number | null, now: number) { return last === null || now - last > AGAIN; }
export function reopen(character: string): boolean {
  let last: number | null = null; try { last = Number(sessionStorage.getItem(KEY + '.last')) || null; if (!mayReopen(last, Date.now())) return false; sessionStorage.setItem(KEY + '.last', String(Date.now())); if (character) sessionStorage.setItem(KEY, JSON.stringify({ character, at: Date.now() })); } catch { return false; }
  const go = () => location.reload(); if (document.hidden) document.addEventListener('visibilitychange', () => { if (!document.hidden) go(); }, { once: true }); else setTimeout(go, 400); return true;
}
/** The character to continue with, once. */
export function takeBack(): string | null { try { const b = readBack(sessionStorage.getItem(KEY), Date.now()); sessionStorage.removeItem(KEY); return b?.character ?? null; } catch { return null; } }
