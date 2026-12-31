import { BrowserApiMock } from '../testing/browser-api.mock';
import { WakeLockService } from './wake-lock.service';

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function makeSentinel() {
  let releaseListener: (() => void) | null = null;
  const sentinel = {
    release: jasmine.createSpy('release').and.resolveTo(),
    addEventListener: jasmine
      .createSpy('addEventListener')
      .and.callFake((type: string, listener: () => void) => {
        if (type === 'release') releaseListener = listener;
      }),
    fireRelease: () => releaseListener?.(),
  };
  return sentinel;
}

describe('WakeLockService', () => {
  const mock = new BrowserApiMock();
  let service: WakeLockService;

  beforeEach(() => {
    service = new WakeLockService();
  });

  afterEach(() => {
    mock.restore();
    localStorage.clear();
  });

  it('does nothing when the API is unsupported', async () => {
    mock.define(navigator, 'wakeLock', undefined);
    await expectAsync(service.request()).toBeResolved();
    await expectAsync(service.release()).toBeResolved();

    mock.define(navigator, 'wakeLock', { request: null });
    await expectAsync(service.request()).toBeResolved();
  });

  it('requests the screen lock once while a request is pending or held', async () => {
    const pending = deferred<any>();
    const sentinel = makeSentinel();
    const wakeLock = {
      request: jasmine.createSpy('request').and.returnValue(pending.promise),
    };
    mock.define(navigator, 'wakeLock', wakeLock);

    const first = service.request();
    const second = service.request();
    expect(wakeLock.request).toHaveBeenCalledTimes(1);
    expect(wakeLock.request).toHaveBeenCalledWith('screen');

    pending.resolve(sentinel);
    await Promise.all([first, second]);
    expect(sentinel.addEventListener).toHaveBeenCalledWith(
      'release',
      jasmine.any(Function),
    );

    await service.request();
    expect(wakeLock.request).toHaveBeenCalledTimes(1);
  });

  it('releases the sentinel and allows a new request', async () => {
    const first = makeSentinel();
    const second = makeSentinel();
    const wakeLock = {
      request: jasmine
        .createSpy('request')
        .and.returnValues(Promise.resolve(first), Promise.resolve(second)),
    };
    mock.define(navigator, 'wakeLock', wakeLock);

    await service.request();
    await service.release();
    expect(first.release).toHaveBeenCalledTimes(1);

    await service.request();
    expect(wakeLock.request).toHaveBeenCalledTimes(2);
    await service.release();
    expect(second.release).toHaveBeenCalledTimes(1);
  });

  it('ignores a stale release event and reacquires after the active sentinel releases', async () => {
    const first = makeSentinel();
    const second = makeSentinel();
    const wakeLock = {
      request: jasmine
        .createSpy('request')
        .and.returnValues(Promise.resolve(first), Promise.resolve(second)),
    };
    mock.define(navigator, 'wakeLock', wakeLock);

    await service.request();
    first.fireRelease();
    first.fireRelease();
    await service.request();
    expect(wakeLock.request).toHaveBeenCalledTimes(2);

    first.fireRelease();
    await service.request();
    expect(wakeLock.request).toHaveBeenCalledTimes(2);

    await service.release();
    expect(second.release).toHaveBeenCalledTimes(1);
  });

  it('ignores rejected and synchronously throwing requests', async () => {
    mock.define(navigator, 'wakeLock', {
      request: () => Promise.reject(new Error('denied')),
    });
    await expectAsync(service.request()).toBeResolved();

    mock.define(navigator, 'wakeLock', {
      request: () => {
        throw new Error('boom');
      },
    });
    await expectAsync(service.request()).toBeResolved();

    const sentinel = makeSentinel();
    const request = jasmine.createSpy('request').and.resolveTo(sentinel);
    mock.define(navigator, 'wakeLock', { request });
    await service.request();
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('releases a sentinel that resolves after the lock was cancelled', async () => {
    const first = deferred<any>();
    const second = deferred<any>();
    const firstSentinel = makeSentinel();
    const secondSentinel = makeSentinel();
    const wakeLock = {
      request: jasmine
        .createSpy('request')
        .and.returnValues(first.promise, second.promise),
    };
    mock.define(navigator, 'wakeLock', wakeLock);

    const firstRequest = service.request();
    await service.release();
    const secondRequest = service.request();
    expect(wakeLock.request).toHaveBeenCalledTimes(2);

    first.resolve(firstSentinel);
    await firstRequest;
    expect(firstSentinel.release).toHaveBeenCalledTimes(1);

    second.resolve(secondSentinel);
    await secondRequest;
    await service.release();
    expect(secondSentinel.release).toHaveBeenCalledTimes(1);
  });

  it('ignores release errors', async () => {
    const sentinel = makeSentinel();
    sentinel.release.and.returnValue(Promise.reject(new Error('nope')));
    mock.define(navigator, 'wakeLock', {
      request: jasmine.createSpy('request').and.resolveTo(sentinel),
    });

    await service.request();
    await expectAsync(service.release()).toBeResolved();
  });
});
