import {
  Component,
  ElementRef,
  ViewChild,
  AfterViewInit,
  OnDestroy,
  inject,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { IAudioAnalyzer } from '../../interfaces/audio-analyzer.interface';
import { IAudioPlayer } from '../../interfaces/audio-player.interface';
import { IPreferencesService } from '../../interfaces/preferences.interface';
import { IUiI18nService } from '../../i18n/i18n.interface';
import { AUDIO_ANALYZER, AUDIO_PLAYER, PREFERENCES_SERVICE, UI_I18N } from '../../interfaces/tokens';
import { Song, VizMode } from '../../models/song.model';
import { VizRenderer } from '../../services/spectrogram/viz-renderer';
import type { VizPalette } from '../../services/spectrogram/viz-renderer';
import { MetadataCacheService } from '../../services/metadata-cache.service';
import { TagEmbeddingService } from '../../services/tag-embedding.service';
import { readImageFile } from '../../utils/image.util';
import {
  clampCoverHeight,
  COVER_DEFAULT_PERCENT,
} from '../../cover-layout.util';

const VIZ_ORDER: VizMode[] = ['bars', 'line', 'radial', 'blocks'];
const VIZ_KEYS: Record<VizMode, string> = {
  bars: 'viz.bars',
  line: 'viz.line',
  radial: 'viz.radial',
  blocks: 'viz.blocks',
};

function hasWorkerSupport(): boolean {
  return (
    typeof OffscreenCanvas !== 'undefined' &&
    typeof HTMLCanvasElement.prototype.transferControlToOffscreen === 'function'
  );
}

@Component({
  selector: 'app-spectrogram',
  imports: [CommonModule],
  templateUrl: 'spectrogram.component.html',
  styleUrls: ['spectrogram.component.scss'],
})
export class SpectrogramComponent implements AfterViewInit, OnDestroy {
  @ViewChild('canvas', { static: true })
  canvasRef!: ElementRef<HTMLCanvasElement>;
  @ViewChild('coverCanvas', { static: true })
  coverCanvasRef!: ElementRef<HTMLCanvasElement>;
  @ViewChild('coverEmbedInput')
  coverEmbedInputRef?: ElementRef<HTMLInputElement>;

  private analyzer = inject<IAudioAnalyzer>(AUDIO_ANALYZER);
  private player = inject<IAudioPlayer>(AUDIO_PLAYER);
  private prefs = inject<IPreferencesService>(PREFERENCES_SERVICE);
  private i18n = inject<IUiI18nService>(UI_I18N);
  private metaCache = inject(MetadataCacheService);
  private tagEmbed = inject(TagEmbeddingService);

  vizMode: VizMode = this.prefs.loadVizMode() ?? 'bars';
  vizEnabled = this.prefs.loadVizEnabled() ?? true;
  modeLabelVisible = false;
  private modeLabelTimer: number | null = null;

  coverPct = this.prefs.loadCoverPercent() ?? COVER_DEFAULT_PERCENT;
  isNarrow =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(max-width: 767px)').matches;
  private mqMobile: MediaQueryList | null = null;
  private mqMobileHandler: ((e: MediaQueryListEvent) => void) | null = null;
  private coverState: {
    startY: number;
    height: number;
    startPct: number;
  } | null = null;

  get modeName(): string {
    return this.i18n.t(VIZ_KEYS[this.vizMode]);
  }

  get vizTitle(): string {
    return this.i18n.t('viz.title');
  }

  get vizCycleLabel(): string {
    return this.i18n.t('viz.cycle');
  }

  get vizToggleOn(): string {
    return this.i18n.t('viz.toggleOn');
  }

  get vizToggleOff(): string {
    return this.i18n.t('viz.toggleOff');
  }

  get vizDisabledLabel(): string {
    return this.i18n.t('viz.disabledLabel');
  }

  get retryCoverTitle(): string {
    return this.i18n.t('viz.retryCover');
  }

  get coverUploadTitle(): string {
    return this.i18n.t(this.hasCover() ? 'viz.changeCover' : 'viz.addCover');
  }

  get coverEmbedTitle(): string {
    return this.i18n.t('viz.embedCover');
  }

  private async requestWritePermission(): Promise<boolean> {
    const song = this.currentSong;
    if (!song?.fileHandle) return false;
    try {
      const res = await (song.fileHandle as any).requestPermission({ mode: 'readwrite' });
      return res === 'granted';
    } catch {
      return false;
    }
  }

  get currentSong$() {
    return this.player.currentSong$;
  }
  get isPlaying$() {
    return this.player.isPlaying$;
  }

  coverLoaded = false;
  coverRetrying = false;
  coverUploading = false;
  coverEmbedding = false;
  coverError: string | null = null;
  coverOk: string | null = null;
  private coverTimer: ReturnType<typeof setTimeout> | null = null;
  private currentSong: Song | null = null;
  private currentCover: { url: string; image: HTMLImageElement } | null = null;
  private pendingCoverUrl: string | null = null;

  private useWorker = false;
  private worker: Worker | null = null;
  private viz: VizRenderer | null = null;
  private ctx!: CanvasRenderingContext2D;
  private coverCtx!: CanvasRenderingContext2D;
  private coverResizeObserver: ResizeObserver | null = null;
  private vizResizeObserver: ResizeObserver | null = null;
  private visibilityObserver: IntersectionObserver | null = null;

  get frequencyDataValue() { return this.analyzer.frequencyDataValue; }
  get isPlayingValue() { return this.analyzer.isPlayingValue; }

  hasCover(): boolean {
    return this.currentCover !== null;
  }

  private rafId: number | null = null;
  private vizInitialized = false;
  private visible = false;
  private reducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private palette: VizPalette = {
    accent: '',
    primary: '',
    dark: '',
    dimmer: '',
    dot: '',
  };
  private paletteObserver: MutationObserver | null = null;

  cycleMode(): void {
    if (!this.vizEnabled) return;
    const idx = VIZ_ORDER.indexOf(this.vizMode);
    this.vizMode = VIZ_ORDER[(idx + 1) % VIZ_ORDER.length];
    this.prefs.saveVizMode(this.vizMode);
    this.showModeLabel();
    if (this.useWorker && this.worker) {
      this.worker.postMessage({ type: 'mode', mode: this.vizMode });
    } else {
      this.viz?.setMode(this.vizMode);
    }
    this.requestRender();
  }

  toggleViz(): void {
    this.vizEnabled = !this.vizEnabled;
    this.prefs.saveVizEnabled(this.vizEnabled);
    this.applyVizActiveState();
    if (this.vizEnabled) {
      if (this.vizInitialized) this.resize();
      this.requestRender();
    } else {
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    }
  }

  private applyVizActiveState(): void {
    const active = this.vizEnabled && this.visible && !this.reducedMotion;
    this.analyzer.setAnalyzerActive(active);
  }

  private showModeLabel(): void {
    this.modeLabelVisible = true;
    if (this.modeLabelTimer !== null) window.clearTimeout(this.modeLabelTimer);
    this.modeLabelTimer = window.setTimeout(() => {
      this.modeLabelVisible = false;
      this.modeLabelTimer = null;
    }, 1200);
  }

  private refreshPalette(): void {
    const style = getComputedStyle(document.documentElement);
    const read = (name: string, fallback: string): string => {
      const value = style.getPropertyValue(name).trim();
      return value.length > 0 ? value : fallback;
    };
    this.palette = {
      accent: read('--rgb-brand-accent', '255, 32, 64'),
      primary: read('--rgb-brand', '220, 20, 60'),
      dark: read('--rgb-brand-dark', '139, 0, 0'),
      dimmer: read('--rgb-brand-dimmer', '74, 0, 0'),
      dot: read('--rgb-text-highest', '255, 255, 255'),
    };
    if (this.useWorker && this.worker) {
      this.worker.postMessage({ type: 'palette', palette: { ...this.palette } });
    } else {
      this.viz?.setPalette({ ...this.palette });
    }
  }

  private initPaletteObserver(): void {
    this.refreshPalette();
    this.paletteObserver = new MutationObserver(() => this.refreshPalette());
    this.paletteObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'style'],
    });
  }

  ngAfterViewInit(): void {
    this.coverCtx = this.coverCanvasRef.nativeElement.getContext('2d')!;

    if (this.vizEnabled) {
      this.initVizContext();
      this.resize();
    }
    this.initPaletteObserver();
    this.initRenderControl();
    this.resizeCover();

    this.vizResizeObserver = new ResizeObserver(() => this.resize());
    this.vizResizeObserver.observe(this.canvasRef.nativeElement.parentElement!);

    this.coverResizeObserver = new ResizeObserver(() => this.resizeCover());
    this.coverResizeObserver.observe(
      this.coverCanvasRef.nativeElement.parentElement!,
    );

    this.visibilityObserver = new IntersectionObserver((entries) => {
      const visible = entries.some((e) => e.isIntersecting) && !this.reducedMotion;
      this.visible = visible;
      this.analyzer.setAnalyzerActive(visible && this.vizEnabled);
      if (visible && this.vizEnabled) this.requestRender();
    });
    this.visibilityObserver.observe(this.canvasRef.nativeElement.parentElement!);

    this.player.currentSong$.subscribe((song) => {
      this.currentSong = song;
      this.renderCover(song);
    });
    this.requestRender();

    this.mqMobile = window.matchMedia('(max-width: 767px)');
    this.mqMobileHandler = (e: MediaQueryListEvent) => (this.isNarrow = e.matches);
    this.mqMobile.addEventListener('change', this.mqMobileHandler);

    window.addEventListener('pointermove', this.onCoverResizeMove);
    window.addEventListener('pointerup', this.onCoverResizeEnd);
    window.addEventListener('pointercancel', this.onCoverResizeEnd);
  }

  startCoverResize(e: PointerEvent): void {
    if (this.isNarrow) return;
    e.preventDefault();
    const handle = e.currentTarget as HTMLElement;
    try {
      handle.setPointerCapture(e.pointerId);
    } catch {
    }
    this.coverState = {
      startY: e.clientY,
      height: handle.parentElement?.clientHeight ?? window.innerHeight,
      startPct: this.coverPct,
    };
    document.body.style.userSelect = 'none';
  }

  resetCover(e: Event): void {
    e.preventDefault();
    this.coverPct = COVER_DEFAULT_PERCENT;
    this.prefs.saveCoverPercent(this.coverPct);
  }

  async retryCover(): Promise<void> {
    const song = this.currentSong;
    if (this.coverRetrying || !song || (!song.file && !song.fileHandle)) return;
    this.coverRetrying = true;
    try {
      const updated = await this.metaCache.refreshCover(song);
      if (updated) {
        this.currentSong = updated;
        this.renderCover(updated);
      }
    } finally {
      this.coverRetrying = false;
    }
  }

  async onCoverFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || !this.currentSong) return;
    this.coverUploading = true;
    this.flashCover();
    try {
      await this.metaCache.setCustomCover(this.currentSong, file);
      this.renderCover(this.currentSong);
    } catch (err) {
      const code = (err as { code?: string })?.code;
      this.flashCover(
        undefined,
        code === 'too-large'
          ? this.i18n.t('viz.coverTooLarge')
          : this.i18n.t('viz.coverInvalid'),
      );
    } finally {
      this.coverUploading = false;
    }
  }

  onEmbedCoverClick(): void {
    this.coverEmbedInputRef?.nativeElement.click();
  }

  async onCoverEmbedSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || !this.currentSong) return;
    const canWriteDisk = await this.requestWritePermission();
    if (!window.confirm(this.i18n.t('viz.embedCoverConfirm'))) {
      return;
    }
    this.coverEmbedding = true;
    this.flashCover();
    try {
      const image = await readImageFile(file);
      const result = await this.tagEmbed.embedCover(this.currentSong, image, canWriteDisk);
      if (result.status === 'error') {
        this.flashCover(undefined, this.i18n.t('viz.embedCoverFail'));
        return;
      }
      const updated = await this.metaCache.refreshCover(this.currentSong);
      if (updated) {
        this.currentSong = updated;
        this.renderCover(updated);
      }
      this.flashCover(
        this.i18n.t(
          result.status === 'downloaded' ? 'viz.embedCoverDownloaded' : 'viz.embedCoverDone',
        ),
      );
    } catch (err) {
      const code = (err as { code?: string })?.code;
      this.flashCover(
        undefined,
        code === 'too-large'
          ? this.i18n.t('viz.coverTooLarge')
          : this.i18n.t('viz.coverInvalid'),
      );
    } finally {
      this.coverEmbedding = false;
    }
  }

  onCoverResizeMove = (e: PointerEvent): void => {
    const st = this.coverState;
    if (!st) return;
    const deltaPct = ((e.clientY - st.startY) / st.height) * 100;
    this.coverPct = clampCoverHeight(st.startPct + deltaPct);
  };

  onCoverResizeEnd = (e: PointerEvent): void => {
    if (!this.coverState) return;
    this.coverState = null;
    document.body.style.userSelect = '';
    this.prefs.saveCoverPercent(this.coverPct);
  };

  private initVizContext(): void {
    const canvas = this.canvasRef.nativeElement;
    if (hasWorkerSupport()) {
      try {
        const offscreen = canvas.transferControlToOffscreen();
        const worker = new Worker(
          new URL('../../services/spectrogram/spectrogram.worker', import.meta.url),
          { type: 'module' },
        );
        worker.onerror = () => {
          /* sin fallback en caliente tras transferir el canvas */
        };
        worker.postMessage({ type: 'init', canvas: offscreen }, [offscreen]);
        worker.postMessage({ type: 'mode', mode: this.vizMode });
        if (this.reducedMotion) {
          worker.postMessage({ type: 'motion', reduced: true });
        }
        this.worker = worker;
        this.useWorker = true;
        return;
      } catch {
        /* caer a main thread */
      }
    }
    this.viz = new VizRenderer();
    this.viz.setMode(this.vizMode);
    this.viz.reducedMotion = this.reducedMotion;
    this.ctx = canvas.getContext('2d')!;
  }

  private initRenderControl(): void {
    this.player.isPlaying$.subscribe(() => this.requestRender());
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  private onVisibilityChange = (): void => {
    if (!document.hidden && this.isPlayingValue) this.requestRender();
  };

  private resize(): void {
    if (!this.vizInitialized || !this.vizEnabled) return;
    const canvas = this.canvasRef.nativeElement;
    const rect = canvas.parentElement!.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const dpr = window.devicePixelRatio || 1;
    if (this.useWorker && this.worker) {
      this.worker.postMessage({
        type: 'resize',
        width: rect.width,
        height: rect.height,
        dpr,
      });
    } else {
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    this.requestRender();
  }

  private resizeCover(): void {
    const canvas = this.coverCanvasRef.nativeElement;
    const rect = canvas.parentElement!.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    this.coverCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.drawCover();
  }

  private renderCover(song: Song | null): void {
    this.revokeCover(song);
    const url = song?.coverUrl;
    if (!url) {
      this.pendingCoverUrl = null;
      this.coverLoaded = false;
      this.drawCover();
      return;
    }
    this.pendingCoverUrl = url;
    const img = new Image();
    img.onload = () => {
      if (this.pendingCoverUrl !== url) return;
      this.currentCover = { url, image: img };
      this.coverLoaded = true;
      this.drawCover();
    };
    img.onerror = () => {
      if (this.pendingCoverUrl !== url) return;
      this.currentCover = null;
      this.coverLoaded = false;
      this.drawCover();
    };
    img.src = url;
  }

  private revokeCover(song: Song | null): void {
    if (
      this.currentCover &&
      song &&
      song.coverUrl &&
      this.currentCover.url !== song.coverUrl
    ) {
      URL.revokeObjectURL(this.currentCover.url);
    }
    this.currentCover = null;
  }

  private drawCover(): void {
    const canvas = this.coverCanvasRef.nativeElement;
    if (!this.coverCtx || canvas.width === 0) return;
    const ctx = this.coverCtx;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.width / dpr;
    const h = canvas.height / dpr;

    if (!this.currentCover) {
      this.drawPlaceholder(ctx, w, h);
      return;
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const img = this.currentCover.image;
    const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    const dx = (w - dw) / 2;
    const dy = (h - dh) / 2;
    ctx.save();
    ctx.drawImage(img, dx, dy, dw, dh);
    const bottom = ctx.createLinearGradient(0, h * 0.55, 0, h);
    bottom.addColorStop(0, 'rgba(0,0,0,0)');
    bottom.addColorStop(1, `rgba(${this.palette.dimmer}, 0.55)`);
    ctx.fillStyle = bottom;
    ctx.fillRect(0, 0, w, h);
    const ring = Math.min(w, h) * 0.08;
    ctx.strokeStyle = `rgba(${this.palette.primary}, 0.35)`;
    ctx.lineWidth = Math.max(1, ring / 2);
    ctx.strokeRect(dx + ring / 2, dy + ring / 2, dw - ring, dh - ring);
    ctx.restore();
  }

  private drawPlaceholder(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const centerX = w / 2;
    const dim = Math.min(w, h) * 0.5;
    const r = dim / 2;

    ctx.clearRect(0, 0, w, h);

    const bg = ctx.createRadialGradient(centerX, h / 2, r * 0.1, centerX, h / 2, r);
    bg.addColorStop(0, `rgb(${this.palette.dark})`);
    bg.addColorStop(1, `rgb(${this.palette.dimmer})`);
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(centerX, h / 2, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.lineWidth = Math.max(1, r * 0.02);
    ctx.strokeStyle = `rgba(${this.palette.primary}, 0.6)`;
    ctx.beginPath();
    ctx.arc(centerX, h / 2, r * 0.6, 0, Math.PI * 2);
    ctx.stroke();
  }

  private requestRender(): void {
    if (!this.vizEnabled) return;
    if (this.rafId !== null) return;
    if (!this.vizInitialized) {
      this.vizInitialized = true;
      this.initVizContext();
      this.resize();
    }
    this.render();
  }

  private render(): void {
    if (!this.vizEnabled) {
      this.rafId = null;
      return;
    }
    if (this.useWorker) {
      this.renderWorkerFrame();
    } else {
      this.renderFallback();
    }
    const isPlaying = this.isPlayingValue;
    if (isPlaying && !document.hidden && this.visible && !this.reducedMotion) {
      this.rafId = requestAnimationFrame(() => {
        this.rafId = null;
        this.render();
      });
    } else {
      this.rafId = null;
    }
  }

  private renderWorkerFrame(): void {
    if (!this.worker) return;
    const freq = this.frequencyDataValue;
    const copy = freq.slice();
    this.worker.postMessage(
      { type: 'data', freq: copy, isPlaying: this.isPlayingValue },
      [copy.buffer],
    );
  }

  private renderFallback(): void {
    if (!this.viz || !this.ctx) return;
    const canvas = this.canvasRef.nativeElement;
    const rect = canvas.parentElement!.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    this.viz.render(this.ctx, w, h, this.frequencyDataValue, this.isPlayingValue);
  }

  private flashCover(ok?: string, err?: string): void {
    if (this.coverTimer !== null) {
      clearTimeout(this.coverTimer);
      this.coverTimer = null;
    }
    this.coverOk = ok ?? null;
    this.coverError = err ?? null;
    if (ok ?? err) {
      this.coverTimer = setTimeout(() => {
        this.coverOk = null;
        this.coverError = null;
        this.coverTimer = null;
      }, 4000);
    }
  }

  ngOnDestroy(): void {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.modeLabelTimer !== null) window.clearTimeout(this.modeLabelTimer);
    if (this.coverTimer !== null) clearTimeout(this.coverTimer);
    if (this.mqMobile && this.mqMobileHandler) {
      this.mqMobile.removeEventListener('change', this.mqMobileHandler);
    }
    window.removeEventListener('pointermove', this.onCoverResizeMove);
    window.removeEventListener('pointerup', this.onCoverResizeEnd);
    window.removeEventListener('pointercancel', this.onCoverResizeEnd);
    this.coverResizeObserver?.disconnect();
    this.vizResizeObserver?.disconnect();
    this.visibilityObserver?.disconnect();
    this.analyzer.setAnalyzerActive(false);
    this.paletteObserver?.disconnect();
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    if (this.currentCover) URL.revokeObjectURL(this.currentCover.url);
    this.worker?.terminate();
    this.worker = null;
  }
}