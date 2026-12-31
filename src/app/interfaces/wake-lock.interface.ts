export interface IWakeLockService {
  request(): Promise<void>;
  release(): Promise<void>;
}
