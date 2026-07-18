import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AudioService } from '../../services/audio.service';
import { PlayMode } from '../../models/song.model';

@Component({
  selector: 'app-player-controls',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: 'player-controls.component.html',
  styleUrls: ['player-controls.component.scss'],
})
export class PlayerControlsComponent {
  private audio = inject(AudioService);
  currentSong$ = this.audio.currentSong$;
  isPlaying$ = this.audio.isPlaying$;
  playMode$ = this.audio.playMode$;
  currentTime$ = this.audio.currentTime$;
  duration$ = this.audio.duration$;
  volume$ = this.audio.volume$;

  modes: { value: PlayMode; label: string; icon: string }[] = [
    { value: 'sequential', label: 'Orden secuencial', icon: '🔁' },
    { value: 'random', label: 'Aleatorio', icon: '🔀' },
    { value: 'loop', label: 'Repetir lista', icon: '🔂' },
    { value: 'loop-one', label: 'Repetir 1', icon: '🔂1' },
  ];

  togglePlay(): void {
    this.audio.togglePlay();
  }
  next(): void {
    this.audio.next();
  }
  prev(): void {
    this.audio.prev();
  }
  setMode(m: PlayMode): void {
    this.audio.setPlayMode(m);
  }
  setVolume(e: Event): void {
    this.audio.setVolume(parseFloat((e.target as HTMLInputElement).value));
  }
  seek(e: MouseEvent): void {
    const bar = e.currentTarget as HTMLElement;
    const rect = bar.getBoundingClientRect();
    const pct = (e.clientX - rect.left) / rect.width;
    this.audio.seek(pct * this.audio.durationValue);
  }
  formatTime(s: number | null): string {
    return this.audio.formatTime(s ?? 0);
  }
  progress(): number {
    const dur = this.audio.durationValue;
    return dur > 0 ? (this.audio.currentTimeValue / dur) * 100 : 0;
  }
}
