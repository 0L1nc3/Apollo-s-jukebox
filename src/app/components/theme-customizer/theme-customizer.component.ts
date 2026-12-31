import { Component, HostListener, computed, inject, input, signal } from '@angular/core';
import { ThemeName } from '../../models/song.model';
import {
  CustomTheme,
  CustomGradientKind,
  CustomThemePreset,
  CUSTOM_GRADIENT_KINDS,
  CUSTOM_GRADIENTS,
  CUSTOM_THEME_COLORS,
  DEFAULT_CUSTOM_THEME,
  PRESET_THEMES,
  customThemeBackdrops,
} from '../../models/custom-theme.model';
import { BackgroundConfig, DEFAULT_BACKGROUND_CONFIG } from '../../models/background.model';
import { TEXT_CONTRAST_THRESHOLD, readableTextColor } from '../../utils/contrast.util';
import { ICustomThemeService } from '../../interfaces/custom-theme.interface';
import { IBackgroundService } from '../../interfaces/background.interface';
import { IPreferencesService } from '../../interfaces/preferences.interface';
import {
  BACKGROUND_SERVICE,
  CUSTOM_THEME_SERVICE,
  PREFERENCES_SERVICE,
  UI_I18N,
} from '../../interfaces/tokens';
import { IUiI18nService } from '../../i18n/i18n.interface';

@Component({
  selector: 'app-theme-customizer',
  standalone: true,
  templateUrl: 'theme-customizer.component.html',
  styleUrls: ['theme-customizer.component.scss'],
  host: { '[class.no-trigger]': '!showTrigger()' },
})
export class ThemeCustomizerComponent {
  readonly activeTheme = input<ThemeName>('dark');
  readonly showTrigger = input(true);

  private readonly service = inject<ICustomThemeService>(CUSTOM_THEME_SERVICE);
  private readonly background = inject<IBackgroundService>(BACKGROUND_SERVICE);
  private readonly preferences = inject<IPreferencesService>(PREFERENCES_SERVICE);
  private readonly ui = inject<IUiI18nService>(UI_I18N);

  protected readonly presets = PRESET_THEMES;
  protected readonly gradients = CUSTOM_GRADIENTS;
  protected readonly colorRows = CUSTOM_THEME_COLORS;

  protected readonly open = signal(false);
  protected readonly errorMsg = signal<string | null>(null);
  protected readonly draft = signal<CustomTheme>(DEFAULT_CUSTOM_THEME);
  protected readonly bgDraft = signal<BackgroundConfig>({ ...DEFAULT_BACKGROUND_CONFIG });

  protected readonly showCustomize = computed(() => this.activeTheme() === 'custom');

  protected readonly modalTitle = computed(() =>
    this.showCustomize() ? 'themeCustom.title' : 'header.background',
  );

  protected readonly customizeIcon = computed(() =>
    this.showCustomize() ? 'palette' : 'image',
  );

  protected readonly contrastAdjusted = computed(() => {
    const theme = this.draft();
    return (
      readableTextColor(customThemeBackdrops(theme), theme.text, TEXT_CONTRAST_THRESHOLD) !==
      theme.text
    );
  });

  protected readonly imageOpacityLabel = computed(() => {
    const opacity = this.bgDraft().opacity;
    return `${Math.round(opacity * 100)}%`;
  });

  t(key: string, params?: Record<string, string | number>): string {
    return this.ui.t(key, params);
  }

  openModal(): void {
    const stored = this.service.loadStored();
    this.draft.set(stored);
    this.bgDraft.set(this.preferences.loadBackgroundConfig());
    this.errorMsg.set(null);
    if (this.showCustomize()) this.service.apply(stored);
    this.background.apply(this.activeTheme());
    this.open.set(true);
  }

  saveModal(): void {
    try {
      if (this.showCustomize()) this.service.save(this.draft());
      this.preferences.saveBackgroundConfig(this.bgDraft());
      this.background.apply(this.activeTheme());
      this.open.set(false);
    } catch {
      this.errorMsg.set('themeCustom.saveError');
    }
  }

  closeModal(): void {
    this.errorMsg.set(null);
    if (this.showCustomize()) this.service.apply(this.service.loadStored());
    this.background.apply(this.activeTheme());
    this.open.set(false);
  }

  onColor(key: keyof CustomTheme, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.draft.set({ ...this.draft(), [key]: value });
    this.service.apply(this.draft());
    this.background.apply(this.activeTheme());
  }

  onGradient(kind: CustomGradientKind): void {
    if (!CUSTOM_GRADIENT_KINDS.includes(kind)) return;
    this.draft.set({ ...this.draft(), gradientKind: kind });
    this.service.apply(this.draft());
    this.background.apply(this.activeTheme());
  }

  applyPreset(preset: CustomThemePreset): void {
    this.draft.set({ ...preset.theme });
    this.service.apply(this.draft());
    this.background.apply(this.activeTheme());
  }

  resetDraft(): void {
    this.draft.set({ ...DEFAULT_CUSTOM_THEME });
    this.service.apply(this.draft());
    this.background.apply(this.activeTheme());
  }

  removeImage(): void {
    this.bgDraft.set({ ...this.bgDraft(), enabled: false, image: undefined });
    this.applyBackgroundDraft();
  }

  onImageOpacity(event: Event): void {
    const value = parseFloat((event.target as HTMLInputElement).value);
    const opacity = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 1;
    this.bgDraft.set({ ...this.bgDraft(), opacity });
    this.applyBackgroundDraft();
  }

  swatchCss(kind: CustomGradientKind): string {
    const t = this.draft();
    switch (kind) {
      case 'solid':
        return t.background;
      case 'background-accent':
        return `linear-gradient(135deg, ${t.background}, ${t.accent})`;
      case 'background-primary':
        return `linear-gradient(135deg, ${t.background}, ${t.primary})`;
      default:
        return t.background;
    }
  }

  async onFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input?.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      const dataUrl = await this.service.toDataUrl(file);
      this.bgDraft.set({ enabled: true, image: dataUrl, opacity: this.bgDraft().opacity });
      this.applyBackgroundDraft();
    } catch (err) {
      const code = (err as { code?: string } | null)?.code;
      this.errorMsg.set(
        code === 'too-large' ? 'themeCustom.tooLarge' : 'themeCustom.invalidImage',
      );
    }
  }

  private applyBackgroundDraft(): void {
    this.background.apply(this.activeTheme(), this.bgDraft());
  }

  @HostListener('document:keydown', ['$event'])
  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && this.open()) {
      event.preventDefault();
      this.closeModal();
    }
  }
}