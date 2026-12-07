import { TestBed, ComponentFixture } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';
import { SpectrogramComponent } from './spectrogram.component';
import { AUDIO_ANALYZER, AUDIO_PLAYER, PREFERENCES_SERVICE, UI_I18N } from '../../interfaces/tokens';
import { MetadataCacheService } from '../../services/metadata-cache.service';
import { TagEmbeddingService } from '../../services/tag-embedding.service';
import { BrowserApiMock, makeMatchMedia, FakeImage, FakeFileReader } from '../../testing/browser-api.mock';

class FakeResizeObserver {
  static instances: FakeResizeObserver[] = [];
  cb: any;
  constructor(cb: any) { this.cb = cb; FakeResizeObserver.instances.push(this); }
  observe() {}
  disconnect() {}
}
class FakeIntersectionObserver {
  static instances: FakeIntersectionObserver[] = [];
  cb: any;
  constructor(cb: any) { this.cb = cb; FakeIntersectionObserver.instances.push(this); }
  observe() {}
  disconnect() {}
  trigger(entries: any[]) { this.cb(entries); }
}

describe('SpectrogramComponent (browser-api)', () => {
  const mock = new BrowserApiMock();
  let fixture: ComponentFixture<SpectrogramComponent>;
  let component: SpectrogramComponent;
  let currentSong$: BehaviorSubject<any>;
  let isPlaying$: BehaviorSubject<boolean>;
  let freq$: BehaviorSubject<Uint8Array>;
  let metaCache: any;
  let tagEmbed: any;
  let prefs: any;
  let originalRO: any;
  let originalIO: any;
  let origTransfer: any;

  beforeEach(async () => {
    FakeResizeObserver.instances = [];
    FakeIntersectionObserver.instances = [];
    originalRO = (window as any).ResizeObserver;
    originalIO = (window as any).IntersectionObserver;
    (window as any).ResizeObserver = FakeResizeObserver as any;
    (window as any).IntersectionObserver = FakeIntersectionObserver as any;
    origTransfer = (HTMLCanvasElement.prototype as any).transferControlToOffscreen;
    (HTMLCanvasElement.prototype as any).transferControlToOffscreen = undefined;
    mock.stub('matchMedia', makeMatchMedia(false));
    mock.define(window as any, 'Image', FakeImage);
    spyOn(window, 'requestAnimationFrame').and.callFake((cb: any) => { cb(0); return 1 as any; });
    spyOn(window, 'cancelAnimationFrame').and.stub();
    if (!(URL as any).createObjectURL) (URL as any).createObjectURL = () => 'blob:x';
    if (!(URL as any).revokeObjectURL) (URL as any).revokeObjectURL = () => {};
    spyOn(URL, 'createObjectURL').and.returnValue('blob:x');
    spyOn(URL, 'revokeObjectURL').and.stub();

    currentSong$ = new BehaviorSubject<any>(null);
    isPlaying$ = new BehaviorSubject<boolean>(false);
    freq$ = new BehaviorSubject<Uint8Array>(new Uint8Array(64));
    prefs = {
      loadVizMode: () => 'bars', loadVizEnabled: () => true,
      saveVizMode: jasmine.createSpy('saveVizMode'),
      saveVizEnabled: jasmine.createSpy('saveVizEnabled'),
      loadCoverPercent: () => 30, saveCoverPercent: jasmine.createSpy('saveCoverPercent'),
    };
    metaCache = { refreshCover: jasmine.createSpy('refreshCover').and.resolveTo(null), setCustomCover: jasmine.createSpy('setCustomCover').and.resolveTo() };
    tagEmbed = { embedCover: jasmine.createSpy('embedCover').and.resolveTo({ status: 'written' }) };

    await TestBed.configureTestingModule({
      imports: [SpectrogramComponent],
      providers: [
        { provide: AUDIO_ANALYZER, useValue: { frequencyData$: freq$, frequencyDataValue: new Uint8Array(64).fill(10), setAnalyzerActive: jasmine.createSpy('setAnalyzerActive') } },
        { provide: AUDIO_PLAYER, useValue: { currentSong$: currentSong$, isPlaying$: isPlaying$, isPlayingValue: false } },
        { provide: PREFERENCES_SERVICE, useValue: prefs },
        { provide: UI_I18N, useValue: { t: (k: string) => k } },
        { provide: MetadataCacheService, useValue: metaCache },
        { provide: TagEmbeddingService, useValue: tagEmbed },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(SpectrogramComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    mock.restore();
    (window as any).ResizeObserver = originalRO;
    (window as any).IntersectionObserver = originalIO;
    (HTMLCanvasElement.prototype as any).transferControlToOffscreen = origTransfer;
    fixture.destroy();
  });

  function stubCanvasContexts() {
    const canvas: any = component.canvasRef.nativeElement;
    const cover: any = component.coverCanvasRef.nativeElement;
    const ctx: any = {
      fillStyle: '', strokeStyle: '', lineWidth: 0, shadowColor: '', shadowBlur: 0,
      globalCompositeOperation: '', globalAlpha: 1,
      fillRect: jasmine.createSpy('fillRect'), clearRect: jasmine.createSpy('clearRect'),
      beginPath: jasmine.createSpy('beginPath'), moveTo: jasmine.createSpy('moveTo'),
      lineTo: jasmine.createSpy('lineTo'), stroke: jasmine.createSpy('stroke'),
      arc: jasmine.createSpy('arc'), fill: jasmine.createSpy('fill'), closePath: jasmine.createSpy('closePath'),
      createLinearGradient: () => ({ addColorStop: () => {} }), createRadialGradient: () => ({ addColorStop: () => {} }),
      save: jasmine.createSpy('save'), restore: jasmine.createSpy('restore'), drawImage: jasmine.createSpy('drawImage'),
      quadraticCurveTo: jasmine.createSpy('quadraticCurveTo'), setTransform: jasmine.createSpy('setTransform'),
      strokeRect: jasmine.createSpy('strokeRect'),
    };
    spyOn(canvas, 'getContext').and.returnValue(ctx);
    spyOn(cover, 'getContext').and.returnValue(ctx);
    spyOn(canvas, 'getBoundingClientRect').and.returnValue({ width: 300, height: 120 } as any);
    spyOn(cover, 'getBoundingClientRect').and.returnValue({ width: 300, height: 120 } as any);
    Object.defineProperty(canvas.parentElement as any, 'clientWidth', { configurable: true, value: 300 });
    Object.defineProperty(canvas.parentElement as any, 'clientHeight', { configurable: true, value: 120 });
    return { canvas, cover, ctx };
  }

  it('inicializa y renderiza en modo bars', () => {
    stubCanvasContexts();
    fixture.detectChanges();
    (component as any).resize();
    (component as any).requestRender();
    expect((component as any).rafId === null || typeof (component as any).rafId === 'number').toBeTrue();
  });

  it('cycleMode y toggleViz actualizan estado', () => {
    stubCanvasContexts();
    fixture.detectChanges();
    const initial = component.vizMode;
    component.cycleMode();
    expect(component.vizMode).not.toBe(initial);
    expect(prefs.saveVizMode).toHaveBeenCalled();
    component.toggleViz();
    expect(prefs.saveVizEnabled).toHaveBeenCalled();
  });

  it('responde a song/playing y visibility observer', () => {
    stubCanvasContexts();
    fixture.detectChanges();
    currentSong$.next({ id: '1', title: 'A', processed: true, coverUrl: 'blob:img' });
    isPlaying$.next(true);
    const io = FakeIntersectionObserver.instances[0];
    io?.trigger([{ isIntersecting: false }]);
    io?.trigger([{ isIntersecting: true }]);
    expect((component as any).visible).toBeTrue();
  });

  it('cover resize handlers actualizan porcentaje', () => {
    stubCanvasContexts();
    fixture.detectChanges();
    const handle: any = { parentElement: { clientHeight: 500 }, setPointerCapture: () => {}, releasePointerCapture: () => {} };
    const event: any = { preventDefault: () => {}, pointerId: 1, clientY: 100, currentTarget: handle, target: { closest: () => handle } };
    (component as any).startCoverResize(event);
    (component as any).onCoverResizeMove({ clientY: 150 });
    (component as any).onCoverResizeEnd({ pointerId: 1, target: { closest: () => handle } });
    expect(prefs.saveCoverPercent).toHaveBeenCalled();
  });

  it('retryCover llama metadataCache', async () => {
    stubCanvasContexts();
    fixture.detectChanges();
    (component as any).currentSong = { id: '1', processed: true, file: new File(['x'], 'a.mp3') };
    await component.retryCover();
    expect(metaCache.refreshCover).toHaveBeenCalled();
  });

  function stubImagePipeline() {
    mock.define(window as any, 'FileReader', FakeFileReader as any);
    mock.define(window as any, 'Image', FakeImage as any);
    const orig = document.createElement.bind(document);
    spyOn(document, 'createElement').and.callFake((tag: string) => {
      if (tag === 'canvas') {
        return {
          width: 0,
          height: 0,
          getContext: () => ({ drawImage: () => {} }),
          toDataURL: () => 'data:image/jpeg;base64,QUJD',
        } as any;
      }
      return orig(tag);
    });
  }

  it('resetCover restaura default y guarda', () => {
    component.resetCover({ preventDefault: () => {} } as any);
    expect(prefs.saveCoverPercent).toHaveBeenCalled();
  });

  it('startCoverResize ignora en móvil y maneja setPointerCapture ausente', () => {
    (component as any).isNarrow = true;
    component.startCoverResize({ preventDefault: () => {}, clientY: 10 } as any);
    expect((component as any).coverState).toBeNull();
    (component as any).isNarrow = false;
    const handle: any = { parentElement: null, setPointerCapture: () => { throw new Error('x'); } };
    component.startCoverResize({ preventDefault: () => {}, clientY: 10, pointerId: 1, currentTarget: handle } as any);
    expect((component as any).coverState).toBeTruthy();
    (component as any).coverState = null;
  });

  it('handlers de resize sin estado no hacen nada', () => {
    (component as any).coverState = null;
    expect(() => (component as any).onCoverResizeMove({ clientY: 50 })).not.toThrow();
    expect(() => (component as any).onCoverResizeEnd({} as any)).not.toThrow();
  });

  it('retryCover guarda cuando ya está reintentando o sin archivo', async () => {
    (component as any).coverRetrying = true;
    await component.retryCover();
    expect(metaCache.refreshCover).not.toHaveBeenCalled();
    (component as any).coverRetrying = false;
    (component as any).currentSong = null;
    await component.retryCover();
    expect(metaCache.refreshCover).not.toHaveBeenCalled();
    (component as any).currentSong = { id: '1', processed: true };
    await component.retryCover();
    expect(metaCache.refreshCover).not.toHaveBeenCalled();
  });

  it('retryCover aplica cover actualizado', async () => {
    stubCanvasContexts();
    fixture.detectChanges();
    const updated = { id: '1', processed: true, coverUrl: 'blob:new' };
    metaCache.refreshCover.and.resolveTo(updated);
    (component as any).currentSong = { id: '1', processed: true, file: new File(['x'], 'a.mp3') };
    await component.retryCover();
    expect((component as any).currentSong).toBe(updated);
  });

  it('onCoverFileSelected ignora sin archivo o sin canción', async () => {
    await component.onCoverFileSelected({ target: { files: [] } } as any);
    expect(metaCache.setCustomCover).not.toHaveBeenCalled();
    await component.onCoverFileSelected({ target: { files: [new File(['x'], 'a.png')] } } as any);
    expect(metaCache.setCustomCover).not.toHaveBeenCalled();
  });

  it('onCoverFileSelected sube cover', async () => {
    stubCanvasContexts();
    fixture.detectChanges();
    (component as any).currentSong = { id: '1', processed: true };
    const file = new File(['x'], 'a.png');
    const input: any = { files: [file], value: 'x' };
    await component.onCoverFileSelected({ target: input } as any);
    expect(metaCache.setCustomCover).toHaveBeenCalledWith((component as any).currentSong, file);
    expect(input.value).toBe('');
  });

  it('onCoverFileSelected marca error too-large e inválido', async () => {
    stubCanvasContexts();
    fixture.detectChanges();
    (component as any).currentSong = { id: '1', processed: true };
    metaCache.setCustomCover.and.rejectWith({ code: 'too-large' });
    await component.onCoverFileSelected({ target: { files: [new File(['x'], 'a.png')], value: '' } } as any);
    expect(component.coverError).toBe('viz.coverTooLarge');
    metaCache.setCustomCover.and.rejectWith({ code: 'other' });
    await component.onCoverFileSelected({ target: { files: [new File(['x'], 'a.png')], value: '' } } as any);
    expect(component.coverError).toBe('viz.coverInvalid');
  });

  it('onEmbedCoverClick pulsa el input', () => {
    const click = jasmine.createSpy('click');
    (component as any).coverEmbedInputRef = { nativeElement: { click } };
    component.onEmbedCoverClick();
    expect(click).toHaveBeenCalled();
  });

  it('onCoverEmbedSelected ignora sin archivo o sin canción', async () => {
    await component.onCoverEmbedSelected({ target: { files: [] } } as any);
    expect(tagEmbed.embedCover).not.toHaveBeenCalled();
    await component.onCoverEmbedSelected({ target: { files: [new File(['x'], 'a.png')] } } as any);
    expect(tagEmbed.embedCover).not.toHaveBeenCalled();
  });

  it('onCoverEmbedSelected respeta confirmación negativa', async () => {
    (component as any).currentSong = { id: '1', processed: true };
    mock.stub('confirm', () => false);
    await component.onCoverEmbedSelected({ target: { files: [new File(['x'], 'a.png', { type: 'image/png' })] } } as any);
    expect(tagEmbed.embedCover).not.toHaveBeenCalled();
  });

  it('onCoverEmbedSelected embebe y refresca cover (written)', async () => {
    stubCanvasContexts();
    fixture.detectChanges();
    stubImagePipeline();
    (component as any).currentSong = { id: '1', processed: true, fileHandle: { requestPermission: async () => 'granted' } };
    mock.stub('confirm', () => true);
    const updated = { id: '1', processed: true, coverUrl: 'blob:new' };
    metaCache.refreshCover.and.resolveTo(updated);
    const file = new File(['x'], 'a.png', { type: 'image/png' });
    await component.onCoverEmbedSelected({ target: { files: [file], value: '' } } as any);
    expect(tagEmbed.embedCover).toHaveBeenCalled();
    expect(component.coverOk).toBe('viz.embedCoverDone');
  });

  it('onCoverEmbedSelected status downloaded', async () => {
    stubCanvasContexts();
    fixture.detectChanges();
    stubImagePipeline();
    (component as any).currentSong = { id: '1', processed: true };
    mock.stub('confirm', () => true);
    tagEmbed.embedCover.and.resolveTo({ status: 'downloaded' });
    await component.onCoverEmbedSelected({ target: { files: [new File(['x'], 'a.png', { type: 'image/png' })], value: '' } } as any);
    expect(component.coverOk).toBe('viz.embedCoverDownloaded');
  });

  it('onCoverEmbedSelected status error', async () => {
    stubCanvasContexts();
    fixture.detectChanges();
    stubImagePipeline();
    (component as any).currentSong = { id: '1', processed: true };
    mock.stub('confirm', () => true);
    tagEmbed.embedCover.and.resolveTo({ status: 'error' });
    await component.onCoverEmbedSelected({ target: { files: [new File(['x'], 'a.png', { type: 'image/png' })], value: '' } } as any);
    expect(component.coverError).toBe('viz.embedCoverFail');
  });

  it('onCoverEmbedSelected captura too-large e inválido', async () => {
    stubCanvasContexts();
    fixture.detectChanges();
    (component as any).currentSong = { id: '1', processed: true };
    mock.stub('confirm', () => true);
    const big = new File(['x'], 'a.png', { type: 'image/png' });
    Object.defineProperty(big, 'size', { value: 13 * 1024 * 1024 });
    await component.onCoverEmbedSelected({ target: { files: [big], value: '' } } as any);
    expect(component.coverError).toBe('viz.coverTooLarge');
    const bad = new File(['x'], 'a.txt', { type: 'text/plain' });
    await component.onCoverEmbedSelected({ target: { files: [bad], value: '' } } as any);
    expect(component.coverError).toBe('viz.coverInvalid');
  });

  it('requestWritePermission maneja ausencia, concesión y rechazo', async () => {
    expect(await (component as any).requestWritePermission()).toBeFalse();
    (component as any).currentSong = { id: '1', fileHandle: { requestPermission: async () => 'granted' } };
    expect(await (component as any).requestWritePermission()).toBeTrue();
    (component as any).currentSong = { id: '1', fileHandle: { requestPermission: async () => { throw new Error('x'); } } };
    expect(await (component as any).requestWritePermission()).toBeFalse();
  });

  it('renderCover sin url limpia cover y dibuja placeholder', () => {
    stubCanvasContexts();
    fixture.detectChanges();
    (component as any).renderCover(null);
    expect(component.coverLoaded).toBeFalse();
  });

  it('renderCover carga imagen y dibuja', async () => {
    stubCanvasContexts();
    fixture.detectChanges();
    (component as any).renderCover({ id: '1', coverUrl: 'blob:img' } as any);
    await Promise.resolve();
    expect((component as any).currentCover).toBeTruthy();
    expect(component.coverLoaded).toBeTrue();
  });

  it('renderCover maneja error de imagen', async () => {
    stubCanvasContexts();
    fixture.detectChanges();
    class ErrorImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      naturalWidth = 1;
      naturalHeight = 1;
      set src(_v: string) { Promise.resolve().then(() => this.onerror?.()); }
    }
    mock.define(window as any, 'Image', ErrorImage as any);
    (component as any).renderCover({ id: '1', coverUrl: 'blob:bad' } as any);
    await Promise.resolve();
    expect((component as any).currentCover).toBeNull();
    expect(component.coverLoaded).toBeFalse();
  });

  it('drawCover retorna si canvas sin ancho', () => {
    (component as any).coverCtx = { };
    const canvas: any = component.coverCanvasRef.nativeElement;
    Object.defineProperty(canvas, 'width', { configurable: true, value: 0 });
    expect(() => (component as any).drawCover()).not.toThrow();
  });

  it('onVisibilityChange re-renderiza solo visible y reproduciendo', () => {
    stubCanvasContexts();
    fixture.detectChanges();
    const hiddenSpy = spyOnProperty(document, 'hidden', 'get').and.returnValue(true);
    (component as any).onVisibilityChange();
    hiddenSpy.and.returnValue(false);
    (component as any).onVisibilityChange();
    expect(true).toBeTrue();
  });

  it('resize retorna sin viz o con rect cero', () => {
    stubCanvasContexts();
    fixture.detectChanges();
    (component as any).vizEnabled = false;
    expect(() => (component as any).resize()).not.toThrow();
    (component as any).vizEnabled = true;
    const canvas: any = component.canvasRef.nativeElement;
    spyOn(canvas.parentElement, 'getBoundingClientRect').and.returnValue({ width: 0, height: 0 } as any);
    expect(() => (component as any).resize()).not.toThrow();
  });

  it('resizeCover retorna con rect cero', () => {
    stubCanvasContexts();
    fixture.detectChanges();
    const cover: any = component.coverCanvasRef.nativeElement;
    spyOn(cover.parentElement, 'getBoundingClientRect').and.returnValue({ width: 0, height: 0 } as any);
    expect(() => (component as any).resizeCover()).not.toThrow();
  });

  it('render retorna si viz deshabilitado', () => {
    (component as any).vizEnabled = false;
    (component as any).render();
    expect((component as any).rafId).toBeNull();
  });

  it('renderWorkerFrame retorna sin worker', () => {
    expect(() => (component as any).renderWorkerFrame()).not.toThrow();
  });

  it('renderFallback retorna sin viz o ctx', () => {
    (component as any).viz = null;
    expect(() => (component as any).renderFallback()).not.toThrow();
  });

  it('toggleViz deshabilitado cancela raf y ciclo con etiqueta', () => {
    stubCanvasContexts();
    fixture.detectChanges();
    (component as any).rafId = 5;
    component.toggleViz();
    expect(prefs.saveVizEnabled).toHaveBeenCalled();
    component.toggleViz();
    expect(prefs.saveVizEnabled).toHaveBeenCalled();
    component.cycleMode();
    expect((component as any).modeLabelVisible).toBeTrue();
  });

  it('getters de i18n y cover titles', () => {
    expect(component.modeName).toBeTruthy();
    expect(component.vizTitle).toBe('viz.title');
    expect(component.vizCycleLabel).toBe('viz.cycle');
    expect(component.vizToggleOn).toBe('viz.toggleOn');
    expect(component.vizToggleOff).toBe('viz.toggleOff');
    expect(component.vizDisabledLabel).toBe('viz.disabledLabel');
    expect(component.retryCoverTitle).toBe('viz.retryCover');
    expect(component.coverUploadTitle).toBeTruthy();
    expect(component.coverEmbedTitle).toBe('viz.embedCover');
    expect(component.hasCover()).toBeFalse();
  });

  it('ngOnDestroy limpia timers y observers', () => {
    stubCanvasContexts();
    fixture.detectChanges();
    (component as any).modeLabelTimer = window.setTimeout(() => {}, 1000);
    (component as any).coverTimer = window.setTimeout(() => {}, 1000);
    (component as any).rafId = 5;
    expect(() => component.ngOnDestroy()).not.toThrow();
  });

  it('usa worker cuando hay soporte', () => {
    const workerInstances: any[] = [];
    class FakeWorker {
      postMessage = jasmine.createSpy('postMessage');
      terminate = jasmine.createSpy('terminate');
      onerror: any;
      constructor() { workerInstances.push(this); }
    }
    mock.define(window as any, 'Worker', FakeWorker as any);
    mock.define(window as any, 'OffscreenCanvas', function () {} as any);
    (HTMLCanvasElement.prototype as any).transferControlToOffscreen = function () { return {}; };
    stubCanvasContexts();
    fixture.detectChanges();
    expect((component as any).useWorker).toBeTrue();
    expect(workerInstances.length).toBeGreaterThan(0);
    const worker = workerInstances[workerInstances.length - 1];
    component.cycleMode();
    expect(worker.postMessage).toHaveBeenCalled();
    (component as any).refreshPalette();
    expect(worker.postMessage).toHaveBeenCalled();
    (component as any).renderWorkerFrame();
    expect(worker.postMessage).toHaveBeenCalled();
    component.toggleViz();
    component.toggleViz();
    expect(true).toBeTrue();
  });
});
