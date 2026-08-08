import { Component, ChangeDetectionStrategy, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IAudioPlayer } from '../../interfaces/audio-player.interface';
import { IUiI18nService } from '../../i18n/i18n.interface';
import { AUDIO_PLAYER, SONG_REPOSITORY, PREFERENCES_SERVICE, UI_I18N } from '../../interfaces/tokens';
import { ISongRepository } from '../../interfaces/song-repository.interface';
import { IPreferencesService } from '../../interfaces/preferences.interface';
import { Song, SortField } from '../../models/song.model';
import { map, tap } from 'rxjs/operators';
import { Observable } from 'rxjs';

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

  private allSongs$ = this.songRepo.songs$;
  filteredSongs$: Observable<Song[]> = this.allSongs$;
  private visibleSongs: Song[] = [];

  ngOnInit(): void {
    this.searchTerm = this.prefs.loadSearch();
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
