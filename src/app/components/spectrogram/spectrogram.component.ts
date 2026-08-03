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
import { AUDIO_ANALYZER, AUDIO_PLAYER, PREFERENCES_SERVICE } from '../../interfaces/tokens';
import { Song, VizMode } from '../../models/song.model';

const VIZ_ORDER: VizMode[] = ['bars', 'line', 'radial', 'blocks'];
const VIZ_LABELS: Record<VizMode, string> = {
  bars: 'Barras',
  line: 'Línea',
  radial: 'Radial',
  blocks: 'Bloques',
};

interface Palette {
  accent: string;
  primary: string;
  dark: string;
  dimmer: string;
  dot: string;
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

  private analyzer = inject<IAudioAnalyzer>(AUDIO_ANALYZER);
  private player = inject<IAudioPlayer>(AUDIO_PLAYER);
  private prefs = inject<IPreferencesService>(PREFERENCES_SERVICE);

  vizMode: VizMode = this.prefs.loadVizMode() ?? 'bars';
  modeLabelVisible = false;
  private modeLabelTimer: number | null = null;

  get modeName(): string {
    return VIZ_LABELS[this.vizMode];
  }

  get currentSong$() {
    return this.player.currentSong$;
  }
  get isPlaying$() {
    return this.player.isPlaying$;
  }

  coverLoaded = false;
  private currentCover: { url: string; image: HTMLImageElement } | null = null;
  private pendingCoverUrl: string | null = null;

  private ctx!: CanvasRenderingContext2D;
  private coverCtx!: CanvasRenderingContext2D;
  private coverResizeObserver: ResizeObserver | null = null;
  private vizResizeObserver: ResizeObserver | null = null;

  get frequencyDataValue() { return this.analyzer.frequencyDataValue; }
  get isPlayingValue() { return this.analyzer.isPlayingValue; }

  hasCover(): boolean {
    return this.currentCover !== null;
  }

  private rafId: number | null = null;
  private smoothBars: number[] = [];
  private peakValues: number[] = [];
  private peakFrames: number[] = [];
  private barCount = 64;
  private palette: Palette = {
    accent: '',
    primary: '',
    dark: '',
    dimmer: '',
    dot: '',
  };

  cycleMode(): void {
    const idx = VIZ_ORDER.indexOf(this.vizMode);
    this.vizMode = VIZ_ORDER[(idx + 1) % VIZ_ORDER.length];
    this.prefs.saveVizMode(this.vizMode);
    this.showModeLabel();
  }

  private showModeLabel(): void {
    this.modeLabelVisible = true;
    if (this.modeLabelTimer !== null) window.clearTimeout(this.modeLabelTimer);
    this.modeLabelTimer = window.setTimeout(() => {
      this.modeLabelVisible = false;
      this.modeLabelTimer = null;
    }, 1200);
  }

  private loadPalette(): Palette {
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
    return this.palette;
  }

  ngAfterViewInit(): void {
    const canvas = this.canvasRef.nativeElement;
    this.ctx = canvas.getContext('2d')!;
    this.coverCtx = this.coverCanvasRef.nativeElement.getContext('2d')!;
    this.resize();
    this.resizeCover();

    this.vizResizeObserver = new ResizeObserver(() => this.resize());
    this.vizResizeObserver.observe(this.canvasRef.nativeElement.parentElement!);

    this.coverResizeObserver = new ResizeObserver(() => this.resizeCover());
    this.coverResizeObserver.observe(
      this.coverCanvasRef.nativeElement.parentElement!,
    );

    this.player.currentSong$.subscribe((song) => this.renderCover(song));
    this.loop();
  }

