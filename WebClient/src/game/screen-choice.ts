/** The whole screen for the city: no address bar, and the phone lying on its side while playing. */
export interface ScreenChoice { full: boolean; lying: boolean }
export const DEFAULT_SCREEN: ScreenChoice = { full: true, lying: true };
export function readScreen(text: string | null): ScreenChoice { try { const s = JSON.parse(text ?? 'null') as Partial<ScreenChoice> | null; return { full: s?.full !== false, lying: s?.lying !== false }; } catch { return DEFAULT_SCREEN; } }
/** Whether a tap should bring the whole screen. `left` = the player closed it themselves, so a tap must not bring it back. */
export const tapFills = (s: { choice: ScreenChoice; finger: boolean; able: boolean; full: boolean; left: boolean; typing: boolean }) => s.choice.full && s.finger && s.able && !s.full && !s.left && !s.typing;
