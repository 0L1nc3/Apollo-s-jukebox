import { Observable } from 'rxjs';
import { Song } from '../models/song.model';

export interface IAudioPlayer {
  readonly currentSong$: Observable<Song | null>;
  readonly isPlaying$: Observable<boolean>;
  readonly currentTime$: Observable<number>;
  readonly duration$: Observable<number>;
  readonly volume$: Observable<number>;

  get currentTimeValue(): number;
  get durationValue(): number;
  get isPlayingValue(): boolean;
  get volumeValue(): number;

  play(song: Song, allSongs: Song[]): void;
  loadPaused(song: Song, allSongs: Song[], startTime: number): void;
  togglePlay(): void;
  seek(time: number): void;
  setVolume(v: number): void;
  formatTime(s: number): string;
  resolveFile(song: Song): Promise<File | null>;
}
