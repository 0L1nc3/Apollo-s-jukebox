import {
  Component,
  inject,
  signal,
  ElementRef,
  ViewChild,
  AfterViewInit,
  OnDestroy,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { IAudioPlayer } from '../../interfaces/audio-player.interface';
import { ILyricsService } from '../../interfaces/lyrics-service.interface';
import { ICacheStore } from '../../interfaces/cache-store.interface';
import { AUDIO_PLAYER, LYRICS_SERVICE, CACHE_STORE } from '../../interfaces/tokens';
import { Song, LyricLine } from '../../models/song.model';
import { Subscription } from 'rxjs';

@Component({
  selector: 'app-lyrics-display',
  standalone: true,
  imports: [CommonModule],
  templateUrl: 'lyrics-display.component.html',
  styleUrls: ['lyrics-display.component.scss'],
})
export class LyricsDisplayComponent implements AfterViewInit, OnDestroy {
  private player = inject<IAudioPlayer>(AUDIO_PLAYER);
  private lyricsService = inject<ILyricsService>(LYRICS_SERVICE);
  private cacheStore = inject<ICacheStore>(CACHE_STORE);
  @ViewChild('lyricsBody', { static: false })
  lyricsBodyRef?: ElementRef<HTMLElement>;

  currentSong: Song | null = null;
  lyricLines: LyricLine[] = [];
  currentLineIndex = -1;
  isSynced = false;
  hasPlainText = false;
  searching = signal(false);
  searchError = signal('');
  apiSource = signal('');

  private subs: Subscription[] = [];
  private autoSearchTimer: ReturnType<typeof setTimeout> | null = null;
  private searchingSongId: string | null = null;

  ngAfterViewInit(): void {
    this.subs.push(
      this.player.currentSong$.subscribe((song) => {
        this.currentSong = song;
        this.lyricLines = song?.lrcTimings || [];
        this.isSynced = this.lyricLines.length > 0;
        this.hasPlainText = !!song?.lyricsRaw && this.lyricLines.length === 0;
        this.currentLineIndex = -1;
        this.searching.set(false);
        this.searchError.set('');
        this.apiSource.set('');
        this.searchingSongId = null;

        if (this.autoSearchTimer) clearTimeout(this.autoSearchTimer);
        if (song && !this.isSynced && !this.hasPlainText) {
          this.autoSearchTimer = setTimeout(
            () => this.searchLyricsOnline(),
            300,
          );
        }
      }),
    );
    this.subs.push(
      this.player.currentTime$.subscribe((time) => {
        if (!this.isSynced || this.lyricLines.length === 0) return;
        let idx = -1;
        for (let i = this.lyricLines.length - 1; i >= 0; i--) {
          if (time >= this.lyricLines[i].time) {
            idx = i;
            break;
          }
        }
        if (idx !== this.currentLineIndex) {
          this.currentLineIndex = idx;
          this.scrollToActive();
        }
      }),
    );
  }

  async searchLyricsOnline(): Promise<void> {
    const song = this.currentSong;
    if (!song) return;
    this.searchingSongId = song.id;
    this.searching.set(true);
    this.searchError.set('');

    const result = await this.lyricsService.searchLyricsOnline(song.artist, song.title, song.album);
    if (this.searchingSongId !== song.id || this.currentSong?.id !== song.id) {
      this.searching.set(false);
      this.searchError.set('');
      return;
    }
    if (result) {
      this.applyApiLyrics(result.raw, result.timings, result.source);
      this.searching.set(false);
      return;
    }

    this.searchError.set('No se encontró letra para esta canción');
    this.searching.set(false);
  }

  private applyApiLyrics(
    raw: string,
    timings: LyricLine[],
    source: string,
  ): void {
    const song = this.currentSong!;
    song.lyricsRaw = raw;
    song.lrcTimings = timings;
    this.lyricLines = timings;
    this.isSynced = timings.length > 0;
    this.hasPlainText = !this.isSynced;
    this.apiSource.set(source);
    this.persistLyrics(song.id, raw, timings);
  }

  private persistLyrics(
    id: string,
    raw: string,
    timings: LyricLine[],
  ): void {
    void this.cacheStore
      .updateSongLyrics(id, raw, timings)
      .catch(() => {
        /* la persistencia es best-effort */
      });
  }

  uploadLyrics(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input?.files?.[0];
    if (!file || !this.currentSong) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = reader.result as string;
      const parsed = this.lyricsService.parseLRC(content);
      if (parsed.length > 0) {
        const song = this.currentSong!;
        song.lyricsRaw = content;
        song.lrcTimings = parsed;
        this.lyricLines = parsed;
        this.isSynced = true;
        this.hasPlainText = false;
        this.persistLyrics(song.id, content, parsed);
      } else {
        this.currentSong!.lyricsRaw = content;
        this.hasPlainText = true;
        this.isSynced = false;
        this.persistLyrics(this.currentSong!.id, content, []);
      }
    };
    reader.readAsText(file);
  }

  private scrollToActive(): void {
    requestAnimationFrame(() => {
      const body = this.lyricsBodyRef?.nativeElement;
      if (!body) return;
      const active = body.querySelector(
        '.lyric-line.active',
      ) as HTMLElement | null;
      if (!active) return;
      const bodyRect = body.getBoundingClientRect();
      const activeRect = active.getBoundingClientRect();
      const offset =
        activeRect.top -
        bodyRect.top -
        bodyRect.height / 2 +
        activeRect.height / 2;
      body.scrollBy({ top: offset, behavior: 'smooth' });
    });
  }

  ngOnDestroy(): void {
    if (this.autoSearchTimer) clearTimeout(this.autoSearchTimer);
    this.subs.forEach((s) => s.unsubscribe());
  }
}
