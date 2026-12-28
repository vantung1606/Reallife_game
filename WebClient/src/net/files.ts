/** Waits between the tries for one file. A phone that changes from wifi to its own network is back within seconds. */
const PAUSES = [600, 1800, 4500];
declare const __ASSETS__: Record<string, string>;
/** The address of a file of the game with the mark of its content, so that nobody gets an older one from a cache. */
export function marked(url: string): string { const all = typeof __ASSETS__ === 'undefined' ? {} : __ASSETS__, mark = all[url] ?? (url.startsWith('/assets/chibi/') ? all['/assets/chibi/'] : undefined); return mark ? `${url}?v=${mark}` : url; }
const wait = (ms: number) => new Promise<void>(done => setTimeout(done, ms));
/** Loads a file of the game, trying again when the connection or the server falters. A file that does not exist is not asked for twice. */
export async function load(url: string, get: (url: string) => Promise<Response> = u => fetch(u), pause = wait): Promise<Response> {
  for (let n = 0; ; n++) {
    let r: Response | null = null; try { r = await get(marked(url)); } catch { /* no connection; decided below */ }
    if (r?.ok) return r; if (n === PAUSES.length || (r && r.status < 500 && r.status !== 408 && r.status !== 429)) throw new Error(r ? `Máy chủ không gửi được ${url.split('/').pop()} (${r.status}).` : 'Mất kết nối khi đang tải.');
    await pause(PAUSES[n]);
  }
}
