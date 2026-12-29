export type MicError = 'denied' | 'not-found' | 'unsupported' | 'unknown';

export interface IMicInput {
  start(): Promise<MicError | null>;
  level(): number;
  stop(): void;
}
