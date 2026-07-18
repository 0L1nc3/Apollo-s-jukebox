import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SongService } from '../../services/song.service';
import { AudioService } from '../../services/audio.service';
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
  private songService = inject(SongService);
  private audioService = inject(AudioService);
  currentSong$ = this.audioService.currentSong$;
  searchTerm = '';

  private allSongs$ = this.songService.songs$;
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
    this.songService.toggleSort(field);
  }

  sortIcon(field: SortField): string {
    const cur = this.songService.currentSort;
    if (cur.field !== field) return '';
    return cur.direction === 'asc' ? '▲' : '▼';
  }

  play(song: Song): void {
    this.audioService.play(song, this.songService.songsValue);
  }

  formatDur(sec: number): string {
    return this.audioService.formatTime(sec);
  }
}
