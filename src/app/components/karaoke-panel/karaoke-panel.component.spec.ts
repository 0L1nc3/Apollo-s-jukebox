import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import type { WritableSignal } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { KaraokePanelComponent } from './karaoke-panel.component';
import { AUDIO_PLAYER, KARAOKE_SESSION, UI_I18N } from '../../interfaces/tokens';
import { IAudioPlayer } from '../../interfaces/audio-player.interface';
import {
  IKaraokeSession,
  KaraokeProgress,
  KaraokeResult,
  KaraokeState,
} from '../../interfaces/karaoke-session.interface';
import { MicError } from '../../interfaces/mic-input.interface';
import { IUiI18nService } from '../../i18n/i18n.interface';
import { Song } from '../../models/song.model';
import { q, text } from '../../testing/test-helpers';

describe('KaraokePanelComponent', () => {
  let fixture: ComponentFixture<KaraokePanelComponent>;
  let currentSong$: BehaviorSubject<Song | null>;
  let session: {
    state: WritableSignal<KaraokeState>;
    error: WritableSignal<MicError | null>;
    level: WritableSignal<number>;
    voice: WritableSignal<boolean>;
    progress: WritableSignal<KaraokeProgress>;
    result: WritableSignal<KaraokeResult | null>;
    canStart: jasmine.Spy;
    start: jasmine.Spy;
    finish: jasmine.Spy;
    cancel: jasmine.Spy;
    dismiss: jasmine.Spy;
  };

  const song = { id: 's1', fileName: 'a.mp3', processed: true } as Song;

  beforeEach(() => {
    currentSong$ = new BehaviorSubject<Song | null>(song);
    session = {
      state: signal<KaraokeState>('idle'),
      error: signal<MicError | null>(null),
      level: signal(0),
      voice: signal(false),
      progress: signal({ sung: 0, total: 0 }),
      result: signal<KaraokeResult | null>(null),
      canStart: jasmine.createSpy('canStart').and.returnValue(true),
      start: jasmine.createSpy('start').and.resolveTo(),
      finish: jasmine.createSpy('finish'),
      cancel: jasmine.createSpy('cancel'),
      dismiss: jasmine.createSpy('dismiss'),
    };

    TestBed.configureTestingModule({
      imports: [KaraokePanelComponent],
      providers: [
        {
          provide: AUDIO_PLAYER,
          useValue: { currentSong$ } as unknown as IAudioPlayer,
        },
        {
          provide: KARAOKE_SESSION,
          useValue: session as unknown as IKaraokeSession,
        },
        {
          provide: UI_I18N,
          useValue: {
            lang: signal('en').asReadonly(),
            t: (key: string) => key,
          } as unknown as IUiI18nService,
        },
      ],
    });

    fixture = TestBed.createComponent(KaraokePanelComponent);
    fixture.detectChanges();
  });

  const refresh = (): void => fixture.detectChanges();
  const buttons = () => Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[];

  it('shows the no song message without buttons when there is no current song', () => {
    currentSong$.next(null);
    refresh();

    expect(text(fixture.nativeElement, '.karaoke-status')).toBe('karaoke.noSong');
    expect(buttons()).toHaveSize(0);
  });

  it('shows no synced lyrics without buttons when canStart is false', () => {
    session.canStart.and.returnValue(false);
    refresh();

    expect(text(fixture.nativeElement, '.karaoke-status')).toBe('karaoke.noSyncedLyrics');
    expect(buttons()).toHaveSize(0);
  });

  it('shows headphones and starts from idle', () => {
    expect(text(fixture.nativeElement, '.karaoke-status')).toBe('karaoke.headphones');
    expect(text(fixture.nativeElement, 'button')).toBe('karaoke.start');

    buttons()[0].click();

    expect(session.start).toHaveBeenCalledTimes(1);
  });

  it('shows calibrating and cancels from calibrating', () => {
    session.state.set('calibrating');
    refresh();

    expect(text(fixture.nativeElement, '.karaoke-status')).toBe('karaoke.calibrating');
    expect(text(fixture.nativeElement, 'button')).toBe('karaoke.cancel');

    buttons()[0].click();

    expect(session.cancel).toHaveBeenCalledTimes(1);
  });

  it('shows singing and finishes from singing', () => {
    session.state.set('singing');
    refresh();

    expect(text(fixture.nativeElement, '.karaoke-status')).toBe('karaoke.singing');
    expect(text(fixture.nativeElement, 'button')).toBe('karaoke.finish');

    buttons()[0].click();

    expect(session.finish).toHaveBeenCalledTimes(1);
  });

  it('shows paused and keeps finish available', () => {
    session.state.set('paused');
    refresh();

    expect(text(fixture.nativeElement, '.karaoke-status')).toBe('karaoke.paused');
    expect(text(fixture.nativeElement, 'button')).toBe('karaoke.finish');

    buttons()[0].click();

    expect(session.finish).toHaveBeenCalledTimes(1);
  });

  it('shows each microphone error and retries', () => {
    const errors: MicError[] = ['denied', 'not-found', 'unsupported', 'unknown'];
    for (const error of errors) {
      session.error.set(error);
      session.state.set('idle');
      refresh();

      expect(text(fixture.nativeElement, '.karaoke-status')).toBe(`karaoke.error.${error}`);
      expect(text(fixture.nativeElement, 'button')).toBe('karaoke.retry');
      session.start.calls.reset();
      buttons()[0].click();
      expect(session.start).toHaveBeenCalledTimes(1);
    }
  });

  it('shows no controls while finished behind the result dialog', () => {
    session.state.set('finished');
    session.result.set({
      score: 100,
      sungLines: 2,
      totalLines: 2,
      sung: [true, true],
      title: 'Song',
      artist: 'Artist',
    });
    refresh();

    expect(buttons()).toHaveSize(0);
  });

  it('prioritises error over missing lyrics', () => {
    session.error.set('denied');
    session.canStart.and.returnValue(false);
    refresh();

    expect(text(fixture.nativeElement, '.karaoke-status')).toBe('karaoke.error.denied');
    expect(q(fixture.nativeElement, 'button')).not.toBeNull();
  });
});
