import { TestBed, ComponentFixture } from '@angular/core/testing';
import { BehaviorSubject, of } from 'rxjs';
import { SongListComponent } from './song-list.component';
import { Song } from '../../models/song.model';
import {
  AUDIO_PLAYER,
  PLAYBACK_ORCHESTRATOR,
  PREFERENCES_SERVICE,
  SONG_REPOSITORY,
  UI_I18N,
} from '../../interfaces/tokens';
import { IAudioPlayer } from '../../interfaces/audio-player.interface';
import { IPlaybackOrchestrator } from '../../interfaces/playback-orchestrator.interface';
import { ISongRepository } from '../../interfaces/song-repository.interface';
import { IPreferencesService } from '../../interfaces/preferences.interface';
import { IUiI18nService } from '../../i18n/i18n.interface';
import { makeSong, q, qa } from '../../testing/test-helpers';

describe('SongListComponent', () => {
  let fixture: ComponentFixture<SongListComponent>;
  let component: SongListComponent;
  let songs$: BehaviorSubject<Song[]>;
  let currentSong$: BehaviorSubject<Song | null>;
  let playSpy: jasmine.Spy;
  let addToQueueSpy: jasmine.Spy;
  let toggleSortSpy: jasmine.Spy;
  let saveSearchSpy: jasmine.Spy;
  let saveSortColumnsSpy: jasmine.Spy;
  let saveGroupModeSpy: jasmine.Spy;
  let saveGroupViewSpy: jasmine.Spy;
  let sortState: { field: any; direction: 'asc' | 'desc' };
  let songsValue: Song[];

  const s1 = makeSong({ id: '1', title: 'Alpha', artist: 'Zed', album: 'One', genre: 'Rock', duration: 65 });
  const s2 = makeSong({ id: '2', title: 'Beta', artist: 'Amy', album: 'Two', genre: 'Pop', fileName: 'beta.mp3' });
  const s3 = makeSong({ id: '3', title: '', artist: '', album: '', genre: '', fileName: 'nofile.mp3' });

  beforeEach(async () => {
    spyOn(window, 'matchMedia').and.callFake((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as unknown as MediaQueryList);
    songs$ = new BehaviorSubject<Song[]>([s1, s2, s3]);
    currentSong$ = new BehaviorSubject<Song | null>(null);
    playSpy = jasmine.createSpy('play');
    addToQueueSpy = jasmine.createSpy('addToQueue');
    toggleSortSpy = jasmine.createSpy('toggleSort');
    saveSearchSpy = jasmine.createSpy('saveSearch');
    saveSortColumnsSpy = jasmine.createSpy('saveSortColumns');
    saveGroupModeSpy = jasmine.createSpy('saveGroupMode');
    saveGroupViewSpy = jasmine.createSpy('saveGroupView');
    sortState = { field: 'title', direction: 'asc' };
    songsValue = [s1, s2, s3];

    await TestBed.configureTestingModule({
      imports: [SongListComponent],
      providers: [
        {
          provide: SONG_REPOSITORY,
          useValue: {
            songs$,
            toggleSort: (f: any) => { toggleSortSpy(f); sortState = { field: f, direction: sortState.direction === 'asc' ? 'desc' : 'asc' }; },
            get currentSort() { return sortState; },
            get songsValue() { return songsValue; },
          } as unknown as ISongRepository,
        },
        {
          provide: AUDIO_PLAYER,
          useValue: {
            currentSong$,
            play: playSpy,
            formatTime: (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`,
          } as unknown as IAudioPlayer,
        },
        {
          provide: PLAYBACK_ORCHESTRATOR,
          useValue: {
            addToQueue: addToQueueSpy,
          } as unknown as IPlaybackOrchestrator,
        },
        {
          provide: PREFERENCES_SERVICE,
          useValue: {
            loadSearch: () => '',
            saveSearch: saveSearchSpy,
            loadSortColumns: () => ['title', 'artist', 'album'],
            saveSortColumns: saveSortColumnsSpy,
            loadGroupMode: () => null,
            saveGroupMode: saveGroupModeSpy,
            loadGroupView: () => null,
            saveGroupView: saveGroupViewSpy,
          } as unknown as IPreferencesService,
        },
        {
          provide: UI_I18N,
          useValue: {
            t: (key: string, params?: Record<string, any>) => (params?.['query'] ? `${key}:${params['query']}` : key),
          } as unknown as IUiI18nService,
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(SongListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('renders rows from songs$', () => {
    const rows = qa(fixture.nativeElement, 'tbody tr');
    expect(rows.length).toBe(3);
    expect(fixture.nativeElement.textContent).toContain('Alpha');
    expect(fixture.nativeElement.textContent).toContain('Beta');
  });

  it('shows empty state when there are no songs', () => {
    songs$.next([]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('songlist.emptyNoSongs');
  });

  it('filters by search and shows emptyResults', () => {
    component.searchTerm = 'zzzz';
    component.onSearch();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('songlist.emptyResults:zzzz');
    expect(saveSearchSpy).toHaveBeenCalledWith('zzzz');
  });

  it('filters by artist/album/genre', () => {
    component.searchTerm = 'amy';
    component.onSearch();
    fixture.detectChanges();
    const rows = qa(fixture.nativeElement, 'tbody tr');
    expect(rows.length).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('Beta');
  });

  it('restores saved search in ngOnInit', () => {
    const prefs = TestBed.inject(PREFERENCES_SERVICE) as any;
    prefs.loadSearch = () => 'alpha';
    const f2 = TestBed.createComponent(SongListComponent);
    f2.detectChanges();
    expect(f2.componentInstance.searchTerm).toBe('alpha');
    expect(f2.nativeElement.textContent).toContain('Alpha');
  });

  it('toggle sort calls repository and shows direction icon', () => {
    component.sort('title');
    expect(toggleSortSpy).toHaveBeenCalledWith('title');
    sortState = { field: 'title', direction: 'asc' };
    expect(component.sortIcon('title')).toBe('▲');
    expect(component.sortIcon('artist')).toBe('');
    sortState = { field: 'artist', direction: 'desc' };
    expect(component.sortIcon('artist')).toBe('▼');
  });

  it('toggleSortDir switches to new field or reverses current', () => {
    sortState = { field: 'title', direction: 'asc' };
    component.toggleSortDir('title');
    expect(toggleSortSpy).toHaveBeenCalledWith('title');

    toggleSortSpy.calls.reset();
    sortState = { field: 'title', direction: 'asc' };
    component.toggleSortDir('artist');
    expect(toggleSortSpy).toHaveBeenCalledWith('artist');
  });

  it('column toggle updates visibility and persists, without allowing 0 columns', () => {
    expect(component.isColumnVisible('album')).toBeTrue();
    component.toggleColumn('album');
    expect(component.isColumnVisible('album')).toBeFalse();
    expect(saveSortColumnsSpy).toHaveBeenCalled();

    // leave only 1 column and try to remove it
    component.toggleColumn('artist');
    const only = (component as any).visibleColumns();
    expect(only.length).toBe(1);
    component.toggleColumn(only[0]);
    expect((component as any).visibleColumns().length).toBe(1);
  });

  it('opens/closes sort panel and closes on outside click', () => {
    component.toggleSortOpen();
    expect((component as any).sortOpen()).toBeTrue();
    component.onDocClick({ target: document.body } as unknown as MouseEvent);
    expect((component as any).sortOpen()).toBeFalse();
  });

  it('double click plays with visible list', () => {
    component.searchTerm = 'alpha';
    component.onSearch();
    fixture.detectChanges();
    const row = qa<HTMLTableRowElement>(fixture.nativeElement, 'tbody tr')[0];
    row.dispatchEvent(new Event('dblclick'));
    fixture.detectChanges();
    expect(playSpy).toHaveBeenCalled();
    const args = playSpy.calls.mostRecent().args;
    expect(args[0].id).toBe('1');
    expect(args[1].map((x: Song) => x.id)).toEqual(['1']);
  });

  it('uses full catalog when no visible list', () => {
    (component as any).visibleSongs = [];
    component.play(s2);
    expect(playSpy).toHaveBeenCalledWith(s2, [s1, s2, s3]);
  });

  it('shows fallbacks for missing metadata and formats duration', () => {
    expect(component.formatDur(65)).toBe('1:05');
    expect(fixture.nativeElement.textContent).toContain('nofile.mp3');
    // empty artist/album are shown as em dash
    const cells = qa(fixture.nativeElement, 'tbody tr:last-child td');
    expect(cells.some((c) => (c.textContent ?? '').includes('—'))).toBeTrue();
  });

  it('onCollapse emits collapse event', () => {
    const emitSpy = spyOn((component as any).collapse, 'emit');
    // Only assert emission path; matchMedia-dependent branch is browser-API-specific.
    if (!window.matchMedia('(max-width: 767px)').matches) {
      component.onCollapse();
      expect(emitSpy).toHaveBeenCalled();
    } else {
      expect(component).toBeTruthy();
    }
  });

  it('changes grouping mode from selector and persists', () => {
    const select = q<HTMLSelectElement>(fixture.nativeElement, '.group-select')!;
    select.value = 'album';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(saveGroupModeSpy).toHaveBeenCalledWith('album');
    expect(qa(fixture.nativeElement, 'tr.group-row').length).toBe(3);
    expect(fixture.nativeElement.textContent).toContain('One');
    expect(fixture.nativeElement.textContent).toContain('Singles');
  });

  it('collapses and expands songs in a group', () => {
    component.setGroupMode('album');
    fixture.detectChanges();
    const firstGroup = qa<HTMLTableRowElement>(fixture.nativeElement, 'tr.group-row')[0];
    firstGroup.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Alpha');

    firstGroup.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Alpha');
  });

  it('playGroup plays the group songs', () => {
    component.setGroupMode('album');
    fixture.detectChanges();
    const playBtn = q<HTMLElement>(fixture.nativeElement, '.group-play')!;
    playBtn.click();
    fixture.detectChanges();
    expect(playSpy).toHaveBeenCalled();
    const args = playSpy.calls.mostRecent().args;
    expect(args[0].id).toBe('1');
    expect(args[1].map((x: Song) => x.id)).toEqual(['1']);
  });

  it('double click inside a group uses that list as order', () => {
    component.setGroupMode('album');
    fixture.detectChanges();
    const songRows = qa<HTMLTableRowElement>(fixture.nativeElement, 'tbody tr:not(.group-row)');
    songRows[0].dispatchEvent(new Event('dblclick'));
    fixture.detectChanges();
    const args = playSpy.calls.mostRecent().args;
    expect(args[0].id).toBe('1');
    expect(args[1].map((x: Song) => x.id)).toEqual(['1']);
  });

  it('adds a song to queue from a row', () => {
    const btn = q<HTMLElement>(fixture.nativeElement, 'tbody tr .row-queue')!;
    btn.click();
    fixture.detectChanges();
    expect(addToQueueSpy).toHaveBeenCalledWith(s1);
  });

  it('adds the group to queue from the group button', () => {
    component.setGroupMode('album');
    fixture.detectChanges();
    const btn = q<HTMLElement>(fixture.nativeElement, '.group-queue')!;
    btn.click();
    fixture.detectChanges();
    expect(addToQueueSpy).toHaveBeenCalledWith(s1);
  });

  it('addToQueueGroup does not call if group is empty', () => {
    const emptyGroup: any = { id: 'empty', songs: [] };
    component.addToQueueGroup(emptyGroup);
    expect(addToQueueSpy).not.toHaveBeenCalled();
  });

  it('sorts by track number and shows track column', () => {
    component.toggleSortDir('track');
    expect(toggleSortSpy).toHaveBeenCalledWith('track');
    expect(component.sortIcon('track')).toBe('▼');
    sortState = { field: 'track', direction: 'desc' };
    component.toggleSortDir('track');
    expect(component.sortIcon('track')).toBe('▲');
  });

  it('shows trackNumber in cells when track column is visible', () => {
    const trackSong = makeSong({ id: 't1', title: 'Track 1', trackNumber: 3 });
    const sWithTrack = makeSong({ id: 't2', title: 'Track 2', trackNumber: 1 });
    songs$.next([trackSong, sWithTrack]);
    component.toggleColumn('track');
    fixture.detectChanges();
    const cells = qa(fixture.nativeElement, 'tbody td');
    expect(cells.some((c) => (c.textContent ?? '').includes('3'))).toBeTrue();
    expect(cells.some((c) => (c.textContent ?? '').includes('1'))).toBeTrue();
  });

  it('navigates two levels on mobile', () => {
    (component as any).isMobile.set(true);
    component.setGroupMode('album');
    expect((component as any).isMobile()).toBeTrue();
    fixture.detectChanges();
    expect(qa(fixture.nativeElement, 'tr.group-row').length).toBe(3);
    expect(qa(fixture.nativeElement, 'tbody tr:not(.group-row)').length).toBe(0);

    qa<HTMLTableRowElement>(fixture.nativeElement, 'tr.group-row')[0].dispatchEvent(
      new MouseEvent('click', { bubbles: true }),
    );
    fixture.detectChanges();
    expect((component as any).activeGroupId()).toBeTruthy();
    expect((component as any).isMobile()).toBeTrue();
    expect(qa(fixture.nativeElement, 'tr.group-row').length).toBe(0);
    expect(qa(fixture.nativeElement, 'tbody tr:not(.group-row)').length).toBe(1);
    expect(q(fixture.nativeElement, '.group-back-btn')).toBeTruthy();

    q<HTMLElement>(fixture.nativeElement, '.group-back-btn')!.click();
    fixture.detectChanges();
    expect(qa(fixture.nativeElement, 'tr.group-row').length).toBe(3);
  });

  it('switches to cards, opens an album and returns to gallery', () => {
    component.setGroupMode('album');
    fixture.detectChanges();
    const viewButtons = qa<HTMLButtonElement>(fixture.nativeElement, '.view-opt');
    expect(viewButtons.length).toBe(2);
    expect(viewButtons.map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false']);

    viewButtons[1].click();
    fixture.detectChanges();
    expect((component as any).groupView()).toBe('grid');
    expect(viewButtons.map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
    expect(saveGroupViewSpy).toHaveBeenCalledWith('grid');
    expect(qa(fixture.nativeElement, '.group-card').length).toBe(3);
    expect(q<HTMLElement>(fixture.nativeElement, 'table')).toBeNull();

    qa<HTMLElement>(fixture.nativeElement, '.group-card')[0].click();
    fixture.detectChanges();
    expect((component as any).activeGroupId()).toBeTruthy();
    expect(qa(fixture.nativeElement, '.group-card').length).toBe(0);
    expect(qa(fixture.nativeElement, 'tbody tr:not(.group-row)').length).toBe(1);
    expect(q<HTMLElement>(fixture.nativeElement, '.group-back-btn')).toBeTruthy();

    q<HTMLElement>(fixture.nativeElement, '.group-back-btn')!.click();
    fixture.detectChanges();
    expect(qa(fixture.nativeElement, '.group-card').length).toBe(3);
  });

  it('plays a song from row button without propagating', () => {
    const btn = q<HTMLElement>(fixture.nativeElement, 'tbody tr .row-play')!;
    btn.click();
    fixture.detectChanges();
    expect(playSpy).toHaveBeenCalled();
    expect(playSpy.calls.mostRecent().args[0].id).toBe('1');
  });

  it('plays from row button using group context', () => {
    component.setGroupMode('album');
    fixture.detectChanges();
    const songRow = qa<HTMLTableRowElement>(fixture.nativeElement, 'tbody tr:not(.group-row)')[0];
    const btn = songRow.querySelector('.row-play') as HTMLElement;
    btn.click();
    fixture.detectChanges();
    const args = playSpy.calls.mostRecent().args;
    expect(args[0].id).toBe('1');
    expect(args[1].map((x: Song) => x.id)).toEqual(['1']);
  });

  it('allows collapsing groups with keyboard', () => {
    component.setGroupMode('album');
    fixture.detectChanges();
    const row = qa<HTMLTableRowElement>(fixture.nativeElement, 'tr.group-row')[0];
    row.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Alpha');

    row.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Alpha');
  });

  describe('empty and error states (U08)', () => {
    it('offers to choose a folder when there are no songs', () => {
      songs$.next([]);
      fixture.componentRef.setInput('catalogState', 'noFolder');
      fixture.detectChanges();
      const host = fixture.nativeElement as HTMLElement;
      expect(host.textContent).toContain('songlist.emptyNoSongs');
      const chooseSpy = spyOn(component.chooseFolder, 'emit');
      const button = q<HTMLButtonElement>(host, '.empty-action')!;
      expect(button.textContent).toContain('fileloader.chooseFolder');
      button.click();
      expect(chooseSpy).toHaveBeenCalled();
    });

    it('explains when a folder has no compatible audio', () => {
      songs$.next([]);
      fixture.componentRef.setInput('catalogState', 'noAudio');
      fixture.detectChanges();
      const host = fixture.nativeElement as HTMLElement;
      expect(host.textContent).toContain('fileloader.noCompatibleAudio');
      expect(host.textContent).not.toContain('songlist.emptyNoSongs');
      expect(host.querySelector('.empty-action')?.textContent).toContain(
        'fileloader.chooseFolder',
      );
    });

    it('offers to grant access again when folder permission is lost', () => {
      songs$.next([]);
      fixture.componentRef.setInput('catalogState', 'permissionLost');
      fixture.detectChanges();
      const host = fixture.nativeElement as HTMLElement;
      expect(host.textContent).toContain('songlist.permissionLost');
      const reauthSpy = spyOn(component.reauthorizeFolder, 'emit');
      const button = q<HTMLButtonElement>(host, '.empty-action')!;
      expect(button.textContent).toContain('fileloader.reauthorize');
      button.click();
      expect(reauthSpy).toHaveBeenCalled();
    });

    it('shows no notices when songs are present', () => {
      fixture.componentRef.setInput('catalogState', 'ready');
      fixture.detectChanges();
      const host = fixture.nativeElement as HTMLElement;
      expect(qa(host, 'tbody tr').length).toBe(3);
      expect(host.querySelector('.empty-state')).toBeNull();
      expect(host.querySelector('.empty-action')).toBeNull();
    });
  });

  describe('mobile list (U07)', () => {
    it('renders two-line mobile rows with title and artist · album', () => {
      (component as any).isMobile.set(true);
      fixture.detectChanges();
      const host = fixture.nativeElement as HTMLElement;
      const list = q<HTMLElement>(host, '.song-list')!;
      expect(list.classList.contains('mobile')).toBeTrue();
      const rows = qa<HTMLTableRowElement>(host, 'tbody tr');
      expect(rows.length).toBe(3);
      const firstCell = rows[0].querySelector('.mobile-cell') as HTMLElement;
      expect(firstCell.querySelector('.mobile-title')?.textContent).toContain('Alpha');
      expect(firstCell.querySelector('.mobile-meta')?.textContent).toBe('Zed · One');
      expect(rows[2].querySelector('.mobile-meta')?.textContent).toBe('— · —');
    });

    it('marks the active song in mobile rows', () => {
      (component as any).isMobile.set(true);
      currentSong$.next(s1);
      fixture.detectChanges();
      const host = fixture.nativeElement as HTMLElement;
      const rows = qa<HTMLTableRowElement>(host, 'tbody tr');
      expect(rows[0].classList.contains('active')).toBeTrue();
      expect(rows[0].getAttribute('aria-current')).toBe('true');
      expect(rows[0].querySelector('.mobile-active-icon')?.textContent).toBe('graphic_eq');
      expect(rows[1].classList.contains('active')).toBeFalse();
      expect(rows[1].getAttribute('aria-current')).toBeNull();
    });

    it('clears the search from the clear button and keeps no-results text', () => {
      (component as any).isMobile.set(true);
      fixture.detectChanges();
      const host = fixture.nativeElement as HTMLElement;
      const input = q<HTMLInputElement>(host, '.search-input')!;
      input.value = 'zzzz';
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      expect(host.textContent).toContain('songlist.emptyResults:zzzz');

      const clear = q<HTMLButtonElement>(host, '.search-clear')!;
      expect(clear.getAttribute('aria-label')).toBe('songlist.clearSearch');
      clear.click();
      fixture.detectChanges();
      expect(component.searchTerm).toBe('');
      expect(qa(host, 'tbody tr').length).toBe(3);
      expect(host.querySelector('.search-clear')).toBeNull();
    });

    it('keeps sorting and grouping available on mobile without table headers', () => {
      (component as any).isMobile.set(true);
      fixture.detectChanges();
      const host = fixture.nativeElement as HTMLElement;
      const sortToggle = q<HTMLButtonElement>(host, '.sort-toggle')!;
      sortToggle.click();
      fixture.detectChanges();
      const sortOption = q<HTMLButtonElement>(host, '.sort-opt')!;
      sortOption.click();
      expect(toggleSortSpy).toHaveBeenCalledWith('title');

      const select = q<HTMLSelectElement>(host, '.group-select')!;
      select.value = 'album';
      select.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      expect(saveGroupModeSpy).toHaveBeenCalledWith('album');
      expect(qa(host, 'tr.group-row').length).toBeGreaterThan(0);
    });
  });

  describe('touch and labels (U04)', () => {
    const stubCoarse = (coarse: boolean): void => {
      (window.matchMedia as jasmine.Spy).and.callFake((query: string) => ({
        matches: query.includes('coarse') ? coarse : false,
        media: query,
        onchange: null,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
      }) as unknown as MediaQueryList);
    };

    it('labels the search input for assistive technology', () => {
      const input = q<HTMLInputElement>(fixture.nativeElement, '.search-input')!;
      expect(input.getAttribute('aria-label')).toBe('songlist.search');
    });

    it('plays on a single tap on touch, while queueing stays isolated', () => {
      stubCoarse(true);
      playSpy.calls.reset();
      addToQueueSpy.calls.reset();
      const touchFixture = TestBed.createComponent(SongListComponent);
      touchFixture.detectChanges();
      const host = touchFixture.nativeElement as HTMLElement;

      const queueBtn = q<HTMLButtonElement>(host, 'tbody tr .row-queue')!;
      queueBtn.click();
      expect(addToQueueSpy).toHaveBeenCalledWith(s1);
      expect(playSpy).not.toHaveBeenCalled();

      const row = q<HTMLTableRowElement>(host, 'tbody tr')!;
      row.click();
      expect(playSpy).toHaveBeenCalledTimes(1);
      expect(playSpy.calls.mostRecent().args[0].id).toBe('1');
      expect(playSpy.calls.mostRecent().args[1].map((x: Song) => x.id)).toEqual(['1', '2', '3']);

      playSpy.calls.reset();
      row.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
      expect(playSpy).not.toHaveBeenCalled();
      touchFixture.destroy();
    });

    it('keeps double click only for desktop pointers', () => {
      stubCoarse(false);
      const desktopFixture = TestBed.createComponent(SongListComponent);
      desktopFixture.detectChanges();
      const row = q<HTMLTableRowElement>(desktopFixture.nativeElement, 'tbody tr')!;
      row.click();
      expect(playSpy).not.toHaveBeenCalled();
      row.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
      expect(playSpy).toHaveBeenCalled();
      desktopFixture.destroy();
    });

    it('uses the group song list when tapping a grouped row on touch', () => {
      stubCoarse(true);
      playSpy.calls.reset();
      const touchFixture = TestBed.createComponent(SongListComponent);
      touchFixture.detectChanges();
      touchFixture.componentInstance.setGroupMode('album');
      touchFixture.detectChanges();
      const host = touchFixture.nativeElement as HTMLElement;
      const songRow = Array.from(
        host.querySelectorAll('tbody tr:not(.group-row)'),
      ).find((r) => r.textContent?.includes('Alpha')) as HTMLTableRowElement;
      songRow.click();
      const args = playSpy.calls.mostRecent().args;
      expect(args[0].id).toBe('1');
      expect(args[1].map((x: Song) => x.id)).toEqual(['1']);
      touchFixture.destroy();
    });
  });

  it('setGroupView resets navigation when changing view', () => {
    component.enterGroup('album:one|zed');
    expect((component as any).activeGroupId()).toBeTruthy();
    component.setGroupView('list');
    expect((component as any).activeGroupId()).toBeNull();
    expect(saveGroupViewSpy).toHaveBeenCalledWith('list');
  });
  it('focusSearch focuses and selects the search input', () => {
    const input = q<HTMLInputElement>(fixture.nativeElement, '.search-input')!;
    input.value = 'abc';
    input.focus();
    input.blur();
    component.focusSearch();
    expect(document.activeElement).toBe(input);
    expect(input.selectionStart).toBe(0);
    expect(input.selectionEnd).toBe(3);
  });

});
