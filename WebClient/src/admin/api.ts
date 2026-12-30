const KEY = 'realm.session';

export class AdminApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
}

interface Tokens { accessToken: string; refreshToken: string }

export interface AdminMe {
  account: { id: string; username: string; email: string; displayName: string };
  roles: string[];
  scopes: string[];
  city: { name: string; code: string };
  serverTime: string;
}

const MESSAGES: Record<string, string> = {
  invalid_credentials: 'Sai tên đăng nhập hoặc mật khẩu.',
  unauthorized: 'Phiên đăng nhập đã hết hạn.',
  invalid_session: 'Phiên đăng nhập không còn hợp lệ. Hãy đăng nhập lại.',
  forbidden: 'Bạn không có quyền thực hiện thao tác này.',
  account_disabled: 'Tài khoản này đã bị tạm ngưng hoặc khóa.',
  rate_limited: 'Thao tác quá nhanh. Chờ một phút rồi thử lại.',
  offline: 'Không kết nối được máy chủ API.'
};

let lockTail: Promise<unknown> = Promise.resolve();
/** Falls back to an in-memory promise queue when navigator.locks is unavailable (in-app WebViews, HTTP LAN). */
function withSessionLock<T>(fn: () => Promise<T>): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.locks?.request) {
    return navigator.locks.request('realm-session', fn) as Promise<T>;
  }
  const next = lockTail.then(fn, fn);
  lockTail = next.catch(() => {});
  return next;
}

export class AdminApi {
  private access = '';
  private renewing: Promise<boolean> | null = null;
  onSignedOut: () => void = () => {};

  private async send(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    let r: Response;
    try {
      r = await fetch(`/api/v1${path}`, {
        method,
        headers: {
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
          ...(this.access ? { Authorization: `Bearer ${this.access}` } : {}),
          ...headers
        },
        body: body === undefined ? undefined : JSON.stringify(body)
      });
    } catch {
      throw new AdminApiError(0, 'offline', MESSAGES.offline);
    }
    const json = await r.json().catch(() => null);
    if (!json) throw new AdminApiError(r.status, 'offline', MESSAGES.offline);
    return { status: r.status, json: json as { success: boolean; data: unknown; error: { code: string; message: string } | null } };
  }

  private async call<T>(method: string, path: string, body?: unknown, headers?: Record<string, string>): Promise<T> {
    let r = await this.send(method, path, body, headers);
    if (r.status === 401 && !path.startsWith('/auth/') && await this.renew()) {
      r = await this.send(method, path, body, headers);
    }
    if (!r.json.success) {
      const e = r.json.error ?? { code: 'error', message: 'Lỗi không xác định.' };
      if (r.status === 401 && !path.startsWith('/auth/')) {
        this.forget();
        this.onSignedOut();
      }
      throw new AdminApiError(r.status, e.code, MESSAGES[e.code] ?? e.message);
    }
    return r.json.data as T;
  }

  private accept(t: Tokens) {
    this.access = t.accessToken;
    localStorage.setItem(KEY, t.refreshToken);
  }
  private forget() {
    this.access = '';
    localStorage.removeItem(KEY);
  }

  private renew(): Promise<boolean> {
    return this.renewing ??= withSessionLock(async () => {
      const refreshToken = localStorage.getItem(KEY);
      if (!refreshToken) return false;
      const r = await this.send('POST', '/auth/refresh', { refreshToken });
      if (!r.json.success) {
        if (r.status === 401 || r.status === 403) this.forget();
        return false;
      }
      this.accept(r.json.data as Tokens);
      return true;
    }).finally(() => { this.renewing = null; });
  }

  async resume(): Promise<boolean> {
    if (!localStorage.getItem(KEY)) return false;
    return this.renew();
  }
  async login(identifier: string, password: string) {
    const tokens = await this.call<Tokens>('POST', '/auth/login', { identifier, password });
    this.accept(tokens);
  }
  async logout() {
    try { await this.call('POST', '/auth/logout'); } finally { this.forget(); }
  }

  get = <T = any>(path: string) => this.call<T>('GET', `/admin${path}`);
  post = <T = any>(path: string, body: unknown, key?: string) =>
    this.call<T>('POST', `/admin${path}`, body, key ? { 'Idempotency-Key': key } : undefined);
  patch = <T = any>(path: string, body: unknown) => this.call<T>('PATCH', `/admin${path}`, body);
  put = <T = any>(path: string, body: unknown) => this.call<T>('PUT', `/admin${path}`, body);
  del = <T = any>(path: string) => this.call<T>('DELETE', `/admin${path}`);
}

export const makeKey = (prefix = 'adm') => `${prefix}-${crypto.randomUUID()}`;

