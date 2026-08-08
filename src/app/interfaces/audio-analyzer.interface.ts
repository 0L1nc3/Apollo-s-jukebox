import { Observable } from 'rxjs';

export interface IAudioAnalyzer {
  readonly frequencyData$: Observable<Uint8Array>;
  get frequencyDataValue(): Uint8Array;
  get isPlayingValue(): boolean;
  setAnalyzerActive(active: boolean): void;
}
