import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IPlaybackOrchestrator } from '../../interfaces/playback-orchestrator.interface';
import { IUiI18nService } from '../../i18n/i18n.interface';
import { PLAYBACK_ORCHESTRATOR, UI_I18N } from '../../interfaces/tokens';
import { PlaybackQueueState } from '../../models/queue.model';

@Component({
  selector: 'app-queue-panel',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './queue-panel.component.html',
  styleUrls: ['./queue-panel.component.scss'],
})
export class QueuePanelComponent {
  private orchestrator = inject<IPlaybackOrchestrator>(PLAYBACK_ORCHESTRATOR);
  protected i18n = inject<IUiI18nService>(UI_I18N);

  @Input() dismissible = false;
  @Output() readonly dismiss = new EventEmitter<void>();

  get queue$() {
    return this.orchestrator.queue$;
  }

  upcomingAuto(queue: PlaybackQueueState): number {
    return Math.max(0, queue.auto.length - queue.currentAutoIndex - 1);
  }

  jumpManual(entryId: string): void {
    this.orchestrator.jumpTo(entryId);
  }

  jumpAuto(index: number): void {
    this.orchestrator.jumpToAuto(index);
  }

  jumpManualKey(event: KeyboardEvent, entryId: string): void {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    this.jumpManual(entryId);
  }

  jumpAutoKey(event: KeyboardEvent, index: number): void {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    this.jumpAuto(index);
  }

  removeManual(entryId: string, event?: Event): void {
    event?.stopPropagation();
    this.orchestrator.removeFromQueue(entryId);
  }

  removeAuto(index: number, event?: Event): void {
    event?.stopPropagation();
    this.orchestrator.removeUpcoming(index);
  }

  clearManual(event?: Event): void {
    event?.stopPropagation();
    this.orchestrator.clearManualQueue();
  }

  close(): void {
    this.dismiss.emit();
  }
}
