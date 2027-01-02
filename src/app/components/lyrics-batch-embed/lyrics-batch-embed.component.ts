import { Component, inject, input, signal, computed, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { ISongRepository } from '../../interfaces/song-repository.interface';
import { ILyricsService } from '../../interfaces/lyrics-service.interface';
import { IPersistenceStore } from '../../interfaces/persistence-store.interface';
import { IUiI18nService } from '../../i18n/i18n.interface';
import {
  SONG_REPOSITORY,
  LYRICS_SERVICE,
  PERSISTENCE_STORE,
  UI_I18N,
  AUDIO_PLAYER,
} from '../../interfaces/tokens';
import { IAudioPlayer } from '../../interfaces/audio-player.interface';
import { Song } from '../../models/song.model';
import { LyricsQuery, LyricsOption } from '../../interfaces/lyrics-provider.interface';
import { serializeLRC } from '../../utils/lrc-utils';
import { buildLyricsQuery } from '../../utils/lyrics-query';
import { TagEmbeddingService, EmbedStatus } from '../../services/tag-embedding.service';
import { readEmbeddedLyrics } from '../../utils/embedded-lyrics';

@Component({
  selector: 'app-lyrics-batch-embed',
  standalone: true,
  imports: [CommonModule],
  templateUrl: 'lyrics-batch-embed.component.html',
  styleUrls: ['lyrics-batch-embed.component.scss'],
  host: { '[class.no-trigger]': '!showTrigger()' },
})
export class LyricsBatchEmbedComponent {
  readonly showTrigger = input(true);
  private songRepo = inject<ISongRepository>(SONG_REPOSITORY);
  private lyricsService = inject<ILyricsService>(LYRICS_SERVICE);
  private persistence = inject<IPersistenceStore>(PERSISTENCE_STORE);
  private i18n = inject<IUiI18nService>(UI_I18N);
  private tagEmbed = inject(TagEmbeddingService);
  private player = inject<IAudioPlayer>(AUDIO_PLAYER);

  protected readonly t = (key: string, params?: Record<string, string | number>): string =>
    this.i18n.t(key, params);

  protected readonly open = signal(false);
  private readonly allSongs = toSignal(this.songRepo.songs$, { initialValue: [] as Song[] });

  protected readonly filterMode = signal<'all' | 'artist' | 'album'>('all');
  protected readonly filterValue = signal<string>('');
  protected readonly search = signal<string>('');
  protected readonly embedFilter = signal<'all' | 'without' | 'with'>('all');

  protected readonly selectedIds = signal<Set<string>>(new Set());
  protected readonly editingId = signal<string | null>(null);
  protected readonly pickerLoading = signal(false);
  protected readonly pickerError = signal(false);
  protected readonly candidates = signal<LyricsOption[]>([]);

  protected readonly processing = signal(false);
  protected readonly progress = signal<{ done: number; total: number }>({ done: 0, total: 0 });
  protected readonly results = signal<Map<string, EmbedStatus>>(new Map());
  protected readonly started = signal(false);

  protected readonly fetchingAll = signal(false);
  protected readonly fetchProgress = signal<{ done: number; total: number }>({ done: 0, total: 0 });
  protected readonly fetchApplied = signal(0);
  protected readonly fetchableCount = computed(
    () => this.visibleSongs().filter((s) => !this.hasLyrics(s)).length,
  );

  protected readonly artists = computed(() => {
    const set = new Set<string>();
    for (const s of this.allSongs()) if (s.artist) set.add(s.artist);
    return [...set].sort((a, b) => a.localeCompare(b));
  });

  protected readonly albums = computed(() => {
    const set = new Set<string>();
    for (const s of this.allSongs()) if (s.album) set.add(s.album);
    return [...set].sort((a, b) => a.localeCompare(b));
  });

  protected readonly visibleSongs = computed(() => {
    const mode = this.filterMode();
    const fv = this.filterValue();
    const q = this.search().trim().toLowerCase();
    return this.allSongs().filter((s) => {
      if (mode === 'artist' && fv && s.artist !== fv) return false;
      if (mode === 'album' && fv && s.album !== fv) return false;
      if (q) {
        const hay = `${s.title ?? ''} ${s.artist ?? ''} ${s.fileName ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      const ef = this.embedFilter();
      if (ef === 'without' && s.embeddedLyrics) return false;
      if (ef === 'with' && !s.embeddedLyrics) return false;
      return true;
    });
  });

  protected setEmbedFilter(value: string): void {
    this.embedFilter.set(value as 'all' | 'without' | 'with');
  }

  protected readonly hasLyrics = (s: Song): boolean =>
    !!(s.lrcTimings && s.lrcTimings.length > 0) ||
    !!(s.lyricsRaw && s.lyricsRaw.trim().length > 0);

  protected readonly eligible = computed(() =>
    this.visibleSongs().filter((s) => this.hasLyrics(s)),
  );

  protected readonly selectedCount = computed(() => this.selectedIds().size);

  protected readonly canStart = computed(
    () => !this.processing() && this.selectedIds().size > 0,
  );

  protected readonly summary = computed(() => {
    let written = 0;
    let downloaded = 0;
    let errors = 0;
    let skip = 0;
    for (const st of this.results().values()) {
      if (st === 'written') written++;
      else if (st === 'downloaded') downloaded++;
      else if (st === 'error') errors++;
      else if (st === 'skip') skip++;
    }
    return { written, downloaded, errors, skip };
  });

  protected previewOf(song: Song): string {
    if (song.lrcTimings && song.lrcTimings.length > 0) return serializeLRC(song.lrcTimings);
    return song.lyricsRaw ?? '';
  }

  openModal(): void {
    this.editingId.set(null);
    this.pickerLoading.set(false);
    this.pickerError.set(false);
    this.candidates.set([]);
    this.started.set(false);
    this.results.set(new Map());
    this.progress.set({ done: 0, total: 0 });
    this.open.set(true);
  }

  protected closeModal(): void {
    if (this.processing()) return;
    this.editingId.set(null);
    this.pickerLoading.set(false);
    this.pickerError.set(false);
    this.candidates.set([]);
    this.open.set(false);
  }

  @HostListener('document:keydown', ['$event'])
  protected onKeydown(e: KeyboardEvent): void {
    if (e.key === 'Escape' && this.open()) {
      e.preventDefault();
      this.closeModal();
    }
  }

  protected setFilterMode(mode: 'all' | 'artist' | 'album'): void {
    this.filterMode.set(mode);
    this.filterValue.set('');
  }

  protected onFilterValue(e: Event): void {
    this.filterValue.set((e.target as HTMLSelectElement).value);
  }

  protected onSearch(e: Event): void {
    this.search.set((e.target as HTMLInputElement).value);
  }

  protected toggleSelect(id: string): void {
    const next = new Set(this.selectedIds());
    if (next.has(id)) next.delete(id);
    else next.add(id);
    this.selectedIds.set(next);
  }

  protected selectAllVisible(): void {
    const next = new Set(this.selectedIds());
    for (const s of this.eligible()) next.add(s.id);
    this.selectedIds.set(next);
  }

  protected selectNone(): void {
    this.selectedIds.set(new Set());
  }

  protected selectSynced(): void {
    const next = new Set(this.selectedIds());
    for (const s of this.visibleSongs()) if (this.isSynced(s)) next.add(s.id);
    this.selectedIds.set(next);
  }

  protected applyBulk(mode: string): void {
    if (mode === 'all') this.selectAllVisible();
    else if (mode === 'none') this.selectNone();
    else if (mode === 'sync') this.selectSynced();
  }

  protected readonly isSynced = (s: Song): boolean =>
    !!(s.lrcTimings && s.lrcTimings.length > 0);

  protected queryFor(song: Song): LyricsQuery {
    return buildLyricsQuery(song);
  }

  protected async changeLyrics(song: Song): Promise<void> {
    if (this.editingId() === song.id) {
      this.editingId.set(null);
      this.candidates.set([]);
      return;
    }
    this.editingId.set(song.id);
    this.pickerLoading.set(true);
    this.pickerError.set(false);
    this.candidates.set([]);
    try {
      const opts = await this.lyricsService.searchLyricsCandidates(this.queryFor(song));
      if (this.editingId() === song.id) this.candidates.set(opts);
    } catch {
      if (this.editingId() === song.id) this.pickerError.set(true);
    } finally {
      if (this.editingId() === song.id) this.pickerLoading.set(false);
    }
  }

  protected pickOption(song: Song, option: LyricsOption): void {
    song.lyricsRaw = option.result.raw;
    song.lrcTimings = option.result.timings;
    void this.persistence
      .updateSongMeta(song.id, {
        lyricsRaw: option.result.raw,
        lrcTimings: option.result.timings,
      })
      .catch(() => {});
    this.editingId.set(null);
    this.candidates.set([]);
  }

  protected cancelPicker(): void {
    this.editingId.set(null);
    this.candidates.set([]);
    this.pickerError.set(false);
  }

  protected statusKey(s?: EmbedStatus): 'Done' | 'Downloaded' | 'Error' | 'Skip' {
    if (s === 'written') return 'Done';
    if (s === 'downloaded') return 'Downloaded';
    if (s === 'error') return 'Error';
    return 'Skip';
  }

  private async requestWritePermission(): Promise<boolean> {
    const song = this.allSongs().find((s) => s.fileHandle);
    if (!song?.fileHandle) return false;
    try {
      const res = await (song.fileHandle as unknown as {
        requestPermission?: (o: { mode: 'readwrite' }) => Promise<string>;
      }).requestPermission?.({ mode: 'readwrite' });
      return res === 'granted';
    } catch {
      return false;
    }
  }

  protected async start(): Promise<void> {
    const ids = this.selectedIds();
    const targets = this.eligible().filter((s) => ids.has(s.id));
    if (targets.length === 0 || this.processing()) return;
    if (!window.confirm(this.t('batch.confirmStart'))) return;

    this.processing.set(true);
    this.started.set(false);
    this.results.set(new Map());
    this.progress.set({ done: 0, total: targets.length });

    const canWrite = await this.requestWritePermission();

      for (const song of targets) {
        try {
          const r = await this.tagEmbed.embedLyrics(song, canWrite);
          this.results.update((m) => {
            const n = new Map(m);
            n.set(song.id, r.status);
            return n;
          });
          song.embeddedLyrics = r.status === 'written';
          await this.persistence
            .updateSongMeta(song.id, { embeddedLyrics: song.embeddedLyrics })
            .catch(() => {});
        } catch {
          this.results.update((m) => {
            const n = new Map(m);
            n.set(song.id, 'error');
            return n;
          });
        }
        this.progress.update((p) => ({ ...p, done: p.done + 1 }));
        this.songRepo.updateSong(song);
      }

    this.processing.set(false);
    this.started.set(true);
  }

  protected async fetchAllFromApi(): Promise<void> {
    const targets = this.visibleSongs().filter((s) => !this.hasLyrics(s));
    if (targets.length === 0 || this.fetchingAll()) return;

    this.fetchingAll.set(true);
    this.fetchApplied.set(0);
    this.fetchProgress.set({ done: 0, total: targets.length });

    for (const song of targets) {
      try {
        const file = await this.player.resolveFile(song);
        const embedded = file ? await readEmbeddedLyrics(file) : null;
        if (embedded) {
          song.lyricsRaw = embedded.raw;
          song.lrcTimings = embedded.timings;
          await this.persistence
            .updateSongMeta(song.id, { lyricsRaw: embedded.raw, lrcTimings: embedded.timings })
            .catch(() => {});
          this.songRepo.updateSong(song);
          this.fetchApplied.update((n) => n + 1);
        } else {
          const opts = await this.lyricsService.searchLyricsCandidates(this.queryFor(song));
          if (opts.length > 0) {
            const opt = opts[0];
            song.lyricsRaw = opt.result.raw;
            song.lrcTimings = opt.result.timings;
            await this.persistence
              .updateSongMeta(song.id, {
                lyricsRaw: opt.result.raw,
                lrcTimings: opt.result.timings,
              })
              .catch(() => {});
            this.songRepo.updateSong(song);
            this.fetchApplied.update((n) => n + 1);
          }
        }
      } catch {
        /* skip song with no results */
      }
      this.fetchProgress.update((p) => ({ ...p, done: p.done + 1 }));
    }

    this.fetchingAll.set(false);
  }
}
