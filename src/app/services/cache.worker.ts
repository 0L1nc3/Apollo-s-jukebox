import { openCacheDB, STORE_NAME, StoredSong } from './cache-db';
import type { SaveEntry } from './cache-db';

interface SaveMsg {
  type: 'save';
  entries: SaveEntry[];
}
interface StopMsg {
  type: 'stop';
}
type InMsg = SaveMsg | StopMsg;

type WorkerScope = {
  onmessage: ((e: MessageEvent<InMsg>) => void) | null;
  postMessage: (message: unknown) => void;
};

const ctx = self as unknown as WorkerScope;

const BATCH = 5;

async function saveAll(entries: SaveEntry[]): Promise<void> {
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
      if (!cleared) {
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

ctx.onmessage = (e: MessageEvent<InMsg>) => {
  const msg = e.data;
  if (msg.type === 'stop') {
    ctx.onmessage = null;
    return;
  }
  if (msg.type === 'save') {
    void saveAll(msg.entries).catch((err) =>
      ctx.postMessage({
        type: 'error',
        error: err instanceof Error ? err.message : String(err),
      }),
    );
  }
};