/** The page around the game on phones (shell.ts), or the game's own window everywhere else. Full screen, turning and the keyboard belong to it. */
const inShell = () => { try { return window !== parent && !!parent.document.getElementById('game'); } catch { return false; } };
export const framed = inShell();
/** Playing lies down, signing in stands. The page around the game turns it (shell.ts). */
export const lieDown = (on: boolean) => { if (!framed) return; outer.document.documentElement.dataset.lying = on ? '1' : ''; outer.dispatchEvent(new Event('resize')); };
export const outer = (framed ? parent : globalThis) as Window & typeof globalThis & { installOffer?: Event | null };
/** Whether the game is turned by the page because the device stands upright. */
export const turned = () => framed && outer.document.documentElement.dataset.upright === '1';
