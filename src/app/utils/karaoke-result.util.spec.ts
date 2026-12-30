import { scoreMessageKey } from './karaoke-result.util';

describe('scoreMessageKey', () => {
  it('uses the excellent message from 90', () => {
    expect(scoreMessageKey(100)).toBe('karaoke.result.message.excellent');
    expect(scoreMessageKey(90)).toBe('karaoke.result.message.excellent');
    expect(scoreMessageKey(89)).toBe('karaoke.result.message.great');
  });

  it('uses the great message from 75', () => {
    expect(scoreMessageKey(75)).toBe('karaoke.result.message.great');
    expect(scoreMessageKey(74)).toBe('karaoke.result.message.good');
  });

  it('uses the good message from 60', () => {
    expect(scoreMessageKey(60)).toBe('karaoke.result.message.good');
    expect(scoreMessageKey(59)).toBe('karaoke.result.message.fair');
  });

  it('uses the fair message from 40', () => {
    expect(scoreMessageKey(40)).toBe('karaoke.result.message.fair');
    expect(scoreMessageKey(39)).toBe('karaoke.result.message.keepPracticing');
  });

  it('falls back to keep practicing for invalid scores', () => {
    expect(scoreMessageKey(0)).toBe('karaoke.result.message.keepPracticing');
    expect(scoreMessageKey(Number.NaN)).toBe('karaoke.result.message.keepPracticing');
  });
});
