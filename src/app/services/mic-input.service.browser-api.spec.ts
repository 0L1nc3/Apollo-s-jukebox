import { TestBed } from '@angular/core/testing';
import { MicInputService } from './mic-input.service';
import { BrowserApiMock } from '../testing/browser-api.mock';

interface FakeTrack {
  stop: jasmine.Spy;
}

interface FakeStream {
  getTracks: () => FakeTrack[];
}

interface FakeSource {
  connect: jasmine.Spy;
  disconnect: jasmine.Spy;
}

interface FakeAnalyser {
  fftSize: number;
  connect: jasmine.Spy;
  disconnect: jasmine.Spy;
  getFloatTimeDomainData: jasmine.Spy;
}

interface FakeContext {
  resume: jasmine.Spy;
  close: jasmine.Spy;
  createMediaStreamSource: jasmine.Spy;
  createAnalyser: jasmine.Spy;
}

interface Env {
  contexts: FakeContext[];
  sources: FakeSource[];
  analysers: FakeAnalyser[];
  tracks: FakeTrack[];
  streams: FakeStream[];
  gum: jasmine.Spy;
  sampleValue: number;
}

function makeStream(): FakeStream {
  const track: FakeTrack = { stop: jasmine.createSpy('track.stop') };
  const stream: FakeStream = { getTracks: () => [track] };
  (stream as unknown as { tracks: FakeTrack[] }).tracks = [track];
  return stream;
}

function streamTracks(stream: FakeStream): FakeTrack[] {
  return (stream as unknown as { tracks: FakeTrack[] }).tracks;
}

