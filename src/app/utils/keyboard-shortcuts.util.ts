export interface ShortcutHelpItem {
  keys: string;
  labelKey: string;
}

export const SHORTCUT_HELP_ITEMS: readonly ShortcutHelpItem[] = [
  { keys: 'Space / MediaPlayPause', labelKey: 'shortcuts.playPause' },
  { keys: 'M', labelKey: 'shortcuts.mute' },
  { keys: '/', labelKey: 'shortcuts.search' },
  { keys: 'N / MediaTrackNext', labelKey: 'shortcuts.next' },
  { keys: 'P / MediaTrackPrevious', labelKey: 'shortcuts.prev' },
  { keys: '← / →', labelKey: 'shortcuts.seek' },
  { keys: '↑ / ↓', labelKey: 'shortcuts.volume' },
  { keys: '?', labelKey: 'shortcuts.help' },
];

export type ShortcutAction =
  | 'playPause'
  | 'mute'
  | 'search'
  | 'next'
  | 'prev'
  | 'seekBack'
  | 'seekForward'
  | 'volumeUp'
  | 'volumeDown'
  | 'help';

export type ShortcutKeyEvent = Partial<
  Pick<KeyboardEvent, 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>
> & { key?: string; code?: string };

export function isTextEntryTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el || typeof el.tagName !== 'string') return false;
  if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') {
    return true;
  }
  return el.isContentEditable === true;
}

export function isButtonLikeTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el || typeof el.tagName !== 'string') return false;
  return el.tagName === 'BUTTON' || el.tagName === 'A';
}

export function hasShortcutModifier(
  event: Partial<Pick<KeyboardEvent, 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>>,
  allowShift = false,
): boolean {
  if (event.ctrlKey || event.metaKey || event.altKey) return true;
  return !allowShift && event.shiftKey === true;
}

export function shortcutActionFor(event: ShortcutKeyEvent): ShortcutAction | null {
  const key = event.key ?? '';
  const code = event.code ?? '';
  const lower = key.toLowerCase();
  const isQuestion =
    key === '?' || (!key && code === 'Slash' && event.shiftKey === true);
  if (hasShortcutModifier(event, isQuestion)) return null;

  if (isQuestion) return 'help';
  if (code === 'Slash' || key === '/') return 'search';
  if (code === 'KeyM' || lower === 'm') return 'mute';
  if (code === 'KeyN' || lower === 'n') return 'next';
  if (code === 'KeyP' || lower === 'p') return 'prev';
  if (code === 'Space' || key === ' ') return 'playPause';
  if (code === 'MediaPlayPause') return 'playPause';
  if (code === 'MediaTrackNext') return 'next';
  if (code === 'MediaTrackPrevious') return 'prev';
  if (code === 'ArrowLeft') return 'seekBack';
  if (code === 'ArrowRight') return 'seekForward';
  if (code === 'ArrowUp') return 'volumeUp';
  if (code === 'ArrowDown') return 'volumeDown';
  return null;
}
