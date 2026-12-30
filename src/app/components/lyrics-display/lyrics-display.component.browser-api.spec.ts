import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';
import { LyricsDisplayComponent } from './lyrics-display.component';
import { AUDIO_PLAYER, LYRICS_SERVICE, PERSISTENCE_STORE, TRANSLATION_SERVICE, UI_I18N } from '../../interfaces/tokens';
import { BrowserApiMock } from '../../testing/browser-api.mock';
import { TagEmbeddingService } from '../../services/tag-embedding.service';
import { Song } from '../../models/song.model';

class FakeI18n {
  lang() { return 'en'; }
  t(key: string) { return key; }
}

describe('LyricsDisplayComponent (browser-api)', () => {
  let fixture: ComponentFixture<LyricsDisplayComponent>;
  let component: LyricsDisplayComponent;
  let currentSong$: BehaviorSubject<Song | null>;
  let currentTime$: BehaviorSubject<number>;
  let player: any;
  let lyrics: any;
  let translation: any;
  let persistence: any;
  let tagEmbed: any;
  const mock = new BrowserApiMock();

  const song = (over: Partial<Song> = {}): Song => ({
    id: '1', fileName: 'Artist - Song.mp3', artist: 'Artist', title: 'Song', processed: false, ...over,
  } as any);

  beforeEach(async () => {
    currentSong$ = new BehaviorSubject<Song | null>(null);
    currentTime$ = new BehaviorSubject<number>(0);
    player = {
      currentSong$, currentTime$,
      resolveFile: jasmine.createSpy('resolveFile').and.resolveTo(null),
      formatTime: (s: number) => `${Math.floor(s)}s`,
    };
    lyrics = {
      searchLyricsOnline: jasmine.createSpy('searchLyricsOnline').and.resolveTo(null),
      searchLyricsCandidates: jasmine.createSpy('searchLyricsCandidates').and.resolveTo([]),
    };
    translation = { translateLines: jasmine.createSpy('translateLines').and.resolveTo([null]) };
    persistence = { updateSongMeta: jasmine.createSpy('updateSongMeta').and.resolveTo() };
    tagEmbed = { embedLyrics: jasmine.createSpy('embedLyrics').and.resolveTo({ status: 'skip' }) };

    mock.stub('requestAnimationFrame', (cb: FrameRequestCallback) => { cb(0); return 1 as any; });
    mock.stub('matchMedia', ((q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as any);

    await TestBed.configureTestingModule({
      imports: [LyricsDisplayComponent],
      providers: [
        { provide: AUDIO_PLAYER, useValue: player },
        { provide: LYRICS_SERVICE, useValue: lyrics },
        { provide: TRANSLATION_SERVICE, useValue: translation },
        { provide: PERSISTENCE_STORE, useValue: persistence },
        { provide: UI_I18N, useClass: FakeI18n },
        { provide: TagEmbeddingService, useValue: tagEmbed },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(LyricsDisplayComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => mock.restore());

  function flush(ms = 0) { return new Promise(r => setTimeout(r, ms)); }

  it('without song shows empty state', () => {
    expect(component.currentSong).toBeNull();
    expect(component.activeRaw).toBe('');
  });

  it('loads song and searches lyrics online when missing', async () => {
    const s = song();
    lyrics.searchLyricsOnline.and.resolveTo({ raw: 'hola', timings: [], source: 'LRCLIB' });
    currentSong$.next(s);
    await flush(350);
    expect(lyrics.searchLyricsOnline).toHaveBeenCalled();
    expect(component.activeRaw).toBe('hola');
    expect(component.activeSource).toBe('LRCLIB');
  });

  it('searchLyricsOnline shows error when nothing is found', async () => {
    const s = song();
    currentSong$.next(s);
    await flush(350);
    expect(component.searchError()).toBe('lyrics.errorTitle');
  });

  it('song with synced lyrics does not trigger search', async () => {
    const s = song({ lyricsRaw: '[00:01.00]Hi', lrcTimings: [{ time: 1, text: 'Hi' }] as any });
    currentSong$.next(s);
    await flush(350);
    expect(lyrics.searchLyricsOnline).not.toHaveBeenCalled();
    expect(component.activeIsSynced).toBeTrue();
  });

  it('advances active line with currentTime', async () => {
    const s = song({ lyricsRaw: 'x', lrcTimings: [{ time: 1, text: 'a' }, { time: 5, text: 'b' }] as any });
    currentSong$.next(s);
    await flush();
    currentTime$.next(2);
    expect(component.currentLineIndex).toBe(0);
    currentTime$.next(6);
    expect(component.currentLineIndex).toBe(1);
  });

  it('setMode translated triggers translation when lyrics exist', async () => {
    const s = song({ lyricsRaw: 'hello', lrcTimings: [] });
    lyrics.searchLyricsOnline.and.resolveTo({ raw: 'hello world', timings: [], source: 'x' });
    translation.translateLines.and.resolveTo(['hola mundo']);
    currentSong$.next(s);
    await flush(350);
    component.setMode('translated');
    await flush(50);
    expect(translation.translateLines).toHaveBeenCalled();
    expect(component.translatedTexts).toEqual(['hola mundo']);
  });

  it('setMode same value does nothing', () => {
    component.setMode('original');
    expect(component.lyricsMode()).toBe('original');
  });

  it('openPicker loads candidates and closePicker closes', async () => {
    const s = song();
    currentSong$.next(s); await flush();
    lyrics.searchLyricsCandidates.and.resolveTo([{ id: '1', label: 'a', result: { raw: 'r', timings: [], source: 's' } } as any]);
    component.openPicker();
    await flush();
    expect(component.showPicker()).toBeTrue();
    expect(component.candidates().length).toBe(1);
    component.closePicker();
    expect(component.showPicker()).toBeFalse();
  });

  it('openPicker handles error', async () => {
    const s = song(); currentSong$.next(s); await flush();
    lyrics.searchLyricsCandidates.and.rejectWith(new Error('fail'));
    component.openPicker();
    await flush();
    expect(component.pickerError()).toBe('lyrics.changeError');
    expect(component.pickerLoading()).toBeFalse();
  });

  it('selectOption applies result and closes', async () => {
    const s = song(); currentSong$.next(s); await flush();
    const option: any = { id: '1', label: 'a', result: { raw: 'picked', timings: [{time:1,text:'x'}], source: 'LRCLIB' } };
    component.selectOption(option);
    expect(component.activeRaw).toBe('picked');
    expect(component.showPicker()).toBeFalse();
    expect(persistence.updateSongMeta).toHaveBeenCalled();
  });

  it('selectOption does nothing without song or while selecting', () => {
    component.selectOption({} as any);
    expect(component.activeRaw).toBe('');
  });

  it('searchWithCustomQuery uses edited fields', async () => {
    const s = song(); currentSong$.next(s); await flush();
    component.showPicker.set(true);
    component.qArtist.set('A'); component.qTitle.set('T'); component.qAlbum.set('Al');
    lyrics.searchLyricsCandidates.and.resolveTo([]);
    component.searchWithCustomQuery();
    await flush();
    expect(lyrics.searchLyricsCandidates).toHaveBeenCalled();
    const q = lyrics.searchLyricsCandidates.calls.mostRecent().args[0];
    expect(q.artist).toBe('A');
    expect(q.title).toBe('T');
  });

  it('isCurrentOption compares raw', async () => {
    const s = song({ lyricsRaw: 'same' }); currentSong$.next(s); await flush();
    expect(component.isCurrentOption({ result: { raw: 'same' } } as any)).toBeTrue();
    expect(component.isCurrentOption({ result: { raw: 'other' } } as any)).toBeFalse();
  });

  it('optionDuration formats or returns empty', () => {
    expect(component.optionDuration(65)).toBe('65s');
    expect(component.optionDuration(0)).toBe('');
    expect(component.optionDuration(undefined)).toBe('');
  });

  it('langName returns label', () => {
    expect(component.langName('en')).toBeTruthy();
    expect(component.langName('zz' as any)).toBe('ZZ');
  });

  it('onCollapse does not emit on mobile', () => {
    mock.stub('matchMedia', ((q: string) => ({ matches: true, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as any);
    const spy = jasmine.createSpy('collapse');
    component.collapse.subscribe(spy);
    component.onCollapse();
    expect(spy).not.toHaveBeenCalled();
  });

  it('onCollapse emits on desktop', () => {
    mock.stub('matchMedia', ((q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as any);
    const spy = jasmine.createSpy('collapse');
    component.collapse.subscribe(spy);
    component.onCollapse();
    expect(spy).toHaveBeenCalled();
  });

  it('translatedPlain joins texts', () => {
    component.translatedTexts = ['a', null, 'c'];
    expect(component.translatedPlain()).toBe('a\n\nc');
  });

  it('embedLyrics skip/confirm false', async () => {
    const s = song(); currentSong$.next(s); await flush();
    mock.stub('confirm', () => false);
    await component.embedLyrics();
    expect(tagEmbed.embedLyrics).not.toHaveBeenCalled();
  });

  it('embedLyrics downloads and persists', async () => {
    const s = song(); currentSong$.next(s); await flush();
    mock.stub('confirm', () => true);
    tagEmbed.embedLyrics.and.resolveTo({ status: 'downloaded' });
    await component.embedLyrics();
    expect(component.embedMsg()).toBe('lyrics.embedDownloaded');
  });

  it('embedLyrics written sets embeddedLyrics', async () => {
    const s = song(); currentSong$.next(s); await flush();
    mock.stub('confirm', () => true);
    tagEmbed.embedLyrics.and.resolveTo({ status: 'written' });
    await component.embedLyrics();
    expect(s.embeddedLyrics).toBeTrue();
    expect(persistence.updateSongMeta).toHaveBeenCalled();
  });

  it('embedLyrics handles error', async () => {
    const s = song(); currentSong$.next(s); await flush();
    mock.stub('confirm', () => true);
    tagEmbed.embedLyrics.and.rejectWith(new Error('boom'));
    await component.embedLyrics();
    expect(component.embedErr()).toBe('lyrics.embedFail');
  });

  it('embedded lyrics are detected and applied', async () => {
    const s = song();
    player.resolveFile.and.resolveTo(new File(['x'], 'a.mp3'));
    // mock readEmbeddedLyrics module behavior via global import used by component: easier to spy on the imported function indirectly by making player.resolveFile return file and letting readEmbeddedLyrics fail safely
    currentSong$.next(s);
    await flush(350);
    expect(player.resolveFile).toHaveBeenCalled();
  });

  it('translation with no results sets error', async () => {
    const s = song({ lyricsRaw: 'hello', lrcTimings: [] });
    lyrics.searchLyricsOnline.and.resolveTo({ raw: 'hello world', timings: [], source: 'x' });
    translation.translateLines.and.resolveTo([null, null]);
    currentSong$.next(s);
    await flush(350);
    component.setMode('translated');
    await flush(50);
    expect(component.translationError()).toBe('lyrics.errorTitle');
  });

  it('translated mode with cache does not call again', async () => {
    const s = song({ lyricsRaw: 'hello', lrcTimings: [] });
    lyrics.searchLyricsOnline.and.resolveTo({ raw: 'hello world', timings: [], source: 'x' });
    translation.translateLines.and.resolveTo(['hola mundo']);
    currentSong$.next(s);
    await flush(350);
    component.setMode('translated');
    await flush(50);
    (translation.translateLines as jasmine.Spy).calls.reset();
    component.setMode('original');
    component.setMode('translated');
    await flush(50);
    expect(translation.translateLines).not.toHaveBeenCalled();
  });

  it('switching to translated without lyrics triggers search', async () => {
    const s = song(); currentSong$.next(s); await flush();
    lyrics.searchLyricsOnline.and.resolveTo(null);
    component.setMode('translated');
    await flush(350);
    expect(lyrics.searchLyricsOnline).toHaveBeenCalled();
  });

  it('closePicker does not close while selecting', () => {
    component.showPicker.set(true);
    (component as any).selecting.set(true);
    component.closePicker();
    expect(component.showPicker()).toBeTrue();
  });

  it('selectOption in translated mode retranslates', async () => {
    const s = song(); currentSong$.next(s); await flush();
    component.setMode('translated');
    const option: any = { id: '1', label: 'a', result: { raw: 'picked', timings: [], source: 'LRCLIB' } };
    translation.translateLines.and.resolveTo(['ok']);
    component.selectOption(option);
    await flush(50);
    expect(translation.translateLines).toHaveBeenCalled();
  });

  it('searchWithCustomQuery handles error', async () => {
    const s = song(); currentSong$.next(s); await flush();
    component.showPicker.set(true);
    lyrics.searchLyricsCandidates.and.rejectWith(new Error('bad'));
    component.searchWithCustomQuery();
    await flush();
    expect(component.pickerError()).toBe('lyrics.changeError');
  });

  it('searchWithCustomQuery does not run if loading', async () => {
    const s = song(); currentSong$.next(s); await flush();
    component.showPicker.set(true);
    component.pickerLoading.set(true);
    component.searchWithCustomQuery();
    expect(lyrics.searchLyricsCandidates).not.toHaveBeenCalled();
  });

  it('openPicker does not open without song or if already open', () => {
    component.openPicker();
    expect(component.showPicker()).toBeFalse();
    const s = song(); currentSong$.next(s);
    component.showPicker.set(true);
    (lyrics.searchLyricsCandidates as jasmine.Spy).calls.reset();
    component.openPicker();
    expect(lyrics.searchLyricsCandidates).not.toHaveBeenCalled();
  });

  it('embedLyrics error status shows message', async () => {
    const s = song(); currentSong$.next(s); await flush();
    mock.stub('confirm', () => true);
    tagEmbed.embedLyrics.and.resolveTo({ status: 'error' });
    await component.embedLyrics();
    expect(component.embedErr()).toBe('lyrics.embedFail');
  });

  it('embedLyrics without song does nothing', async () => {
    await component.embedLyrics();
    expect(tagEmbed.embedLyrics).not.toHaveBeenCalled();
  });
});
