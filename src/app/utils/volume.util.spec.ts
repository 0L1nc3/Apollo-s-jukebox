import { supportsVolumeControl } from './volume.util';

describe('supportsVolumeControl', () => {
  it('accepts a media element whose volume can be set', () => {
    const probe = { volume: 1 };
    expect(
      supportsVolumeControl(() => {
        const el = {
          get volume() {
            return probe.volume;
          },
          set volume(v: number) {
            probe.volume = v;
          },
        };
        return el;
      }),
    ).toBeTrue();
  });

  it('rejects a read-only volume property (iOS)', () => {
    expect(
      supportsVolumeControl(() => ({
        get volume() {
          return 1;
        },
        set volume(_v: number) {
          // ignored
        },
      })),
    ).toBeFalse();
  });

  it('rejects when probing throws', () => {
    expect(
      supportsVolumeControl(() => {
        throw new Error('no media');
      }),
    ).toBeFalse();
  });

  it('works with a real audio element in the browser', () => {
    expect(() => supportsVolumeControl()).not.toThrow();
  });
});
