import { Directive, ElementRef, OnDestroy } from '@angular/core';

@Directive({
  selector: '[npNowPlaying]',
  standalone: true,
})
export class NowPlayingDirective implements OnDestroy {
  private host: HTMLElement;
  private container: HTMLElement | null = null;
  private observer: ResizeObserver | null = null;

  constructor(el: ElementRef<HTMLElement>) {
    this.host = el.nativeElement;
    this.observer = new ResizeObserver(() => this.measure());
    this.observer.observe(this.host);
  }

  private measure(): void {
    if (!this.container) {
      this.container = this.host.parentElement;
      if (!this.container) return;
      this.observer?.observe(this.container);
    }
    const available = this.container.clientWidth;
    const content = this.host.scrollWidth;
    const overflow = content - available;

    if (overflow > 2) {
      this.host.classList.add('overflows');
      this.host.style.setProperty(
        '--np-dur',
        `${Math.round((overflow + content) * 0.008 + 6)}s`,
      );
    } else {
      this.host.classList.remove('overflows');
      this.host.style.removeProperty('--np-dur');
    }
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
    this.observer = null;
  }
}