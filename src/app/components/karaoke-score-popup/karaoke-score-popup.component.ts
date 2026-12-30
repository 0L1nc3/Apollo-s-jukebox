import {
  Component,
  ElementRef,
  HostListener,
  computed,
  effect,
  inject,
  viewChild,
} from '@angular/core';
import { IKaraokeSession } from '../../interfaces/karaoke-session.interface';
import { IUiI18nService } from '../../i18n/i18n.interface';
import { KARAOKE_SESSION, UI_I18N } from '../../interfaces/tokens';
import { scoreMessageKey } from '../../utils/karaoke-result.util';

@Component({
  selector: 'app-karaoke-score-popup',
  standalone: true,
  templateUrl: './karaoke-score-popup.component.html',
  styleUrls: ['./karaoke-score-popup.component.scss'],
})
export class KaraokeScorePopupComponent {
  protected readonly session = inject<IKaraokeSession>(KARAOKE_SESSION);
  private readonly i18n = inject<IUiI18nService>(UI_I18N);
  private readonly closeButton = viewChild<ElementRef<HTMLButtonElement>>('closeButton');

  protected readonly messageKey = computed(() => scoreMessageKey(this.session.result()?.score ?? 0));

  constructor() {
    effect(() => {
      const result = this.session.result();
      const button = this.closeButton();
      if (result && button) {
        button.nativeElement.focus();
      }
    });
  }

  protected t(key: string, params?: Record<string, string | number>): string {
    return this.i18n.t(key, params);
  }

  protected close(): void {
    this.session.dismiss();
  }

  @HostListener('document:keydown', ['$event'])
  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && this.session.result()) {
      event.preventDefault();
      this.close();
    }
  }
}
