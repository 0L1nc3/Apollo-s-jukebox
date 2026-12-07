import { VizRenderer } from './viz-renderer';

function makeCtx() {
  const gradient = { addColorStop: jasmine.createSpy('addColorStop') };
  const ctx: any = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 0,
    shadowColor: '',
    shadowBlur: 0,
    globalCompositeOperation: '',
    globalAlpha: 1,
    fillRect: jasmine.createSpy('fillRect'),
    clearRect: jasmine.createSpy('clearRect'),
    beginPath: jasmine.createSpy('beginPath'),
    moveTo: jasmine.createSpy('moveTo'),
    lineTo: jasmine.createSpy('lineTo'),
    stroke: jasmine.createSpy('stroke'),
    arc: jasmine.createSpy('arc'),
    fill: jasmine.createSpy('fill'),
    closePath: jasmine.createSpy('closePath'),
    createLinearGradient: jasmine.createSpy('createLinearGradient').and.returnValue(gradient),
    createRadialGradient: jasmine.createSpy('createRadialGradient').and.returnValue(gradient),
    save: jasmine.createSpy('save'),
    restore: jasmine.createSpy('restore'),
    translate: jasmine.createSpy('translate'),
    rotate: jasmine.createSpy('rotate'),
    scale: jasmine.createSpy('scale'),
    quadraticCurveTo: jasmine.createSpy('quadraticCurveTo'),
    bezierCurveTo: jasmine.createSpy('bezierCurveTo'),
    setTransform: jasmine.createSpy('setTransform'),
    drawImage: jasmine.createSpy('drawImage'),
    measureText: jasmine.createSpy('measureText').and.returnValue({ width: 10 }),
    fillText: jasmine.createSpy('fillText'),
  };
  return { ctx: ctx as CanvasRenderingContext2D, gradient };
}

describe('VizRenderer', () => {
  const palette = { accent: '255,0,0', primary: '0,255,0', dark: '0,0,0', dimmer: '10,10,10', dot: '255,255,255' };

  it('renderiza bars', () => {
    const { ctx } = makeCtx();
    const r = new VizRenderer();
    r.setMode('bars');
    r.setPalette(palette);
    r.render(ctx as any, 200, 100, new Uint8Array(128).fill(100), true);
    expect((ctx as any).fillRect).toHaveBeenCalled();
  });

  it('renderiza line', () => {
    const { ctx } = makeCtx();
    const r = new VizRenderer();
    r.setMode('line');
    r.setPalette(palette);
    r.render(ctx as any, 200, 100, new Uint8Array(128).fill(64), true);
    expect((ctx as any).beginPath).toHaveBeenCalled();
  });

  it('renderiza radial', () => {
    const { ctx } = makeCtx();
    const r = new VizRenderer();
    r.setMode('radial');
    r.setPalette(palette);
    r.render(ctx as any, 200, 100, new Uint8Array(128).fill(64), true);
    expect((ctx as any).arc).toHaveBeenCalled();
  });

  it('renderiza blocks', () => {
    const { ctx } = makeCtx();
    const r = new VizRenderer();
    r.setMode('blocks');
    r.setPalette(palette);
    r.render(ctx as any, 200, 100, new Uint8Array(128).fill(200), true);
    expect((ctx as any).fillRect).toHaveBeenCalled();
  });

  it('modo reduced dibuja solo una vez', () => {
    const { ctx } = makeCtx();
    const r = new VizRenderer();
    r.setMode('bars');
    r.reducedMotion = true;
    r.render(ctx as any, 200, 100, new Uint8Array(128).fill(50), true);
    r.render(ctx as any, 200, 100, new Uint8Array(128).fill(80), true);
    expect((ctx as any).clearRect).toHaveBeenCalledTimes(1);
  });

  it('maneja buffer vacío', () => {
    const { ctx } = makeCtx();
    const r = new VizRenderer();
    expect(() => r.render(ctx as any, 200, 100, new Uint8Array(0), false)).not.toThrow();
  });
});
