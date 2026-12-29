import { TestBed } from '@angular/core/testing';
import { TagEmbeddingService } from './tag-embedding.service';
import { Song } from '../models/song.model';

describe('TagEmbeddingService (browser-api)', () => {
  let service: TagEmbeddingService;
  let origCreate: typeof document.createElement;

  beforeEach(() => {
    origCreate = document.createElement.bind(document);
    TestBed.configureTestingModule({ providers: [TagEmbeddingService] });
    service = TestBed.inject(TagEmbeddingService);
  });

  afterEach(() => {
    (document.createElement as any) = origCreate;
  });

  it('embedCover returns error when there are no file bytes', async () => {
    const song = { id: '1', fileName: 'a.mp3', processed: true } as Song;
    const res = await service.embedCover(song, { data: new Uint8Array([1]), mime: 'image/png' }, false);
    expect(res.status).toBe('error');
  });

  it('embedCover downloads when disk write is not possible', async () => {
    const anchor: any = origCreate('a');
    spyOn(anchor, 'click').and.stub();
    spyOn(document, 'createElement').and.callFake((tag: string) => (tag === 'a' ? anchor : origCreate(tag)));
    spyOn(URL, 'createObjectURL').and.returnValue('blob:x');
    spyOn(URL, 'revokeObjectURL').and.stub();

    const fakeTagLib: any = {
      edit: async (_bytes: any, cb: any) => {
        const fileObj = { getPictures: () => [], addPicture: jasmine.createSpy('addPicture') };
        cb(fileObj);
        return new Uint8Array([1, 2]);
      },
    };
    (service as any).libPromise = Promise.resolve(fakeTagLib);

    const song = { id: '1', fileName: 'a.mp3', processed: true, file: new File(['abc'], 'a.mp3') } as Song;
    const res = await service.embedCover(song, { data: new Uint8Array([9]), mime: 'image/png' }, false);
    expect(res.status).toBe('downloaded');
    expect(anchor.click).toHaveBeenCalled();
  });

  it('embedLyrics skips when there is no lyricsRaw', async () => {
    const song = { id: '1', fileName: 'a.mp3', processed: true } as Song;
    const res = await service.embedLyrics(song, false);
    expect(res.status).toBe('skip');
  });

  it('embedLyrics downloads when lyrics exist and there is no disk', async () => {
    const anchor: any = origCreate('a');
    spyOn(anchor, 'click').and.stub();
    spyOn(document, 'createElement').and.callFake((tag: string) => (tag === 'a' ? anchor : origCreate(tag)));
    spyOn(URL, 'createObjectURL').and.returnValue('blob:x');
    spyOn(URL, 'revokeObjectURL').and.stub();

    const fakeTagLib: any = {
      edit: async (_bytes: any, cb: any) => {
        const fileObj = { tag: () => ({ lyrics: '' }), setLyrics: jasmine.createSpy('setLyrics'), propertyMap: () => ({}) };
        cb(fileObj);
        return new Uint8Array([3, 4]);
      },
    };
    (service as any).libPromise = Promise.resolve(fakeTagLib);

    const song = { id: '1', fileName: 'a.mp3', processed: true, lyricsRaw: 'hola', file: new File(['abc'], 'a.mp3') } as Song;
    const res = await service.embedLyrics(song, false);
    expect(res.status).toBe('downloaded');
  });

  it('writeBack writes to disk when there is a fileHandle', async () => {
    const writable: any = { write: jasmine.createSpy('write').and.resolveTo(), close: jasmine.createSpy('close').and.resolveTo() };
    const fileHandle: any = { createWritable: jasmine.createSpy('createWritable').and.resolveTo(writable), name: 'a.mp3' };
    const fakeTagLib: any = {
      edit: async (_bytes: any, cb: any) => {
        const fileObj = { tag: () => ({ lyrics: '' }), setLyrics: jasmine.createSpy('setLyrics'), propertyMap: () => ({}) };
        cb(fileObj);
        return new Uint8Array([5]);
      },
    };
    (service as any).libPromise = Promise.resolve(fakeTagLib);
    const song = { id: '1', fileName: 'a.mp3', processed: true, lyricsRaw: 'hola', file: new File(['abc'], 'a.mp3'), fileHandle } as any;
    const res = await service.embedLyrics(song, true);
    expect(res.status).toBe('written');
    expect(writable.write).toHaveBeenCalled();
    expect(writable.close).toHaveBeenCalled();
  });
});
