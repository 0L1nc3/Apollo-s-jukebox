export interface PlaybackSnapshot {
  songId: string | null;
  time: number;
  duration: number;
  playing: boolean;
  ended: boolean;
}

export interface IPlaybackClock {
  snapshot(): PlaybackSnapshot;
  setAutoAdvance(enabled: boolean): void;
}
