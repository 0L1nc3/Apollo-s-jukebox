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
import { AudioService } from '../../services/audio.service';
import { Song, LyricLine } from '../../models/song.model';
import { Subscription } from 'rxjs';

function parseLRC(content: string): LyricLine[] {
  const lines = content.split('\n');
  const result: LyricLine[] = [];
  const regex = /\[(\d{2}):(\d{2})[.:](\d{2,3})\](.*)/;
  for (const line of lines) {
    const m = line.match(regex);
    if (m) {
      const min = parseInt(m[1]);
      const sec = parseInt(m[2]);
      const frac = parseInt(m[3].padEnd(3, '0').substring(0, 3));
      const time = min * 60 + sec + frac / 1000;
      const text = m[4].trim();
      if (text) result.push({ time, text });
    }
  }
  return result.sort((a, b) => a.time - b.time);
}

interface LRCLIBResponse {
  syncedLyrics: string | null;
  plainLyrics: string | null;
}

async function fetchLRCLIB(
  artist: string,
  title: string,
  album?: string,
): Promise<LRCLIBResponse | null> {
  const params = new URLSearchParams({
    artist_name: artist,
    track_name: title,
  });
  if (album && album !== 'Desconocido') params.set('album_name', album);
  try {
    const res = await fetch(`https://lrclib.net/api/get?${params}`, {
      headers: { 'User-Agent': 'KaraokeApp/1.0' },
    });
    if (!res.ok) return null;
    const data = await res.json();
    return {
      syncedLyrics: data.syncedLyrics || null,
      plainLyrics: data.plainLyrics || null,
    };
  } catch {
    return null;
  }
}

async function fetchLyricsOvh(
  artist: string,
  title: string,
): Promise<string | null> {
  try {
    const res = await fetch(
      `https://api.lyrics.ovh/v1/${encodeURIComponent(artist)}/${encodeURIComponent(title)}`,
    );
    if (!res.ok) return null;
    const data = await res.json();
    return data.lyrics || null;
  } catch {
    return null;
  }
}

@Component({
  selector: 'app-lyrics-display',
  standalone: true,
  imports: [CommonModule],
  templateUrl: 'lyrics-display.component.html',
  styleUrls: ['lyrics-display.component.scss'],
})
export class LyricsDisplayComponent implements AfterViewInit, OnDestroy {
  private audio = inject(AudioService);
  @ViewChild('lyricsBody', { static: false })
  lyricsBodyRef?: ElementRef<HTMLElement>;

  currentSong:
    | (Song & { lyricsRaw?: string; lrcTimings?: LyricLine[] })
    | null = null;
  lyricLines: LyricLine[] = [];
  currentLineIndex = -1;
  isSynced = false;
  hasPlainText = false;
  searching = signal(false);
  searchError = signal('');
  apiSource = signal('');

  private subs: Subscription[] = [];
  private autoSearchTimer: ReturnType<typeof setTimeout> | null = null;

  ngAfterViewInit(): void {
    this.subs.push(
      this.audio.currentSong$.subscribe((song) => {
        this.currentSong = song as any;
        this.lyricLines = song?.lrcTimings || [];
        this.isSynced = this.lyricLines.length > 0;
        this.hasPlainText = !!song?.lyricsRaw && this.lyricLines.length === 0;
        this.currentLineIndex = -1;
        this.searching.set(false);
        this.searchError.set('');
        this.apiSource.set('');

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
      this.audio.currentTime$.subscribe((time) => {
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
    this.searching.set(true);
    this.searchError.set('');

    const lrc = await fetchLRCLIB(song.artist, song.title, song.album);
    if (lrc && (lrc.syncedLyrics || lrc.plainLyrics)) {
      if (lrc.syncedLyrics) {
        const parsed = parseLRC(lrc.syncedLyrics);
        if (parsed.length > 0) {
          this.applyApiLyrics(
            lrc.syncedLyrics,
            parsed,
            'LRCLIB (sincronizada)',
          );
          this.searching.set(false);
          return;
        }
      }
      if (lrc.plainLyrics) {
        this.applyApiLyrics(lrc.plainLyrics, [], 'LRCLIB');
        this.searching.set(false);
        return;
      }
    }

    const ovh = await fetchLyricsOvh(song.artist, song.title);
    if (ovh && ovh.length > 3) {
      this.applyApiLyrics(ovh, [], 'lyrics.ovh');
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
    (song as any).lyricsRaw = raw;
    (song as any).lrcTimings = timings;
    this.lyricLines = timings;
    this.isSynced = timings.length > 0;
    this.hasPlainText = !this.isSynced;
    this.apiSource.set(source);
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

  uploadLyrics(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input?.files?.[0];
    if (!file || !this.currentSong) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = reader.result as string;
      const parsed = parseLRC(content);
      if (parsed.length > 0) {
        const song = this.currentSong!;
        (song as any).lyricsRaw = content;
        (song as any).lrcTimings = parsed;
        this.lyricLines = parsed;
        this.isSynced = true;
        this.hasPlainText = false;
      } else {
        (this.currentSong as any).lyricsRaw = content;
        this.hasPlainText = true;
        this.isSynced = false;
      }
    };
    reader.readAsText(file);
  }

  ngOnDestroy(): void {
    if (this.autoSearchTimer) clearTimeout(this.autoSearchTimer);
    this.subs.forEach((s) => s.unsubscribe());
  }
}
