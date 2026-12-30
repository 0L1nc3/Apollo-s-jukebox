import { Component, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IAudioPlayer } from '../../interfaces/audio-player.interface';
import { IKaraokeSession } from '../../interfaces/karaoke-session.interface';
import { IUiI18nService } from '../../i18n/i18n.interface';
import { AUDIO_PLAYER, KARAOKE_SESSION, UI_I18N } from '../../interfaces/tokens';
import { clampLevel } from '../../utils/karaoke-meter.util';

@Component({
  selector: 'app-karaoke-panel',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './karaoke-panel.component.html',
  styleUrls: ['./karaoke-panel.component.scss'],
})
export class KaraokePanelComponent {
  private readonly player = inject<IAudioPlayer>(AUDIO_PLAYER);
  protected readonly session = inject<IKaraokeSession>(KARAOKE_SESSION);
  protected readonly i18n = inject<IUiI18nService>(UI_I18N);

  protected readonly currentSong$ = this.player.currentSong$;
  protected readonly reducedMotion = window.matchMedia(
    '(prefers-reduced-motion: reduce)',
  ).matches;
  protected readonly level = computed(() => clampLevel(this.session.level()));

  t(key: string, params?: Record<string, string | number>): string {
    return this.i18n.t(key, params);
  }

  start(): void {
    void this.session.start();
  }

  cancel(): void {
    this.session.cancel();
  }

  finish(): void {
    this.session.finish();
  }
}
