import { Injectable, inject } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { Song, SortField, SortDirection } from '../models/song.model';
import { ISongRepository } from '../interfaces/song-repository.interface';
import { IPreferencesService } from '../interfaces/preferences.interface';
import { PREFERENCES_SERVICE } from '../interfaces/tokens';

const TRACK_PREFIX_RE = /^(\d{1,3})[.\s\-]/;

function extractTrackFromName(name: string): number | undefined {
  const m = name.match(TRACK_PREFIX_RE);
  return m ? parseInt(m[1], 10) : undefined;
}

@Injectable({ providedIn: 'root' })
export class SongService implements ISongRepository {
  private prefs = inject<IPreferencesService>(PREFERENCES_SERVICE);
  private songs = new BehaviorSubject<Song[]>([]);
  private _sortField: SortField = 'title';
  private _sortDirection: SortDirection = 'asc';

  constructor() {
    const saved = this.prefs.loadSort();
    if (saved) {
      this._sortField = saved.field;
      this._sortDirection = saved.direction;
    }
  }

  get songs$(): Observable<Song[]> {
    return this.songs.asObservable();
  }

  setSongs(songs: Song[]): void {
    this.revokeCurrentUrls();
    this.songs.next(songs);
    this.applySort();
  }

  addSongs(newSongs: Song[]): void {
    const current = this.songs.value;
    const updated = [...current, ...newSongs];
    this.songs.next(updated);
    this.applySort();
  }

  updateSong(song: Song): void {
    const current = this.songs.value;
    const index = current.findIndex((s) => s.id === song.id);
    if (index === -1) return;
    const updated = current.slice();
    updated[index] = song;
    this.songs.next(updated);
    this.applySort();
  }

  private revokeCurrentUrls(): void {
    for (const s of this.songs.value) {
      if (s?.url) URL.revokeObjectURL(s.url);
      if (s?.coverUrl) URL.revokeObjectURL(s.coverUrl);
    }
  }

  toggleSort(field: SortField): void {
    if (this._sortField === field) {
      this._sortDirection = this._sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
      this._sortField = field;
      this._sortDirection = 'asc';
    }
    this.prefs.saveSort(this._sortField, this._sortDirection);
    this.applySort();
  }

  private applySort(): void {
    const field = this._sortField;
    const dir = this._sortDirection;
    const isNumField = field === 'lastModified' || field === 'track';
    const sorted = [...this.songs.value].sort((a, b) => {
      if (isNumField) {
        const va =
          field === 'track'
            ? (a as any).trackNumber ?? extractTrackFromName((a as any).fileName ?? (a as any).title ?? '')
            : ((a as any)[field] as number | undefined);
        const vb =
          field === 'track'
            ? (b as any).trackNumber ?? extractTrackFromName((b as any).fileName ?? (b as any).title ?? '')
            : ((b as any)[field] as number | undefined);
        if (va == null && vb == null) return 0;
        if (va == null) return 1;
        if (vb == null) return -1;
        return dir === 'asc' ? va - vb : vb - va;
      }
      const valA: string | number = (a as any)[field] ?? '';
      const valB: string | number = (b as any)[field] ?? '';
      let cmp: number;
      if (typeof valA === 'number' && typeof valB === 'number') {
        cmp = valA < valB ? -1 : valA > valB ? 1 : 0;
      } else {
        cmp = String(valA).localeCompare(String(valB), 'en', {
          sensitivity: 'base',
          numeric: true,
        });
      }
      return dir === 'asc' ? cmp : -cmp;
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
