import { UI_DICTIONARIES, I18N_KEYS } from './dictionaries';

describe('UI dictionaries', () => {
  it('includes the new header and control keys in all six languages', () => {
    const keys = [
      'header.more',
      'header.theme',
      'header.close',
      'controls.volume',
      'controls.mute',
      'controls.unmute',
      'shortcuts.title',
      'shortcuts.playPause',
      'shortcuts.mute',
      'shortcuts.search',
      'shortcuts.next',
      'shortcuts.prev',
      'shortcuts.seek',
      'shortcuts.volume',
      'shortcuts.help',
      'resume.offer',
      'resume.continue',
      'resume.dismiss',
      'wakeLock.keepOn',
      'songlist.search',
      'songlist.clearSearch',
      'songlist.emptyNoSongs',
      'songlist.permissionLost',
      'fileloader.chooseFolder',
      'fileloader.reauthorize',
      'fileloader.noCompatibleAudio',
      'viz.resizeCover',
      'tabs.lyrics',
      'tabs.viz',
      'tabs.queue',
    ];
    for (const key of keys) {
      expect(I18N_KEYS as readonly string[]).toContain(key);
      for (const dict of Object.values(UI_DICTIONARIES)) {
        expect((dict as Record<string, string>)[key]).toBeTruthy();
      }
    }
  });

  it('mentions MP3 and FLAC in every empty/no-compatible-audio message', () => {
    for (const dict of Object.values(UI_DICTIONARIES)) {
      for (const key of ['songlist.emptyNoSongs', 'fileloader.noCompatibleAudio']) {
        const value = (dict as Record<string, string>)[key] ?? '';
        expect(value).toContain('MP3');
        expect(value).toContain('FLAC');
      }
    }
  });
});
