import { ThemeName } from '../models/song.model';
import { BackgroundConfig } from '../models/background.model';

export interface IBackgroundService {
  /** Applies (or reverts) the translucent background overlay for the active theme. */
  apply(theme: ThemeName, config?: BackgroundConfig): void;
}