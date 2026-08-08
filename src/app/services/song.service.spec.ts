import { TestBed } from '@angular/core/testing';
import { SongService } from './song.service';
import { IPreferencesService } from '../interfaces/preferences.interface';
import { PREFERENCES_SERVICE } from '../interfaces/tokens';
import { Song } from '../models/song.model';
import { firstValueFrom } from 'rxjs';

describe('SongService', () => {
  let service: SongService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        SongService,
        {
          provide: PREFERENCES_SERVICE,
          useValue: {
            loadSort: () => null,
            saveSort: () => {},
          } as unknown as IPreferencesService,
        },
      ],
    });
    service = TestBed.inject(SongService);
  });

  const entry = (id: string, title?: string): Song => ({
    id,
    fileName: `${id}.mp3`,
    relativePath: id,
    processed: false,
    title,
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
});