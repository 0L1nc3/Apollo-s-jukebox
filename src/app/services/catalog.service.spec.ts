import { CatalogService, isAudioName, baseNameOf } from './catalog.service';
import { CatalogEntry } from './persistence-db';

function fileHandleOf(name: string): FileSystemFileHandle {
  return {
    kind: 'file',
    name,
    getFile: () => Promise.resolve(new File([], name)),
  } as unknown as FileSystemFileHandle;
}

function dirHandleOf(
  name: string,
  entries: (FileSystemFileHandle | FileSystemDirectoryHandle)[],
): FileSystemDirectoryHandle {
  return {
    kind: 'directory',
    name,
    values: async function* () {
      for (const entry of entries) yield entry;
    },
  } as unknown as FileSystemDirectoryHandle;
}

describe('catalog helpers', () => {
  it('isAudioName reconoce mp3 y flac insensible a mayúsculas', () => {
    expect(isAudioName('a.mp3')).toBe(true);
    expect(isAudioName('a.FLAC')).toBe(true);
    expect(isAudioName('a.mp4')).toBe(false);
    expect(isAudioName('a.txt')).toBe(false);
  });

  it('baseNameOf quita la última extensión', () => {
    expect(baseNameOf('cancion.mp3')).toBe('cancion');
    expect(baseNameOf('mi.tema.wav')).toBe('mi.tema');
    expect(baseNameOf('sin-ext')).toBe('sin-ext');
  });
});

describe('CatalogService', () => {
  let service: CatalogService;

  beforeEach(() => {
    service = new CatalogService();
  });

  it('recorre directorios y conserva rutas relativas de audio', async () => {
    const root = dirHandleOf('root', [
      fileHandleOf('a.mp3'),
      fileHandleOf('b.txt'),
      dirHandleOf('sub', [fileHandleOf('c.flac'), fileHandleOf('d.log')]),
    ]);
    const pairs = await service.collectFromHandle(root);
    expect(pairs.map((p) => p.entry.fileName)).toEqual(['a.mp3', 'c.flac']);
    expect(pairs.map((p) => p.entry.relativePath)).toEqual([
      'a.mp3',
      'sub/c.flac',
    ]);
    expect(pairs[1].fileHandle).toBeDefined();
  });

  it('reutiliza ids del catálogo previo por ruta relativa', async () => {
    const root = dirHandleOf('root', [fileHandleOf('a.mp3')]);
    const existing: CatalogEntry = {
      id: 'keep-id',
      fileName: 'a.mp3',
      relativePath: 'a.mp3',
    };
    const pairs = await service.collectFromHandle(root, [existing]);
    expect(pairs[0].entry.id).toBe('keep-id');
  });

  it('buildSongsFromHandle convierte pares en canciones', () => {
    const handle = fileHandleOf('a.mp3');
    const songs = service.buildSongsFromHandle([
      { entry: { id: 'x', fileName: 'a.mp3', relativePath: 'a.mp3' }, fileHandle: handle },
    ]);
    expect(songs[0].title).toBe('a');
    expect(songs[0].fileHandle).toBe(handle);
    expect(songs[0].processed).toBe(false);
  });

  it('buildSongsFromFiles filtra no-audio y usa webkitRelativePath', () => {
    const f1 = new File([], 'x.mp3');
    const f2 = new File([], 'y.txt');
    Object.defineProperty(f1, 'webkitRelativePath', { value: 'folder/x.mp3' });
    const songs = service.buildSongsFromFiles([f1, f2]);
    expect(songs).toHaveSize(1);
    expect(songs[0].relativePath).toBe('folder/x.mp3');
    expect(songs[0].file).toBe(f1);
  });

  it('restoreSongs conserva la metadata si se concede permiso', async () => {
    const handle = dirHandleOf('root', [fileHandleOf('a.mp3')]);
    const songs = await service.restoreSongs({
      id: 'default',
      handle,
      catalog: [{ id: 'k', fileName: 'a.mp3', relativePath: 'a.mp3' }],
    });
    expect(songs).toHaveSize(1);
    expect(songs[0].id).toBe('k');
  });

  it('restoreSongs devuelve vacío si el permiso está denegado', async () => {
    const handle = {
      kind: 'directory',
      name: 'root',
      values: async function* () {},
      queryPermission: () => Promise.resolve('denied'),
    } as unknown as FileSystemDirectoryHandle;
    const songs = await service.restoreSongs({ id: 'default', handle, catalog: [] });
    expect(songs).toHaveSize(0);
  });

  it('restoreSongs sin handle reconstruye desde el catálogo', async () => {
    const songs = await service.restoreSongs({
      id: 'default',
      handle: undefined,
      catalog: [{ id: 'k', fileName: 'b.flac', relativePath: 'b.flac' }],
    });
    expect(songs[0].title).toBe('b');
    expect(songs[0].id).toBe('k');
    expect(songs[0].file).toBeUndefined();
  });
});