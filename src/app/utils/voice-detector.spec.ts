import { isVoice, rms, voiceThreshold } from './voice-detector';

function constant(length: number, value: number): Float32Array {
  return new Float32Array(length).fill(value);
}

describe('rms', () => {
  it('returns 0 for an empty buffer', () => {
    expect(rms(new Float32Array(0))).toBe(0);
  });

  it('returns 0 for silence', () => {
    expect(rms(constant(128, 0))).toBe(0);
  });

  it('returns the amplitude for a constant signal', () => {
    expect(rms(constant(64, 0.5))).toBeCloseTo(0.5, 6);
  });

  it('computes the root mean square of a mixed signal', () => {
    expect(rms(new Float32Array([1, -1, 1, -1]))).toBeCloseTo(1, 6);
    expect(rms(new Float32Array([0.5, -0.5, 0.5, -0.5]))).toBeCloseTo(0.5, 6);
  });
});

describe('voiceThreshold', () => {
  it('uses the minimum threshold when there are no calibration samples', () => {
    expect(voiceThreshold([])).toBe(0.02);
  });

  it('uses the minimum threshold for a nearly silent calibration', () => {
    expect(voiceThreshold([0, 0.001, 0.002, 0.003])).toBe(0.02);
  });

  it('ignores an isolated peak in the calibration', () => {
    const quiet = voiceThreshold([0.01, 0.01, 0.01, 0.01, 0.01]);
    const withPeak = voiceThreshold([0.01, 0.01, 0.01, 0.01, 0.9]);
    expect(quiet).toBeCloseTo(0.025, 6);
    expect(withPeak).toBeCloseTo(0.025, 6);
  });

  it('averages the two middle values for an even sample count without mutating input', () => {
    const calibration = [0.4, 0.1, 0.2, 0.3];
    const copy = calibration.slice();

    expect(voiceThreshold(calibration)).toBeCloseTo(0.625, 6);
    expect(calibration).toEqual(copy);
  });

  it('uses the middle value for an odd sample count', () => {
    expect(voiceThreshold([0.1, 0.5, 0.3])).toBeCloseTo(0.75, 6);
  });
});

describe('isVoice', () => {
  const threshold = 0.2;

  it('enters at or above the threshold when not previously singing', () => {
    expect(isVoice(0.2, threshold, false)).toBeTrue();
    expect(isVoice(0.19, threshold, false)).toBeFalse();
  });

  it('stays active down to 70% of the threshold when previously singing', () => {
    expect(isVoice(0.14, threshold, true)).toBeTrue();
    expect(isVoice(0.139, threshold, true)).toBeFalse();
  });

  it('preserves the previous state between 0.7x and 1x threshold', () => {
    expect(isVoice(0.15, threshold, false)).toBeFalse();
    expect(isVoice(0.15, threshold, true)).toBeTrue();
  });

  it('leaves below 0.7x threshold', () => {
    expect(isVoice(0.1, threshold, true)).toBeFalse();
  });
});
