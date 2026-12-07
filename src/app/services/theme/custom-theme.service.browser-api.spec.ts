import { TestBed } from '@angular/core/testing';
import { CustomThemeService } from './custom-theme.service';
import { PREFERENCES_SERVICE, COLOR_PALETTE_SERVICE } from '../../interfaces/tokens';
import { DEFAULT_CUSTOM_THEME } from '../../models/custom-theme.model';
import { BrowserApiMock, FakeFileReader, FakeImage } from '../../testing/browser-api.mock';

describe('CustomThemeService (browser-api)', () => {
  const mock = new BrowserApiMock();
  let service: CustomThemeService;
  let prefs: any;
  let palette: any;
  let origCreate: typeof document.createElement;

  beforeEach(() => {
    origCreate = document.createElement.bind(document);
    prefs = {
      loadCustomTheme: jasmine.createSpy('loadCustomTheme').and.returnValue(null),
      saveCustomTheme: jasmine.createSpy('saveCustomTheme'),
    };
    palette = { apply: jasmine.createSpy('apply'), clear: jasmine.createSpy('clear') };
    TestBed.configureTestingModule({
      providers: [
        CustomThemeService,
        { provide: PREFERENCES_SERVICE, useValue: prefs },
        { provide: COLOR_PALETTE_SERVICE, useValue: palette },
      ],
    });
    service = TestBed.inject(CustomThemeService);
  });

  afterEach(() => mock.restore());

  function stubCanvas(dataUrl = 'data:image/jpeg;base64,QUJD', ctxOk = true) {
    const canvas: any = {
      width: 0, height: 0,
      getContext: () => ctxOk ? { drawImage: jasmine.createSpy('drawImage') } : null,
      toDataURL: () => dataUrl,
    };
    spyOn(document, 'createElement').and.callFake((tag: string) => (tag === 'canvas' ? canvas : origCreate(tag)));
    return canvas;
  }

  it('toDataUrl rechaza tipo inválido', async () => {
    await expectAsync(service.toDataUrl(new File(['x'], 'a.gif', { type: 'image/gif' }))).toBeRejected();
  });

  it('toDataUrl rechaza archivo grande', async () => {
    const big = new File([new Uint8Array(11 * 1024 * 1024)], 'a.png', { type: 'image/png' });
    await expectAsync(service.toDataUrl(big)).toBeRejected();
  });

  it('toDataUrl escala imagen válida', async () => {
    mock.define(window as any, 'FileReader', FakeFileReader);
    mock.define(window as any, 'Image', class extends FakeImage { override naturalWidth = 2000; override naturalHeight = 1000; } as any);
    stubCanvas();
    const file = new File([new Uint8Array([1])], 'a.png', { type: 'image/png' });
    const res = await service.toDataUrl(file);
    expect(res).toContain('data:image/jpeg');
  });

  it('toDataUrl rechaza cuando canvas no da contexto', async () => {
    mock.define(window as any, 'FileReader', FakeFileReader);
    mock.define(window as any, 'Image', FakeImage);
    stubCanvas('data:image/jpeg;base64,QUJD', false);
    const file = new File([new Uint8Array([1])], 'a.png', { type: 'image/png' });
    await expectAsync(service.toDataUrl(file)).toBeRejected();
  });

  it('toDataUrl rechaza imagen demasiado pesada tras compresión', async () => {
    mock.define(window as any, 'FileReader', FakeFileReader);
    mock.define(window as any, 'Image', FakeImage);
    const bigData = 'data:image/jpeg;base64,' + 'A'.repeat(2_500_000);
    stubCanvas(bigData);
    const file = new File([new Uint8Array([1])], 'a.png', { type: 'image/png' });
    await expectAsync(service.toDataUrl(file)).toBeRejected();
  });

  it('apply con gradiente usa linear-gradient', () => {
    service.apply({ ...DEFAULT_CUSTOM_THEME, gradientKind: 'gradient', gradientTo: '#222222' } as any);
    expect(palette.apply).toHaveBeenCalled();
  });

  it('apply con solid usa background', () => {
    service.apply({ ...DEFAULT_CUSTOM_THEME, gradientKind: 'solid' } as any);
    expect(palette.apply).toHaveBeenCalled();
  });

  it('clear remueve propiedades', () => {
    service.clear();
    expect(palette.clear).toHaveBeenCalled();
  });

  it('loadStored usa preferencia guardada', () => {
    prefs.loadCustomTheme.and.returnValue({ ...DEFAULT_CUSTOM_THEME, background: '#111111' });
    expect(service.loadStored().background).toBe('#111111');
  });
});
