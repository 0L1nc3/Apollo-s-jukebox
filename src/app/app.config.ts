import { ApplicationConfig, provideZoneChangeDetection, isDevMode } from '@angular/core';
import {
  AUDIO_PLAYER,
  PLAYBACK_ORCHESTRATOR,
  AUDIO_ANALYZER,
  PLAYBACK_CLOCK,
  MIC_INPUT,
  KARAOKE_SESSION,
  SONG_REPOSITORY,
  PERSISTENCE_STORE,
  LYRICS_SERVICE,
  LYRICS_PROVIDER,
  METADATA_EXTRACTOR,
  METADATA_SERVICE,
  COLOR_PALETTE_SERVICE,
  CUSTOM_THEME_SERVICE,
  BACKGROUND_SERVICE,
  PREFERENCES_SERVICE,
  PWA_SERVICE,
  TRANSLATION_SERVICE,
  TRANSLATION_PROVIDER,
  UI_I18N,
  WAKE_LOCK_SERVICE,
} from './interfaces/tokens';
import { AudioService } from './services/audio.service';
import { MicInputService } from './services/mic-input.service';
import { KaraokeSessionService } from './services/karaoke-session.service';
import { SongService } from './services/song.service';
import { PersistenceService } from './services/persistence.service';
import { LyricsService } from './services/lyrics/lyrics.service';
import { MusicMetadataBrowserExtractor } from './services/metadata/music-metadata-browser-extractor';
import { CoverArtExtractor } from './services/metadata/cover-art-extractor';
import { MetadataService } from './services/metadata/metadata.service';
import { ColorPaletteService } from './services/color-palette.service';
import { CustomThemeService } from './services/theme/custom-theme.service';
import { BackgroundService } from './services/theme/background.service';
import { PreferencesService } from './services/preferences.service';
import { LRCLIBProvider } from './services/lyrics/providers/lrclib-provider';
import { LyricsOvhProvider } from './services/lyrics/providers/lyrics-ovh-provider';
import { GoogleGtxProvider } from './services/translation/google-gtx-provider';
import { EdgeTranslateProvider } from './services/translation/edge-translate-provider';
import { TranslationService } from './services/translation/translation.service';
import { PwaService } from './services/pwa.service';
import { UiI18nService } from './i18n/ui-i18n.service';
import { WakeLockService } from './services/wake-lock.service';
import { provideServiceWorker } from '@angular/service-worker';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    { provide: AUDIO_PLAYER, useExisting: AudioService },
    { provide: PLAYBACK_ORCHESTRATOR, useExisting: AudioService },
    { provide: AUDIO_ANALYZER, useExisting: AudioService },
    { provide: PLAYBACK_CLOCK, useExisting: AudioService },
    { provide: MIC_INPUT, useExisting: MicInputService },
    { provide: KARAOKE_SESSION, useExisting: KaraokeSessionService },
    { provide: SONG_REPOSITORY, useExisting: SongService },
    { provide: PERSISTENCE_STORE, useExisting: PersistenceService },
    { provide: LYRICS_SERVICE, useExisting: LyricsService },
    { provide: COLOR_PALETTE_SERVICE, useClass: ColorPaletteService },
    { provide: CUSTOM_THEME_SERVICE, useClass: CustomThemeService },
    { provide: BACKGROUND_SERVICE, useClass: BackgroundService },
    { provide: PREFERENCES_SERVICE, useExisting: PreferencesService },
    { provide: PWA_SERVICE, useExisting: PwaService },
    { provide: METADATA_EXTRACTOR, useClass: MusicMetadataBrowserExtractor, multi: true },
    { provide: METADATA_EXTRACTOR, useClass: CoverArtExtractor, multi: true },
    { provide: METADATA_SERVICE, useClass: MetadataService },
    { provide: LYRICS_PROVIDER, useClass: LRCLIBProvider, multi: true },
    { provide: LYRICS_PROVIDER, useClass: LyricsOvhProvider, multi: true },
    { provide: TRANSLATION_SERVICE, useClass: TranslationService },
    { provide: TRANSLATION_PROVIDER, useClass: GoogleGtxProvider, multi: true },
    { provide: TRANSLATION_PROVIDER, useClass: EdgeTranslateProvider, multi: true },
    { provide: UI_I18N, useClass: UiI18nService },
    { provide: WAKE_LOCK_SERVICE, useExisting: WakeLockService },
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:30000',
    }),
  ],
};
