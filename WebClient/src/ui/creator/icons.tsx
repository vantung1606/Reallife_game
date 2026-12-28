import type { ComponentChildren } from 'preact';

/** Drawn with one round pen; a soft fill of the same color gives them body. */
const Icon = ({ children }: { children: ComponentChildren }) => <svg class="ic" viewBox="0 0 24 24" aria-hidden="true">{children}</svg>;
const ICONS = {
  gem: <><path class="f" d="M7.500 4.500h9l4 5.500-8.500 10L3.500 10z" /><path d="M3.500 10h17M9 10l3 10 3-10-3-5.500z" /></>, compare: <><path class="f" d="M12 4v16H5.500A1.500 1.500 0 0 1 4 18.500v-13A1.500 1.500 0 0 1 5.500 4z" /><path d="M12 4h6.500A1.500 1.500 0 0 1 20 5.500v13a1.500 1.500 0 0 1-1.500 1.500H12M12 2.500v19" /></>,
  face: <><circle class="f" cx="12" cy="12" r="8.6" /><path d="M9 10.4v1M15 10.4v1M8.8 14.6c1.8 1.9 4.6 1.9 6.4 0" /></>,
  hair: <><path class="f" d="M4.6 13.4C3.4 6.8 7.4 3.4 12 3.4s8.6 3.4 7.4 10c-.5 2.6.3 4.2 1 5.4-1.9.5-3.4-.2-4-1.6.4-2.4.2-4.7-.6-6.6-2 .6-5 .4-7.6-1.2-.3 2.6-.9 4-1.4 5.1-.2 1.7.3 2.9-.1 3.9-1.5.2-2.5-.9-2.1-5z" /></>,
  outfit: <path class="f" d="M8.4 4 3.3 7l1.9 4 2-.9V20h9.600v-9.900l2 .9 1.9-4-5.1-3c-.6 1.7-1.9 2.6-3.6 2.600S9 5.7 8.4 4z" />,
  extra: <><path class="f" d="M5.6 14.500c0-4.8 2.5-8.3 6.4-8.300s6.4 3.5 6.4 8.300" /><path class="f" d="M2.8 16.200c2.6-1.7 5.7-2.3 9.2-2.300s6.6.6 9.2 2.300c-2.3 1.9-5.5 2.6-9.2 2.600s-6.9-.7-9.2-2.600z" /></>,
  body: <><circle class="f" cx="12" cy="6.200" r="3.200" /><path class="f" d="M7.2 20.500l1-5.3-2.3-2.400c.6-2 2.7-3 6.1-3s5.5 1 6.1 3l-2.3 2.4 1 5.300h-3l-1.8-4-1.8 4z" /></>,
  color: <><path class="f" d="M12 3.600c-5 0-8.6 3.7-8.6 8.4 0 4.8 3.7 8.4 8 8.4 1.9 0 2.3-1.3 1.7-2.4-.8-1.6.1-3 1.9-3h2.400c1.9 0 3.2-1.3 3.2-3.4 0-4.6-3.7-8-8.6-8z" /><path d="M8 9.200v.1M12.2 7.400v.1M16.2 9.600v.1M7.2 13.400v.1" stroke-width="2.800" /></>,
  undo: <path d="M8 5 4 9l4 4M4.5 9H14a5.5 5.5 0 0 1 0 11h-3.500" />, redo: <path d="m16 5 4 4-4 4M19.5 9H10a5.5 5.5 0 0 0 0 11h3.500" />,
  dice: <><rect class="f" x="4" y="4" width="16" height="16" rx="4.500" /><path d="M8.6 8.600v.1M15.4 8.600v.1M12 12v.1M8.6 15.400v.1M15.4 15.400v.1" stroke-width="2.800" /></>,
  reset: <><path d="M5 12a7 7 0 1 0 2.3-5.200" /><path d="M7.6 3.400v3.800h3.800" /></>, book: <path class="f" d="M6.5 4h11v16L12 16.4 6.5 20z" />,
  whole: <><circle class="f" cx="12" cy="5.600" r="2.600" /><path d="M12 8.600v6M7.8 11h8.400M12 14.6 9 20.400M12 14.600l3 5.800" /></>, near: <><path d="M4 8V5.500A1.5 1.5 0 0 1 5.5 4H8M16 4h2.500A1.5 1.5 0 0 1 20 5.500V8M20 16v2.500a1.5 1.5 0 0 1-1.5 1.500H16M8 20H5.500A1.5 1.5 0 0 1 4 18.500V16" /><circle class="f" cx="12" cy="12" r="4.600" /></>,
  turnL: <path d="M4 12c0-2.8 3.6-5 8-5s8 2.2 8 5-3.6 5-8 5H9M11.5 13.8 8.3 17l3.2 3.200" />, turnR: <path d="M20 12c0-2.8-3.6-5-8-5s-8 2.2-8 5 3.6 5 8 5h3M12.5 13.800l3.2 3.2-3.2 3.200" />, plus: <path d="M12 5.500v13M5.5 12h13" />, minus: <path d="M5.5 12h13" />,
  move: <><circle class="f" cx="14.500" cy="4.800" r="2.300" /><path d="m13 9-3.2 4.4 3.6 2.600L12.2 21M9.8 13.4 7.6 17H4.200M13 9l3.4 3 3.2-.8M13 9H9.200L7 11.800" /></>, mood: <><circle class="f" cx="12" cy="12" r="8.600" /><path d="M8 10.800c.5-.9 1.7-.9 2.2 0M13.8 10.800c.5-.9 1.7-.9 2.2 0M8.2 13.800h7.600c-.4 2.3-1.9 3.5-3.8 3.500s-3.4-1.2-3.8-3.500z" /></>,
  close: <path d="m6.5 6.5 11 11M17.5 6.500l-11 11" />, back: <path d="M14.5 5.5 8 12l6.5 6.500" />, check: <path d="m5 12.5 4.6 4.500L19 7.500" />, none: <><circle cx="12" cy="12" r="7.600" /><path d="m6.8 17.2 10.4-10.400" /></>, save: <><path class="f" d="M5 4.500h11l3 3v12H5z" /><path d="M8.5 4.700v4h6v-4M8.5 19.300v-5.500h7v5.500" /></>, bin: <path class="f" d="M6 8h12l-1 12H7zM4.5 8h15M9.5 8V5h5v3" />, coin: <><circle class="f" cx="12" cy="12" r="8" /><path d="M9.8 16V8h2.700a2.3 2.3 0 0 1 0 4.600H9.800M12.4 12.6 14.8 16" /></>
} as const;
export type IconName = keyof typeof ICONS;
export const Pic = ({ name }: { name: IconName }) => <Icon>{ICONS[name]}</Icon>;