  private resize(): void {
    const canvas = this.canvasRef.nativeElement;
    const rect = canvas.parentElement!.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.barCount = Math.max(16, Math.floor(rect.width / 8));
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

    this.loadPalette();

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

  private loop(): void {
    this.render();
  }

  private render(): void {
    const canvas = this.canvasRef.nativeElement;
    const rect = canvas.parentElement!.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    const ctx = this.ctx;
    const data = this.frequencyDataValue;
    const isPlaying = this.isPlayingValue;
    const binCount = data.length;
    const p = this.loadPalette();

    ctx.clearRect(0, 0, w, h);

    switch (this.vizMode) {
      case 'line':
        this.renderLine(ctx, w, h, data, binCount, isPlaying, p);
        break;
      case 'radial':
        this.renderRadial(ctx, w, h, data, binCount, isPlaying, p);
        break;
      case 'blocks':
        this.renderBlocks(ctx, w, h, data, binCount, isPlaying, p);
        break;
      default:
        this.renderBars(ctx, w, h, data, binCount, isPlaying, p);
    }

    this.rafId = requestAnimationFrame(() => this.render());
  }

  private ensureBuffers(count: number): void {
    if (this.smoothBars.length !== count) {
      this.smoothBars = new Array(count).fill(0);
      this.peakValues = new Array(count).fill(0);
      this.peakFrames = new Array(count).fill(0);
    }
  }

  private sampleValue(
    i: number,
    count: number,
    data: Uint8Array,
    binCount: number,
    isPlaying: boolean,
  ): number {
    const binIdx = Math.min(
      Math.floor((i / count) * binCount),
      binCount - 1,
    );
    const raw = isPlaying && data.length > 0 ? data[binIdx] / 255 : 0;
    this.smoothBars[i] += (raw - this.smoothBars[i]) * 0.3;
    const val = Math.max(0, this.smoothBars[i]);
    if (val > this.peakValues[i]) {
      this.peakValues[i] = val;
      this.peakFrames[i] = 0;
    } else {
      this.peakFrames[i]++;
      if (this.peakFrames[i] > 8) {
        this.peakValues[i] -= 0.015;
        if (this.peakValues[i] < 0) this.peakValues[i] = 0;
      }
    }
    return val;
  }

  private renderBars(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    data: Uint8Array,
    binCount: number,
    isPlaying: boolean,
    p: Palette,
  ): void {
    const count = this.barCount;
    this.ensureBuffers(count);
    const centerY = h / 2;
    const maxH = centerY * 0.85;

    for (let i = 0; i < count; i++) {
      const val = this.sampleValue(i, count, data, binCount, isPlaying);
      const barH = val * maxH;
      const bw = (w / count) * 0.7;
      const gap = (w / count) * 0.3;
      const x = i * (bw + gap) + gap / 2;
      const barY = centerY - barH;
      const radius = Math.min(bw / 2, 3);

      const grad = this.barGradient(ctx, centerY - barH, centerY, p);
      ctx.fillStyle = grad;
      this.barPath(ctx, x, barY, bw, centerY, radius);
      ctx.fill();

      if (isPlaying) {
        ctx.shadowColor = `rgb(${p.primary})`;
        ctx.shadowBlur = 8 + val * 12;
        ctx.fill();
        ctx.shadowBlur = 0;
      }

      this.peakDot(ctx, x + bw / 2, centerY - this.peakValues[i] * maxH, p);

      ctx.globalAlpha = 0.45;
      this.barPath(ctx, x, centerY, bw, centerY + barH, radius);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    this.centerLine(ctx, w, centerY, p);
  }

  private renderLine(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    data: Uint8Array,
    binCount: number,
    isPlaying: boolean,
    p: Palette,
  ): void {
    const count = this.barCount;
    this.ensureBuffers(count);
    const centerY = h / 2;
    const maxH = centerY * 0.85;
    const step = w / count;
    const xs: number[] = [];
    const ys: number[] = [];

    for (let i = 0; i < count; i++) {
      const val = this.sampleValue(i, count, data, binCount, isPlaying);
      xs.push(i * step + step / 2);
      ys.push(centerY - val * maxH);
    }

    const areaGrad = ctx.createLinearGradient(0, centerY - maxH, 0, centerY);
    areaGrad.addColorStop(0, `rgba(${p.accent}, 0.28)`);
    areaGrad.addColorStop(1, `rgba(${p.dimmer}, 0.02)`);
    ctx.beginPath();
    ctx.moveTo(xs[0], centerY);
    this.smoothPath(ctx, xs, ys);
    ctx.lineTo(xs[count - 1], centerY);
    ctx.closePath();
    ctx.fillStyle = areaGrad;
    ctx.fill();

    const lineGrad = ctx.createLinearGradient(0, centerY - maxH, 0, centerY);
    lineGrad.addColorStop(0, `rgb(${p.accent})`);
    lineGrad.addColorStop(1, `rgb(${p.primary})`);
    ctx.strokeStyle = lineGrad;
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.shadowColor = `rgb(${p.primary})`;
    ctx.shadowBlur = isPlaying ? 8 : 0;
    ctx.beginPath();
    this.smoothPath(ctx, xs, ys);
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    this.smoothPath(ctx, xs, ys.map((y) => centerY * 2 - y));
    ctx.stroke();
    ctx.globalAlpha = 1;

    for (let i = 0; i < count; i++) {
      this.peakDot(ctx, xs[i], centerY - this.peakValues[i] * maxH, p);
    }

    this.centerLine(ctx, w, centerY, p);
  }

  private renderRadial(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    data: Uint8Array,
    binCount: number,
    isPlaying: boolean,
    p: Palette,
  ): void {
    const count = Math.min(this.barCount, 48);
    this.ensureBuffers(count);
    const cx = w / 2;
    const cy = h / 2;
    const r0 = Math.min(w, h) * 0.12;
    const r1 = Math.min(w, h) * 0.42;

    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, r1);
    glow.addColorStop(0, `rgba(${p.dimmer}, 0.55)`);
    glow.addColorStop(1, `rgba(${p.dimmer}, 0)`);
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    ctx.lineCap = 'round';
    for (let i = 0; i < count; i++) {
      const val = this.sampleValue(i, count, data, binCount, isPlaying);
      const ang = (i / count) * Math.PI * 2 - Math.PI / 2;
      const len = r0 + val * (r1 - r0);
      const x0 = cx + Math.cos(ang) * r0;
      const y0 = cy + Math.sin(ang) * r0;
      const x1 = cx + Math.cos(ang) * len;
      const y1 = cy + Math.sin(ang) * len;

      const grad = ctx.createLinearGradient(x0, y0, x1, y1);
      grad.addColorStop(0, `rgb(${p.dimmer})`);
      grad.addColorStop(1, `rgb(${p.primary})`);
      ctx.strokeStyle = grad;
      ctx.lineWidth = Math.max(1.5, (r1 - r0) * 0.03);
      ctx.shadowColor = `rgb(${p.primary})`;
      ctx.shadowBlur = isPlaying ? 6 + val * 8 : 0;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
      ctx.shadowBlur = 0;

      const peakLen = r0 + this.peakValues[i] * (r1 - r0);
      this.peakDot(
        ctx,
        cx + Math.cos(ang) * peakLen,
        cy + Math.sin(ang) * peakLen,
        p,
      );
    }

    ctx.strokeStyle = `rgba(${p.primary}, 0.25)`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, r0, 0, Math.PI * 2);
    ctx.stroke();
  }

