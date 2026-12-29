import { readEmbeddedLyrics } from './embedded-lyrics';

describe('readEmbeddedLyrics (browser-api boundary)', () => {
  it('returns null when the input is not a valid blob', async () => {
    const res = await readEmbeddedLyrics({} as any);
    expect(res).toBeNull();
  });

  it('returns null when the blob contains no valid metadata', async () => {
    const res = await readEmbeddedLyrics(new Blob(['not-an-audio-file']));
    expect(res).toBeNull();
  });

  it('returns null for an empty blob', async () => {
    const res = await readEmbeddedLyrics(new Blob([]));
    expect(res).toBeNull();
  });
});
