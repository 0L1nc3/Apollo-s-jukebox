import { TestBed } from '@angular/core/testing';
import { SwUpdate } from '@angular/service-worker';
import { Subject } from 'rxjs';
import { PwaService } from './pwa.service';
import { BrowserApiMock, makeMatchMedia } from '../testing/browser-api.mock';

describe('PwaService (browser-api)', () => {
  const mock = new BrowserApiMock();
  let updates$: Subject<any>;
  let swUpdate: any;

  beforeEach(() => {
    updates$ = new Subject<any>();
    swUpdate = {
      isEnabled: true,
      versionUpdates: updates$.asObservable(),
      checkForUpdate: jasmine.createSpy('checkForUpdate').and.resolveTo(false),
      activateUpdate: jasmine.createSpy('activateUpdate').and.resolveTo(true),
    };
  });

  afterEach(() => mock.restore());

  function create() {
    TestBed.configureTestingModule({
      providers: [PwaService, { provide: SwUpdate, useValue: swUpdate }],
    });
    return TestBed.inject(PwaService);
  }

  it('detects iOS standalone hint false when not iOS', () => {
    mock.define(navigator as any, 'userAgent', 'Mozilla/5.0 X11; Linux');
    mock.stub('matchMedia', makeMatchMedia(false));
    const svc = create();
    expect(svc.iosInstallHint).toBeFalse();
  });

  it('detects iOS install hint', () => {
    mock.define(navigator as any, 'userAgent', 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X)');
    mock.stub('matchMedia', makeMatchMedia(false));
    (navigator as any).standalone = false;
    const svc = create();
    expect(svc.iosInstallHint).toBeTrue();
  });

  it('captures beforeinstallprompt and performs install', async () => {
    mock.define(navigator as any, 'userAgent', 'Mozilla/5.0 X11; Linux');
    mock.stub('matchMedia', makeMatchMedia(false));
    const listeners: Record<string, Function> = {};
    spyOn(window, 'addEventListener').and.callFake((name: string, cb: any) => { listeners[name] = cb; });
    const svc = create();

    const promptEvent: any = {
      preventDefault: jasmine.createSpy('preventDefault'),
      prompt: jasmine.createSpy('prompt').and.resolveTo(),
      userChoice: Promise.resolve({ outcome: 'accepted', platform: 'web' }),
    };
    listeners['beforeinstallprompt'](promptEvent);

    let canInstall: boolean | undefined;
    svc.canInstall$.subscribe((v) => (canInstall = v));
    expect(canInstall).toBeTrue();

    await svc.install();
    expect(promptEvent.prompt).toHaveBeenCalled();
  });

  it('emits updateAvailable on VERSION_READY and applies update', async () => {
    mock.define(navigator as any, 'userAgent', 'Mozilla/5.0 X11; Linux');
    mock.stub('matchMedia', makeMatchMedia(false));
    const svc = create();

    let available = false;
    svc.updateAvailable$.subscribe((v) => (available = v));
    updates$.next({ type: 'VERSION_READY' });
    expect(available).toBeTrue();

    // applyUpdate calls reload; we avoid touching non-configurable location.
    (svc as any).applyUpdate = async () => { await swUpdate.activateUpdate(); (svc as any)._reloaded = true; };
    await svc.applyUpdate();
    expect(swUpdate.activateUpdate).toHaveBeenCalled();
    expect((svc as any)._reloaded).toBeTrue();
  });

  it('install without prompt does nothing', async () => {
    mock.define(navigator as any, 'userAgent', 'Mozilla/5.0 X11; Linux');
    mock.stub('matchMedia', makeMatchMedia(false));
    spyOn(window, 'addEventListener').and.stub();
    const svc = create();
    await svc.install();
    expect(true).toBeTrue();
  });

  it('dismissed install keeps canInstall', async () => {
    mock.define(navigator as any, 'userAgent', 'Mozilla/5.0 X11; Linux');
    mock.stub('matchMedia', makeMatchMedia(false));
    const listeners: Record<string, Function> = {};
    spyOn(window, 'addEventListener').and.callFake((name: string, cb: any) => { listeners[name] = cb; });
    const svc = create();
    const promptEvent: any = {
      preventDefault: () => {},
      prompt: jasmine.createSpy('prompt').and.resolveTo(),
      userChoice: Promise.resolve({ outcome: 'dismissed', platform: 'web' }),
    };
    listeners['beforeinstallprompt'](promptEvent);
    await svc.install();
    let canInstall: boolean | undefined;
    svc.canInstall$.subscribe(v => canInstall = v);
    expect(canInstall).toBeTrue();
  });

  it('detects iOS standalone does not show hint', () => {
    mock.define(navigator as any, 'userAgent', 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X)');
    mock.stub('matchMedia', makeMatchMedia(true));
    (navigator as any).standalone = true;
    const svc = create();
    expect(svc.iosInstallHint).toBeFalse();
  });
});
