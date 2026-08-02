import { Observable } from 'rxjs';
import { PlayMode } from '../models/song.model';

export interface IPlaybackOrchestrator {
  readonly playMode$: Observable<PlayMode>;
  get playModeValue(): PlayMode;

  next(): void;
  prev(): void;
  setPlayMode(mode: PlayMode): void;
}
