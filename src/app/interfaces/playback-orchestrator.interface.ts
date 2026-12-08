import { Observable } from 'rxjs';
import { PlayMode, Song } from '../models/song.model';
import { PlaybackQueueState } from '../models/queue.model';

export interface IPlaybackOrchestrator {
  readonly playMode$: Observable<PlayMode>;
  readonly queue$: Observable<PlaybackQueueState>;
  get playModeValue(): PlayMode;
  get queueValue(): PlaybackQueueState;

  next(): void;
  prev(): void;
  setPlayMode(mode: PlayMode): void;

  addToQueue(song: Song): void;
  removeFromQueue(entryId: string): void;
  removeUpcoming(index: number): void;
  jumpTo(entryId: string): void;
  jumpToAuto(index: number): void;
  clearManualQueue(): void;
}
