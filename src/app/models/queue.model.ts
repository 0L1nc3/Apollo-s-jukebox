import { Song } from './song.model';

export type QueueSource = 'manual' | 'auto';

export interface QueueEntry {
  entryId: string;
  song: Song;
  source: QueueSource;
}

export interface PlaybackQueueState {
  current: Song | null;
  currentAutoIndex: number;
  manual: QueueEntry[];
  auto: QueueEntry[];
}
