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
import { AUDIO_ANALYZER, AUDIO_PLAYER } from '../../interfaces/tokens';
import { Song } from '../../models/song.model';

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
  private palette = {
    accent: '',
    primary: '',
    dark: '',
    dimmer: '',
    dot: '',
  };

  private loadPalette(): void {
    const style = getComputedStyle(document.documentElement);
    const read = (name: string): string =>
      style.getPropertyValue(name).trim();
    this.palette = {
      accent: read('--rgb-brand-accent'),
      primary: read('--rgb-brand'),
      dark: read('--rgb-brand-dark'),
      dimmer: read('--rgb-brand-dimmer'),
      dot: read('--rgb-text-highest'),
    };
  }

  ngAfterViewInit(): void {
    const canvas = this.canvasRef.nativeElement;
    this.ctx = canvas.getContext('2d')!;
    this.coverCtx = this.coverCanvasRef.nativeElement.getContext('2d')!;
    this.resize();

    this.coverResizeObserver = new ResizeObserver(() => this.resizeCover());
    this.coverResizeObserver.observe(this.coverCanvasRef.nativeElement);

    this.player.currentSong$.subscribe((song) => this.renderCover(song));
    this.loop();
  }

  private resize(): void {
    const canvas = this.canvasRef.nativeElement;
    const rect = canvas.parentElement!.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    canvas.style.width = rect.width + 'px';
    canvas.style.height = rect.height + 'px';
    this.ctx.scale(dpr, dpr);
    this.barCount = Math.max(16, Math.floor(rect.width / 8));
  }

  private resizeCover(): void {
    const canvas = this.coverCanvasRef.nativeElement;
    const rect = canvas.parentElement!.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    canvas.style.width = rect.width + 'px';
    canvas.style.height = rect.height + 'px';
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
    this.loadPalette();
    const p = this.palette;

    if (this.smoothBars.length !== this.barCount) {
      this.smoothBars = new Array(this.barCount).fill(0);
      this.peakValues = new Array(this.barCount).fill(0);
      this.peakFrames = new Array(this.barCount).fill(0);
    }

    ctx.clearRect(0, 0, w, h);

    const centerY = h / 2;
    const maxH = centerY * 0.85;

    for (let i = 0; i < this.barCount; i++) {
      const binIdx = Math.min(
        Math.floor((i / this.barCount) * binCount),
        binCount - 1,
      );
      const raw = isPlaying && data.length > 0 ? data[binIdx] / 255 : 0;
      this.smoothBars[i] += (raw - this.smoothBars[i]) * 0.3;
      const val = Math.max(0, this.smoothBars[i]);
      const barH = val * maxH;
      const bw = (w / this.barCount) * 0.7;
      const gap = (w / this.barCount) * 0.3;
      const x = i * (bw + gap) + gap / 2;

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

      const grad = ctx.createLinearGradient(0, centerY - barH, 0, centerY);
      grad.addColorStop(0, `rgb(${p.accent})`);
      grad.addColorStop(0.3, `rgb(${p.primary})`);
      grad.addColorStop(0.7, `rgb(${p.dark})`);
      grad.addColorStop(1, `rgb(${p.dimmer})`);

      ctx.fillStyle = grad;

      const radius = Math.min(bw / 2, 3);
      const barY = centerY - barH;
      const barW = bw;

      ctx.beginPath();
      ctx.moveTo(x + radius, barY);
      ctx.lineTo(x + barW - radius, barY);
      ctx.quadraticCurveTo(x + barW, barY, x + barW, barY + radius);
      ctx.lineTo(x + barW, centerY);
      ctx.lineTo(x, centerY);
      ctx.lineTo(x, barY + radius);
      ctx.quadraticCurveTo(x, barY, x + radius, barY);
      ctx.closePath();
      ctx.fill();

      if (isPlaying) {
        ctx.shadowColor = `rgb(${p.primary})`;
        ctx.shadowBlur = 8 + val * 12;
        ctx.fill();
        ctx.shadowBlur = 0;
      } else {
        ctx.fill();
      }

      const peakY = centerY - this.peakValues[i] * maxH;
      ctx.fillStyle = `rgb(${p.dot})`;
      ctx.shadowColor = `rgb(${p.primary})`;
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.arc(x + barW / 2, peakY, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      const mirrorY = centerY + barH;
      ctx.fillStyle = grad;
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.moveTo(x + radius, centerY);
      ctx.lineTo(x + barW - radius, centerY);
      ctx.quadraticCurveTo(x + barW, centerY, x + barW, centerY + radius);
      ctx.lineTo(x + barW, mirrorY);
      ctx.lineTo(x, mirrorY);
      ctx.lineTo(x, centerY + radius);
      ctx.quadraticCurveTo(x, centerY, x + radius, centerY);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    const gradLine = ctx.createLinearGradient(0, centerY - 1, 0, centerY + 1);
    gradLine.addColorStop(0, 'transparent');
    gradLine.addColorStop(0.3, `rgba(${p.primary}, 0.6)`);
    gradLine.addColorStop(0.5, `rgb(${p.primary})`);
    gradLine.addColorStop(0.7, `rgba(${p.primary}, 0.6)`);
    gradLine.addColorStop(1, 'transparent');
    ctx.fillStyle = gradLine;
    ctx.fillRect(0, centerY - 1, w, 2);

    this.rafId = requestAnimationFrame(() => this.render());
  }

  ngOnDestroy(): void {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.coverResizeObserver?.disconnect();
    if (this.currentCover) URL.revokeObjectURL(this.currentCover.url);
  }
}