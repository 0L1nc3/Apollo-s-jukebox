import {
  TEXT_CONTRAST_THRESHOLD,
  contrastRatioOf,
  minContrastOf,
} from './contrast.util';

describe('Fixed theme contrast', () => {
  const themes = ['dark', 'light'] as const;
  const backdrops = [
    '--bg-app',
    '--bg-header',
    '--bg-controls',
    '--bg-panel',
    '--bg-canvas',
    '--bg-surface',
    '--bg-raised',
    '--bg-solid',
  ];
  const textTokens = [
    '--text-highest',
    '--text-high',
    '--text-base',
    '--text-soft',
    '--text-muted',
    '--text-dim',
    '--text-fainter',
    '--text-faint',
    '--text-subtle',
    '--brand-text',
    '--brand-accent',
  ];
  let previousTheme: string | null;
  let previousStyle: string | null;

  beforeEach(() => {
    previousTheme = document.documentElement.getAttribute('data-theme');
    previousStyle = document.documentElement.getAttribute('style');
    document.documentElement.removeAttribute('style');
  });

  afterEach(() => {
    if (previousTheme === null) {
      document.documentElement.removeAttribute('data-theme');
    } else {
      document.documentElement.setAttribute('data-theme', previousTheme);
    }
    if (previousStyle === null) {
      document.documentElement.removeAttribute('style');
    } else {
      document.documentElement.setAttribute('style', previousStyle);
    }
  });

  for (const theme of themes) {
    it(`${theme} theme text tokens meet 4.5:1 on every backdrop`, () => {
      document.documentElement.setAttribute('data-theme', theme);
      const style = getComputedStyle(document.documentElement);
      const token = (name: string): string => style.getPropertyValue(name).trim();
      const bgValues = backdrops.map(token);
      for (const bg of bgValues) {
        expect(bg).toMatch(/^#[0-9a-f]{6}$/i);
      }
      for (const textToken of textTokens) {
        const value = token(textToken);
        expect(value).withContext(`${theme} ${textToken}`).toMatch(/^#[0-9a-f]{6}$/i);
        expect(minContrastOf(value, bgValues))
          .withContext(`${theme} ${textToken}`)
          .toBeGreaterThanOrEqual(TEXT_CONTRAST_THRESHOLD);
      }
    });

    it(`${theme} theme brand contrast meets 4.5:1`, () => {
      document.documentElement.setAttribute('data-theme', theme);
      const style = getComputedStyle(document.documentElement);
      const brand = style.getPropertyValue('--brand').trim();
      const brandContrast = style.getPropertyValue('--brand-contrast').trim();
      expect(contrastRatioOf(brand, brandContrast)).toBeGreaterThanOrEqual(
        TEXT_CONTRAST_THRESHOLD,
      );
    });
  }
});
