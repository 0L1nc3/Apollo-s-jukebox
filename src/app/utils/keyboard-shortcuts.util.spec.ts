import {
  SHORTCUT_HELP_ITEMS,
  hasShortcutModifier,
  isButtonLikeTarget,
  isTextEntryTarget,
  shortcutActionFor,
} from './keyboard-shortcuts.util';

describe('Keyboard shortcuts util', () => {
  it('lists every keyboard shortcut including media keys', () => {
    const keys = SHORTCUT_HELP_ITEMS.map((item) => item.keys).join(' ');
    for (const expected of [
      'Space',
      'MediaPlayPause',
      'M',
      '/',
      'N',
      'MediaTrackNext',
      'P',
      'MediaTrackPrevious',
      '←',
      '→',
      '↑',
      '↓',
      '?',
    ]) {
      expect(keys).toContain(expected);
    }
    expect(SHORTCUT_HELP_ITEMS.map((item) => item.labelKey)).toContain('shortcuts.mute');
  });

  it('detects text entry targets', () => {
    const input = document.createElement('input');
    const textarea = document.createElement('textarea');
    const select = document.createElement('select');
    const contentEditable = document.createElement('div');
    contentEditable.contentEditable = 'true';
    expect(isTextEntryTarget(input)).toBeTrue();
    expect(isTextEntryTarget(textarea)).toBeTrue();
    expect(isTextEntryTarget(select)).toBeTrue();
    expect(isTextEntryTarget(contentEditable)).toBeTrue();
    expect(isTextEntryTarget(document.body)).toBeFalse();
    expect(isTextEntryTarget(null)).toBeFalse();
    expect(isTextEntryTarget({} as EventTarget)).toBeFalse();
  });

  it('detects button-like targets', () => {
    expect(isButtonLikeTarget(document.createElement('button'))).toBeTrue();
    expect(isButtonLikeTarget(document.createElement('a'))).toBeTrue();
    expect(isButtonLikeTarget(document.createElement('div'))).toBeFalse();
    expect(isButtonLikeTarget(null)).toBeFalse();
    expect(isButtonLikeTarget({} as EventTarget)).toBeFalse();
  });

  it('detects shortcut modifiers, allowing Shift only when requested', () => {
    const mods = (e: Partial<KeyboardEvent>, allowShift = false): boolean =>
      hasShortcutModifier(
        {
          ctrlKey: false,
          metaKey: false,
          altKey: false,
          shiftKey: false,
          ...e,
        },
        allowShift,
      );
    expect(mods({})).toBeFalse();
    expect(mods({ shiftKey: true })).toBeTrue();
    expect(mods({ shiftKey: true }, true)).toBeFalse();
    expect(mods({ ctrlKey: true }, true)).toBeTrue();
    expect(mods({ metaKey: true }, true)).toBeTrue();
    expect(mods({ altKey: true }, true)).toBeTrue();
  });

  it('maps keys and codes to shortcut actions', () => {
    const action = (event: Record<string, unknown>) =>
      shortcutActionFor({ ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...event });
    expect(action({ code: 'Space' })).toBe('playPause');
    expect(action({ key: ' ' })).toBe('playPause');
    expect(action({ code: 'MediaPlayPause' })).toBe('playPause');
    expect(action({ code: 'KeyM' })).toBe('mute');
    expect(action({ key: 'M' })).toBe('mute');
    expect(action({ code: 'Slash', key: '/' })).toBe('search');
    expect(action({ key: '/' })).toBe('search');
    expect(action({ code: 'KeyN' })).toBe('next');
    expect(action({ key: 'n' })).toBe('next');
    expect(action({ code: 'MediaTrackNext' })).toBe('next');
    expect(action({ code: 'KeyP' })).toBe('prev');
    expect(action({ key: 'P' })).toBe('prev');
    expect(action({ code: 'MediaTrackPrevious' })).toBe('prev');
    expect(action({ code: 'ArrowLeft' })).toBe('seekBack');
    expect(action({ code: 'ArrowRight' })).toBe('seekForward');
    expect(action({ code: 'ArrowUp' })).toBe('volumeUp');
    expect(action({ code: 'ArrowDown' })).toBe('volumeDown');
    expect(action({ code: 'Slash', key: '?', shiftKey: true })).toBe('help');
    expect(action({ key: '?', shiftKey: true })).toBe('help');
    expect(action({ code: 'Slash', shiftKey: true })).toBe('help');
    expect(action({ code: 'Slash' })).toBe('search');
    expect(action({ code: 'KeyX' })).toBeNull();
  });

  it('ignores shortcuts with modifiers except Shift for help', () => {
    const base = { key: '?', code: 'Slash', shiftKey: true };
    expect(shortcutActionFor({ ...base, ctrlKey: true })).toBeNull();
    expect(shortcutActionFor({ ...base, metaKey: true })).toBeNull();
    expect(shortcutActionFor({ ...base, altKey: true })).toBeNull();
    expect(shortcutActionFor({ code: 'KeyM', key: 'm', shiftKey: true })).toBeNull();
    expect(shortcutActionFor({ code: 'KeyM', key: 'm', ctrlKey: true })).toBeNull();
    expect(shortcutActionFor({ code: 'Space', key: ' ', metaKey: true })).toBeNull();
  });
});
