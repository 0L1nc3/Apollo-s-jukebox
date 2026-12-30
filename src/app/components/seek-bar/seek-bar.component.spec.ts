import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { SeekBarComponent } from './seek-bar.component';
import { AUDIO_PLAYER, UI_I18N } from '../../interfaces/tokens';
import { IAudioPlayer } from '../../interfaces/audio-player.interface';
import { IUiI18nService } from '../../i18n/i18n.interface';
import { q, text } from '../../testing/test-helpers';

describe('SeekBarComponent', () => {
  let fixture: ComponentFixture<SeekBarComponent>;
  let currentTime$: BehaviorSubject<number>;
  let duration$: BehaviorSubject<number>;
  let seek: jasmine.Spy;
  let lang: ReturnType<typeof signal<'en' | 'es'>>;
  let rectSpy: jasmine.Spy | null = null;

  const bar = (): HTMLElement =>
    q<HTMLElement>(fixture.nativeElement, '.seekbar')!;

  const setRect = (left = 0, width = 200): void => {
    if (!rectSpy) rectSpy = spyOn(bar(), 'getBoundingClientRect');
    rectSpy.and.returnValue({
      left,
      width,
      right: left + width,
      top: 0,
      bottom: 44,
      height: 44,
      x: left,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect);
  };

  const pointer = (
    type: string,
    clientX: number,
    pointerId = 1,
    button = 0,
  ): PointerEvent =>
    new PointerEvent(type, {
      clientX,
      pointerId,
      button,
      bubbles: true,
      cancelable: true,
    });

  const key = (keyName: string): KeyboardEvent => {
    const event = new KeyboardEvent('keydown', {
      key: keyName,
      bubbles: true,
      cancelable: true,
    });
    bar().dispatchEvent(event);
    return event;
  };

  beforeEach(() => {
    currentTime$ = new BehaviorSubject(10);
    duration$ = new BehaviorSubject(100);
    seek = jasmine.createSpy('seek');
    lang = signal<'en' | 'es'>('en');
    rectSpy = null;

    TestBed.configureTestingModule({
      imports: [SeekBarComponent],
      providers: [
        {
          provide: AUDIO_PLAYER,
          useValue: {
            currentTime$,
            duration$,
            seek,
            formatTime: (s: number) => `${s}s`,
          } as unknown as IAudioPlayer,
        },
        {
          provide: UI_I18N,
          useValue: {
            lang: lang.asReadonly(),
            t: (keyName: string) => `${lang()}:${keyName}`,
          } as unknown as IUiI18nService,
        },
      ],
    });

    fixture = TestBed.createComponent(SeekBarComponent);
    fixture.detectChanges();
  });

  const refresh = (): void => fixture.detectChanges();

  it('renders an accessible slider with current values', () => {
    const el = bar();
    expect(el.getAttribute('role')).toBe('slider');
    expect(el.getAttribute('tabindex')).toBe('0');
    expect(el.getAttribute('aria-label')).toBe('en:controls.seek');
    expect(el.getAttribute('aria-valuemin')).toBe('0');
    expect(el.getAttribute('aria-valuemax')).toBe('100');
    expect(el.getAttribute('aria-valuenow')).toBe('10');
    expect(el.getAttribute('aria-valuetext')).toBe('10s');
    expect(el.getAttribute('aria-disabled')).toBeNull();
    expect(q<HTMLElement>(el, '.seek-fill')!.style.width).toBe('10%');
    expect(q<HTMLElement>(el, '.seek-thumb')!.style.left).toBe('10%');
  });

  it('updates values and aria label when time, duration or language changes', () => {
    duration$.next(200);
    currentTime$.next(50);
    lang.set('es');
    refresh();

    expect(bar().getAttribute('aria-valuemax')).toBe('200');
    expect(bar().getAttribute('aria-valuenow')).toBe('50');
    expect(bar().getAttribute('aria-valuetext')).toBe('50s');
    expect(bar().getAttribute('aria-label')).toBe('es:controls.seek');
    expect(q<HTMLElement>(bar(), '.seek-fill')!.style.width).toBe('25%');
  });

  it('marks zero duration as disabled and ignores pointer and keyboard seeks', () => {
    duration$.next(0);
    currentTime$.next(10);
    refresh();
    setRect();

    expect(bar().getAttribute('aria-disabled')).toBe('true');
    expect(bar().getAttribute('aria-valuemax')).toBe('0');
    expect(bar().getAttribute('aria-valuenow')).toBe('0');
    expect(q<HTMLElement>(bar(), '.seek-fill')!.style.width).toBe('0%');

    bar().dispatchEvent(pointer('pointerdown', 100));
    window.dispatchEvent(pointer('pointerup', 100));
    const documentKey = jasmine.createSpy('documentKey');
    document.addEventListener('keydown', documentKey);
    const event = key('ArrowRight');
    document.removeEventListener('keydown', documentKey);

    expect(seek).not.toHaveBeenCalled();
    expect(q(fixture.nativeElement, '.seek-preview')).toBeNull();
    expect(event.defaultPrevented).toBeTrue();
    expect(documentKey).not.toHaveBeenCalled();
  });

  it('seeks on pointer down and release without seeking while dragging', () => {
    setRect();

    bar().dispatchEvent(pointer('pointerdown', 100));
    refresh();
    expect(seek).not.toHaveBeenCalled();
    expect(q(fixture.nativeElement, '.seek-preview')).not.toBeNull();
    expect(text(fixture.nativeElement, '.seek-preview')).toBe('50s');
    expect(bar().getAttribute('aria-valuenow')).toBe('50');
    expect(bar().getAttribute('aria-valuetext')).toBe('50s');

    window.dispatchEvent(pointer('pointerup', 100));
    refresh();
    expect(seek).toHaveBeenCalledOnceWith(50);
    expect(q(fixture.nativeElement, '.seek-preview')).toBeNull();
  });

  it('tracks drag movement, clamps bounds and seeks to the release position', () => {
    setRect();

    bar().dispatchEvent(pointer('pointerdown', 50));
    window.dispatchEvent(pointer('pointermove', 150));
    refresh();
    expect(text(fixture.nativeElement, '.seek-preview')).toBe('75s');
    expect(seek).not.toHaveBeenCalled();

    window.dispatchEvent(pointer('pointermove', 999));
    refresh();
    expect(text(fixture.nativeElement, '.seek-preview')).toBe('100s');

    window.dispatchEvent(pointer('pointermove', -50));
    refresh();
    expect(text(fixture.nativeElement, '.seek-preview')).toBe('0s');

    window.dispatchEvent(pointer('pointerup', 150));
    refresh();
    expect(seek).toHaveBeenCalledOnceWith(75);
    expect(q(fixture.nativeElement, '.seek-preview')).toBeNull();
  });

  it('discards the drag on pointercancel', () => {
    setRect();

    bar().dispatchEvent(pointer('pointerdown', 100));
    window.dispatchEvent(pointer('pointermove', 150));
    refresh();
    expect(q(fixture.nativeElement, '.seek-preview')).not.toBeNull();

    window.dispatchEvent(pointer('pointercancel', 150));
    refresh();
    expect(q(fixture.nativeElement, '.seek-preview')).toBeNull();
    window.dispatchEvent(pointer('pointerup', 150));
    expect(seek).not.toHaveBeenCalled();
  });

  it('ignores secondary pointers, non-primary buttons and invalid geometry', () => {
    setRect();

    bar().dispatchEvent(pointer('pointerdown', 100, 1, 2));
    refresh();
    expect(q(fixture.nativeElement, '.seek-preview')).toBeNull();

    bar().dispatchEvent(pointer('pointerdown', 100, 1));
    bar().dispatchEvent(pointer('pointerdown', 150, 2));
    window.dispatchEvent(pointer('pointermove', 150, 2));
    window.dispatchEvent(pointer('pointerup', 150, 2));
    window.dispatchEvent(pointer('pointercancel', 150, 2));
    refresh();
    expect(text(fixture.nativeElement, '.seek-preview')).toBe('50s');
    expect(seek).not.toHaveBeenCalled();

    setRect(0, 0);
    window.dispatchEvent(pointer('pointermove', 150, 1));
    window.dispatchEvent(pointer('pointerup', 150, 1));
    expect(seek).toHaveBeenCalledOnceWith(50);

    setRect(0, 0);
    bar().dispatchEvent(pointer('pointerdown', 100, 3));
    refresh();
    expect(q(fixture.nativeElement, '.seek-preview')).toBeNull();
  });

  it('handles every keyboard seek key and stops propagation to global shortcuts', () => {
    setRect();
    const documentKey = jasmine.createSpy('documentKey');
    document.addEventListener('keydown', documentKey);

    currentTime$.next(50);
    refresh();
    const left = key('ArrowLeft');
    expect(seek).toHaveBeenCalledOnceWith(45);
    expect(left.defaultPrevented).toBeTrue();

    currentTime$.next(50);
    refresh();
    key('ArrowRight');
    expect(seek.calls.mostRecent().args[0]).toBe(55);

    currentTime$.next(50);
    refresh();
    key('Home');
    expect(seek.calls.mostRecent().args[0]).toBe(0);

    currentTime$.next(50);
    refresh();
    key('End');
    expect(seek.calls.mostRecent().args[0]).toBe(100);

    document.removeEventListener('keydown', documentKey);
    expect(documentKey).not.toHaveBeenCalled();
  });

  it('clamps keyboard seeks at 0 and duration and ignores unrelated keys', () => {
    currentTime$.next(2);
    refresh();
    key('ArrowLeft');
    expect(seek.calls.mostRecent().args[0]).toBe(0);

    currentTime$.next(98);
    refresh();
    key('ArrowRight');
    expect(seek.calls.mostRecent().args[0]).toBe(100);

    seek.calls.reset();
    const enter = key('Enter');
    expect(enter.defaultPrevented).toBeFalse();
    expect(seek).not.toHaveBeenCalled();
  });

  it('keeps the thumb visible on coarse pointers', () => {
    spyOn(window, 'matchMedia').and.returnValue({
      matches: true,
    } as MediaQueryList);
    const touchFixture = TestBed.createComponent(SeekBarComponent);
    touchFixture.detectChanges();
    const host = touchFixture.nativeElement as HTMLElement;
    const touchBar = q<HTMLElement>(host, '.seekbar')!;
    const thumb = q<HTMLElement>(host, '.seek-thumb')!;

    expect(touchBar.classList.contains('touch')).toBeTrue();
    expect(getComputedStyle(thumb).opacity).toBe('1');
    touchFixture.destroy();
  });
});
