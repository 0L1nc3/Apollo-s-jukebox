import {
  Component,
  ChangeDetectionStrategy,
  inject,
  OnInit,
  OnDestroy,
  signal,
  input,
  Output,
  EventEmitter,
  HostListener,
  ElementRef,
  ViewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IAudioPlayer } from '../../interfaces/audio-player.interface';
import { IPlaybackOrchestrator } from '../../interfaces/playback-orchestrator.interface';
import { IUiI18nService } from '../../i18n/i18n.interface';
import {
  AUDIO_PLAYER,
  PLAYBACK_ORCHESTRATOR,
  SONG_REPOSITORY,
  PREFERENCES_SERVICE,
  UI_I18N,
} from '../../interfaces/tokens';
import { ISongRepository } from '../../interfaces/song-repository.interface';
import { IPreferencesService } from '../../interfaces/preferences.interface';
import { Song, SortField, SortDirection } from '../../models/song.model';
import { GroupMode, GroupView, SongGroup } from '../../models/group.model';
import { groupSongs } from '../../utils/group-songs.util';
import { BehaviorSubject, combineLatest, Observable } from 'rxjs';
import { map, shareReplay, tap } from 'rxjs/operators';

const ALL_COLUMNS: SortField[] = ['title', 'artist', 'album', 'track', 'year', 'genre', 'duration', 'lastModified'];

const COL_LABELS: Record<SortField, string> = {
  title: 'songlist.colTitle',
  artist: 'songlist.colArtist',
  album: 'songlist.colAlbum',
  track: 'songlist.colTrack',
  year: 'songlist.colYear',
  genre: 'songlist.colGenre',
  duration: 'songlist.colDuration',
  lastModified: 'songlist.colLastAdded',
};

const GROUP_MODES: GroupMode[] = ['none', 'album', 'artist', 'folder'];

const GROUP_MODE_LABELS: Record<GroupMode, string> = {
  none: 'songlist.groupNone',
  album: 'songlist.groupAlbum',
  artist: 'songlist.groupArtist',
  folder: 'songlist.groupFolder',
};

