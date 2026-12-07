import { TestBed } from '@angular/core/testing';
import { MetadataCacheService } from './metadata-cache.service';
import { SongService } from './song.service';
import { Song } from '../models/song.model';
import { IPreferencesService } from '../interfaces/preferences.interface';
import { IMetadataService } from '../interfaces/metadata-service.interface';
import { IPersistenceStore } from '../interfaces/persistence-store.interface';
import { IColorPaletteService } from '../interfaces/color-palette.interface';
import { IBackgroundService } from '../interfaces/background.interface';
import { SongMeta } from './persistence-db';
import {
  PREFERENCES_SERVICE,
  METADATA_SERVICE,
  PERSISTENCE_STORE,
  SONG_REPOSITORY,
  COLOR_PALETTE_SERVICE,
  BACKGROUND_SERVICE,
} from '../interfaces/tokens';

describe('MetadataCacheService', () => {
  let service: MetadataCacheService;
  let songService: SongService;
  const metas = new Map<string, SongMeta>();
  let metadataSvc: any;
  let persistence: any;
  let colorPalette: any;
  let background: any;

  beforeEach(() => {
    metas.clear();
    metadataSvc = { extractMetadata: jasmine.createSpy('extractMetadata').and.resolveTo({}) };
    persistence = {
      getSongMetaBulk: (ids: string[]) =>
        Promise.resolve(
          new Map(ids.filter((id) => metas.has(id)).map((id) => [id, metas.get(id)])),
        ),
      saveSongMeta: jasmine.createSpy('saveSongMeta').and.resolveTo(),
      updateSongMeta: jasmine.createSpy('updateSongMeta').and.resolveTo(),
    };
    colorPalette = { loadFromUrl: jasmine.createSpy('loadFromUrl').and.resolveTo({ primary: '#000' }), apply: jasmine.createSpy('apply') };
    background = { apply: jasmine.createSpy('apply') };
    TestBed.configureTestingModule({
      providers: [
        SongService,
        MetadataCacheService,
        { provide: SONG_REPOSITORY, useExisting: SongService },
        { provide: PREFERENCES_SERVICE, useValue: { loadSort: () => null, saveSort: () => {} } as unknown as IPreferencesService },
        { provide: METADATA_SERVICE, useValue: metadataSvc as unknown as IMetadataService },
        { provide: PERSISTENCE_STORE, useValue: persistence as unknown as IPersistenceStore },
        { provide: COLOR_PALETTE_SERVICE, useValue: colorPalette as IColorPaletteService },
        { provide: BACKGROUND_SERVICE, useValue: background as IBackgroundService },
      ],
    });
    service = TestBed.inject(MetadataCacheService);
    songService = TestBed.inject(SongService);
  });

  const entry = (id: string, extra: Partial<Song> = {}): Song => ({
    id,
    fileName: `${id}.mp3`,
    relativePath: id,
    processed: false,
    title: id,
    ...extra,
  });

  it('hidrata canciones desde la caché de metadata', async () => {
    metas.set('a', { id: 'a', title: 'Titulo Cacheado', artist: 'Artista' });
    const result = await service.hydrateSongs([entry('a'), entry('b')]);
    expect(result[0].title).toBe('Titulo Cacheado');
    expect(result[0].artist).toBe('Artista');
    expect(result[0].processed).toBe(true);
    expect(result[1].title).toBe('b');
    expect(result[1].processed).toBe(false);
  });

  it('hidrata portada en base a coverData', async () => {
    metas.set('a', {
      id: 'a',
      coverData: new Uint8Array([1, 2, 3]).buffer,
      coverType: 'image/png',
    });
    const [song] = await service.hydrateSongs([entry('a')]);
    expect(song.coverUrl).toMatch(/^blob:/);
  });

  it('devuelve el array original cuando no hay caché', async () => {
    const songs = [entry('z')];
    const result = await service.hydrateSongs(songs);
    expect(result).toBe(songs);
  });

  it('refreshCover extrae portada y persiste metadata', async () => {
    const song = entry('a', { processed: true, file: new File(['x'], 'a.mp3') });
    songService.setSongs([song]);
    metadataSvc.extractMetadata.and.resolveTo({ coverUrl: 'blob:new', coverData: new Uint8Array([1]).buffer, coverFormat: 'image/jpeg' });
    const result = await service.refreshCover(song);
    expect(result).toBe(song);
    expect(song.coverUrl).toBe('blob:new');
    expect(persistence.updateSongMeta).toHaveBeenCalled();
  });

  it('refreshCover devuelve null si no hay archivo', async () => {
    const song = entry('a', { processed: true });
    expect(await service.refreshCover(song)).toBeNull();
  });

  // setCustomCover depende de APIs de imagen del navegador; no se cubre aquí.
});
