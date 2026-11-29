import { api, isOfflineError } from './api';
import { dequeue, markFailed, queued } from './offline';

export type SyncState = { online: boolean; pending: number; status: 'idle' | 'syncing' | 'done' | 'failed' };
type Listener = (s: SyncState) => void;

let state: SyncState = { online: typeof navigator === 'undefined' ? true : navigator.onLine, pending: 0, status: 'idle' };
const listeners = new Set<Listener>();
let account: string | null = null;
let running = false;

function emit(patch: Partial<SyncState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l(state));
}

export function subscribeSync(l: Listener) {
  listeners.add(l);
  l(state);
  return () => { listeners.delete(l); };
}

export function setOnline(online: boolean) { emit({ online }); }

export async function refreshPending() {
  if (!account) return emit({ pending: 0 });
  const q = await queued(account);
  emit({ pending: q.filter((e) => e.status === 'pending').length });
}

/** Envia a fila da conta em lotes idempotentes; cada evento recebe seu próprio resultado. */
export async function flush(): Promise<void> {
  if (!account || running) return;
  const acc = account;
  const events = (await queued(acc)).filter((e) => e.status === 'pending');
  if (!events.length) { emit({ pending: 0 }); return; }
  running = true;
  emit({ status: 'syncing' });
  try {
    for (let i = 0; i < events.length; i += 100) {
      const batch = events.slice(i, i + 100);
      const res = await api<{ results: { clientEventId: string; ok: boolean; error?: string; retryable?: boolean }[] }>('/api/sync', {
        method: 'POST',
        body: { accountId: acc, events: batch.map(({ status: _s, queuedAt: _q, error: _e, ...ev }) => ev) },
      });
      const done: string[] = [];
      for (const r of res.results) {
        if (r.ok) done.push(r.clientEventId);
        else if (!r.retryable) await markFailed(acc, r.clientEventId, r.error || 'error');
      }
      await dequeue(acc, done);
    }
    emit({ status: 'done', online: true });
  } catch (e) {
    emit({ status: 'failed', online: !isOfflineError(e) });
  } finally {
    running = false;
    await refreshPending();
  }
}

let timer: number | undefined;

export function startSync(acc: string | null) {
  account = acc;
  if (timer) window.clearInterval(timer);
  if (!acc) { emit({ pending: 0, status: 'idle' }); return; }
  refreshPending().then(flush);
  timer = window.setInterval(() => { if (state.pending > 0 && navigator.onLine) flush(); }, 30_000);
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => { setOnline(true); flush(); });
  window.addEventListener('offline', () => setOnline(false));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') flush(); });
  navigator.serviceWorker?.addEventListener('message', (e) => { if (e.data?.type === 'codeck-sync') flush(); });
}
