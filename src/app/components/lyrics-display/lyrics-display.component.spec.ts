import { TestBed, ComponentFixture } from '@angular/core/testing';
import { signal } from '@angular/core';
import type { WritableSignal } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { LyricsDisplayComponent } from './lyrics-display.component';
import {
  AUDIO_PLAYER,
  LYRICS_SERVICE,
  TRANSLATION_SERVICE,
  PERSISTENCE_STORE,
  UI_I18N,
} from '../../interfaces/tokens';
import { IAudioPlayer } from '../../interfaces/audio-player.interface';
import { ILyricsService } from '../../interfaces/lyrics-service.interface';
import { ITranslationService } from '../../interfaces/translation-service.interface';
import { IPersistenceStore } from '../../interfaces/persistence-store.interface';
import { IUiI18nService } from '../../i18n/i18n.interface';
import { LanguageCode, LyricsMode, Song } from '../../models/song.model';

describe('LyricsDisplayComponent', () => {
  let fixture: ComponentFixture<LyricsDisplayComponent>;
  let component: LyricsDisplayComponent;
  let langSignal: WritableSignal<LanguageCode>;
  let currentSong$: BehaviorSubject<Song | null>;
  let translateSpy: jasmine.Spy;

  const entry = (id: string, lyricsRaw: string): Song => ({
    id,
    fileName: `${id}.mp3`,
    processed: true,
    lyricsRaw,
  });

  beforeEach(() => {
    langSignal = signal<LanguageCode>('en');
    currentSong$ = new BehaviorSubject<Song | null>(null);
    translateSpy = jasmine
      .createSpy('translateLines')
      .and.callFake((lines: string[], target: string) =>
        Promise.resolve(lines.map((l) => `${l} [${target}]`)),
      );

    TestBed.configureTestingModule({
      providers: [
        {
          provide: AUDIO_PLAYER,
          useValue: {
            currentSong$,
            currentTime$: new BehaviorSubject<number>(0),
            formatTime: (s: number) => `0:${s}`,
            resolveFile: () => Promise.resolve(null),
          } as unknown as IAudioPlayer,
        },
        {
          provide: LYRICS_SERVICE,
          useValue: {
            searchLyricsOnline: () => Promise.resolve(null),
            searchLyricsCandidates: () => Promise.resolve([]),
            parseLRC: () => [],
          } as unknown as ILyricsService,
        },
        {
          provide: TRANSLATION_SERVICE,
          useValue: {
            translateLines: translateSpy,
          } as unknown as ITranslationService,
        },
        {
          provide: PERSISTENCE_STORE,
          useValue: {
            updateSongMeta: () => Promise.resolve(),
          } as unknown as IPersistenceStore,
        },
        {
          provide: UI_I18N,
          useValue: {
            lang: langSignal.asReadonly(),
            t: (key: string) => key,
            setLang: (lang: LanguageCode) => langSignal.set(lang),
          } as unknown as IUiI18nService,
        },
      ],
    });

    fixture = TestBed.createComponent(LyricsDisplayComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  const setMode = async (mode: LyricsMode): Promise<void> => {
    component.setMode(mode);
    await flush();
  };

  const flush = async (): Promise<void> => {
    fixture.detectChanges();
    await Promise.resolve();
    await Promise.resolve();
    fixture.detectChanges();
  };

it('translates according to current mode and language', async () => {
    currentSong$.next(entry('s1', 'one\ntwo'));
    await setMode('translated');

    expect(translateSpy).toHaveBeenCalledWith(['one', 'two'], 'en');
    expect(component.translatedTexts).toEqual(['one [en]', 'two [en]']);
  });

  it('changes which language is used when the UI language changes while in translated mode', async () => {
    currentSong$.next(entry('s1', 'one\ntwo'));
    await setMode('translated');
    translateSpy.calls.reset();

    langSignal.set('es');
    await flush();

    expect(translateSpy).toHaveBeenCalledWith(['one', 'two'], 'es');
    expect(component.translatedTexts).toEqual(['one [es]', 'two [es]']);
  });

  it('does not translate again if the language is already cached for that song', async () => {
    currentSong$.next(entry('s1', 'one\ntwo'));
    await setMode('translated');
    translateSpy.calls.reset();

    langSignal.set('es');
    await flush();
    expect(translateSpy).toHaveBeenCalledOnceWith(['one', 'two'], 'es');
    translateSpy.calls.reset();

    langSignal.set('en');
    await flush();
    expect(translateSpy).not.toHaveBeenCalled();
    expect(component.translatedTexts).toEqual(['one [en]', 'two [en]']);
  });

  it('discards a stale result when the language changes mid-translation', async () => {
    const resolvers = new Map<string, (t: (string | null)[]) => void>();
    translateSpy.and.callFake(
      (lines: string[], target: string) =>
        new Promise<(string | null)[]>((resolve) => {
          resolvers.set(target, resolve);
        }),
    );

    currentSong$.next(entry('s1', 'one\ntwo'));
    await setMode('translated');
    expect(resolvers.has('en')).toBe(true);

    langSignal.set('es');
    await flush();
    expect(resolvers.has('es')).toBe(true);
    expect(component.translatedTexts).toEqual([]);

    resolvers.get('es')!(['uno [es]', 'dos [es]']);
    await flush();
    expect(component.translatedTexts).toEqual(['uno [es]', 'dos [es]']);

    resolvers.get('en')!(['stale [en]', 'stale2 [en]']);
    await flush();
    expect(component.translatedTexts).toEqual(['uno [es]', 'dos [es]']);
  });

  it('shows no-lyrics state when there are no local lyrics', async () => {
    currentSong$.next(entry('s2', ''));
    await flush();
    expect(component.searchError() || component.activeRaw === '').toBeTruthy();
  });

  it('centers the active line when requested', async () => {
    currentSong$.next({
      ...entry('s1', ''),
      lrcTimings: [
        { time: 0, text: 'one' },
        { time: 5, text: 'two' },
      ],
    });
    await flush();
    const body = fixture.nativeElement.querySelector('.lyrics-body') as HTMLElement;
    const active = document.createElement('div');
    active.className = 'lyric-line active';
    body.appendChild(active);
    const scrollSpy = spyOn(body, 'scrollBy');
    const originalRaf = window.requestAnimationFrame;
    spyOn(window, 'requestAnimationFrame').and.callFake((cb: FrameRequestCallback) => {
      cb(0);
      return 0;
    });
    body.getBoundingClientRect = () => ({ top: 0, height: 200 }) as DOMRect;
    active.getBoundingClientRect = () => ({ top: 40, height: 20 }) as DOMRect;

    component.centerActiveLine();
    expect(scrollSpy).toHaveBeenCalled();

    window.requestAnimationFrame = originalRaf;
  });

  it('exposes aria-pressed and a check mark on the lyrics mode buttons', async () => {
    fixture.detectChanges();
    const buttons = Array.from(
      fixture.nativeElement.querySelectorAll('.mode-opt'),
    ) as HTMLButtonElement[];
    expect(buttons.map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false']);
    expect(buttons[0].querySelector('.active-check')).not.toBeNull();
    expect(buttons[1].querySelector('.active-check')).toBeNull();

    buttons[1].click();
    await flush();
    expect(buttons.map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
    expect(buttons[1].querySelector('.active-check')).not.toBeNull();
  });

  it('switches to original mode without triggering translation', async () => {
    currentSong$.next(entry('s1', 'one'));
    await setMode('original');
    expect(translateSpy).not.toHaveBeenCalled();
    expect(component.lyricsMode()).toBe('original');
  });

  it('offers to edit the search from the lyrics-not-found notice', async () => {
    const lyrics = TestBed.inject(LYRICS_SERVICE) as any;
    lyrics.searchLyricsOnline = () => Promise.resolve(null);
    lyrics.searchLyricsCandidates = () => Promise.resolve([]);
    currentSong$.next({ ...entry('s1', ''), title: 'Song', artist: 'Artist' });
    await flush();
    component.searchLyricsOnline();
    await flush();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.error-msg')?.textContent).toContain('lyrics.errorTitle');
    const button = Array.from(
      host.querySelectorAll<HTMLButtonElement>('.no-lyrics .action-btn'),
    ).find((b) => b.textContent?.includes('lyrics.changeSearch'))!;
    expect(button).toBeTruthy();
    button.click();
    await flush();
    expect(component.showPicker()).toBeTrue();
    expect(component.queryEditOpen()).toBeTrue();
    expect(component.qArtist()).toBe('Artist');
    expect(component.qTitle()).toBe('Song');
  });
});