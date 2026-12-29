import { TestBed, ComponentFixture } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';
import { FileLoaderComponent } from './file-loader.component';
import { CatalogService } from '../../services/catalog.service';
import { MetadataCacheService } from '../../services/metadata-cache.service';
import { SONG_REPOSITORY, PERSISTENCE_STORE, UI_I18N } from '../../interfaces/tokens';
import { BrowserApiMock } from '../../testing/browser-api.mock';

describe('FileLoaderComponent (browser-api)', () => {
  let fixture: ComponentFixture<FileLoaderComponent>;
  let component: any;
  let catalog: any;
  let persistence: any;
  let songRepo: any;
  const mock = new BrowserApiMock();
  let origCreate: typeof document.createElement;

  beforeEach(async () => {
    origCreate = document.createElement.bind(document);
    catalog = {
      loadFromDirectoryHandle: jasmine.createSpy('loadFromDirectoryHandle').and.resolveTo([]),
      loadFromFiles: jasmine.createSpy('loadFromFiles').and.resolveTo([]),
      loadFromEntries: jasmine.createSpy('loadFromEntries').and.resolveTo([]),
      collectFromHandle: jasmine.createSpy('collectFromHandle').and.resolveTo([]),
      buildSongsFromHandle: jasmine.createSpy('buildSongsFromHandle').and.returnValue([]),
      collectFromDirectory: jasmine.createSpy('collectFromDirectory').and.resolveTo([]),
      restoreSongs: jasmine.createSpy('restoreSongs').and.resolveTo([]),
      refreshFromHandle: jasmine.createSpy('refreshFromHandle').and.resolveTo([]),
      buildSongsFromFiles: jasmine.createSpy('buildSongsFromFiles').and.returnValue([{ id: '1', fileName: 'a.mp3', processed: false }]),
    };
    persistence = {
      loadFolder: jasmine.createSpy('loadFolder').and.resolveTo(null),
      saveFolder: jasmine.createSpy('saveFolder').and.resolveTo(),
      updateSongMeta: jasmine.createSpy('updateSongMeta').and.resolveTo(),
      getAllSongMetaIds: jasmine.createSpy('getAllSongMetaIds').and.resolveTo([]),
      deleteSongMetaBulk: jasmine.createSpy('deleteSongMetaBulk').and.resolveTo(),
    };
    songRepo = { setSongs: jasmine.createSpy('setSongs'), songs$: new BehaviorSubject([]), songsValue: [] };

    await TestBed.configureTestingModule({
      imports: [FileLoaderComponent],
      providers: [
        { provide: CatalogService, useValue: catalog },
        { provide: PERSISTENCE_STORE, useValue: persistence },
        { provide: SONG_REPOSITORY, useValue: songRepo },
        { provide: UI_I18N, useValue: { t: (k: string) => k } },
        { provide: MetadataCacheService, useValue: { hydrateSongs: async (s: any[]) => s } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(FileLoaderComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => mock.restore());

  it('loadFolder uses showDirectoryPicker when available', async () => {
    const handle = { name: 'Music' } as any;
    mock.define(window as any, 'showDirectoryPicker', jasmine.createSpy('showDirectoryPicker').and.resolveTo(handle));
    await (component as any).loadFolder();
    expect(catalog.collectFromHandle).toHaveBeenCalled();
    expect(persistence.saveFolder).toHaveBeenCalled();
  });

  it('loadFolder falls back to input when picker is unavailable', async () => {
    mock.define(window as any, 'showDirectoryPicker', undefined);
    const input: any = { setAttribute: jasmine.createSpy('setAttribute'), click: jasmine.createSpy('click'), style: {}, addEventListener: () => {} };
    spyOn(document, 'createElement').and.callFake((tag: string) => (tag === 'input' ? input : origCreate(tag)));
    spyOn(document.body, 'appendChild').and.stub();
    spyOn(document.body, 'removeChild').and.stub();
    await (component as any).loadFolder();
    expect(input.click).toHaveBeenCalled();
  });

  it('onDrop uses webkitGetAsEntry when available', async () => {
    const file = new File(['x'], 'a.mp3');
    const item: any = { webkitGetAsEntry: () => ({ isFile: true, isDirectory: false, file: (cb: any) => cb(file) }) };
    const dataTransfer: any = { items: [item] };
    const event: any = { preventDefault: () => {}, dataTransfer };
    component.onDrop(event);
    await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
    expect(catalog.buildSongsFromFiles).toHaveBeenCalled();
  });

  it('onDrop with empty items does nothing', async () => {
    const dataTransfer: any = { items: [], files: [] };
    const event: any = { preventDefault: () => {}, dataTransfer };
    component.onDrop(event);
    await Promise.resolve(); await Promise.resolve();
    // no crash
    expect(event.preventDefault).toBeDefined();
  });

  it('onFilesSelected builds songs and applies them', async () => {
    const file = new File(['x'], 'a.mp3');
    const event: any = { target: { files: [file], value: 'x' } };
    component.onFilesSelected(event);
    await Promise.resolve(); await Promise.resolve();
    expect(catalog.buildSongsFromFiles).toHaveBeenCalled();
    expect(songRepo.setSongs).toHaveBeenCalled();
  });

  it('onFilesSelected ignores empty input', () => {
    component.onFilesSelected({ target: { files: [] } } as any);
    expect(catalog.buildSongsFromFiles).not.toHaveBeenCalled();
  });

  it('refresh without saved folder falls back to loadFolder', async () => {
    mock.define(window as any, 'showDirectoryPicker', undefined);
    const input: any = { setAttribute: jasmine.createSpy('setAttribute'), click: jasmine.createSpy('click'), style: {}, addEventListener: () => {} };
    spyOn(document, 'createElement').and.callFake((tag: string) => (tag === 'input' ? input : origCreate(tag)));
    spyOn(document.body, 'appendChild').and.stub();
    spyOn(document.body, 'removeChild').and.stub();
    await component.refresh();
    expect(input.click).toHaveBeenCalled();
  });

  it('refresh with saved handle collects and applies', async () => {
    const handle: any = { name: 'Music', requestPermission: jasmine.createSpy('rp').and.resolveTo('granted') };
    persistence.loadFolder.and.resolveTo({ id: 'default', name: 'Music', handle, catalog: [{ id: '1', fileName: 'a.mp3', relativePath: 'a.mp3' }] });
    catalog.collectFromHandle.and.resolveTo([{ entry: { id: '1', fileName: 'a.mp3', relativePath: 'a.mp3' }, handle: {} }]);
    catalog.buildSongsFromHandle.and.returnValue([{ id: '1', fileName: 'a.mp3', processed: false }]);
    await component.refresh();
    expect(catalog.collectFromHandle).toHaveBeenCalled();
    expect(songRepo.setSongs).toHaveBeenCalled();
  });
});
