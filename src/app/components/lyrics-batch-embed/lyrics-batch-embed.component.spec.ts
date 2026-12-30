import { TestBed, ComponentFixture } from '@angular/core/testing';
import { BehaviorSubject, of } from 'rxjs';
import { LyricsBatchEmbedComponent } from './lyrics-batch-embed.component';
import {
  AUDIO_PLAYER,
  LYRICS_SERVICE,
  PERSISTENCE_STORE,
  SONG_REPOSITORY,
  UI_I18N,
} from '../../interfaces/tokens';
import { TagEmbeddingService } from '../../services/tag-embedding.service';
import { Song } from '../../models/song.model';
import { makeSong } from '../../testing/test-helpers';

describe('LyricsBatchEmbedComponent', () => {
  let fixture: ComponentFixture<LyricsBatchEmbedComponent>;
  let component: LyricsBatchEmbedComponent;
  let songs$: BehaviorSubject<Song[]>;
  let songRepo: any;
  let lyricsService: any;
  let persistence: any;
  let tagEmbed: any;
  let player: any;

  let s1!: Song;
  let s2!: Song;
  let s3!: Song;

  beforeEach(async () => {
    s1 = makeSong({ id: '1', title: 'A', artist: 'Art1', album: 'Alb1', lyricsRaw: 'hello', embeddedLyrics: false });
    s2 = makeSong({ id: '2', title: 'B', artist: 'Art2', album: 'Alb2', lrcTimings: [{ time: 0, text: 'hi' }], embeddedLyrics: true });
    s3 = makeSong({ id: '3', title: 'C', artist: 'Art1', album: 'Alb2', lyricsRaw: '', embeddedLyrics: false });
    songs$ = new BehaviorSubject<Song[]>([s1, s2, s3]);
    songRepo = { songs$, updateSong: jasmine.createSpy('updateSong') };
    lyricsService = {
      searchLyricsCandidates: jasmine.createSpy('searchLyricsCandidates').and.resolveTo([]),
      searchLyricsOnline: jasmine.createSpy('searchLyricsOnline').and.resolveTo(null),
    };
    persistence = { updateSongMeta: jasmine.createSpy('updateSongMeta').and.resolveTo() };
    tagEmbed = { embedLyrics: jasmine.createSpy('embedLyrics').and.resolveTo({ status: 'written' }) };
    player = { currentSong$: of(null), resolveFile: jasmine.createSpy('resolveFile').and.resolveTo(null) };

    await TestBed.configureTestingModule({
      imports: [LyricsBatchEmbedComponent],
      providers: [
        { provide: SONG_REPOSITORY, useValue: songRepo },
        { provide: LYRICS_SERVICE, useValue: lyricsService },
        { provide: PERSISTENCE_STORE, useValue: persistence },
        { provide: UI_I18N, useValue: { t: (k: string) => k } },
        { provide: AUDIO_PLAYER, useValue: player },
        { provide: TagEmbeddingService, useValue: tagEmbed },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(LyricsBatchEmbedComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('hides the trigger when asked but still opens the modal', () => {
    expect(fixture.nativeElement.querySelector('.batch-btn')).not.toBeNull();
    fixture.componentRef.setInput('showTrigger', false);
    fixture.detectChanges();
    expect(fixture.nativeElement.classList.contains('no-trigger')).toBeTrue();
    expect(fixture.nativeElement.querySelector('.batch-btn')).toBeNull();
    component.openModal();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.batch-modal')).not.toBeNull();
  });

  it('filters visibleSongs by artist/album/search/embedFilter', () => {
    expect((component as any).visibleSongs().length).toBe(3);

    (component as any).setFilterMode('artist');
    (component as any).onFilterValue({ target: { value: 'Art1' } } as unknown as Event);
    expect((component as any).visibleSongs().map((s: Song) => s.id)).toEqual(['1', '3']);

    (component as any).setFilterMode('album');
    (component as any).onFilterValue({ target: { value: 'Alb2' } } as unknown as Event);
    expect((component as any).visibleSongs().map((s: Song) => s.id)).toEqual(['2', '3']);

    (component as any).setFilterMode('all');
    (component as any).onSearch({ target: { value: 'art2' } } as unknown as Event);
    expect((component as any).visibleSongs().map((s: Song) => s.id)).toEqual(['2']);

    (component as any).onSearch({ target: { value: '' } } as unknown as Event);
    (component as any).setEmbedFilter('with');
    expect((component as any).visibleSongs().map((s: Song) => s.id)).toEqual(['2']);
    (component as any).setEmbedFilter('without');
    expect((component as any).visibleSongs().map((s: Song) => s.id)).toEqual(['1', '3']);
  });

  it('selection and counters', () => {
    expect((component as any).eligible().map((s: Song) => s.id)).toEqual(['1', '2']);
    expect((component as any).canStart()).toBeFalse();
    (component as any).toggleSelect('1');
    expect((component as any).selectedCount()).toBe(1);
    expect((component as any).canStart()).toBeTrue();
    (component as any).toggleSelect('1');
    expect((component as any).selectedCount()).toBe(0);

    (component as any).selectAllVisible();
    expect((component as any).selectedIds().has('1')).toBeTrue();
    expect((component as any).selectedIds().has('2')).toBeTrue();
    (component as any).selectNone();
    expect((component as any).selectedCount()).toBe(0);
    (component as any).selectSynced();
    const selected = Array.from((component as any).selectedIds());
    expect(selected).toContain('2');
    (component as any).applyBulk('all');
    expect((component as any).selectedCount()).toBeGreaterThan(0);
    (component as any).applyBulk('none');
    expect((component as any).selectedCount()).toBe(0);
    (component as any).applyBulk('sync');
    expect(Array.from((component as any).selectedIds())).toEqual(['2']);
  });

  it('openModal resets state and closeModal respects processing', () => {
    (component as any).editingId.set('1');
    (component as any).results.set(new Map([['1', 'written']]));
    (component as any).started.set(true);
    (component as any).openModal();
    expect((component as any).open()).toBeTrue();
    expect((component as any).editingId()).toBeNull();
    expect((component as any).results().size).toBe(0);
    expect((component as any).started()).toBeFalse();

    (component as any).processing.set(true);
    (component as any).closeModal();
    expect((component as any).open()).toBeTrue();
    (component as any).processing.set(false);
    (component as any).closeModal();
    expect((component as any).open()).toBeFalse();
  });

  it('onKeydown Escape closes when open', () => {
    (component as any).openModal();
    const closeSpy = spyOn<any>(component, 'closeModal').and.callThrough();
    (component as any).onKeydown(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(closeSpy).toHaveBeenCalled();
  });

  it('changeLyrics loads candidates and re-click closes picker', async () => {
    const candidates = [{ title: 'A', artist: 'Art1', result: { raw: 'x', timings: [] } }];
    lyricsService.searchLyricsCandidates.and.resolveTo(candidates);
    await (component as any).changeLyrics(s1);
    expect(lyricsService.searchLyricsCandidates).toHaveBeenCalled();
    expect((component as any).editingId()).toBe('1');
    expect((component as any).candidates().length).toBe(1);
    expect((component as any).pickerLoading()).toBeFalse();

    await (component as any).changeLyrics(s1);
    expect((component as any).editingId()).toBeNull();
    expect((component as any).candidates().length).toBe(0);
  });

  it('changeLyrics handles error', async () => {
    lyricsService.searchLyricsCandidates.and.rejectWith(new Error('net'));
    await (component as any).changeLyrics(s1);
    expect((component as any).pickerError()).toBeTrue();
    expect((component as any).pickerLoading()).toBeFalse();
  });

  it('pickOption updates song and persists', () => {
    const opt = { title: 'A', artist: 'Art1', result: { raw: 'linea', timings: [{ time: 1, text: 'linea' }] } } as any;
    (component as any).pickOption(s1, opt);
    expect(songRepo.updateSong).not.toHaveBeenCalled(); // pickOption does not call updateSong directly
    expect(persistence.updateSongMeta).toHaveBeenCalled();
    expect(s1.lyricsRaw).toBe('linea');
    expect((component as any).editingId()).toBeNull();
  });

  it('cancelPicker clears state', () => {
    (component as any).editingId.set('1');
    (component as any).pickerError.set(true);
    (component as any).candidates.set([{} as any]);
    (component as any).cancelPicker();
    expect((component as any).editingId()).toBeNull();
    expect((component as any).pickerError()).toBeFalse();
    expect((component as any).candidates().length).toBe(0);
  });

  it('previewOf and queryFor expose expected data', () => {
    expect((component as any).previewOf(s1)).toContain('hello');
    expect((component as any).previewOf(s2)).toContain('[00:00.00]');
    const q = (component as any).queryFor(s1);
    expect(q.artist).toBe('Art1');
  });

  it('statusKey maps statuses', () => {
    expect((component as any).statusKey('written')).toBe('Done');
    expect((component as any).statusKey('downloaded')).toBe('Downloaded');
    expect((component as any).statusKey('error')).toBe('Error');
    expect((component as any).statusKey('skip')).toBe('Skip');
  });
});
