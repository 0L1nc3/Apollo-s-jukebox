import {
  adjustPanelWidths,
  PANEL_COLLAPSE,
  PANEL_DEFAULTS,
  PANEL_MIN,
  PANEL_VIZ_MIN,
  sanitizePanelLayout,
} from './panel-layout.util';

describe('PanelLayout util', () => {
  it('defines the auto-collapse threshold at 25%', () => {
    expect(PANEL_COLLAPSE).toBe(25);
  });

  it('defines the cover panel minimum at 15%', () => {
    expect(PANEL_VIZ_MIN).toBe(15);
  });

  describe('adjustPanelWidths', () => {
    it('adjusts the list-lyrics divider without touching the visualizer', () => {
      const next = adjustPanelWidths({ list: 30, lyrics: 40 }, 0, 10);
      expect(next.list).toBe(40);
      expect(next.lyrics).toBe(30);
    });

    it('clamps the list to the 5% minimum', () => {
      const next = adjustPanelWidths({ list: 30, lyrics: 40 }, 0, -50);
      expect(next.list).toBe(PANEL_MIN);
      expect(next.lyrics).toBe(65);
    });

    it('limits lyrics to the minimum when the list grows too much', () => {
      const next = adjustPanelWidths({ list: 40, lyrics: 35 }, 0, 30);
      expect(next.lyrics).toBe(PANEL_MIN);
      expect(next.list).toBe(70);
    });

    it('adjusts the lyrics-visualizer divider without touching the list', () => {
      const next = adjustPanelWidths({ list: 30, lyrics: 40 }, 1, -5);
      expect(next.list).toBe(30);
      expect(next.lyrics).toBe(35);
    });

    it('limits lyrics when the 5% minimum would be exceeded', () => {
      const next = adjustPanelWidths({ list: 30, lyrics: 40 }, 1, -50);
      expect(next.lyrics).toBe(PANEL_MIN);
      expect(next.list).toBe(30);
    });

    it('limits lyrics to protect the visualizer minimum (15%)', () => {
      const next = adjustPanelWidths({ list: 30, lyrics: 40 }, 1, 50);
      expect(next.lyrics).toBe(55);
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

    it('accepts layouts with the new minimum range', () => {
      expect(sanitizePanelLayout({ list: 10, lyrics: 40 })).toEqual({
        list: 10,
        lyrics: 40,
      });
      expect(sanitizePanelLayout({ list: 30, lyrics: 10 })).toEqual({
        list: 30,
        lyrics: 10,
      });
    });

    it('rejects layouts with widths out of range', () => {
      expect(sanitizePanelLayout({ list: 80, lyrics: 40 })).toEqual(PANEL_DEFAULTS);
      expect(sanitizePanelLayout({ list: 30, lyrics: 80 })).toEqual(PANEL_DEFAULTS);
    });

    it('rejects non-numeric values', () => {
      expect(sanitizePanelLayout({ list: NaN, lyrics: 40 })).toEqual(PANEL_DEFAULTS);
      expect(sanitizePanelLayout({ list: 30 } as any)).toEqual(PANEL_DEFAULTS);
    });
  });
});
