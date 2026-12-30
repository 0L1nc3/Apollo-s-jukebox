import { TestBed } from '@angular/core/testing';
import { MetadataService } from './metadata.service';
import { METADATA_EXTRACTOR } from '../../interfaces/tokens';
import { IMetadataExtractor } from '../../interfaces/metadata-extractor.interface';

interface WorkerRequest {
  id: number;
  fileName: string;
  buffer: ArrayBuffer;
}

interface WorkerReply {
  id: number;
  ok: boolean;
  metadata?: Record<string, string | number | undefined>;
  cover?: ArrayBuffer;
  coverFormat?: string;
  error?: string;
}

type Replier = (req: WorkerRequest) => WorkerReply;

const originalWorker = globalThis.Worker;
let replier: Replier | null = null;
let posted = 0;

class FakeWorker {
  static instances: FakeWorker[] = [];
  onmessage: ((e: MessageEvent) => void) | null = null;
  onerror: ((e: ErrorEvent) => void) | null = null;

  constructor(_url: string | URL, _options?: WorkerOptions) {
    FakeWorker.instances.push(this);
  }

  postMessage(request: WorkerRequest): void {
    posted += 1;
    const reply = replier?.(request);
    if (!reply) return;
    queueMicrotask(() => {
      this.onmessage?.({ data: reply } as unknown as MessageEvent);
    });
  }

  terminate(): void {
    /* noop */
  }
}

describe('MetadataService', () => {
  let service: MetadataService;

  beforeEach(() => {
    FakeWorker.instances = [];
    posted = 0;
    globalThis.Worker = FakeWorker as unknown as typeof Worker;
    TestBed.configureTestingModule({
      providers: [
        MetadataService,
        {
          provide: METADATA_EXTRACTOR,
          useValue: {
            canHandle: () => true,
            extract: () => Promise.resolve({ album: 'Cadena' }),
          } satisfies IMetadataExtractor,
          multi: true,
        },
      ],
    });
    service = TestBed.inject(MetadataService);
  });

  afterEach(() => {
    globalThis.Worker = originalWorker;
  });

  const file = (name: string): File => new File([new Uint8Array(8)], name);

  it('uses the worker for audio files when it responds', async () => {
    replier = (req) => ({ id: req.id, ok: true, metadata: { title: 'Del Worker' } });
    const result = await service.extractMetadata(file('cancion.mp3'));
    expect(result.title).toBe('Del Worker');
    expect(posted).toBe(1);
  });

  it('falls back to the extractor chain if the worker returns empty', async () => {
    replier = (req) => ({ id: req.id, ok: true, metadata: {} });
    const result = await service.extractMetadata(file('cancion.mp3'));
    expect(result.album).toBe('Cadena');
    expect(posted).toBe(2);
  });

  it('falls back to the chain if the worker responds with an error', async () => {
    replier = (req) => ({ id: req.id, ok: false, error: 'boom' });
    const result = await service.extractMetadata(file('cancion.mp3'));
    expect(result.album).toBe('Cadena');
  });

  it('materializes the cover from the worker', async () => {
    replier = (req) => ({
      id: req.id,
      ok: true,
      metadata: { title: 'T' },
      cover: new Uint8Array([1, 2, 3, 4]).buffer,
      coverFormat: 'image/png',
    });
    const result = await service.extractMetadata(file('cancion.flac'));
    expect(result.title).toBe('T');
    expect(result.coverUrl).toMatch(/^blob:/);
    expect(result.coverFormat).toBe('image/png');
  });

  it('does not create a worker for non-audio files', async () => {
    replier = (req) => ({ id: req.id, ok: true, metadata: { title: 'No' } });
    const result = await service.extractMetadata(file('notas.txt'));
    expect(posted).toBe(0);
    expect(result).toBeDefined();
  });

  it('uses the chain if the worker cannot be created', async () => {
    globalThis.Worker = class ThrowingWorker {
      constructor() {
        throw new Error('no worker');
      }
    } as unknown as typeof Worker;
    replier = (req) => ({ id: req.id, ok: true, metadata: { title: 'X' } });
    const result = await service.extractMetadata(file('cancion.mp3'));
    expect(result.album).toBe('Cadena');
  });

  it('merges multiple extractors from the chain', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        MetadataService,
        {
          provide: METADATA_EXTRACTOR,
          useValue: { canHandle: () => true, extract: () => Promise.resolve({ title: 'A' }) } satisfies IMetadataExtractor,
          multi: true,
        },
        {
          provide: METADATA_EXTRACTOR,
          useValue: { canHandle: () => true, extract: () => Promise.resolve({ duration: 120 }) } satisfies IMetadataExtractor,
          multi: true,
        },
      ],
    });
    service = TestBed.inject(MetadataService);
    const result = await service.extractMetadata(file('notas.txt'));
    expect(result.title).toBe('A');
    expect(result.duration).toBe(120);
  });
});