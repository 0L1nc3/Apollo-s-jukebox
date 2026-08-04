import { Buffer } from 'buffer';
import { parseBuffer } from 'music-metadata-browser';

if (typeof (globalThis as { Buffer?: typeof Buffer }).Buffer === 'undefined') {
  (globalThis as { Buffer: typeof Buffer }).Buffer = Buffer;
}

interface WorkerRequest {
  id: number;
  fileName: string;
  buffer: ArrayBuffer;
}

interface WorkerResponse {
  id: number;
  ok: boolean;
  metadata?: Record<string, string | number | undefined>;
  cover?: ArrayBuffer;
  coverFormat?: string;
  error?: string;
}

type WorkerScope = {
  onmessage: ((e: MessageEvent<WorkerRequest>) => void) | null;
  postMessage: (message: WorkerResponse, transfer?: Transferable[]) => void;
};

const ctx = self as unknown as WorkerScope;

async function handleRequest(req: WorkerRequest): Promise<WorkerResponse> {
  try {
    const parse = (fileInfo: { path?: string }) =>
      parseBuffer(
        new Uint8Array(req.buffer),
        fileInfo,
        { duration: true, skipCovers: false },
      );
    let mm;
    try {
      mm = await parse({ path: req.fileName });
    } catch {
      mm = await parse({});
    }
    const c = mm.common;
    const pic = c.picture?.[0];
    const data = pic?.data;
    const bytes =
      data instanceof Uint8Array
        ? data
        : data instanceof ArrayBuffer
          ? new Uint8Array(data)
          : undefined;

    const response: WorkerResponse = {
      id: req.id,
      ok: true,
      metadata: {
        title: c.title,
        artist: c.artist || c.albumartist || undefined,
        album: c.album,
        year: c.year,
        genre: c.genre?.length ? c.genre[0] : undefined,
        duration: mm.format.duration,
      },
    };
    if (bytes && bytes.length > 0) {
      response.cover = bytes.slice().buffer;
      response.coverFormat = pic?.format;
    }
    return response;
  } catch (err) {
    return { id: req.id, ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

ctx.onmessage = (e: MessageEvent<WorkerRequest>) => {
  void handleRequest(e.data).then((response) => {
    ctx.postMessage(
      response,
      response.cover ? [response.cover] : undefined,
    );
  });
};
