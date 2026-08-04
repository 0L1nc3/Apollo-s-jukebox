import { openCacheDB, STORE_NAME, StoredSong } from './cache-db';
import type { SaveEntry } from './cache-db';

interface SaveMsg {
  type: 'save';
  entries: SaveEntry[];
  replace: boolean;
}
interface RemoveMsg {
  type: 'remove';
  ids: string[];
}
interface StopMsg {
  type: 'stop';
}
type InMsg = SaveMsg | RemoveMsg | StopMsg;

type WorkerScope = {
  onmessage: ((e: MessageEvent<InMsg>) => void) | null;
  postMessage: (message: unknown) => void;
};

const ctx = self as unknown as WorkerScope;

const BATCH = 5;

async function saveAll(entries: SaveEntry[], replace: boolean): Promise<void> {
  const db = await openCacheDB();
  try {
    let cleared = false;
    for (let i = 0; i < entries.length; i += BATCH) {
      const batch = entries.slice(i, i + BATCH);
      const stored = await Promise.all(
        batch.map(async (e) => {
          const { file, ...rest } = e;
          const fileData = await file.arrayBuffer();
          const rec: StoredSong = { ...rest, fileData };
          return rec;
        }),
      );
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      if (replace && !cleared) {
        await store.clear();
        cleared = true;
      }
      for (const s of stored) await store.put(s);
      await tx.done;
      ctx.postMessage({
        type: 'progress',
        done: Math.min(i + BATCH, entries.length),
        total: entries.length,
      });
    }
    ctx.postMessage({ type: 'done' });
  } finally {
    db.close();
  }
}

async function removeIds(ids: string[]): Promise<void> {
  const db = await openCacheDB();
  try {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    for (const id of ids) {
      await tx.store.delete(id);
    }
    await tx.done;
    ctx.postMessage({ type: 'done' });
  } finally {
    db.close();
  }
}

ctx.onmessage = (e: MessageEvent<InMsg>) => {
  const msg = e.data;
  if (msg.type === 'stop') {
    ctx.onmessage = null;
    return;
  }
  if (msg.type === 'save') {
    void saveAll(msg.entries, msg.replace).catch((err) =>
      ctx.postMessage({
        type: 'error',
        error: err instanceof Error ? err.message : String(err),
      }),
    );
  } else if (msg.type === 'remove') {
    void removeIds(msg.ids).catch((err) =>
      ctx.postMessage({
        type: 'error',
        error: err instanceof Error ? err.message : String(err),
      }),
    );
  }
};