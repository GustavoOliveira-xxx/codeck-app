import { openDB, deleteDB, type IDBPDatabase } from 'idb';

// Armazenamento local por conta (isolamento: um banco IndexedDB por conta, apagado no logout).
// Separa o conteúdo baixado para prática (lessons, practice) da fila de eventos a sincronizar (queue).
// O progresso autoritativo continua no servidor.
const SCHEMA = 1;

export type QueuedEvent = {
  clientEventId: string;
  type: 'attempt' | 'session_complete';
  courseId?: string; courseVersion?: number; lessonId?: string; exerciseId?: string; answer?: unknown;
  sessionId?: string; hintsUsed?: number; durationMs?: number; occurredAt: string; timezone: string;
  status: 'pending' | 'failed'; error?: string; queuedAt: string;
};

// Conexões abertas por conta (fechadas ao descartar a conta, para não bloquear a exclusão do banco).
const opened = new Map<string, Promise<IDBPDatabase>>();
let current: string | null = null;

export function dbName(account: string) { return `codeck-${account}`; }

export function openAccount(account: string): Promise<IDBPDatabase> {
  current = account;
  const existing = opened.get(account);
  if (existing) return existing;
  const db = openDB(dbName(account), SCHEMA, {
    upgrade(d) {
      if (!d.objectStoreNames.contains('lessons')) d.createObjectStore('lessons');
      if (!d.objectStoreNames.contains('practice')) d.createObjectStore('practice');
      if (!d.objectStoreNames.contains('queue')) d.createObjectStore('queue', { keyPath: 'clientEventId' });
      if (!d.objectStoreNames.contains('meta')) d.createObjectStore('meta');
    },
  });
  opened.set(account, db);
  try { localStorage.setItem('codeck.lastAccount', account); } catch { /* ignora */ }
  return db;
}

export function activeAccount(): string | null { return current; }

/** Logout: descarta o cache de conteúdo e a fila (eventos já enviados ao servidor) desta conta no dispositivo. */
export async function discardAccount(account: string) {
  const db = opened.get(account);
  opened.delete(account);
  if (db) (await db).close();
  if (current === account) current = null;
  await deleteDB(dbName(account));
}

export async function cacheLesson(account: string, lesson: any) {
  const db = await openAccount(account);
  await db.put('lessons', { lesson, cachedAt: new Date().toISOString(), courseVersion: lesson.courseVersion }, lesson.id);
}

export async function cachedLesson(account: string, lessonId: string): Promise<any | null> {
  const db = await openAccount(account);
  const row = await db.get('lessons', lessonId);
  return row?.lesson ?? null;
}

export async function cachedLessons(account: string): Promise<any[]> {
  const db = await openAccount(account);
  return (await db.getAll('lessons')).map((r) => r.lesson);
}

export async function cachePractice(account: string, session: any) {
  const db = await openAccount(account);
  await db.put('practice', { session, cachedAt: new Date().toISOString() }, session.mode === 'review' ? 'review' : session.id);
}

export async function cachedPractice(account: string, key: string): Promise<any | null> {
  const db = await openAccount(account);
  return (await db.get('practice', key))?.session ?? null;
}

export async function enqueue(account: string, ev: Omit<QueuedEvent, 'status' | 'queuedAt'>) {
  const db = await openAccount(account);
  const existing = await db.get('queue', ev.clientEventId);
  if (existing) return;
  await db.put('queue', { ...ev, status: 'pending', queuedAt: new Date().toISOString() });
}

export async function queued(account: string): Promise<QueuedEvent[]> {
  const db = await openAccount(account);
  return db.getAll('queue');
}

export async function dequeue(account: string, ids: string[]) {
  const db = await openAccount(account);
  const tx = db.transaction('queue', 'readwrite');
  await Promise.all(ids.map((id) => tx.store.delete(id)));
  await tx.done;
}

export async function markFailed(account: string, id: string, error: string) {
  const db = await openAccount(account);
  const ev = await db.get('queue', id);
  if (ev) await db.put('queue', { ...ev, status: 'failed', error });
}

/** Marca local de exercícios resolvidos offline (feedback de estudo). */
export async function markSolvedLocally(account: string, lessonId: string, exerciseId: string) {
  const db = await openAccount(account);
  const key = 'solved:' + lessonId;
  const list: string[] = (await db.get('meta', key)) || [];
  if (!list.includes(exerciseId)) list.push(exerciseId);
  await db.put('meta', list, key);
}

export async function solvedLocally(account: string, lessonId: string): Promise<string[]> {
  const db = await openAccount(account);
  return (await db.get('meta', 'solved:' + lessonId)) || [];
}