@Component({
  selector: 'app-song-list',
  standalone: true,
  imports: [CommonModule, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: 'song-list.component.html',
  styleUrls: ['song-list.component.scss'],
})
export class SongListComponent implements OnInit, OnDestroy {
  private songRepo = inject<ISongRepository>(SONG_REPOSITORY);
  private player = inject<IAudioPlayer>(AUDIO_PLAYER);
  private orchestrator = inject<IPlaybackOrchestrator>(PLAYBACK_ORCHESTRATOR);
  private prefs = inject<IPreferencesService>(PREFERENCES_SERVICE);
  protected i18n = inject<IUiI18nService>(UI_I18N);
  currentSong$ = this.player.currentSong$;
  searchTerm = '';

  protected sortOpen = signal(false);
  protected visibleColumns = signal<SortField[]>(['title', 'artist', 'album']);
  protected allColumns = ALL_COLUMNS;
  protected colLabels = COL_LABELS;
  protected groupModes = GROUP_MODES;
  protected groupModeLabels = GROUP_MODE_LABELS;
  protected groupViews: GroupView[] = ['list', 'grid'];
  protected groupMode = signal<GroupMode>(this.prefs.loadGroupMode() ?? 'none');
  protected groupView = signal<GroupView>(this.prefs.loadGroupView() ?? 'list');
  protected isMobile = signal(false);
  protected isTouch = signal(false);
  protected activeGroupId = signal<string | null>(null);
  protected collapsedGroups = signal<ReadonlySet<string>>(new Set());
  @ViewChild('searchInput') private searchInput?: ElementRef<HTMLInputElement>;
  readonly catalogState = input<'ready' | 'noFolder' | 'noAudio' | 'permissionLost'>('noFolder');
  @Output() readonly collapse = new EventEmitter<void>();
  @Output() readonly chooseFolder = new EventEmitter<void>();
  @Output() readonly reauthorizeFolder = new EventEmitter<void>();

  private allSongs$ = this.songRepo.songs$;
  private search$ = new BehaviorSubject<string>(this.prefs.loadSearch());
  private groupMode$ = new BehaviorSubject<GroupMode>(this.groupMode());

  private filteredSongsRaw$: Observable<Song[]> = combineLatest([
    this.allSongs$,
    this.search$,
  ]).pipe(
    map(([songs, term]) => this.filterSongs(songs, term)),
    tap((songs) => (this.visibleSongs = songs)),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  filteredSongs$: Observable<Song[]> = this.filteredSongsRaw$;

  groupedSongs$: Observable<SongGroup[]> = combineLatest([
    this.filteredSongsRaw$,
    this.groupMode$,
  ]).pipe(
    map(([songs, mode]) =>
      groupSongs(
        songs,
        mode,
        {
          singles: this.i18n.t('songlist.groupSingles'),
          unknownArtist: this.i18n.t('songlist.unknownArtist'),
          noFolder: this.i18n.t('songlist.noFolder'),
          all: this.i18n.t('songlist.groupAll'),
        },
        this.songRepo.currentSort,
      ),
    ),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  private visibleSongs: Song[] = [];
  private mqMobile: MediaQueryList | null = null;
  private mqMobileHandler: ((e: MediaQueryListEvent) => void) | null = null;
  private mqCoarse: MediaQueryList | null = null;
  private mqCoarseHandler: ((e: MediaQueryListEvent) => void) | null = null;

  ngOnInit(): void {
    this.searchTerm = this.prefs.loadSearch();
    this.visibleColumns.set(this.prefs.loadSortColumns());
    this.onSearch();
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      this.mqMobile = window.matchMedia('(max-width: 767px)');
      this.isMobile.set(this.mqMobile.matches);
      this.mqMobileHandler = (e: MediaQueryListEvent) => {
        this.isMobile.set(e.matches);
        if (!e.matches) this.activeGroupId.set(null);
      };
      this.mqMobile.addEventListener('change', this.mqMobileHandler);
      this.mqCoarse = window.matchMedia('(pointer: coarse)');
      this.isTouch.set(this.mqCoarse.matches);
      this.mqCoarseHandler = (e: MediaQueryListEvent) => this.isTouch.set(e.matches);
      this.mqCoarse.addEventListener('change', this.mqCoarseHandler);
    }
  }

  ngOnDestroy(): void {
    if (this.mqMobile && this.mqMobileHandler) {
      this.mqMobile.removeEventListener('change', this.mqMobileHandler);
    }
    if (this.mqCoarse && this.mqCoarseHandler) {
      this.mqCoarse.removeEventListener('change', this.mqCoarseHandler);
    }
  }

  private filterSongs(songs: Song[], term: string): Song[] {
    const t = term.toLowerCase().trim();
    if (!t) return songs;
    return songs.filter(
      (s) =>
        s.title?.toLowerCase().includes(t) ||
        s.artist?.toLowerCase().includes(t) ||
        s.album?.toLowerCase().includes(t) ||
        s.genre?.toLowerCase().includes(t),
    );
  }

  onSearch(): void {
    this.prefs.saveSearch(this.searchTerm);
    this.search$.next(this.searchTerm);
  }

  clearSearch(): void {
    this.searchTerm = '';
    this.onSearch();
    this.searchInput?.nativeElement.focus();
  }

  focusSearch(): void {
    const input = this.searchInput?.nativeElement;
    if (!input) return;
    input.focus();
    input.select();
  }

  songMeta(song: Song): string {
    return `${song.artist || '—'} · ${song.album || '—'}`;
  }

  setGroupModeFromEvent(event: Event): void {
    this.setGroupMode((event.target as HTMLSelectElement).value as GroupMode);
  }

  setGroupMode(mode: GroupMode): void {
    this.groupMode.set(mode);
    this.groupMode$.next(mode);
    this.prefs.saveGroupMode(mode);
    this.activeGroupId.set(null);
  }

  setGroupView(view: GroupView): void {
    this.groupView.set(view);
    this.prefs.saveGroupView(view);
    this.activeGroupId.set(null);
  }

  isGroupCollapsed(id: string): boolean {
    return this.collapsedGroups().has(id);
  }

  toggleGroup(id: string): void {
    const next = new Set(this.collapsedGroups());
    if (next.has(id)) next.delete(id);
    else next.add(id);
    this.collapsedGroups.set(next);
  }

  onGroupClick(group: SongGroup): void {
    if (this.isMobile() || this.groupView() === 'grid') this.enterGroup(group.id);
    else this.toggleGroup(group.id);
  }

  onGroupKeydown(event: KeyboardEvent, group: SongGroup): void {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    this.onGroupClick(group);
  }

  enterGroup(id: string): void {
    this.activeGroupId.set(id);
  }

  backToGroups(): void {
    this.activeGroupId.set(null);
  }

  sort(field: SortField): void {
    this.songRepo.toggleSort(field);
  }

  sortIcon(field: SortField): string {
    const cur = this.songRepo.currentSort;
    if (cur.field !== field) return '';
    return cur.direction === 'asc' ? '▲' : '▼';
  }

  currentSortField(): SortField {
    return this.songRepo.currentSort.field;
  }

  currentSortDir(): SortDirection {
    return this.songRepo.currentSort.direction;
  }

  toggleSortDir(field: SortField): void {
    if (this.currentSortField() === field) {
      this.sort(field);
    } else {
      this.songRepo.toggleSort(field);
    }
  }

  isColumnVisible(field: SortField): boolean {
    return this.visibleColumns().includes(field);
  }

  toggleColumn(field: SortField): void {
    const cols = this.visibleColumns();
    if (cols.includes(field)) {
      if (cols.length <= 1) return;
      this.visibleColumns.set(cols.filter((c) => c !== field));
    } else {
      this.visibleColumns.set([...cols, field]);
    }
    this.prefs.saveSortColumns(this.visibleColumns());
  }

  toggleSortOpen(): void {
    this.sortOpen.update((v) => !v);
  }

  onCollapse(): void {
    if (window.matchMedia('(max-width: 767px)').matches) return;
    this.collapse.emit();
  }

  @HostListener('document:click', ['$event'])
  onDocClick(e: MouseEvent): void {
    const target = e.target as HTMLElement;
    if (!target.closest('.sort-panel') && this.sortOpen()) {
      this.sortOpen.set(false);
    }
  }

  playSong(song: Song, event?: Event, context?: Song[]): void {
    event?.stopPropagation();
    this.play(song, context);
  }

  onRowClick(song: Song, event: MouseEvent, context?: Song[]): void {
    if (!this.isTouch()) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('button, a, input, select, label')) return;
    this.play(song, context);
  }

  onRowDoubleClick(song: Song, context?: Song[]): void {
    if (this.isTouch()) return;
    this.play(song, context);
  }

  play(song: Song, context?: Song[]): void {
    const list =
      context && context.length > 0
        ? context
        : this.visibleSongs.length > 0
          ? this.visibleSongs
          : this.songRepo.songsValue;
    this.player.play(song, list);
  }

  playGroup(group: SongGroup): void {
    if (group.songs.length === 0) return;
    this.player.play(group.songs[0], group.songs);
  }

  addToQueueGroup(group: SongGroup): void {
    if (group.songs.length === 0) return;
    for (const song of group.songs) this.orchestrator.addToQueue(song);
  }

  addToQueue(song: Song, event?: Event): void {
    event?.stopPropagation();
    this.orchestrator.addToQueue(song);
  }

  formatDur(sec: number): string {
    return this.player.formatTime(sec);
  }
}
