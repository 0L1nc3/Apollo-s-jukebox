import { TestBed } from '@angular/core/testing';
import { SongService } from './song.service';
import { IPreferencesService } from '../interfaces/preferences.interface';
import { PREFERENCES_SERVICE } from '../interfaces/tokens';
import { Song } from '../models/song.model';
import { firstValueFrom } from 'rxjs';

describe('SongService', () => {
  let service: SongService;
  let prefs: any;

  beforeEach(() => {
    prefs = { loadSort: () => null, saveSort: jasmine.createSpy('saveSort') };
    TestBed.configureTestingModule({
      providers: [
        SongService,
        { provide: PREFERENCES_SERVICE, useValue: prefs as unknown as IPreferencesService },
      ],
    });
    service = TestBed.inject(SongService);
  });

  const entry = (id: string, title?: string, extra: Partial<Song> = {}): Song => ({
    id,
    fileName: `${id}.mp3`,
    relativePath: id,
    processed: false,
    title,
    ...extra,
  });

  it('setSongs publica el catálogo y lo ordena', async () => {
    service.setSongs([entry('b', 'B'), entry('a', 'A')]);
    const songs = await firstValueFrom(service.songs$);
    expect(songs.map((s) => s.title)).toEqual(['A', 'B']);
  });

  it('updateSong sustituye in-place y re-emite', async () => {
    const a = entry('a', 'A');
    service.setSongs([a, entry('b', 'B')]);
    const updated = { ...a, processed: true, artist: 'Nuevo' };
    service.updateSong(updated);
    const songs = await firstValueFrom(service.songs$);
    const found = songs.find((s) => s.id === 'a');
    expect(found?.artist).toBe('Nuevo');
    expect(found?.processed).toBe(true);
  });

  it('addSongs agrega y mantiene orden', async () => {
    service.setSongs([entry('a', 'A')]);
    service.addSongs([entry('c', 'C'), entry('b', 'B')]);
    const songs = await firstValueFrom(service.songs$);
    expect(songs.map((s) => s.title)).toEqual(['A', 'B', 'C']);
  });

  it('toggleSort alterna dirección y persiste', async () => {
    service.setSongs([entry('b', 'B'), entry('a', 'A')]);
    service.toggleSort('title');
    expect(prefs.saveSort).toHaveBeenCalled();
    service.toggleSort('artist');
    expect(service.currentSort.field).toBe('artist');
  });

  it('load sort desde prefs', () => {
    prefs.loadSort = () => ({ field: 'artist', direction: 'desc' });
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        SongService,
        { provide: PREFERENCES_SERVICE, useValue: prefs as unknown as IPreferencesService },
      ],
    });
    const s2 = TestBed.inject(SongService);
    expect(s2.currentSort.field).toBe('artist');
    expect(s2.currentSort.direction).toBe('desc');
  });

  it('updateSong no hace nada si id no existe', async () => {
    service.setSongs([entry('a', 'A')]);
    service.updateSong(entry('z', 'Z'));
    const songs = await firstValueFrom(service.songs$);
    expect(songs.length).toBe(1);
  });

  it('ordena por lastModified numérico y maneja nulos', async () => {
    service.setSongs([
      entry('a', 'A', { lastModified: 100 }),
      entry('b', 'B', { lastModified: undefined }),
      entry('c', 'C', { lastModified: 50 }),
    ]);
    service.toggleSort('lastModified');
    const songs = await firstValueFrom(service.songs$);
    expect(songs.map(s => s.id)).toEqual(['c', 'a', 'b']);
    service.toggleSort('lastModified'); // desc
    const songs2 = await firstValueFrom(service.songs$);
    expect(songs2.map(s => s.id)).toEqual(['a', 'c', 'b']);
  });

  it('toggleSort en mismo campo alterna dirección', async () => {
    service.setSongs([entry('b', 'B'), entry('a', 'A')]);
    service.toggleSort('title'); // ya era title asc -> desc
    const songs = await firstValueFrom(service.songs$);
    expect(songs.map(s => s.title)).toEqual(['B', 'A']);
  });

  it('setSongs revoca blob urls previas', () => {
    const revoke = spyOn(URL, 'revokeObjectURL').and.stub();
    if (!(URL as any).revokeObjectURL) (URL as any).revokeObjectURL = () => {};
    service.setSongs([entry('a', 'A', { url: 'blob:1', coverUrl: 'blob:2' }) as any]);
    service.setSongs([entry('b', 'B')]);
    expect(revoke).toHaveBeenCalled();
  });

  it('songsValue devuelve snapshot', () => {
    service.setSongs([entry('a', 'A')]);
    expect(service.songsValue.length).toBe(1);
  });
});
