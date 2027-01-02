import { isResumeState, ResumeState } from './resume.util';

const valid: ResumeState = {
  songId: 'song-1',
  seconds: 42.5,
  view: {
    mainView: 'player',
    mobilePanel: 'lyrics',
    rightPanel: 'viz',
  },
};

describe('resume util', () => {
  it('accepts all valid view combinations', () => {
    expect(isResumeState(valid)).toBeTrue();
    expect(
      isResumeState({
        ...valid,
        view: { mainView: 'library', mobilePanel: 'list', rightPanel: 'karaoke' },
      }),
    ).toBeTrue();
    expect(
      isResumeState({
        ...valid,
        view: { mainView: 'player', mobilePanel: 'viz', rightPanel: 'karaoke' },
      }),
    ).toBeTrue();
  });

  it('rejects non-objects and missing identifiers', () => {
    expect(isResumeState(null)).toBeFalse();
    expect(isResumeState('x')).toBeFalse();
    expect(isResumeState({})).toBeFalse();
    expect(isResumeState({ ...valid, songId: '' })).toBeFalse();
    expect(isResumeState({ ...valid, songId: 12 })).toBeFalse();
  });

  it('rejects invalid seconds', () => {
    expect(isResumeState({ ...valid, seconds: '10' })).toBeFalse();
    expect(isResumeState({ ...valid, seconds: -1 })).toBeFalse();
    expect(isResumeState({ ...valid, seconds: Infinity })).toBeFalse();
    expect(isResumeState({ ...valid, seconds: NaN })).toBeFalse();
  });

  it('rejects invalid views', () => {
    expect(isResumeState({ ...valid, view: null })).toBeFalse();
    expect(isResumeState({ ...valid, view: 'player' })).toBeFalse();
    expect(
      isResumeState({
        ...valid,
        view: { ...valid.view, mainView: 'other' },
      }),
    ).toBeFalse();
  });

  it('rejects invalid panel values', () => {
    expect(
      isResumeState({
        ...valid,
        view: { ...valid.view, mobilePanel: 'queue' },
      }),
    ).toBeFalse();
    expect(
      isResumeState({
        ...valid,
        view: { ...valid.view, rightPanel: 'lyrics' },
      }),
    ).toBeFalse();
  });
});
