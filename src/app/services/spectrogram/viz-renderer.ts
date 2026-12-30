import type { VizMode } from '../../models/song.model';

export interface VizPalette {
  accent: string;
  primary: string;
  dark: string;
  dimmer: string;
  dot: string;
}

export { VizMode };

const GLOW_SIZE = 128;

export class VizRenderer {
  private mode: VizMode = 'bars';
  private palette: VizPalette = {
    accent: '255, 32, 64',
    primary: '220, 20, 60',
    dark: '139, 0, 0',
    dimmer: '74, 0, 0',
    dot: '255, 255, 255',
  };
  private smoothBars: number[] = [];
  private peakValues: number[] = [];
  private peakFrames: number[] = [];
  private glowSprite: CanvasImageSource | null = null;
  private glowKey = '';
  private drawnOnce = false;
  reducedMotion = false;

  setMode(mode: VizMode): void {
    this.mode = mode;
  }

  setPalette(palette: VizPalette): void {
    this.palette = palette;
    this.glowSprite = null;
    this.glowKey = '';
  }

  render(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    data: Uint8Array,
    isPlaying: boolean,
  ): void {
    if (this.reducedMotion && this.drawnOnce) return;
    this.drawnOnce = true;
    ctx.clearRect(0, 0, w, h);
    const binCount = data.length;
    const barCount = Math.max(16, Math.floor(w / 8));
    this.ensureBuffers(barCount);
    const p = this.palette;

    switch (this.mode) {
      case 'line':
        this.renderLine(ctx, w, h, barCount, data, binCount, isPlaying, p);
        break;
      case 'radial':
        this.renderRadial(ctx, w, h, barCount, data, binCount, isPlaying, p);
        break;
      case 'blocks':
        this.renderBlocks(ctx, w, h, barCount, data, binCount, isPlaying, p);
        break;
      default:
        this.renderBars(ctx, w, h, barCount, data, binCount, isPlaying, p);
    }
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
    count: number,
    data: Uint8Array,
    binCount: number,
    isPlaying: boolean,
    p: VizPalette,
  ): void {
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
        this.drawGlow(ctx, x + bw / 2, barY, bw * 0.9, p.primary);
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
    count: number,
    data: Uint8Array,
    binCount: number,
    isPlaying: boolean,
    p: VizPalette,
  ): void {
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
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    this.smoothPath(ctx, xs, ys);
    if (isPlaying) {
      ctx.lineWidth = 6;
      ctx.globalAlpha = 0.3;
      ctx.strokeStyle = `rgb(${p.primary})`;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.strokeStyle = lineGrad;
    ctx.lineWidth = 2;
    ctx.stroke();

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
    barCount: number,
    data: Uint8Array,
    binCount: number,
    isPlaying: boolean,
    p: VizPalette,
  ): void {
    const count = Math.min(barCount, 48);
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
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();

      if (isPlaying) {
        this.drawGlow(ctx, x1, y1, (r1 - r0) * 0.12, p.primary);
      }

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
    barCount: number,
    data: Uint8Array,
    binCount: number,
    isPlaying: boolean,
    p: VizPalette,
  ): void {
    const cols = Math.min(barCount, 40);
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

  private drawGlow(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    rgb: string,
  ): void {
    const sprite = this.ensureGlowSprite(rgb);
    if (!sprite) return;
    const size = Math.max(radius * 2, 1);
    ctx.drawImage(sprite, x - size / 2, y - size / 2, size, size);
  }

  private ensureGlowSprite(rgb: string): CanvasImageSource | null {
    if (this.glowSprite && this.glowKey === rgb) return this.glowSprite;
    const grad = (
      g: { createRadialGradient(x0: number, y0: number, r0: number, x1: number, y1: number, r1: number): CanvasGradient },
    ): CanvasGradient => {
      const half = GLOW_SIZE / 2;
      const gr = g.createRadialGradient(half, half, 0, half, half, half);
      gr.addColorStop(0, `rgba(${rgb}, 0.85)`);
      gr.addColorStop(0.35, `rgba(${rgb}, 0.35)`);
      gr.addColorStop(1, `rgba(${rgb}, 0)`);
      return gr;
    };
    const paint = (ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D): void => {
      ctx.fillStyle = grad(ctx);
      ctx.fillRect(0, 0, GLOW_SIZE, GLOW_SIZE);
    };
    try {
      if (typeof OffscreenCanvas !== 'undefined') {
        const oc = new OffscreenCanvas(GLOW_SIZE, GLOW_SIZE);
        const g = oc.getContext('2d');
        if (!g) return null;
        paint(g);
        this.glowSprite = oc;
        this.glowKey = rgb;
        return oc;
      }
    } catch {
      /* fall back to HTMLCanvasElement */
    }
    const canvas = document.createElement('canvas');
    canvas.width = GLOW_SIZE;
    canvas.height = GLOW_SIZE;
    const g = canvas.getContext('2d');
    if (!g) return null;
    paint(g);
    this.glowSprite = canvas;
    this.glowKey = rgb;
    return canvas;
  }

  private barGradient(
    ctx: CanvasRenderingContext2D,
    y0: number,
    y1: number,
    p: VizPalette,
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
    p: VizPalette,
  ): void {
    this.drawGlow(ctx, x, y, 7, p.primary);
    ctx.fillStyle = `rgb(${p.dot})`;
    ctx.beginPath();
    ctx.arc(x, y, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  private centerLine(
    ctx: CanvasRenderingContext2D,
    w: number,
    centerY: number,
    p: VizPalette,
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
}