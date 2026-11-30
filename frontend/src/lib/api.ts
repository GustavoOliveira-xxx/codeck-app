// Cliente HTTP da API (mesma origem). Envia o token CSRF (double-submit) em métodos que alteram estado.
export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details: string[] = []) {
    super(message);
  }
}

function csrf(): string {
  const m = document.cookie.match(/(?:^|;\s*)codeck_csrf=([^;]+)/);
  return m ? decodeURIComponent(m[1]) : '';
}

async function ensureCsrf(signal?: AbortSignal) {
  if (!csrf()) await fetch('/api/auth/me', { credentials: 'same-origin', signal });
}

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  const method = opts.method || 'GET';
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (method !== 'GET') {
    await ensureCsrf(opts.signal);
    headers['X-CSRF-Token'] = csrf();
  }
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  let res: Response;
  try {
    res = await fetch(path, { method, headers, credentials: 'same-origin', body: opts.body === undefined ? undefined : JSON.stringify(opts.body), signal: opts.signal });
  } catch (e) {
    throw new ApiError(0, 'network', 'offline');
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  const data = text ? safeJson(text) : undefined;
  if (!res.ok) {
    throw new ApiError(res.status, data?.error || 'http_' + res.status, data?.message || res.statusText, data?.details || []);
  }
  return data as T;
}

function safeJson(t: string) {
  try { return JSON.parse(t); } catch { return undefined; }
}

export const isOfflineError = (e: unknown) => e instanceof ApiError && (e.status === 0 || e.status >= 502);
