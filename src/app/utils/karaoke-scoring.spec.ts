import { LineWindow } from './karaoke-windows';
import { scoreSession, VoiceSample } from './karaoke-scoring';

function windowAt(index: number, start: number, end: number): LineWindow {
  return { index, text: `Line ${index}`, start, end };
}

function sample(time: number, dt: number, voice = true): VoiceSample {
  return { time, dt, voice };
}

describe('scoreSession', () => {
  it('returns an empty result when there are no lines', () => {
    expect(scoreSession([], [sample(0, 1)])).toEqual({
      score: 0,
      sungLines: 0,
      totalLines: 0,
      sung: [],
    });
  });

  it('scores all silence as 0', () => {
    const windows = [windowAt(0, 0, 5), windowAt(1, 5, 10)];
    const samples = [
      sample(0, 1, false),
      sample(1, 1, false),
      sample(5, 1, false),
    ];
    expect(scoreSession(windows, samples)).toEqual({
      score: 0,
      sungLines: 0,
      totalLines: 2,
      sung: [false, false],
    });
  });

  it('scores 100 with continuous voice through the whole song', () => {
    const windows = [windowAt(0, 0, 10), windowAt(1, 10, 20)];
    const result = scoreSession(windows, [sample(0, 20)]);
    expect(result.score).toBe(100);
    expect(result.sungLines).toBe(2);
    expect(result.sung).toEqual([true, true]);
  });

  it('scores 50 when voice is present in one of two lines', () => {
    const windows = [windowAt(0, 0, 10), windowAt(1, 10, 20)];
    const result = scoreSession(windows, [sample(0, 5)]);
    expect(result).toEqual({
      score: 50,
      sungLines: 1,
      totalLines: 2,
      sung: [true, false],
    });
  });

  it('accepts exactly 35% and rejects 34%', () => {
    const windows = [windowAt(0, 0, 10), windowAt(1, 10, 20)];
    const result = scoreSession(windows, [sample(0, 3.5), sample(10, 3.4)]);
    expect(result.sung).toEqual([true, false]);
    expect(result.sungLines).toBe(1);
  });

  it('does not exceed the real duration when the same segment repeats', () => {
    const windows = [windowAt(0, 0, 10)];
    const samples = Array.from({ length: 5 }, () => sample(0, 2));
    const result = scoreSession(windows, samples);
    expect(result.sung).toEqual([false]);
    expect(result.score).toBe(0);
  });

  it('merges partially overlapping voice intervals', () => {
    const windows = [windowAt(0, 0, 10)];
    expect(scoreSession(windows, [sample(0, 2), sample(1, 2)]).sung).toEqual([false]);
    expect(scoreSession(windows, [sample(0, 2), sample(1, 3)]).sung).toEqual([true]);
  });

  it('handles unsorted samples', () => {
    const windows = [windowAt(0, 0, 10)];
    const samples = [sample(3, 1), sample(0, 2), sample(2, 2)];
    expect(scoreSession(windows, samples).sung).toEqual([true]);
  });

  it('ignores voice only outside the windows', () => {
    const windows = [windowAt(0, 10, 20)];
    const result = scoreSession(windows, [sample(0, 10), sample(20, 10)]);
    expect(result.score).toBe(0);
  });

  it('clips voice samples at window boundaries', () => {
    const windows = [windowAt(0, 10, 20), windowAt(1, 30, 40)];
    const result = scoreSession(windows, [sample(8, 5), sample(35, 20)]);
    expect(result.sung).toEqual([false, true]);
  });

  it('ignores invalid or non-voice samples', () => {
    const windows = [windowAt(0, 0, 10)];
    const samples: VoiceSample[] = [
      sample(0, 10, false),
      sample(Number.NaN, 10),
      sample(0, Number.POSITIVE_INFINITY),
      sample(0, 0),
      sample(0, -1),
    ];
    expect(scoreSession(windows, samples).score).toBe(0);
  });

  it('never marks a zero-duration window as sung but keeps it in total', () => {
    const windows = [windowAt(0, 5, 5)];
    const result = scoreSession(windows, [sample(0, 10)]);
    expect(result).toEqual({
      score: 0,
      sungLines: 0,
      totalLines: 1,
      sung: [false],
    });
  });

  it('never marks a window with non-finite duration as sung', () => {
    const windows = [windowAt(0, 0, Number.POSITIVE_INFINITY)];
    const result = scoreSession(windows, [sample(0, 10)]);
    expect(result.sung).toEqual([false]);
    expect(result.totalLines).toBe(1);
  });

  it('rounds the final percentage', () => {
    const windows = [windowAt(0, 0, 1), windowAt(1, 1, 2), windowAt(2, 2, 3)];
    const result = scoreSession(windows, [sample(0, 1)]);
    expect(result.score).toBe(33);
  });

  it('keeps input window order and text is not part of scoring', () => {
    const windows = [windowAt(0, 10, 20), windowAt(1, 0, 10)];
    const result = scoreSession(windows, [sample(0, 5)]);
    expect(result.sung).toEqual([false, true]);
  });
});
