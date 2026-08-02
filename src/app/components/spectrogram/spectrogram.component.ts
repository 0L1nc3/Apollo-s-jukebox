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

  private analyzer = inject<IAudioAnalyzer>(AUDIO_ANALYZER);
  private player = inject<IAudioPlayer>(AUDIO_PLAYER);

  get currentSong$() {
    return this.player.currentSong$;
  }
  get isPlaying$() {
    return this.player.isPlaying$;
  }

  private ctx!: CanvasRenderingContext2D;

  get frequencyDataValue() { return this.analyzer.frequencyDataValue; }
  get isPlayingValue() { return this.analyzer.isPlayingValue; }

  onCoverError(song: Song): void {
    song.coverUrl = undefined;
  }

  private rafId: number | null = null;
  private smoothBars: number[] = [];
  private peakValues: number[] = [];
  private peakFrames: number[] = [];
  private barCount = 64;

  ngAfterViewInit(): void {
    const canvas = this.canvasRef.nativeElement;
    this.ctx = canvas.getContext('2d')!;
    this.resize();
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
      grad.addColorStop(0, '#FF2040');
      grad.addColorStop(0.3, '#DC143C');
      grad.addColorStop(0.7, '#8B0000');
      grad.addColorStop(1, '#4a0000');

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
        ctx.shadowColor = '#DC143C';
        ctx.shadowBlur = 8 + val * 12;
        ctx.fill();
        ctx.shadowBlur = 0;
      } else {
        ctx.fill();
      }

      const peakY = centerY - this.peakValues[i] * maxH;
      ctx.fillStyle = '#fff';
      ctx.shadowColor = '#DC143C';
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
    gradLine.addColorStop(0.3, 'rgba(220,20,60,0.6)');
    gradLine.addColorStop(0.5, '#DC143C');
    gradLine.addColorStop(0.7, 'rgba(220,20,60,0.6)');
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
  }
}