  private renderBlocks(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    data: Uint8Array,
    binCount: number,
    isPlaying: boolean,
    p: Palette,
  ): void {
    const cols = Math.min(this.barCount, 40);
    const rows = 8;
    this.ensureBuffers(cols);
    const centerY = h / 2;
    const maxH = centerY * 0.85;
    const bw = (w / cols) * 0.78;
    const gap = (w / cols) * 0.22;
    const bh = maxH / rows;
    const radius = Math.min(bw * 0.25, 2);

    for (let i = 0; i < cols; i++) {
      const val = this.sampleValue(i, cols, data, binCount, isPlaying);
      const lit = Math.round(val * rows);
      const x = i * (bw + gap) + gap / 2;

      for (let r = 0; r < rows; r++) {
        const litNow = r < lit;
        const topY = centerY - (r + 1) * bh;

        if (litNow) {
          const grad = ctx.createLinearGradient(0, topY, 0, topY + bh);
          grad.addColorStop(0, `rgb(${p.accent})`);
          grad.addColorStop(1, `rgb(${p.dimmer})`);
          ctx.fillStyle = grad;
        } else {
          ctx.fillStyle = `rgba(${p.dimmer}, 0.18)`;
        }
        this.roundedRect(ctx, x, topY, bw, bh, radius);
        ctx.fill();

        ctx.globalAlpha = litNow ? 0.45 : 0.14;
        this.roundedRect(ctx, x, centerY + r * bh, bw, bh, radius);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }

    this.centerLine(ctx, w, centerY, p);
  }

  private barGradient(
    ctx: CanvasRenderingContext2D,
    y0: number,
    y1: number,
    p: Palette,
  ): CanvasGradient {
    const grad = ctx.createLinearGradient(0, y0, 0, y1);
    grad.addColorStop(0, `rgb(${p.accent})`);
    grad.addColorStop(0.3, `rgb(${p.primary})`);
    grad.addColorStop(0.7, `rgb(${p.dark})`);
    grad.addColorStop(1, `rgb(${p.dimmer})`);
    return grad;
  }

  private barPath(
    ctx: CanvasRenderingContext2D,
    x: number,
    y0: number,
    w: number,
    y1: number,
    radius: number,
  ): void {
    if (y1 - y0 <= 0) return;
    ctx.beginPath();
    ctx.moveTo(x + radius, y0);
    ctx.lineTo(x + w - radius, y0);
    ctx.quadraticCurveTo(x + w, y0, x + w, y0 + radius);
    ctx.lineTo(x + w, y1);
    ctx.lineTo(x, y1);
    ctx.lineTo(x, y0 + radius);
    ctx.quadraticCurveTo(x, y0, x + radius, y0);
    ctx.closePath();
  }

  private roundedRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    radius: number,
  ): void {
    const r = Math.min(radius, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  private smoothPath(
    ctx: CanvasRenderingContext2D,
    xs: number[],
    ys: number[],
  ): void {
    const n = xs.length;
    if (n === 0) return;
    ctx.moveTo(xs[0], ys[0]);
    if (n === 1) return;
    for (let i = 0; i < n - 1; i++) {
      const mx = (xs[i] + xs[i + 1]) / 2;
      const my = (ys[i] + ys[i + 1]) / 2;
      ctx.quadraticCurveTo(xs[i], ys[i], mx, my);
    }
    ctx.lineTo(xs[n - 1], ys[n - 1]);
  }

  private peakDot(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    p: Palette,
  ): void {
    ctx.fillStyle = `rgb(${p.dot})`;
    ctx.shadowColor = `rgb(${p.primary})`;
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.arc(x, y, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  private centerLine(
    ctx: CanvasRenderingContext2D,
    w: number,
    centerY: number,
    p: Palette,
  ): void {
    const gradLine = ctx.createLinearGradient(0, centerY - 1, 0, centerY + 1);
    gradLine.addColorStop(0, 'transparent');
    gradLine.addColorStop(0.3, `rgba(${p.primary}, 0.6)`);
    gradLine.addColorStop(0.5, `rgb(${p.primary})`);
    gradLine.addColorStop(0.7, `rgba(${p.primary}, 0.6)`);
    gradLine.addColorStop(1, 'transparent');
    ctx.fillStyle = gradLine;
    ctx.fillRect(0, centerY - 1, w, 2);
  }

  ngOnDestroy(): void {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.modeLabelTimer !== null) window.clearTimeout(this.modeLabelTimer);
    this.coverResizeObserver?.disconnect();
    this.vizResizeObserver?.disconnect();
    if (this.currentCover) URL.revokeObjectURL(this.currentCover.url);
  }
}
