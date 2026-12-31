import { TestBed, ComponentFixture } from '@angular/core/testing';
import { FileLoaderComponent } from './file-loader.component';
import { PERSISTENCE_STORE, SONG_REPOSITORY, UI_I18N } from '../../interfaces/tokens';
import { CatalogService } from '../../services/catalog.service';
import { MetadataCacheService } from '../../services/metadata-cache.service';
import { makeSong } from '../../testing/test-helpers';

describe('FileLoaderComponent', () => {
  let fixture: ComponentFixture<FileLoaderComponent>;
  let component: FileLoaderComponent;
  let persistence: any;
  let songRepo: any;
  let catalog: any;
  let metaCache: any;

  const songs = [makeSong({ id: 'a', fileName: 'a.mp3' }), makeSong({ id: 'b', fileName: 'b.mp3' })];
  const folder = {
    id: 'default',
    name: 'MyMusic',
    handle: { requestPermission: jasmine.createSpy('requestPermission') },
    catalog: [
      { id: 'a', fileName: 'a.mp3', relativePath: 'a.mp3' },
      { id: 'b', fileName: 'b.mp3', relativePath: 'b.mp3' },
    ],
  };

  beforeEach(async () => {
    persistence = {
      loadFolder: jasmine.createSpy('loadFolder').and.resolveTo(null),
      saveFolder: jasmine.createSpy('saveFolder').and.resolveTo(),
      updateSongMeta: jasmine.createSpy('updateSongMeta').and.resolveTo(),
      getAllSongMetaIds: jasmine.createSpy('getAllSongMetaIds').and.resolveTo([]),
      deleteSongMetaBulk: jasmine.createSpy('deleteSongMetaBulk').and.resolveTo(),
    };
    songRepo = {
      setSongs: jasmine.createSpy('setSongs'),
      songs$: { subscribe: () => ({ unsubscribe() {} }) },
    };
    catalog = {
      restoreSongs: jasmine.createSpy('restoreSongs').and.resolveTo(songs),
      collectFromHandle: jasmine.createSpy('collectFromHandle').and.resolveTo([
        { entry: folder.catalog[0], handle: {} },
        { entry: folder.catalog[1], handle: {} },
      ]),
      buildSongsFromHandle: jasmine.createSpy('buildSongsFromHandle').and.returnValue(songs),
      buildSongsFromFiles: jasmine.createSpy('buildSongsFromFiles').and.returnValue(songs),
    };
    metaCache = {
      hydrateSongs: jasmine.createSpy('hydrateSongs').and.callFake(async (s: any[]) => s),
    };

    await TestBed.configureTestingModule({
      imports: [FileLoaderComponent],
      providers: [
        { provide: PERSISTENCE_STORE, useValue: persistence },
        { provide: SONG_REPOSITORY, useValue: songRepo },
        { provide: UI_I18N, useValue: { t: (k: string) => k } },
        { provide: CatalogService, useValue: catalog },
        { provide: MetadataCacheService, useValue: metaCache },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(FileLoaderComponent);
    component = fixture.componentInstance;
  });

  it('shows drop-zone when there is no folder or songs', async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.drop-zone')).toBeTruthy();
    expect(fixture.nativeElement.textContent).toContain('fileloader.dropZone');
  });

  it('ngOnInit loads saved folder info', async () => {
    persistence.loadFolder.and.resolveTo(folder);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(component.savedFolderName()).toBe('MyMusic');
    expect(component.loadedCount()).toBe(2);
    expect(fixture.nativeElement.textContent).toContain('2');
    expect(fixture.nativeElement.textContent).toContain('MyMusic');
  });

  it('refresh with null handle but no entries does not break (notice branch)', async () => {
    persistence.loadFolder.and.resolveTo({ id: 'default', name: 'X', catalog: [] } as any);
    await component.refresh();
    expect(component.notice()).toBe('fileloader.refreshNeedsFolder');
  });

  it('refresh with handle updates catalog, persists and cleans orphans', async () => {
    persistence.loadFolder.and.resolveTo(folder);
    persistence.getAllSongMetaIds.and.resolveTo(['a', 'b', 'orphan']);
    await component.refresh();
    expect(catalog.collectFromHandle).toHaveBeenCalled();
    expect(catalog.buildSongsFromHandle).toHaveBeenCalled();
    expect(persistence.saveFolder).toHaveBeenCalled();
    expect(metaCache.hydrateSongs).toHaveBeenCalledWith(songs);
    expect(songRepo.setSongs).toHaveBeenCalledWith(songs);
    expect(component.loadedCount()).toBe(2);
    expect(component.savedFolderName()).toBe('MyMusic');
    expect(persistence.deleteSongMetaBulk).toHaveBeenCalledWith(['orphan']);
    expect(component.notice()).toBe('');
  });

  it('refresh without handle shows notice', async () => {
    persistence.loadFolder.and.resolveTo({ ...folder, handle: undefined });
    await component.refresh();
    expect(component.notice()).toBe('fileloader.refreshNeedsFolder');
    expect(catalog.collectFromHandle).not.toHaveBeenCalled();
  });

  it('onFilesSelected applies selected songs (service flow)', async () => {
    const file = new File(['x'], 'track.mp3', { type: 'audio/mpeg' });
    const event = { target: { files: [file], value: 'x' } } as unknown as Event;
    component.onFilesSelected(event);
    await fixture.whenStable();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(catalog.buildSongsFromFiles).toHaveBeenCalled();
    expect(persistence.saveFolder).toHaveBeenCalled();
    const savedFolder = persistence.saveFolder.calls.mostRecent().args[0];
    expect(savedFolder.catalog.map((entry: any) => entry.id)).toEqual(['a', 'b']);
    expect(savedFolder.handle).toBeUndefined();
    expect(songRepo.setSongs).toHaveBeenCalled();
    expect(component.loadedCount()).toBe(2);
  });

  it('onFilesSelected ignores empty entry', () => {
    const event = { target: { files: [], value: '' } } as unknown as Event;
    component.onFilesSelected(event);
    expect(catalog.buildSongsFromFiles).not.toHaveBeenCalled();
  });

  it('renders a compact folder summary without desktop folder buttons', async () => {
    persistence.loadFolder.and.resolveTo(folder);
    fixture.componentRef.setInput('compact', true);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.classList.contains('compact')).toBeTrue();
    expect(host.querySelector('.folder-compact')).not.toBeNull();
    expect(host.querySelector('.folder-info')).toBeNull();
    expect(host.querySelector('.drop-zone')).toBeNull();
    expect(host.querySelector('.change-btn')).toBeNull();
    expect(host.querySelector('input[type=file][webkitdirectory]')).not.toBeNull();
    expect(host.textContent).toContain('2');
    expect(host.textContent).toContain('MyMusic');
  });

  it('renders compact empty state without the desktop drop-zone', () => {
    fixture.componentRef.setInput('compact', true);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.folder-compact')?.textContent).toContain(
      'fileloader.dropZone',
    );
    expect(host.querySelector('.drop-zone')).toBeNull();
  });

  it('reports a folder with no compatible audio instead of showing zero songs', async () => {
    catalog.buildSongsFromFiles.and.returnValue([]);
    const applied: number[] = [];
    component.folderApplied.subscribe((n) => applied.push(n));
    const file = new File(['x'], 'cover.jpg', { type: 'image/jpeg' });
    component.onFilesSelected({ target: { files: [file], value: 'x' } } as unknown as Event);
    await fixture.whenStable();
    await Promise.resolve();
    await Promise.resolve();
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(component.noCompatibleAudio()).toBeTrue();
    expect(applied).toEqual([0]);
    expect(host.querySelector('.folder-info')?.textContent).toContain(
      'fileloader.noCompatibleAudio',
    );
    expect(host.querySelector('.folder-info')?.textContent).not.toContain('0');
  });

  it('restores the no-compatible state on init in compact mode', async () => {
    persistence.loadFolder.and.resolveTo({
      id: 'default',
      name: 'Empty',
      catalog: [],
    });
    fixture.componentRef.setInput('compact', true);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(component.noCompatibleAudio()).toBeTrue();
    expect(host.querySelector('.folder-compact')?.textContent).toContain(
      'fileloader.noCompatibleAudio',
    );
  });

  it('shows loading and notice in template', () => {
    component.loading.set(true);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('fileloader.loading');

    component.loading.set(false);
    component.notice.set('hola');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('hola');
  });
});
