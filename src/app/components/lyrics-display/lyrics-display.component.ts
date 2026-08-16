import {
  Component,
  inject,
  signal,
  effect,
  untracked,
  ElementRef,
  ViewChild,
  AfterViewInit,
  OnDestroy,
} from '@angular/core';
import type { EffectRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IAudioPlayer } from '../../interfaces/audio-player.interface';
import { ILyricsService } from '../../interfaces/lyrics-service.interface';
import { ITranslationService } from '../../interfaces/translation-service.interface';
import { IPersistenceStore } from '../../interfaces/persistence-store.interface';
import { IUiI18nService } from '../../i18n/i18n.interface';
import {
  AUDIO_PLAYER,
  LYRICS_SERVICE,
  TRANSLATION_SERVICE,
  PERSISTENCE_STORE,
  UI_I18N,
} from '../../interfaces/tokens';
import { Song, LyricLine, LyricsMode, LanguageCode } from '../../models/song.model';
import { LANGUAGES } from '../../models/language.model';
import { LyricsOption, LyricsResult, LyricsQuery } from '../../interfaces/lyrics-provider.interface';
import { TagEmbeddingService } from '../../services/tag-embedding.service';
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
  private translation = inject<ITranslationService>(TRANSLATION_SERVICE);
  private persistence = inject<IPersistenceStore>(PERSISTENCE_STORE);
  private tagEmbed = inject(TagEmbeddingService);
  protected i18n = inject<IUiI18nService>(UI_I18N);
  @ViewChild('lyricsBody', { static: false })
  lyricsBodyRef?: ElementRef<HTMLElement>;

  currentSong: Song | null = null;
  lyricsMode = signal<LyricsMode>('original');

  activeLines: LyricLine[] = [];
  activeRaw = '';
  activeIsSynced = false;
  activeHasPlain = false;
  activeSource = '';
  currentLineIndex = -1;
  translatedTexts: (string | null)[] = [];
  searching = signal(false);
  searchError = signal('');
  translationLoading = signal(false);
  translationError = signal('');

  showPicker = signal(false);
  pickerLoading = signal(false);
  pickerError = signal('');
  candidates = signal<LyricsOption[]>([]);
  selecting = signal(false);
  embeddingLyrics = signal(false);
  embedMsg = signal<string | null>(null);
  embedErr = signal<string | null>(null);

  private subs: Subscription[] = [];
  private autoSearchTimer: ReturnType<typeof setTimeout> | null = null;
  private searchSeq = 0;
  private translationSeq = 0;
  private currentSongId: string | null = null;
  private translatedCache = new Map<string, (string | null)[]>();
  private langEffect: EffectRef = effect(() => {
    this.i18n.lang();
    if (untracked(() => this.lyricsMode()) === 'translated') {
      this.retranslateForLang();
    }
  });

  ngAfterViewInit(): void {
    this.subs.push(
      this.player.currentSong$.subscribe((song) => {
        this.currentSong = song;
        const id = song?.id ?? null;
        this.currentSongId = id;
        this.searchSeq++;
        this.translationSeq++;
        this.searching.set(false);
        this.searchError.set('');
        this.translationLoading.set(false);
        this.translationError.set('');
        this.translatedTexts = [];
        this.currentLineIndex = -1;
        this.showPicker.set(false);
        this.pickerLoading.set(false);
        this.pickerError.set('');
        this.candidates.set([]);
        if (this.autoSearchTimer) clearTimeout(this.autoSearchTimer);

        if (!song) {
          this.renderSongLyrics(null);
          return;
        }
        this.renderSongLyrics(song);
        this.refreshMode();
      }),
    );
    this.subs.push(
      this.player.currentTime$.subscribe((time) => {
        if (!this.activeIsSynced || this.activeLines.length === 0) return;
        let idx = -1;
        for (let i = this.activeLines.length - 1; i >= 0; i--) {
          if (time >= this.activeLines[i].time) {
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

  setMode(mode: LyricsMode): void {
    if (mode === this.lyricsMode()) return;
    this.lyricsMode.set(mode);
    this.translationLoading.set(false);
    this.translationError.set('');
    this.refreshMode();
  }

  private refreshMode(): void {
    const song = this.currentSong;
    if (!song) return;
    const mode = this.lyricsMode();
    if (mode === 'translated') {
      if (this.activeIsSynced || this.activeHasPlain) {
        this.renderSongLyrics(song);
        void this.translateActive(song.id);
      } else {
        this.scheduleSearch();
      }
      return;
    }

    if (!this.activeIsSynced && !this.activeHasPlain) {
      this.scheduleSearch();
    }
  }

  searchLyricsOnline(): void {
    void this.searchLyrics();
  }

  async embedLyrics(): Promise<void> {
    const song = this.currentSong;
    if (!song) return;
    const canWriteDisk = await this.requestWritePermission();
    if (!window.confirm(this.t('lyrics.embedConfirm'))) {
      return;
    }
    this.embeddingLyrics.set(true);
    this.embedMsg.set(null);
    this.embedErr.set(null);
    try {
      const result = await this.tagEmbed.embedLyrics(song, canWriteDisk);
      if (result.status === 'skip') {
        this.embedErr.set(this.t('lyrics.embedNone'));
      } else if (result.status === 'error') {
        this.embedErr.set(this.t('lyrics.embedFail'));
      } else {
        this.embedMsg.set(
          this.t(result.status === 'downloaded' ? 'lyrics.embedDownloaded' : 'lyrics.embedDone'),
        );
      }
    } catch {
      this.embedErr.set(this.t('lyrics.embedFail'));
    } finally {
      this.embeddingLyrics.set(false);
    }
  }

  private async requestWritePermission(): Promise<boolean> {
    const song = this.currentSong;
    if (!song?.fileHandle) return false;
    try {
      const res = await (song.fileHandle as any).requestPermission({ mode: 'readwrite' });
      return res === 'granted';
    } catch {
      return false;
    }
  }

  private scheduleSearch(): void {
    if (this.autoSearchTimer) clearTimeout(this.autoSearchTimer);
    this.autoSearchTimer = setTimeout(() => {
      void this.searchLyrics();
    }, 300);
  }

  private async searchLyrics(): Promise<void> {
    const song = this.currentSong;
    if (!song) return;
    const seq = this.searchSeq;
    this.searching.set(true);
    this.searchError.set('');

    const result = await this.lyricsService.searchLyricsOnline(this.songQuery(song));
    if (this.searchSeq !== seq || this.currentSongId !== song.id) {
      this.searching.set(false);
      this.searchError.set('');
      return;
    }
    this.searching.set(false);

    if (result) {
      this.applyOriginal(result, song);
      if (this.lyricsMode() === 'translated') {
        void this.translateActive(song.id);
      }
      return;
    }

    this.searchError.set(this.i18n.t('lyrics.errorTitle'));
  }

  private songQuery(song: Song): LyricsQuery {
    return {
      artist: song.artist ?? '',
      title: song.title ?? song.fileName,
      album: song.album,
      duration: song.duration,
      fileName: song.fileName,
      mode: 'original',
    };
  }

  private renderSongLyrics(song: Song | null): void {
    const lines = song?.lrcTimings ?? [];
    const raw = song?.lyricsRaw ?? '';
    this.activeLines = lines;
    this.activeRaw = raw;
    this.activeIsSynced = lines.length > 0;
    this.activeHasPlain = !!raw && lines.length === 0;
    this.activeSource = '';
    this.currentLineIndex = -1;
  }

  private applyOriginal(result: LyricsResult, song: Song): void {
    song.lyricsRaw = result.raw;
    song.lrcTimings = result.timings;
    this.renderSongLyrics(song);
    this.activeSource = result.source;
    this.persistLyrics(song.id, result.raw, result.timings);
  }

  private async translateActive(id: string): Promise<void> {
    const song = this.currentSong;
    if (!song || song.id !== id) return;
    const target = this.i18n.lang();
    const cacheKey = `${id}|${target}`;
    const cached = this.translatedCache.get(cacheKey);
    if (cached) {
      this.translatedTexts = cached;
      return;
    }

    const lines = this.activeLines.length
      ? this.activeLines.map((l) => l.text)
      : this.activeRaw.split('\n');
    if (lines.length === 0) return;

    const seq = ++this.translationSeq;
    this.translationLoading.set(true);
    this.translationError.set('');
    const translated = await this.translation.translateLines(lines, target);
    if (seq !== this.translationSeq || this.currentSongId !== id || this.i18n.lang() !== target) {
      return;
    }
    this.translationLoading.set(false);
    if (translated.some((t) => t !== null)) {
      this.translatedTexts = translated;
      this.translatedCache.set(cacheKey, translated);
    } else {
      this.translationError.set(this.i18n.t('lyrics.errorTitle'));
    }
  }

  langName(code: LanguageCode): string {
    return LANGUAGES.find((l) => l.code === code)?.label ?? code.toUpperCase();
  }

  private retranslateForLang(): void {
    const song = this.currentSong;
    if (!song) return;
    if (!this.activeIsSynced && !this.activeHasPlain) return;
    this.translatedTexts = [];
    void this.translateActive(song.id);
  }

  translatedPlain(): string {
    return this.translatedTexts.map((t) => t ?? '').join('\n');
  }

  private persistLyrics(id: string, raw: string, timings: LyricLine[]): void {
    void this.persistence.updateSongMeta(id, { lyricsRaw: raw, lrcTimings: timings }).catch(() => {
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
      const song = this.currentSong!;
      const parsed = this.lyricsService.parseLRC(content);
      song.lyricsRaw = content;
      if (parsed.length > 0) {
        song.lrcTimings = parsed;
      } else {
        song.lrcTimings = [];
      }
      this.renderSongLyrics(song);
      this.persistLyrics(song.id, content, parsed);
      if (this.lyricsMode() === 'translated') {
        void this.translateActive(song.id);
      }
    };
    reader.readAsText(file);
  }

  openPicker(): void {
    const song = this.currentSong;
    if (!song || this.showPicker()) return;
    this.showPicker.set(true);
    this.pickerLoading.set(true);
    this.pickerError.set('');
    this.candidates.set([]);
    void this.lyricsService.searchLyricsCandidates(this.songQuery(song)).then(
      (options) => {
        if (!this.showPicker()) return;
        this.candidates.set(options);
        this.pickerLoading.set(false);
      },
      () => {
        if (!this.showPicker()) return;
        this.pickerLoading.set(false);
        this.pickerError.set(this.t('lyrics.changeError'));
      },
    );
  }

  closePicker(): void {
    if (this.selecting()) return;
    this.showPicker.set(false);
  }

  selectOption(option: LyricsOption): void {
    const song = this.currentSong;
    if (!song || this.selecting()) return;
    this.selecting.set(true);
    try {
      this.applyOriginal(option.result, song);
      const target = this.i18n.lang();
      this.translatedCache.delete(`${song.id}|${target}`);
      if (this.lyricsMode() === 'translated') {
        void this.translateActive(song.id);
      }
    } finally {
      this.selecting.set(false);
    }
    this.showPicker.set(false);
  }

  isCurrentOption(option: LyricsOption): boolean {
    return !!this.currentSong && option.result.raw === this.currentSong.lyricsRaw;
  }

  optionDuration(seconds: number | undefined): string {
    if (!seconds || seconds <= 0) return '';
    return this.player.formatTime(seconds);
  }

  t(key: string, params?: Record<string, string | number>): string {
    return this.i18n.t(key, params);
  }

  private scrollToActive(): void {
    requestAnimationFrame(() => {
      const body = this.lyricsBodyRef?.nativeElement;
      if (!body) return;
      const active = body.querySelector('.lyric-line.active') as HTMLElement | null;
      if (!active) return;
      const bodyRect = body.getBoundingClientRect();
      const activeRect = active.getBoundingClientRect();
      const offset =
        activeRect.top - bodyRect.top - bodyRect.height / 2 + activeRect.height / 2;
      body.scrollBy({ top: offset, behavior: 'smooth' });
    });
  }

  ngOnDestroy(): void {
    if (this.autoSearchTimer) clearTimeout(this.autoSearchTimer);
    this.langEffect.destroy();
    this.subs.forEach((s) => s.unsubscribe());
  }
}