import {
  adjustPanelWidths,
  PANEL_COLLAPSE,
  PANEL_DEFAULTS,
  PANEL_MIN,
  PANEL_VIZ_MIN,
  sanitizePanelLayout,
} from './panel-layout.util';

describe('PanelLayout util', () => {
  it('define el umbral de auto-colapso al 25%', () => {
    expect(PANEL_COLLAPSE).toBe(25);
  });

  it('define el mínimo del panel de portada en 15%', () => {
    expect(PANEL_VIZ_MIN).toBe(15);
  });

  describe('adjustPanelWidths', () => {
    it('ajusta el divisor lista-letras sin tocar el visualizador', () => {
      const next = adjustPanelWidths({ list: 30, lyrics: 40 }, 0, 10);
      expect(next.list).toBe(40);
      expect(next.lyrics).toBe(30);
    });

    it('clampa la lista al mínimo del 5%', () => {
      const next = adjustPanelWidths({ list: 30, lyrics: 40 }, 0, -50);
      expect(next.list).toBe(PANEL_MIN);
      expect(next.lyrics).toBe(65);
    });

    it('limita las letras al mínimo cuando la lista crece demasiado', () => {
      const next = adjustPanelWidths({ list: 40, lyrics: 35 }, 0, 30);
      expect(next.lyrics).toBe(PANEL_MIN);
      expect(next.list).toBe(70);
    });

    it('ajusta el divisor letras-visualizador sin tocar la lista', () => {
      const next = adjustPanelWidths({ list: 30, lyrics: 40 }, 1, -5);
      expect(next.list).toBe(30);
      expect(next.lyrics).toBe(35);
    });

    it('limita las letras si se sobrepasa el mínimo del 5%', () => {
      const next = adjustPanelWidths({ list: 30, lyrics: 40 }, 1, -50);
      expect(next.lyrics).toBe(PANEL_MIN);
      expect(next.list).toBe(30);
    });

    it('limita las letras para proteger el mínimo del visor (15%)', () => {
      const next = adjustPanelWidths({ list: 30, lyrics: 40 }, 1, 50);
      expect(next.lyrics).toBe(55);
      expect(next.list).toBe(30);
    });
  });

  describe('sanitizePanelLayout', () => {
    it('devuelve los valores por defecto si el layout es nulo', () => {
      expect(sanitizePanelLayout(null)).toEqual(PANEL_DEFAULTS);
    });

    it('acepta un layout válido', () => {
      expect(sanitizePanelLayout({ list: 40, lyrics: 30 })).toEqual({
        list: 40,
        lyrics: 30,
      });
    });

    it('acepta layouts con el nuevo rango mínimo', () => {
      expect(sanitizePanelLayout({ list: 10, lyrics: 40 })).toEqual({
        list: 10,
        lyrics: 40,
      });
      expect(sanitizePanelLayout({ list: 30, lyrics: 10 })).toEqual({
        list: 30,
        lyrics: 10,
      });
    });

    it('rechaza layouts con anchos fuera del rango', () => {
      expect(sanitizePanelLayout({ list: 80, lyrics: 40 })).toEqual(PANEL_DEFAULTS);
      expect(sanitizePanelLayout({ list: 30, lyrics: 80 })).toEqual(PANEL_DEFAULTS);
    });

    it('rechaza valores no numéricos', () => {
      expect(sanitizePanelLayout({ list: NaN, lyrics: 40 })).toEqual(PANEL_DEFAULTS);
      expect(sanitizePanelLayout({ list: 30 } as any)).toEqual(PANEL_DEFAULTS);
    });
  });
});