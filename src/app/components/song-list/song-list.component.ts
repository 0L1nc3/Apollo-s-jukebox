import { Component, ChangeDetectionStrategy, inject, OnInit, signal, Output, EventEmitter, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IAudioPlayer } from '../../interfaces/audio-player.interface';
import { IUiI18nService } from '../../i18n/i18n.interface';
import { AUDIO_PLAYER, SONG_REPOSITORY, PREFERENCES_SERVICE, UI_I18N } from '../../interfaces/tokens';
import { ISongRepository } from '../../interfaces/song-repository.interface';
import { IPreferencesService } from '../../interfaces/preferences.interface';
import { Song, SortField, SortDirection } from '../../models/song.model';
import { map, tap } from 'rxjs/operators';
import { Observable } from 'rxjs';

const ALL_COLUMNS: SortField[] = ['title', 'artist', 'album', 'year', 'genre', 'duration', 'lastModified'];

const COL_LABELS: Record<SortField, string> = {
  title: 'songlist.colTitle',
  artist: 'songlist.colArtist',
  album: 'songlist.colAlbum',
  year: 'songlist.colYear',
  genre: 'songlist.colGenre',
  duration: 'songlist.colDuration',
  lastModified: 'songlist.colLastAdded',
};

@Component({
  selector: 'app-song-list',
  standalone: true,
  imports: [CommonModule, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: 'song-list.component.html',
  styleUrls: ['song-list.component.scss'],
})
export class SongListComponent implements OnInit {
  private songRepo = inject<ISongRepository>(SONG_REPOSITORY);
  private player = inject<IAudioPlayer>(AUDIO_PLAYER);
  private prefs = inject<IPreferencesService>(PREFERENCES_SERVICE);
  protected i18n = inject<IUiI18nService>(UI_I18N);
  currentSong$ = this.player.currentSong$;
  searchTerm = '';

  protected sortOpen = signal(false);
  protected visibleColumns = signal<SortField[]>(['title', 'artist', 'album']);
  protected allColumns = ALL_COLUMNS;
  protected colLabels = COL_LABELS;
  @Output() readonly collapse = new EventEmitter<void>();

  private allSongs$ = this.songRepo.songs$;
  filteredSongs$: Observable<Song[]> = this.allSongs$;
  private visibleSongs: Song[] = [];

  ngOnInit(): void {
    this.searchTerm = this.prefs.loadSearch();
    this.visibleColumns.set(this.prefs.loadSortColumns());
    this.onSearch();
  }

  onSearch(): void {
    this.prefs.saveSearch(this.searchTerm);
    const term = this.searchTerm.toLowerCase().trim();
    this.filteredSongs$ = this.allSongs$.pipe(
      map((songs) => {
        if (!term) return songs;
        return songs.filter(
          (s) =>
            s.title?.toLowerCase().includes(term) ||
            s.artist?.toLowerCase().includes(term) ||
            s.album?.toLowerCase().includes(term) ||
            s.genre?.toLowerCase().includes(term),
        );
      }),
      tap((songs) => (this.visibleSongs = songs)),
    );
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

  play(song: Song): void {
    this.player.play(
      song,
      this.visibleSongs.length > 0 ? this.visibleSongs : this.songRepo.songsValue,
    );
  }

  formatDur(sec: number): string {
    return this.player.formatTime(sec);
  }
}
