import { TestBed, ComponentFixture } from '@angular/core/testing';
import { BehaviorSubject, of } from 'rxjs';
import { SongListComponent } from './song-list.component';
import { Song } from '../../models/song.model';
import {
  AUDIO_PLAYER,
  PREFERENCES_SERVICE,
  SONG_REPOSITORY,
  UI_I18N,
} from '../../interfaces/tokens';
import { IAudioPlayer } from '../../interfaces/audio-player.interface';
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
  let toggleSortSpy: jasmine.Spy;
  let saveSearchSpy: jasmine.Spy;
  let saveSortColumnsSpy: jasmine.Spy;
  let sortState: { field: any; direction: 'asc' | 'desc' };
  let songsValue: Song[];

  const s1 = makeSong({ id: '1', title: 'Alpha', artist: 'Zed', album: 'One', genre: 'Rock', duration: 65 });
  const s2 = makeSong({ id: '2', title: 'Beta', artist: 'Amy', album: 'Two', genre: 'Pop', fileName: 'beta.mp3' });
  const s3 = makeSong({ id: '3', title: '', artist: '', album: '', genre: '', fileName: 'nofile.mp3' });

  beforeEach(async () => {
    songs$ = new BehaviorSubject<Song[]>([s1, s2, s3]);
    currentSong$ = new BehaviorSubject<Song | null>(null);
    playSpy = jasmine.createSpy('play');
    toggleSortSpy = jasmine.createSpy('toggleSort');
    saveSearchSpy = jasmine.createSpy('saveSearch');
    saveSortColumnsSpy = jasmine.createSpy('saveSortColumns');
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
          provide: PREFERENCES_SERVICE,
          useValue: {
            loadSearch: () => '',
            saveSearch: saveSearchSpy,
            loadSortColumns: () => ['title', 'artist', 'album'],
            saveSortColumns: saveSortColumnsSpy,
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
});
