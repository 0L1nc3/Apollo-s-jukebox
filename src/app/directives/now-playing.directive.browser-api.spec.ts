import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NowPlayingDirective } from './now-playing.directive';

class FakeResizeObserver {
  static last: FakeResizeObserver | null = null;
  cb: ResizeObserverCallback;
  observed: Element[] = [];
  constructor(cb: ResizeObserverCallback) { this.cb = cb; FakeResizeObserver.last = this; }
  observe(el: Element) { this.observed.push(el); }
  disconnect() {}
}

@Component({
  standalone: true,
  imports: [NowPlayingDirective],
  template: `<div class="container" style="width:100px"><span npNowPlaying class="host">short</span></div>`,
})
class HostComponent {}

describe('NowPlayingDirective (browser-api)', () => {
  let origRO: any;
  beforeEach(() => { origRO = (window as any).ResizeObserver; (window as any).ResizeObserver = FakeResizeObserver as any; });
  afterEach(() => { (window as any).ResizeObserver = origRO; });

  it('marks overflow when content exceeds the container', async () => {
    await TestBed.configureTestingModule({ imports: [HostComponent] }).compileComponents();
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement.querySelector('.host');
    const container: HTMLElement = fixture.nativeElement.querySelector('.container');
    Object.defineProperty(container, 'clientWidth', { configurable: true, get: () => 50 });
    Object.defineProperty(host, 'scrollWidth', { configurable: true, get: () => 200 });
    FakeResizeObserver.last?.cb([], {} as any);
    expect(host.classList.contains('overflows')).toBeTrue();
    expect(host.style.getPropertyValue('--np-dur')).toContain('s');
  });

  it('clears overflow when it fits', async () => {
    await TestBed.configureTestingModule({ imports: [HostComponent] }).compileComponents();
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement.querySelector('.host');
    const container: HTMLElement = fixture.nativeElement.querySelector('.container');
    Object.defineProperty(container, 'clientWidth', { configurable: true, get: () => 300 });
    Object.defineProperty(host, 'scrollWidth', { configurable: true, get: () => 100 });
    FakeResizeObserver.last?.cb([], {} as any);
    expect(host.classList.contains('overflows')).toBeFalse();
  });
});
