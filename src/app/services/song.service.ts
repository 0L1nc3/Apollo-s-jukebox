import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { Song, SortField, SortDirection } from '../models/song.model';
import { ISongRepository } from '../interfaces/song-repository.interface';

@Injectable({ providedIn: 'root' })
export class SongService implements ISongRepository {
  private songs = new BehaviorSubject<Song[]>([]);
  private _sortField: SortField = 'title';
  private _sortDirection: SortDirection = 'asc';

  get songs$(): Observable<Song[]> {
    return this.songs.asObservable();
  }

  setSongs(songs: Song[]): void {
    this.songs.next(songs);
  }

  addSongs(newSongs: Song[]): void {
    const current = this.songs.value;
    const updated = [...current, ...newSongs];
    this.songs.next(updated);
  }

  toggleSort(field: SortField): void {
    if (this._sortField === field) {
      this._sortDirection = this._sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
      this._sortField = field;
      this._sortDirection = 'asc';
    }
    this.applySort();
  }

  private applySort(): void {
    const sorted = [...this.songs.value].sort((a, b) => {
      let valA: string | number = (a as any)[this._sortField] ?? '';
      let valB: string | number = (b as any)[this._sortField] ?? '';
      if (typeof valA === 'string') valA = valA.toLowerCase();
      if (typeof valB === 'string') valB = valB.toLowerCase();
      const cmp = valA < valB ? -1 : valA > valB ? 1 : 0;
      return this._sortDirection === 'asc' ? cmp : -cmp;
    });
    this.songs.next(sorted);
  }

  get currentSort(): { field: SortField; direction: SortDirection } {
    return { field: this._sortField, direction: this._sortDirection };
  }

  get songsValue(): Song[] {
    return this.songs.value;
  }
}