function deferred<T>(): {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
} {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('MicInputService (browser-api)', () => {
  const mock = new BrowserApiMock();
  let service: MicInputService | null = null;
  let env: Env;

  function installEnv(options: {
    gum?: jasmine.Spy;
    sourceThrows?: boolean;
    resumeThrows?: boolean;
    resumeRejects?: boolean;
    contextThrows?: boolean;
  } = {}): Env {
    const e: Env = {
      contexts: [],
      sources: [],
      analysers: [],
      tracks: [],
      streams: [],
      gum: jasmine.createSpy('getUserMedia'),
      sampleValue: 0,
    };
    const defaultGum = async () => {
      const stream = makeStream();
      e.streams.push(stream);
      e.tracks.push(...streamTracks(stream));
      return stream;
    };
    e.gum = options.gum ?? jasmine.createSpy('getUserMedia').and.callFake(defaultGum);
    mock.define(navigator, 'mediaDevices', { getUserMedia: e.gum });

    const FakeAudioContext = class {
      state = 'suspended';
      resume = jasmine.createSpy('resume').and.callFake(() => {
        if (options.resumeThrows) throw new Error('resume failed');
        if (options.resumeRejects) return Promise.reject(new Error('resume rejected'));
        return Promise.resolve();
      });
      close = jasmine.createSpy('close').and.resolveTo();

      constructor() {
        if (options.contextThrows) throw new Error('context failed');
        e.contexts.push(this as unknown as FakeContext);
      }

      createMediaStreamSource(): FakeSource {
        if (options.sourceThrows) throw new Error('source failed');
        const source: FakeSource = {
          connect: jasmine.createSpy('source.connect'),
          disconnect: jasmine.createSpy('source.disconnect'),
        };
        e.sources.push(source);
        return source;
      }

      createAnalyser(): FakeAnalyser {
        const analyser: FakeAnalyser = {
          fftSize: 0,
          connect: jasmine.createSpy('analyser.connect'),
          disconnect: jasmine.createSpy('analyser.disconnect'),
          getFloatTimeDomainData: jasmine
            .createSpy('getFloatTimeDomainData')
            .and.callFake((buffer: Float32Array) => buffer.fill(e.sampleValue)),
        };
        e.analysers.push(analyser);
        return analyser;
      }
    };
    mock.define(window as unknown as Record<string, unknown>, 'AudioContext', FakeAudioContext);
    env = e;
    return e;
  }

  function create(): MicInputService {
    TestBed.configureTestingModule({});
    service = TestBed.inject(MicInputService);
    return service;
  }

  afterEach(() => {
    service?.stop();
    service = null;
    mock.restore();
  });

  it('starts with the expected constraints, own context, and no destination connection', async () => {
    const e = installEnv();
    const svc = create();
    e.gum.and.callFake(async () => {
      // The context must already exist before the first await resolves.
      expect(e.contexts.length).toBe(1);
      const stream = makeStream();
      e.streams.push(stream);
      e.tracks.push(...streamTracks(stream));
      return stream;
    });

    await expectAsync(svc.start()).toBeResolvedTo(null);

    expect(e.gum).toHaveBeenCalledWith({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: false,
      },
    });
    expect(e.contexts).toHaveSize(1);
    expect(e.contexts[0].resume).toHaveBeenCalled();
    expect(e.analysers).toHaveSize(1);

    const source = e.sources[0];
    const analyser = e.analysers[0];
    expect(analyser.fftSize).toBe(2048);
    expect(source.connect).toHaveBeenCalledOnceWith(analyser);
    expect(analyser.connect).not.toHaveBeenCalled();
  });

  it('returns the current RMS level while active and 0 when stopped', async () => {
    const e = installEnv();
    e.sampleValue = 0.5;
    const svc = create();
    await svc.start();

    expect(svc.level()).toBeCloseTo(0.5, 6);
    expect(e.analysers[0].getFloatTimeDomainData).toHaveBeenCalled();

    svc.stop();
    expect(svc.level()).toBe(0);
  });

  it('maps NotAllowedError to denied and cleans up', async () => {
    const e = installEnv({
      gum: jasmine.createSpy('getUserMedia').and.callFake(async () => {
        throw Object.assign(new Error('denied'), { name: 'NotAllowedError' });
      }),
    });
    const svc = create();

    await expectAsync(svc.start()).toBeResolvedTo('denied');
    expect(e.contexts[0].close).toHaveBeenCalled();
    expect(svc.level()).toBe(0);
  });

  it('maps NotFoundError to not-found and cleans up', async () => {
    const e = installEnv({
      gum: jasmine.createSpy('getUserMedia').and.callFake(async () => {
        throw Object.assign(new Error('missing'), { name: 'NotFoundError' });
      }),
    });
    const svc = create();

    await expectAsync(svc.start()).toBeResolvedTo('not-found');
    expect(e.contexts[0].close).toHaveBeenCalled();
  });

  it('maps other errors to unknown', async () => {
    installEnv({
      gum: jasmine.createSpy('getUserMedia').and.callFake(async () => {
        throw new Error('boom');
      }),
    });
    const svc = create();

    await expectAsync(svc.start()).toBeResolvedTo('unknown');
  });

  it('returns unsupported when mediaDevices or getUserMedia is absent', async () => {
    installEnv();
    mock.define(navigator, 'mediaDevices', undefined);
    const svc = create();
    await expectAsync(svc.start()).toBeResolvedTo('unsupported');

    mock.define(navigator, 'mediaDevices', {});
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    const svc2 = TestBed.inject(MicInputService);
    service = svc2;
    await expectAsync(svc2.start()).toBeResolvedTo('unsupported');
  });

  it('returns unknown when the AudioContext cannot be created', async () => {
    installEnv({ contextThrows: true });
    const svc = create();
    await expectAsync(svc.start()).toBeResolvedTo('unknown');
    expect(env.gum).not.toHaveBeenCalled();
  });

  it('tolerates resume throwing or rejecting', async () => {
    installEnv({ resumeThrows: true });
    const svc = create();
    await expectAsync(svc.start()).toBeResolvedTo(null);
    svc.stop();

    installEnv({ resumeRejects: true });
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    const svc2 = TestBed.inject(MicInputService);
    service = svc2;
    await expectAsync(svc2.start()).toBeResolvedTo(null);
  });

  it('stop is idempotent and releases tracks and context once', async () => {
    const e = installEnv();
    const svc = create();
    await svc.start();
    const stream = e.streams[0];
    const track = streamTracks(stream)[0];

    svc.stop();
    svc.stop();

    expect(track.stop).toHaveBeenCalledTimes(1);
    expect(e.sources[0].disconnect).toHaveBeenCalledTimes(1);
    expect(e.contexts[0].close).toHaveBeenCalledTimes(1);
  });

  it('closes a stream that arrives after stop during permission wait', async () => {
    const pending = deferred<FakeStream>();
    const e = installEnv({
      gum: jasmine.createSpy('getUserMedia').and.returnValue(pending.promise),
    });
    const svc = create();

    const startPromise = svc.start();
    expect(e.contexts).toHaveSize(1);
    svc.stop();
    expect(e.contexts[0].close).toHaveBeenCalled();

    const stream = makeStream();
    pending.resolve(stream);
    await expectAsync(startPromise).toBeResolvedTo(null);

    expect(streamTracks(stream)[0].stop).toHaveBeenCalled();
    expect(e.sources).toHaveSize(0);
    expect(svc.level()).toBe(0);
  });

  it('does not let a stale pending start affect a newer start', async () => {
    const first = deferred<FakeStream>();
    const second = deferred<FakeStream>();
    const gum = jasmine
      .createSpy('getUserMedia')
      .and.returnValues(first.promise, second.promise);
    const e = installEnv({ gum });
    const svc = create();

    const firstStart = svc.start();
    svc.stop();
    const secondStart = svc.start();
    expect(e.contexts).toHaveSize(2);

    const secondStream = makeStream();
    second.resolve(secondStream);
    await expectAsync(secondStart).toBeResolvedTo(null);
    expect(svc.level()).toBe(0);

    const firstStream = makeStream();
    first.resolve(firstStream);
    await expectAsync(firstStart).toBeResolvedTo(null);

    expect(streamTracks(firstStream)[0].stop).toHaveBeenCalled();
    expect(streamTracks(secondStream)[0].stop).not.toHaveBeenCalled();
    expect(e.contexts[0].close).toHaveBeenCalled();
    expect(e.contexts[1].close).not.toHaveBeenCalled();
    expect(e.analysers).toHaveSize(1);
  });

  it('does not open two streams for double start', async () => {
    const pending = deferred<FakeStream>();
    const e = installEnv({
      gum: jasmine.createSpy('getUserMedia').and.returnValue(pending.promise),
    });
    const svc = create();

    const p1 = svc.start();
    const p2 = svc.start();
    expect(p2).toBe(p1);
    expect(e.contexts).toHaveSize(1);
    expect(e.gum).toHaveBeenCalledTimes(1);

    const stream = makeStream();
    pending.resolve(stream);
    await expectAsync(p1).toBeResolvedTo(null);
    await expectAsync(p2).toBeResolvedTo(null);

    await expectAsync(svc.start()).toBeResolvedTo(null);
    expect(e.gum).toHaveBeenCalledTimes(1);
    expect(e.contexts).toHaveSize(1);
    expect(streamTracks(stream)[0].stop).not.toHaveBeenCalled();
  });

  it('cleans up the stream if creating audio nodes fails', async () => {
    const e = installEnv({ sourceThrows: true });
    const svc = create();

    await expectAsync(svc.start()).toBeResolvedTo('unknown');
    expect(e.tracks[0].stop).toHaveBeenCalled();
    expect(e.contexts[0].close).toHaveBeenCalled();
    expect(svc.level()).toBe(0);
  });
});
