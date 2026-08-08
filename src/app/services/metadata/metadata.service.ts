import { Injectable, inject } from '@angular/core';
import { IMetadataService } from '../../interfaces/metadata-service.interface';
import { IMetadataExtractor, MetadataResult } from '../../interfaces/metadata-extractor.interface';
import { METADATA_EXTRACTOR } from '../../interfaces/tokens';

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

const AUDIO_RE = /\.(mp3|flac|ogg|wav|aac|m4a|wma)$/i;
const SLICE_SIZE = 5 * 1024 * 1024;
const REQUEST_TIMEOUT = 15000;

@Injectable()
export class MetadataService implements IMetadataService {
  private extractors = inject<IMetadataExtractor[]>(METADATA_EXTRACTOR);
  private worker: Worker | null | undefined;
  private requestId = 0;
  private readonly pending = new Map<
    number,
    { resolve: (r: MetadataResult) => void; reject: (e: Error) => void }
  >();

  async extractMetadata(file: File): Promise<MetadataResult> {
    if (AUDIO_RE.test(file.name) && this.getWorker()) {
      try {
        const result = await this.extractViaWorker(file);
        if (!isEmptyResult(result)) return result;
      } catch {
        /* fallback al chain */
      }
    }

    return this.extractViaChain(file);
  }

  private async extractViaChain(file: File): Promise<MetadataResult> {
    const result: MetadataResult = {};
    for (const extractor of this.extractors) {
      if (extractor.canHandle(file)) {
        try {
          const partial = await extractor.extract(file);
          Object.assign(result, partial);
        } catch {
        }
      }
    }
    return result;
  }

  private getWorker(): Worker | null {
    if (this.worker !== undefined) return this.worker;
    try {
      const worker = new Worker(
        new URL('./metadata.worker', import.meta.url),
        { type: 'module' },
      );
      worker.onmessage = (e: MessageEvent<WorkerResponse>) =>
        this.handleWorkerMessage(e.data);
      worker.onerror = () => this.terminateWorker();
      this.worker = worker;
    } catch {
      this.worker = null;
    }
    return this.worker;
  }

  private handleWorkerMessage(msg: WorkerResponse): void {
    const entry = this.pending.get(msg.id);
    if (!entry) return;
    this.pending.delete(msg.id);
    if (!msg.ok) {
      entry.reject(new Error(msg.error || 'metadata parse failed'));
      return;
    }
    const result: MetadataResult = { ...(msg.metadata ?? {}) };
    if (msg.cover) {
      try {
        const blob = new Blob([msg.cover], {
          type: msg.coverFormat || 'image/jpeg',
        });
        result.coverUrl = URL.createObjectURL(blob);
        result.coverData = msg.cover;
        result.coverFormat = msg.coverFormat;
      } catch {
      }
    }
    entry.resolve(result);
  }

  private async extractViaWorker(file: File): Promise<MetadataResult> {
    const slice = file.slice(0, Math.min(file.size, SLICE_SIZE));
    const buffer = await slice.arrayBuffer();
    try {
      const result = await this.requestWorker(buffer, file.name);
      if (!isEmptyResult(result)) return result;
    } catch {
      /* reintento con archivo completo */
    }
    const full = await file.arrayBuffer();
    return this.requestWorker(full, file.name);
  }

  private requestWorker(
    buffer: ArrayBuffer,
    fileName: string,
  ): Promise<MetadataResult> {
    return new Promise<MetadataResult>((resolve, reject) => {
      const id = ++this.requestId;
      const worker = this.getWorker();
      if (!worker) {
        reject(new Error('worker unavailable'));
        return;
      }
      const timer = window.setTimeout(() => {
        if (this.pending.delete(id)) {
          reject(new Error('metadata worker timeout'));
        }
      }, REQUEST_TIMEOUT);
      this.pending.set(id, {
        resolve: (r) => {
          window.clearTimeout(timer);
          resolve(r);
        },
        reject: (e) => {
          window.clearTimeout(timer);
          reject(e);
        },
      });
      const request: WorkerRequest = { id, fileName, buffer };
      worker.postMessage(request, [buffer]);
    });
  }

  private terminateWorker(): void {
    this.worker?.terminate();
    this.worker = null;
    for (const [, entry] of this.pending) {
      entry.reject(new Error('metadata worker terminated'));
    }
    this.pending.clear();
  }
}

function isEmptyResult(result: MetadataResult): boolean {
  return (
    !result.title &&
    !result.artist &&
    !result.album &&
    !result.duration &&
    !result.coverUrl
  );
}
