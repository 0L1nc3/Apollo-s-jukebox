import { UI_DICTIONARIES, I18N_KEYS } from './dictionaries';

describe('UI dictionaries', () => {
  it('includes the new header and control keys in all six languages', () => {
    const keys = [
      'header.more',
      'header.theme',
      'header.close',
      'controls.volume',
      'songlist.search',
      'songlist.clearSearch',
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
});
