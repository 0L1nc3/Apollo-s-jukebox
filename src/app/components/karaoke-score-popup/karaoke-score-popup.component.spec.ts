import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import type { WritableSignal } from '@angular/core';
import { KaraokeScorePopupComponent } from './karaoke-score-popup.component';
import { KARAOKE_SESSION, UI_I18N } from '../../interfaces/tokens';
import {
  IKaraokeSession,
  KaraokeResult,
} from '../../interfaces/karaoke-session.interface';
import { IUiI18nService } from '../../i18n/i18n.interface';
import { LanguageCode } from '../../models/song.model';
import { q, text } from '../../testing/test-helpers';

describe('KaraokeScorePopupComponent', () => {
  let fixture: ComponentFixture<KaraokeScorePopupComponent>;
  let result: WritableSignal<KaraokeResult | null>;
  let lang: WritableSignal<LanguageCode>;
  let session: {
    result: WritableSignal<KaraokeResult | null>;
    dismiss: jasmine.Spy;
  };

  const makeResult = (overrides: Partial<KaraokeResult> = {}): KaraokeResult => ({
    score: 80,
    sungLines: 3,
    totalLines: 4,
    sung: [true, true, true, false],
    title: 'My Song',
    artist: 'The Artist',
    ...overrides,
  });

  beforeEach(() => {
    result = signal<KaraokeResult | null>(null);
    lang = signal<LanguageCode>('en');
    session = {
      result,
      dismiss: jasmine.createSpy('dismiss'),
    };

    TestBed.configureTestingModule({
      imports: [KaraokeScorePopupComponent],
      providers: [
        {
          provide: KARAOKE_SESSION,
          useValue: session as unknown as IKaraokeSession,
        },
        {
          provide: UI_I18N,
          useValue: {
            lang: lang.asReadonly(),
            t: (key: string) => `${lang()}:${key}`,
          } as unknown as IUiI18nService,
        },
      ],
    });

    fixture = TestBed.createComponent(KaraokeScorePopupComponent);
    fixture.detectChanges();
  });

  const refresh = (): void => fixture.detectChanges();
  const dialog = (): HTMLElement | null =>
    q<HTMLElement>(fixture.nativeElement, '[role="dialog"]');

  it('renders no dialog without a result', () => {
    expect(dialog()).toBeNull();
    expect(q(fixture.nativeElement, '.score-backdrop')).toBeNull();

    result.set(makeResult());
    refresh();
    expect(dialog()).not.toBeNull();

    result.set(null);
    refresh();
    expect(dialog()).toBeNull();
  });

  it('shows title, artist, score, lines, message and no-pitch clarification', () => {
    result.set(makeResult());
    refresh();

    const el = dialog()!;
    expect(el.getAttribute('aria-modal')).toBe('true');
    expect(el.getAttribute('aria-labelledby')).toBe('karaoke-result-title');
    expect(text(el, '.score-song-title')).toBe('My Song');
    expect(text(el, '.score-artist')).toBe('The Artist');
    expect(text(el, '.score-number')).toBe('80');
    expect(text(el, '.score-label')).toBe('en:karaoke.result.score');
    expect(text(el, '.score-message')).toBe('en:karaoke.result.message.great');
    expect(text(el, '.score-lines')).toBe('en:karaoke.lines: 3 / 4');
    expect(text(el, '.score-no-pitch')).toBe('en:karaoke.result.noPitch');
    expect(text(el, '.score-title')).toBe('en:karaoke.result.title');
  });

  it('omits the artist when absent', () => {
    result.set(makeResult({ artist: '' }));
    refresh();

    expect(q(fixture.nativeElement, '.score-artist')).toBeNull();
    expect(dialog()).not.toBeNull();
  });

  it('selects the message at 90, 75, 60 and 40 boundaries', () => {
    const cases: Array<[number, string]> = [
      [100, 'karaoke.result.message.excellent'],
      [90, 'karaoke.result.message.excellent'],
      [89, 'karaoke.result.message.great'],
      [75, 'karaoke.result.message.great'],
      [74, 'karaoke.result.message.good'],
      [60, 'karaoke.result.message.good'],
      [59, 'karaoke.result.message.fair'],
      [40, 'karaoke.result.message.fair'],
      [39, 'karaoke.result.message.keepPracticing'],
    ];
    for (const [score, key] of cases) {
      result.set(makeResult({ score }));
      refresh();
      expect(text(fixture.nativeElement, '.score-message')).toBe(`en:${key}`);
    }
  });

  it('closes with the Close button and calls dismiss', () => {
    result.set(makeResult());
    refresh();

    q<HTMLButtonElement>(fixture.nativeElement, '.score-close')!.click();

    expect(session.dismiss).toHaveBeenCalledTimes(1);
  });

  it('closes when clicking the backdrop but not when clicking inside', () => {
    result.set(makeResult());
    refresh();

    q<HTMLElement>(fixture.nativeElement, '.score-dialog')!.click();
    expect(session.dismiss).not.toHaveBeenCalled();

    q<HTMLElement>(fixture.nativeElement, '.score-backdrop')!.click();
    expect(session.dismiss).toHaveBeenCalledTimes(1);
  });

  it('closes with Escape and ignores other keys or no result', () => {
    const enter = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true });
    document.dispatchEvent(enter);
    expect(session.dismiss).not.toHaveBeenCalled();
    expect(enter.defaultPrevented).toBeFalse();

    const escapeWithoutResult = new KeyboardEvent('keydown', {
      key: 'Escape',
      cancelable: true,
    });
    document.dispatchEvent(escapeWithoutResult);
    expect(session.dismiss).not.toHaveBeenCalled();
    expect(escapeWithoutResult.defaultPrevented).toBeFalse();

    result.set(makeResult());
    refresh();
    const escape = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    document.dispatchEvent(escape);
    expect(session.dismiss).toHaveBeenCalledTimes(1);
    expect(escape.defaultPrevented).toBeTrue();
  });

  it('focuses the Close button when opening', async () => {
    document.body.focus();
    result.set(makeResult());
    refresh();
    await fixture.whenStable();

    const close = q<HTMLButtonElement>(fixture.nativeElement, '.score-close');
    expect(close).not.toBeNull();
    expect(document.activeElement).toBe(close);
  });

  it('updates the displayed language when the language changes', () => {
    result.set(makeResult());
    refresh();

    lang.set('es');
    refresh();

    expect(text(fixture.nativeElement, '.score-title')).toBe('es:karaoke.result.title');
    expect(text(fixture.nativeElement, '.score-message')).toBe(
      'es:karaoke.result.message.great',
    );
    expect(text(fixture.nativeElement, '.score-label')).toBe('es:karaoke.result.score');
    expect(text(fixture.nativeElement, '.score-no-pitch')).toBe('es:karaoke.result.noPitch');
    expect(text(fixture.nativeElement, '.score-close')).toBe('es:karaoke.close');
  });
});
