import type { ComponentChildren } from 'preact';

/** The three things a window can show instead of its contents. */
export const Loading = ({ children = 'Đang tải…' }: { children?: ComponentChildren }) => <div class="win-state loading" role="status"><i aria-hidden="true" /><p>{children}</p></div>;
export const Failed = ({ text, onRetry }: { text: string; onRetry?: () => void }) => <div class="win-state failed" role="alert"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4 3 20h18zM12 10v4.500M12 17.300h.01" /></svg><p class="error">{text}</p>{onRetry && <button onClick={onRetry}>Thử lại</button>}</div>;
export const Empty = ({ children }: { children: ComponentChildren }) => <div class="win-state empty"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13l3-8h10l3 8v6H4zM4 13h5l1.500 2.500h3L15 13h5" /></svg><p>{children}</p></div>;
