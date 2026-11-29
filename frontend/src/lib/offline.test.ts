import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { cacheLesson, cachedLesson, discardAccount, enqueue, queued, dequeue, openAccount } from './offline';

describe('armazenamento offline por conta', () => {
  it('isola fila e cache por conta e descarta no logout', async () => {
    await openAccount('conta-a');
    await enqueue('conta-a', { clientEventId: 'ev-1', type: 'attempt', occurredAt: new Date().toISOString(), timezone: 'UTC' });
    await enqueue('conta-a', { clientEventId: 'ev-1', type: 'attempt', occurredAt: new Date().toISOString(), timezone: 'UTC' });
    await cacheLesson('conta-a', { id: 'html-estrutura', courseVersion: 1 });
    expect((await queued('conta-a')).length).toBe(1);
    await openAccount('conta-b');
    expect((await queued('conta-b')).length).toBe(0);
    expect(await cachedLesson('conta-b', 'html-estrutura')).toBeNull();
    await discardAccount('conta-a');
    expect((await queued('conta-a')).length).toBe(0);
    expect(await cachedLesson('conta-a', 'html-estrutura')).toBeNull();
  });

  it('remove da fila só os eventos confirmados', async () => {
    await enqueue('conta-c', { clientEventId: 'ev-a', type: 'attempt', occurredAt: '2026-01-01T00:00:00Z', timezone: 'UTC' });
    await enqueue('conta-c', { clientEventId: 'ev-b', type: 'attempt', occurredAt: '2026-01-01T00:00:01Z', timezone: 'UTC' });
    await dequeue('conta-c', ['ev-a']);
    expect((await queued('conta-c')).map((e) => e.clientEventId)).toEqual(['ev-b']);
  });
});
