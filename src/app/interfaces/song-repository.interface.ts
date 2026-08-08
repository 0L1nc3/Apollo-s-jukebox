import { Observable } from 'rxjs';
import { Song, SortField, SortDirection } from '../models/song.model';

export interface ISongRepository {
  readonly songs$: Observable<Song[]>;
  get songsValue(): Song[];
  get currentSort(): { field: SortField; direction: SortDirection };

  setSongs(songs: Song[]): void;
  addSongs(newSongs: Song[]): void;
  removeSongs(ids: string[]): void;
  updateSong(song: Song): void;
  toggleSort(field: SortField): void;
}