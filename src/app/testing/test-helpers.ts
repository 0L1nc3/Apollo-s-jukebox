import { Song } from '../models/song.model';

export function makeSong(overrides: Partial<Song> = {}): Song {
  return {
    id: overrides.id ?? 's1',
    fileName: overrides.fileName ?? 'song.mp3',
    processed: overrides.processed ?? true,
    title: overrides.title ?? 'Title',
    artist: overrides.artist ?? 'Artist',
    album: overrides.album ?? 'Album',
    year: overrides.year,
    genre: overrides.genre,
    duration: overrides.duration,
    lastModified: overrides.lastModified,
    relativePath: overrides.relativePath,
    lyricsRaw: overrides.lyricsRaw,
    lrcTimings: overrides.lrcTimings,
    embeddedLyrics: overrides.embeddedLyrics,
    coverUrl: overrides.coverUrl,
    ...overrides,
  };
}

export function setInputValue(
  input: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement,
  value: string,
): void {
  input.value = value;
  input.dispatchEvent(new Event('input'));
  input.dispatchEvent(new Event('change'));
}

export function click(el: HTMLElement): void {
  el.click();
}

export function q<T extends Element = HTMLElement>(
  root: ParentNode,
  selector: string,
): T | null {
  return root.querySelector(selector) as T | null;
}

export function qa<T extends Element = HTMLElement>(
  root: ParentNode,
  selector: string,
): T[] {
  return Array.from(root.querySelectorAll(selector)) as T[];
}

export function text(root: ParentNode, selector: string): string {
  return (q(root, selector)?.textContent ?? '').replace(/\s+/g, ' ').trim();
}
