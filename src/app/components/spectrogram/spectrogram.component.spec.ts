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

  it('starts enabled by default', () => {
    expect(component.vizEnabled).toBeTrue();
  });

  it('respects persisted state on start', () => {
    enabledValue = false;
    const comp = TestBed.createComponent(SpectrogramComponent).componentInstance;
    expect(comp.vizEnabled).toBeFalse();
  });

  it('uses 60% default height for the cover', () => {
    expect(component.coverPct).toBe(COVER_DEFAULT_PERCENT);
  });

  it('resetCover restores 60% and persists it', () => {
    component.coverPct = 40;
    component.resetCover(new Event('dblclick'));
    expect(component.coverPct).toBe(COVER_DEFAULT_PERCENT);
    expect(saveCoverSpy).toHaveBeenCalledWith(COVER_DEFAULT_PERCENT);
  });

  it('toggleViz flips state and persists it', () => {
    fixture.detectChanges();
    component.toggleViz();
    expect(component.vizEnabled).toBeFalse();
    expect(saveEnabledSpy).toHaveBeenCalledWith(false);

    component.toggleViz();
    expect(component.vizEnabled).toBeTrue();
    expect(saveEnabledSpy).toHaveBeenCalledWith(true);
  });

  it('disabling turns off the analyser', () => {
    fixture.detectChanges();
    setActiveSpy.calls.reset();
    component.toggleViz();
    expect(setActiveSpy).toHaveBeenCalledWith(false);
  });

  it('cycleMode does nothing while disabled', () => {
    fixture.detectChanges();
    component.toggleViz();
    saveModeSpy.calls.reset();
    component.cycleMode();
    expect(saveModeSpy).not.toHaveBeenCalled();
  });

  it('cycleMode advances mode and persists when enabled', () => {
    fixture.detectChanges();
    component.cycleMode();
    expect(saveModeSpy).toHaveBeenCalled();
  });

  it('exposes the cover resize separator on desktop and resizes it with keyboard', () => {
    component.isNarrow = false;
    component.isTouch = false;
    fixture.detectChanges();
    const handle = q<HTMLElement>(fixture.nativeElement, '.resize-handle')!;
    expect(handle).not.toBeNull();
    expect(handle.getAttribute('role')).toBe('separator');
    expect(handle.getAttribute('tabindex')).toBe('0');
    expect(handle.getAttribute('aria-label')).toBe('viz.resizeCover');

    component.coverPct = 60;
    saveCoverSpy.calls.reset();
    handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(component.coverPct).toBe(65);
    expect(saveCoverSpy).toHaveBeenCalledWith(65);

    handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    expect(component.coverPct).toBe(60);

    const before = component.coverPct;
    handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(component.coverPct).toBe(before);
  });

  it('hides the cover resize separator on touch devices', () => {
    component.isTouch = true;
    fixture.detectChanges();
    expect(q(fixture.nativeElement, '.resize-handle')).toBeNull();
  });

  it('refresh resizes, redraws the cover, and requests a render', () => {
    const resizeSpy = spyOn<any>(component, 'resize');
    const resizeCoverSpy = spyOn<any>(component, 'resizeCover');
    const requestRenderSpy = spyOn<any>(component, 'requestRender');
    component.refresh();
    expect(resizeSpy).toHaveBeenCalled();
    expect(resizeCoverSpy).toHaveBeenCalled();
    expect(requestRenderSpy).toHaveBeenCalled();
  });
});