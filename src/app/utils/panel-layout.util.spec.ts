import {
  adjustPanelWidths,
  PANEL_DEFAULTS,
  PANEL_MIN,
  sanitizePanelLayout,
} from './panel-layout.util';

describe('PanelLayout util', () => {
  describe('adjustPanelWidths', () => {
    it('adjusts the list-lyrics divider without touching the visualizer', () => {
      const next = adjustPanelWidths({ list: 30, lyrics: 40 }, 0, 10);
      expect(next.list).toBe(40);
      expect(next.lyrics).toBe(30);
    });

    it('clamps the list to the 25% minimum', () => {
      const next = adjustPanelWidths({ list: 30, lyrics: 40 }, 0, -50);
      expect(next.list).toBe(PANEL_MIN);
      expect(next.lyrics).toBe(45);
    });

    it('limits lyrics to the minimum when the list grows too much', () => {
      const next = adjustPanelWidths({ list: 40, lyrics: 35 }, 0, 30);
      expect(next.lyrics).toBe(PANEL_MIN);
      expect(next.list).toBe(50);
    });

    it('adjusts the lyrics-visualizer divider without touching the list', () => {
      const next = adjustPanelWidths({ list: 30, lyrics: 40 }, 1, -5);
      expect(next.list).toBe(30);
      expect(next.lyrics).toBe(35);
    });

    it('limits lyrics when the 25% minimum would be exceeded', () => {
      const next = adjustPanelWidths({ list: 30, lyrics: 40 }, 1, -50);
      expect(next.lyrics).toBe(PANEL_MIN);
      expect(next.list).toBe(30);
    });

    it('limits lyrics when nearing the maximum while leaving the visualizer at 25%', () => {
      const next = adjustPanelWidths({ list: 30, lyrics: 40 }, 1, 50);
      expect(next.lyrics).toBe(45);
      expect(next.list).toBe(30);
    });
  });

  describe('sanitizePanelLayout', () => {
    it('returns defaults when the layout is null', () => {
      expect(sanitizePanelLayout(null)).toEqual(PANEL_DEFAULTS);
    });

    it('accepts a valid layout', () => {
      expect(sanitizePanelLayout({ list: 40, lyrics: 30 })).toEqual({
        list: 40,
        lyrics: 30,
      });
    });

    it('rejects layouts with widths out of range', () => {
      expect(sanitizePanelLayout({ list: 10, lyrics: 40 })).toEqual(PANEL_DEFAULTS);
      expect(sanitizePanelLayout({ list: 80, lyrics: 40 })).toEqual(PANEL_DEFAULTS);
      expect(sanitizePanelLayout({ list: 30, lyrics: 10 })).toEqual(PANEL_DEFAULTS);
      expect(sanitizePanelLayout({ list: 30, lyrics: 80 })).toEqual(PANEL_DEFAULTS);
    });

    it('rejects non-numeric values', () => {
      expect(sanitizePanelLayout({ list: NaN, lyrics: 40 })).toEqual(PANEL_DEFAULTS);
      expect(sanitizePanelLayout({ list: 30 } as any)).toEqual(PANEL_DEFAULTS);
    });
  });
});
