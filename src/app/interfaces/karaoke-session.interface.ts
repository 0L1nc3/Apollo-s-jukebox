import { Signal } from '@angular/core';
import { MicError } from './mic-input.interface';
import { ScoreResult } from '../utils/karaoke-scoring';

export type KaraokeState =
  | 'idle'
  | 'calibrating'
  | 'singing'
  | 'paused'
  | 'finished';

export interface KaraokeProgress {
  sung: number;
  total: number;
}

export interface KaraokeResult extends ScoreResult {
  title: string;
  artist: string;
}

export interface IKaraokeSession {
  readonly state: Signal<KaraokeState>;
  readonly error: Signal<MicError | null>;
  readonly level: Signal<number>;
  readonly voice: Signal<boolean>;
  readonly progress: Signal<KaraokeProgress>;
  readonly result: Signal<KaraokeResult | null>;

  canStart(): boolean;
  start(): Promise<void>;
  finish(): void;
  cancel(): void;
  dismiss(): void;
}
