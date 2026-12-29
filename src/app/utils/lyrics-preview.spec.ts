import { previewLines } from './lyrics-preview';

describe('previewLines', () => {
  it('returns clean lines joined together', () => {
    expect(previewLines('  hello \n\n world \n!', 3, 160)).toBe('hello\nworld\n!');
  });

  it('limits the number of lines', () => {
    expect(previewLines('a\nb\nc\nd', 2, 160)).toBe('a\nb');
  });

  it('truncates to the maximum length', () => {
    expect(previewLines('abcdefghij', 3, 5)).toBe('abcde…');
  });

  it('returns empty for empty text', () => {
    expect(previewLines('  \n  ')).toBe('');
  });
});
