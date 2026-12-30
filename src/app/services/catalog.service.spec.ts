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
  it('isAudioName recognizes mp3 and flac case-insensitively', () => {
    expect(isAudioName('a.mp3')).toBe(true);
    expect(isAudioName('a.FLAC')).toBe(true);
    expect(isAudioName('a.mp4')).toBe(false);
    expect(isAudioName('a.txt')).toBe(false);
  });

  it('baseNameOf strips the last extension', () => {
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

  it('walks directories and preserves relative audio paths', async () => {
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

  it('reuses ids from the previous catalog by relative path', async () => {
    const root = dirHandleOf('root', [fileHandleOf('a.mp3')]);
    const existing: CatalogEntry = {
      id: 'keep-id',
      fileName: 'a.mp3',
      relativePath: 'a.mp3',
    };
    const pairs = await service.collectFromHandle(root, [existing]);
    expect(pairs[0].entry.id).toBe('keep-id');
  });

  it('buildSongsFromHandle converts pairs into songs', () => {
    const handle = fileHandleOf('a.mp3');
    const songs = service.buildSongsFromHandle([
      { entry: { id: 'x', fileName: 'a.mp3', relativePath: 'a.mp3' }, fileHandle: handle },
    ]);
    expect(songs[0].title).toBe('a');
    expect(songs[0].fileHandle).toBe(handle);
    expect(songs[0].processed).toBe(false);
  });

  it('buildSongsFromFiles filters out non-audio and uses webkitRelativePath', () => {
    const f1 = new File([], 'x.mp3');
    const f2 = new File([], 'y.txt');
    Object.defineProperty(f1, 'webkitRelativePath', { value: 'folder/x.mp3' });
    const songs = service.buildSongsFromFiles([f1, f2]);
    expect(songs).toHaveSize(1);
    expect(songs[0].relativePath).toBe('folder/x.mp3');
    expect(songs[0].file).toBe(f1);
  });

  it('restoreSongs keeps metadata when permission is granted', async () => {
    const handle = dirHandleOf('root', [fileHandleOf('a.mp3')]);
    const songs = await service.restoreSongs({
      id: 'default',
      handle,
      catalog: [{ id: 'k', fileName: 'a.mp3', relativePath: 'a.mp3' }],
    });
    expect(songs).toHaveSize(1);
    expect(songs[0].id).toBe('k');
  });

  it('restoreSongs returns empty when permission is denied', async () => {
    const handle = {
      kind: 'directory',
      name: 'root',
      values: async function* () {},
      queryPermission: () => Promise.resolve('denied'),
    } as unknown as FileSystemDirectoryHandle;
    const songs = await service.restoreSongs({ id: 'default', handle, catalog: [] });
    expect(songs).toHaveSize(0);
  });

  it('restoreSongs without handle rebuilds from the catalog', async () => {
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