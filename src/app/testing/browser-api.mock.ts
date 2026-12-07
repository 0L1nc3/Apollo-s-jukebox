export class BrowserApiMock {
  private originals: Array<() => void> = [];

  stub<K extends keyof Window>(key: K, value: any): void {
    const win = window as any;
    const original = win[key];
    this.originals.push(() => { win[key] = original; });
    win[key] = value;
  }

  define(target: any, key: string, value: any): void {
    const original = target[key];
    const had = key in target;
    this.originals.push(() => {
      if (had) target[key] = original;
      else delete target[key];
    });
    try {
      target[key] = value;
    } catch {
      Object.defineProperty(target, key, { configurable: true, writable: true, value });
      this.originals[this.originals.length - 1] = () => {
        if (had) Object.defineProperty(target, key, { configurable: true, writable: true, value: original });
        else delete target[key];
      };
    }
  }

  restore(): void {
    for (let i = this.originals.length - 1; i >= 0; i--) this.originals[i]();
    this.originals = [];
  }
}

export function makeMatchMedia(matches: boolean) {
  return (query: string) => ({
    matches,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }) as unknown as MediaQueryList;
}

export class FakeImage {
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  naturalWidth = 100;
  naturalHeight = 50;
  width = 100;
  height = 50;
  private _src = '';
  set src(v: string) { this._src = v; Promise.resolve().then(() => this.onload?.()); }
  get src() { return this._src; }
}

export class FakeFileReader {
  result: string | ArrayBuffer | null = null;
  onload: ((e: any) => void) | null = null;
  onerror: ((e: any) => void) | null = null;
  readAsDataURL(_file: Blob): void {
    this.result = 'data:image/png;base64,AAAA';
    Promise.resolve().then(() => this.onload?.({ target: { result: this.result } }));
  }
  readAsArrayBuffer(_file: Blob): void {
    this.result = new ArrayBuffer(0);
    Promise.resolve().then(() => this.onload?.({ target: { result: this.result } }));
  }
}
