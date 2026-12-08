import { TestBed, ComponentFixture } from '@angular/core/testing';
import { signal } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { SpectrogramComponent } from './spectrogram.component';
import {
  AUDIO_ANALYZER,
  AUDIO_PLAYER,
  PLAYBACK_ORCHESTRATOR,
  PREFERENCES_SERVICE,
  UI_I18N,
} from '../../interfaces/tokens';
import { IAudioAnalyzer } from '../../interfaces/audio-analyzer.interface';
import { IAudioPlayer } from '../../interfaces/audio-player.interface';
import { IPlaybackOrchestrator } from '../../interfaces/playback-orchestrator.interface';
import { IPreferencesService } from '../../interfaces/preferences.interface';
import { IUiI18nService } from '../../i18n/i18n.interface';
import { Song } from '../../models/song.model';
import { PlaybackQueueState } from '../../models/queue.model';
import { makeSong, q } from '../../testing/test-helpers';
import { MetadataCacheService } from '../../services/metadata-cache.service';
import { COVER_DEFAULT_PERCENT } from '../../cover-layout.util';

describe('SpectrogramComponent', () => {
  let fixture: ComponentFixture<SpectrogramComponent>;
  let component: SpectrogramComponent;
  let setActiveSpy: jasmine.Spy;
  let saveEnabledSpy: jasmine.Spy;
  let saveModeSpy: jasmine.Spy;
  let saveCoverSpy: jasmine.Spy;
  let enabledValue: boolean | null = null;
  let currentSong$: BehaviorSubject<Song | null>;
  let queue$: BehaviorSubject<PlaybackQueueState>;
  let jumpToSpy: jasmine.Spy;
  let jumpAutoSpy: jasmine.Spy;
  let removeFromQueueSpy: jasmine.Spy;
  let removeUpcomingSpy: jasmine.Spy;
  let clearManualSpy: jasmine.Spy;

  const emptyQueue: PlaybackQueueState = {
    current: null,
    currentAutoIndex: -1,
    manual: [],
    auto: [],
  };

  const originalTransfer = Object.getOwnPropertyDescriptor(
    HTMLCanvasElement.prototype,
    'transferControlToOffscreen',
  );

  beforeEach(() => {
    enabledValue = null;
    setActiveSpy = jasmine.createSpy('setAnalyzerActive');
    saveEnabledSpy = jasmine.createSpy('saveVizEnabled');
    saveModeSpy = jasmine.createSpy('saveVizMode');
    saveCoverSpy = jasmine.createSpy('saveCoverPercent');
    currentSong$ = new BehaviorSubject<Song | null>(null);
    queue$ = new BehaviorSubject<PlaybackQueueState>(emptyQueue);
    jumpToSpy = jasmine.createSpy('jumpTo');
    jumpAutoSpy = jasmine.createSpy('jumpToAuto');
    removeFromQueueSpy = jasmine.createSpy('removeFromQueue');
    removeUpcomingSpy = jasmine.createSpy('removeUpcoming');
    clearManualSpy = jasmine.createSpy('clearManualQueue');

    Object.defineProperty(HTMLCanvasElement.prototype, 'transferControlToOffscreen', {
      value: undefined,
      configurable: true,
      writable: true,
    });

    TestBed.configureTestingModule({
      providers: [
        {
          provide: AUDIO_ANALYZER,
          useValue: {
            frequencyDataValue: new Uint8Array(1024),
            isPlayingValue: false,
            setAnalyzerActive: setActiveSpy,
          } as unknown as IAudioAnalyzer,
        },
        {
          provide: AUDIO_PLAYER,
          useValue: {
            currentSong$,
            isPlaying$: new BehaviorSubject<boolean>(false),
          } as unknown as IAudioPlayer,
        },
        {
          provide: PLAYBACK_ORCHESTRATOR,
          useValue: {
            queue$,
            jumpTo: jumpToSpy,
            jumpToAuto: jumpAutoSpy,
            removeFromQueue: removeFromQueueSpy,
            removeUpcoming: removeUpcomingSpy,
            clearManualQueue: clearManualSpy,
          } as unknown as IPlaybackOrchestrator,
        },
        {
          provide: PREFERENCES_SERVICE,
          useValue: {
            loadVizMode: () => 'bars',
            saveVizMode: saveModeSpy,
            loadVizEnabled: () => enabledValue,
            saveVizEnabled: saveEnabledSpy,
            loadCoverPercent: () => null,
            saveCoverPercent: saveCoverSpy,
          } as unknown as IPreferencesService,
        },
        {
          provide: UI_I18N,
          useValue: {
            lang: signal<'en'>('en').asReadonly(),
            t: (key: string) => key,
          } as unknown as IUiI18nService,
        },
        {
          provide: MetadataCacheService,
          useValue: {
            refreshCover: () => Promise.resolve(null),
          } as unknown as MetadataCacheService,
        },
      ],
    });

    fixture = TestBed.createComponent(SpectrogramComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    if (originalTransfer) {
      Object.defineProperty(
        HTMLCanvasElement.prototype,
        'transferControlToOffscreen',
        originalTransfer,
      );
    }
  });

  it('arranca activado por defecto', () => {
    expect(component.vizEnabled).toBeTrue();
  });

  it('respeta el estado persistido al arrancar', () => {
    enabledValue = false;
    const comp = TestBed.createComponent(SpectrogramComponent).componentInstance;
    expect(comp.vizEnabled).toBeFalse();
  });

  it('usa el 60% por defecto de altura para la portada', () => {
    expect(component.coverPct).toBe(COVER_DEFAULT_PERCENT);
  });

  it('resetCover restaura el 60% y lo persiste', () => {
    component.coverPct = 40;
    component.resetCover(new Event('dblclick'));
    expect(component.coverPct).toBe(COVER_DEFAULT_PERCENT);
    expect(saveCoverSpy).toHaveBeenCalledWith(COVER_DEFAULT_PERCENT);
  });

  it('toggleViz invierte el estado y lo persiste', () => {
    fixture.detectChanges();
    component.toggleViz();
    expect(component.vizEnabled).toBeFalse();
    expect(saveEnabledSpy).toHaveBeenCalledWith(false);

    component.toggleViz();
    expect(component.vizEnabled).toBeTrue();
    expect(saveEnabledSpy).toHaveBeenCalledWith(true);
  });

  it('al desactivar apaga el analizador', () => {
    fixture.detectChanges();
    setActiveSpy.calls.reset();
    component.toggleViz();
    expect(setActiveSpy).toHaveBeenCalledWith(false);
  });

  it('cycleMode no hace nada mientras está desactivado', () => {
    fixture.detectChanges();
    component.toggleViz();
    saveModeSpy.calls.reset();
    component.cycleMode();
    expect(saveModeSpy).not.toHaveBeenCalled();
  });

  it('cycleMode avanza el modo y persiste cuando está activado', () => {
    fixture.detectChanges();
    component.cycleMode();
    expect(saveModeSpy).toHaveBeenCalled();
  });
});