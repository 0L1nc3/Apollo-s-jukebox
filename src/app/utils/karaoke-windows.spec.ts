import { LyricLine } from '../models/song.model';
import { buildLineWindows } from './karaoke-windows';

function lines(...items: Array<[number, string]>): LyricLine[] {
  return items.map(([time, text]) => ({ time, text }));
}

describe('buildLineWindows', () => {
  it('returns an empty list for no lines', () => {
    expect(buildLineWindows([], 100)).toEqual([]);
  });

  it('sorts unordered lines without mutating the input', () => {
    const input = lines([20, 'B'], [10, 'A']);
    const copy = input.map((line) => ({ ...line }));

    const windows = buildLineWindows(input, 100);

    expect(windows.map((w) => w.text)).toEqual(['A', 'B']);
    expect(windows.map((w) => w.index)).toEqual([0, 1]);
    expect(input).toEqual(copy);
  });

  it('closes the previous line at an empty or instrumental marker', () => {
    const empty = buildLineWindows(lines([10, 'A'], [15, '   '], [20, 'B']), 100);
    expect(empty[0].text).toBe('A');
    expect(empty[0].start).toBe(10);
    expect(empty[0].end).toBe(15);

    const instrumental = buildLineWindows(lines([10, 'A'], [12, '♪'], [20, 'B']), 100);
    expect(instrumental.map((w) => w.text)).toEqual(['A', 'B']);
    expect(instrumental[0].end).toBe(12);
    expect(instrumental[1].start).toBe(20);
  });

  it('ignores only-instrumental variants and whitespace', () => {
    const windows = buildLineWindows(
      lines([0, '♪ ♪'], [5, ''], [10, 'A ♪']),
      20,
    );
    expect(windows.map((w) => w.text)).toEqual(['A ♪']);
  });

  it('discards lines at or after the known duration', () => {
    const windows = buildLineWindows(lines([0, 'A'], [5, 'B'], [10, 'C'], [11, 'D']), 10);
    expect(windows.map((w) => w.text)).toEqual(['A', 'B']);
    expect(windows[0].end).toBe(5);
    expect(windows[1].end).toBe(10);
  });

  it('caps a 30 second gap at 8 seconds', () => {
    const windows = buildLineWindows(lines([0, 'A'], [30, 'B']), 60);
    expect(windows[0].start).toBe(0);
    expect(windows[0].end).toBe(8);
  });

  it('ends the last line at duration when it is shorter than 8 seconds', () => {
    const windows = buildLineWindows(lines([10, 'A']), 12);
    expect(windows[0].end).toBe(12);
  });

  it('uses start + 8 when duration is 0 or non-finite', () => {
    const zero = buildLineWindows(lines([10, 'A']), 0);
    expect(zero[0].end).toBe(18);

    const nan = buildLineWindows(lines([10, 'A']), Number.NaN);
    expect(nan[0].end).toBe(18);

    const infinite = buildLineWindows(lines([10, 'A']), Infinity);
    expect(infinite[0].end).toBe(18);
  });

  it('does not discard lines after time 0 when duration is unknown', () => {
    const windows = buildLineWindows(lines([0, 'A'], [100, 'B']), 0);
    expect(windows.map((w) => w.text)).toEqual(['A', 'B']);
    expect(windows[1].start).toBe(100);
  });

  it('discards zero-duration windows for lines with the same time', () => {
    const windows = buildLineWindows(lines([5, 'first'], [5, 'second'], [10, 'next']), 20);
    expect(windows.map((w) => w.text)).toEqual(['second', 'next']);
    expect(windows[0].start).toBe(5);
    expect(windows[0].end).toBe(10);
  });

  it('ignores entries with non-finite time', () => {
    const windows = buildLineWindows(
      lines([Number.NaN, 'bad'], [Infinity, 'bad'], [1, 'good']),
      10,
    );
    expect(windows.map((w) => w.text)).toEqual(['good']);
  });

  it('clips a window to a known duration even when the next line is after it', () => {
    const windows = buildLineWindows(lines([8, 'A'], [50, 'B']), 10);
    expect(windows).toHaveSize(1);
    expect(windows[0].end).toBe(10);
  });
});
