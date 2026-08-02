import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IAudioPlayer } from '../../interfaces/audio-player.interface';
import { AUDIO_PLAYER, SONG_REPOSITORY } from '../../interfaces/tokens';
import { ISongRepository } from '../../interfaces/song-repository.interface';
import { Song, SortField } from '../../models/song.model';
import { map } from 'rxjs/operators';
import { Observable } from 'rxjs';

@Component({
  selector: 'app-song-list',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: 'song-list.component.html',
  styleUrls: ['song-list.component.scss'],
})
export class SongListComponent {
  private songRepo = inject<ISongRepository>(SONG_REPOSITORY);
  private player = inject<IAudioPlayer>(AUDIO_PLAYER);
  currentSong$ = this.player.currentSong$;
  searchTerm = '';

  private allSongs$ = this.songRepo.songs$;
  filteredSongs$: Observable<Song[]> = this.allSongs$;

  onSearch(): void {
    const term = this.searchTerm.toLowerCase().trim();
    this.filteredSongs$ = this.allSongs$.pipe(
      map((songs) => {
        if (!term) return songs;
        return songs.filter(
          (s) =>
            s.title.toLowerCase().includes(term) ||
            s.artist.toLowerCase().includes(term) ||
            s.album.toLowerCase().includes(term) ||
            s.genre.toLowerCase().includes(term),
        );
      }),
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
    this.player.play(song, this.songRepo.songsValue);
  }

  formatDur(sec: number): string {
    return this.player.formatTime(sec);
  }
}
