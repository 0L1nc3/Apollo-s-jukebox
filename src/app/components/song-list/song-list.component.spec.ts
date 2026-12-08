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

  it('renderiza filas desde songs$', () => {
    const rows = qa(fixture.nativeElement, 'tbody tr');
    expect(rows.length).toBe(3);
    expect(fixture.nativeElement.textContent).toContain('Alpha');
    expect(fixture.nativeElement.textContent).toContain('Beta');
  });

  it('muestra estado vacío cuando no hay canciones', () => {
    songs$.next([]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('songlist.emptyNoSongs');
  });

  it('filtra por búsqueda y muestra emptyResults', () => {
    component.searchTerm = 'zzzz';
    component.onSearch();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('songlist.emptyResults:zzzz');
    expect(saveSearchSpy).toHaveBeenCalledWith('zzzz');
  });

  it('filtra por artista/album/genero', () => {
    component.searchTerm = 'amy';
    component.onSearch();
    fixture.detectChanges();
    const rows = qa(fixture.nativeElement, 'tbody tr');
    expect(rows.length).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('Beta');
  });

  it('restaura búsqueda guardada en ngOnInit', () => {
    const prefs = TestBed.inject(PREFERENCES_SERVICE) as any;
    prefs.loadSearch = () => 'alpha';
    const f2 = TestBed.createComponent(SongListComponent);
    f2.detectChanges();
    expect(f2.componentInstance.searchTerm).toBe('alpha');
    expect(f2.nativeElement.textContent).toContain('Alpha');
  });

  it('toggle sort llama al repositorio y muestra ícono de dirección', () => {
    component.sort('title');
    expect(toggleSortSpy).toHaveBeenCalledWith('title');
    sortState = { field: 'title', direction: 'asc' };
    expect(component.sortIcon('title')).toBe('▲');
    expect(component.sortIcon('artist')).toBe('');
    sortState = { field: 'artist', direction: 'desc' };
    expect(component.sortIcon('artist')).toBe('▼');
  });

  it('toggleSortDir cambia a campo nuevo o invierte actual', () => {
    sortState = { field: 'title', direction: 'asc' };
    component.toggleSortDir('title');
    expect(toggleSortSpy).toHaveBeenCalledWith('title');

    toggleSortSpy.calls.reset();
    sortState = { field: 'title', direction: 'asc' };
    component.toggleSortDir('artist');
    expect(toggleSortSpy).toHaveBeenCalledWith('artist');
  });

  it('toggle columna actualiza visibilidad y persiste, sin permitir 0 columnas', () => {
    expect(component.isColumnVisible('album')).toBeTrue();
    component.toggleColumn('album');
    expect(component.isColumnVisible('album')).toBeFalse();
    expect(saveSortColumnsSpy).toHaveBeenCalled();

    // dejar solo 1 columna y tratar de quitarla
    component.toggleColumn('artist');
    const only = (component as any).visibleColumns();
    expect(only.length).toBe(1);
    component.toggleColumn(only[0]);
    expect((component as any).visibleColumns().length).toBe(1);
  });

  it('abre/cierra panel de sort y cierra por click fuera', () => {
    component.toggleSortOpen();
    expect((component as any).sortOpen()).toBeTrue();
    component.onDocClick({ target: document.body } as unknown as MouseEvent);
    expect((component as any).sortOpen()).toBeFalse();
  });

  it('doble click reproduce con la lista visible', () => {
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

  it('usa catálogo completo si no hay lista visible', () => {
    (component as any).visibleSongs = [];
    component.play(s2);
    expect(playSpy).toHaveBeenCalledWith(s2, [s1, s2, s3]);
  });

  it('muestra fallbacks para metadatos faltantes y formatea duración', () => {
    expect(component.formatDur(65)).toBe('1:05');
    expect(fixture.nativeElement.textContent).toContain('nofile.mp3');
    // artista/album vacíos se muestran como em dash
    const cells = qa(fixture.nativeElement, 'tbody tr:last-child td');
    expect(cells.some((c) => (c.textContent ?? '').includes('—'))).toBeTrue();
  });

  it('onCollapse emite evento de colapso', () => {
    const emitSpy = spyOn((component as any).collapse, 'emit');
    // Only assert emission path; matchMedia-dependent branch is browser-API-specific.
    if (!window.matchMedia('(max-width: 767px)').matches) {
      component.onCollapse();
      expect(emitSpy).toHaveBeenCalled();
    } else {
      expect(component).toBeTruthy();
    }
  });

  it('cambia de modo de agrupación desde el selector y persiste', () => {
    const select = q<HTMLSelectElement>(fixture.nativeElement, '.group-select')!;
    select.value = 'album';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(saveGroupModeSpy).toHaveBeenCalledWith('album');
    expect(qa(fixture.nativeElement, 'tr.group-row').length).toBe(3);
    expect(fixture.nativeElement.textContent).toContain('One');
    expect(fixture.nativeElement.textContent).toContain('Singles');
  });

  it('colapsa y expande las canciones de un grupo', () => {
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

  it('playGroup reproduce las canciones del grupo', () => {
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

  it('doble click dentro de un grupo usa esa lista como orden', () => {
    component.setGroupMode('album');
    fixture.detectChanges();
    const songRows = qa<HTMLTableRowElement>(fixture.nativeElement, 'tbody tr:not(.group-row)');
    songRows[0].dispatchEvent(new Event('dblclick'));
    fixture.detectChanges();
    const args = playSpy.calls.mostRecent().args;
    expect(args[0].id).toBe('1');
    expect(args[1].map((x: Song) => x.id)).toEqual(['1']);
  });

  it('agrega una canción a la cola desde una fila', () => {
    const btn = q<HTMLElement>(fixture.nativeElement, 'tbody tr .row-queue')!;
    btn.click();
    fixture.detectChanges();
    expect(addToQueueSpy).toHaveBeenCalledWith(s1);
  });

  it('agrega el grupo a la cola desde el botón de grupo', () => {
    component.setGroupMode('album');
    fixture.detectChanges();
    const btn = q<HTMLElement>(fixture.nativeElement, '.group-queue')!;
    btn.click();
    fixture.detectChanges();
    expect(addToQueueSpy).toHaveBeenCalledWith(s1);
  });

  it('addToQueueGroup no llama si el grupo está vacío', () => {
    const emptyGroup: any = { id: 'empty', songs: [] };
    component.addToQueueGroup(emptyGroup);
    expect(addToQueueSpy).not.toHaveBeenCalled();
  });

  it('ordena por número de pista y muestra columna track', () => {
    component.toggleSortDir('track');
    expect(toggleSortSpy).toHaveBeenCalledWith('track');
    expect(component.sortIcon('track')).toBe('▼');
    sortState = { field: 'track', direction: 'desc' };
    component.toggleSortDir('track');
    expect(component.sortIcon('track')).toBe('▲');
  });

  it('muestra trackNumber en las celdas cuando la columna track es visible', () => {
    const trackSong = makeSong({ id: 't1', title: 'Track 1', trackNumber: 3 });
    const sWithTrack = makeSong({ id: 't2', title: 'Track 2', trackNumber: 1 });
    songs$.next([trackSong, sWithTrack]);
    component.toggleColumn('track');
    fixture.detectChanges();
    const cells = qa(fixture.nativeElement, 'tbody td');
    expect(cells.some((c) => (c.textContent ?? '').includes('3'))).toBeTrue();
    expect(cells.some((c) => (c.textContent ?? '').includes('1'))).toBeTrue();
  });

  it('navega en dos niveles en móvil', () => {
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

  it('cambia a tarjetas, abre un álbum y vuelve a la galería', () => {
    component.setGroupMode('album');
    fixture.detectChanges();
    const viewButtons = qa<HTMLButtonElement>(fixture.nativeElement, '.view-opt');
    expect(viewButtons.length).toBe(2);

    viewButtons[1].click();
    fixture.detectChanges();
    expect((component as any).groupView()).toBe('grid');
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

  it('reproduce una canción desde el botón de fila sin propagar', () => {
    const btn = q<HTMLElement>(fixture.nativeElement, 'tbody tr .row-play')!;
    btn.click();
    fixture.detectChanges();
    expect(playSpy).toHaveBeenCalled();
    expect(playSpy.calls.mostRecent().args[0].id).toBe('1');
  });

  it('reproduce desde el botón de fila usando el contexto del grupo', () => {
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

  it('permite colapsar grupos con teclado', () => {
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

  it('setGroupView reinicia la navegación al cambiar de vista', () => {
    component.enterGroup('album:one|zed');
    expect((component as any).activeGroupId()).toBeTruthy();
    component.setGroupView('list');
    expect((component as any).activeGroupId()).toBeNull();
    expect(saveGroupViewSpy).toHaveBeenCalledWith('list');
  });
});
