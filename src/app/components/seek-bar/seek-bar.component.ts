import {
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { Subscription } from 'rxjs';
import { IAudioPlayer } from '../../interfaces/audio-player.interface';
import { IUiI18nService } from '../../i18n/i18n.interface';
import { AUDIO_PLAYER, UI_I18N } from '../../interfaces/tokens';
import {
  clampSeekValue,
  isSeekKey,
  keyboardSeekTarget,
  normalizeTime,
  timeFromPointer,
} from '../../utils/seek-bar.util';

@Component({
  selector: 'app-seek-bar',
  standalone: true,
  templateUrl: './seek-bar.component.html',
  styleUrls: ['./seek-bar.component.scss'],
})
export class SeekBarComponent implements OnDestroy {
  private readonly player = inject<IAudioPlayer>(AUDIO_PLAYER);
  protected readonly i18n = inject<IUiI18nService>(UI_I18N);

  @ViewChild('track', { static: true })
  private trackRef!: ElementRef<HTMLElement>;

  protected readonly currentTime = signal(0);
  protected readonly duration = signal(0);
  protected readonly dragTime = signal<number | null>(null);
  protected readonly touch =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;

  protected readonly disabled = computed(() => this.duration() <= 0);
  protected readonly displayTime = computed(() =>
    clampSeekValue(this.dragTime() ?? this.currentTime(), this.duration()),
  );
  protected readonly progressPercent = computed(() => {
    const duration = this.duration();
    return duration > 0 ? (this.displayTime() / duration) * 100 : 0;
  });
  protected readonly valueText = computed(() =>
    this.player.formatTime(this.displayTime()),
  );
  protected readonly dragging = computed(() => this.dragTime() !== null);

  private activePointerId: number | null = null;
  private readonly subs = new Subscription();

  constructor() {
    this.subs.add(
      this.player.currentTime$.subscribe((time) => this.currentTime.set(normalizeTime(time))),
    );
    this.subs.add(
      this.player.duration$.subscribe((duration) => this.duration.set(normalizeTime(duration))),
    );
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
  }

  protected t(key: string): string {
    return this.i18n.t(key);
  }

  protected onPointerDown(event: PointerEvent): void {
    if (this.disabled() || event.button !== 0 || this.activePointerId !== null) return;
    const time = this.timeAt(event.clientX);
    if (time === null) return;
    event.preventDefault();
    this.activePointerId = event.pointerId;
    this.dragTime.set(time);
  }

  @HostListener('window:pointermove', ['$event'])
  protected onPointerMove(event: PointerEvent): void {
    if (this.activePointerId === null || event.pointerId !== this.activePointerId) return;
    const time = this.timeAt(event.clientX);
    if (time === null) return;
    event.preventDefault();
    this.dragTime.set(time);
  }

  @HostListener('window:pointerup', ['$event'])
  protected onPointerUp(event: PointerEvent): void {
    if (this.activePointerId === null || event.pointerId !== this.activePointerId) return;
    const time = this.timeAt(event.clientX);
    const target = time ?? this.dragTime();
    this.endDrag();
    if (target !== null) this.player.seek(target);
  }

  @HostListener('window:pointercancel', ['$event'])
  protected onPointerCancel(event: PointerEvent): void {
    if (this.activePointerId === null || event.pointerId !== this.activePointerId) return;
    this.endDrag();
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (!isSeekKey(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    if (this.disabled()) return;
    const target = keyboardSeekTarget(event.key, this.displayTime(), this.duration());
    if (target !== null) this.player.seek(target);
  }

  private timeAt(clientX: number): number | null {
    const rect = this.trackRef.nativeElement.getBoundingClientRect();
    return timeFromPointer(clientX, rect.left, rect.width, this.duration());
  }

  private endDrag(): void {
    this.activePointerId = null;
    this.dragTime.set(null);
  }
}
