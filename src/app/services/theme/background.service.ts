import { Injectable, inject } from '@angular/core';
import { IBackgroundService } from '../../interfaces/background.interface';
import { ICustomThemeService } from '../../interfaces/custom-theme.interface';
import { IPreferencesService } from '../../interfaces/preferences.interface';
import {
  CUSTOM_THEME_SERVICE,
  PREFERENCES_SERVICE,
} from '../../interfaces/tokens';
import { BackgroundConfig } from '../../models/background.model';
import { ThemeName } from '../../models/song.model';
import {
  SurfaceTint,
  parseSurfaceTint,
  translucentValue,
} from '../../utils/background-tint.util';

const APP_ALPHA = 0.74;
const PANEL_ALPHA = 0.4;

@Injectable()
export class BackgroundService implements IBackgroundService {
  private readonly preferences = inject<IPreferencesService>(PREFERENCES_SERVICE);
  private readonly customTheme = inject<ICustomThemeService>(CUSTOM_THEME_SERVICE);

  private overlaysApplied: string | null = null;
  private baseTint: SurfaceTint | null = null;
  private overlaysOn = false;

  apply(theme: ThemeName, config?: BackgroundConfig): void {
    const cfg = config ?? this.preferences.loadBackgroundConfig();
    const image = cfg.enabled && cfg.image ? cfg.image : undefined;
    const root = document.documentElement.style;

    if (!image) {
      this.removeOverlays(theme);
      return;
    }

    root.setProperty('--bg-image', `url("${image}")`);
    root.setProperty('--bg-image-opacity', String(cfg.opacity));

    const tint = this.resolveTint();
    if (tint) {
      this.baseTint = tint;
      root.setProperty('--bg-app', translucentValue(tint, APP_ALPHA));
      root.setProperty('--bg-controls', translucentValue(tint, APP_ALPHA));
      if (theme !== 'custom') {
        root.setProperty('--bg-header', translucentValue(tint, PANEL_ALPHA));
        root.setProperty('--bg-panel', translucentValue(tint, PANEL_ALPHA));
        root.setProperty('--bg-canvas', translucentValue(tint, PANEL_ALPHA));
      }
      this.overlaysApplied = root.getPropertyValue('--bg-app');
    }
    this.overlaysOn = true;
  }

  private resolveTint(): SurfaceTint | null {
    const current = getComputedStyle(document.documentElement).getPropertyValue('--bg-app');
    if (current === this.overlaysApplied && this.baseTint) {
      return this.baseTint;
    }
    return parseSurfaceTint(current);
  }

  private removeOverlays(theme: ThemeName): void {
    const root = document.documentElement.style;
    root.removeProperty('--bg-image');
    root.removeProperty('--bg-image-opacity');
    const wasOn = this.overlaysOn;
    this.overlaysOn = false;
    this.baseTint = null;
    this.overlaysApplied = null;
    if (!wasOn) return;
    if (theme === 'custom') {
      this.customTheme.apply(this.customTheme.loadStored());
      return;
    }
    root.removeProperty('--bg-app');
    root.removeProperty('--bg-controls');
    root.removeProperty('--bg-header');
    root.removeProperty('--bg-panel');
    root.removeProperty('--bg-canvas');
  }
}