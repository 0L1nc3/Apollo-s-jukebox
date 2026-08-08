import { VizRenderer } from './viz-renderer';
import type { VizMode, VizPalette } from './viz-renderer';

interface InitMsg {
  type: 'init';
  canvas: OffscreenCanvas;
}
interface ResizeMsg {
  type: 'resize';
  width: number;
  height: number;
  dpr: number;
}
interface ModeMsg {
  type: 'mode';
  mode: VizMode;
}
interface PaletteMsg {
  type: 'palette';
  palette: VizPalette;
}
interface MotionMsg {
  type: 'motion';
  reduced: boolean;
}
interface DataMsg {
  type: 'data';
  freq: Uint8Array;
  isPlaying: boolean;
}
type WorkerMessage =
  | InitMsg
  | ResizeMsg
  | ModeMsg
  | PaletteMsg
  | MotionMsg
  | DataMsg;

type WorkerScope = {
  onmessage: ((e: MessageEvent<WorkerMessage>) => void) | null;
};

const ctx = self as unknown as WorkerScope;

let ctx2d: OffscreenCanvasRenderingContext2D | null = null;
let width = 0;
let height = 0;
let dpr = 1;
const renderer = new VizRenderer();

function applySize(): void {
  if (!ctx2d) return;
  const canvas = ctx2d.canvas;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function draw(freq: Uint8Array, isPlaying: boolean): void {
  if (!ctx2d || width === 0 || height === 0) return;
  renderer.render(ctx2d, width, height, freq, isPlaying);
}

ctx.onmessage = (e: MessageEvent<WorkerMessage>) => {
  const msg = e.data;
  switch (msg.type) {
    case 'init':
      ctx2d = msg.canvas.getContext('2d');
      break;
    case 'resize':
      width = msg.width;
      height = msg.height;
      dpr = msg.dpr || 1;
      applySize();
      break;
    case 'mode':
      renderer.setMode(msg.mode);
      break;
    case 'palette':
      renderer.setPalette(msg.palette);
      break;
    case 'motion':
      renderer.reducedMotion = msg.reduced;
      break;
    case 'data':
      draw(msg.freq, msg.isPlaying);
      break;
  }
};