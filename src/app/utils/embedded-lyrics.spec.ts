import { readEmbeddedLyrics } from './embedded-lyrics';

describe('readEmbeddedLyrics (browser-api boundary)', () => {
  it('devuelve null cuando el input no es un blob válido', async () => {
    const res = await readEmbeddedLyrics({} as any);
    expect(res).toBeNull();
  });

  it('devuelve null cuando el blob no contiene metadatos válidos', async () => {
    const res = await readEmbeddedLyrics(new Blob(['not-an-audio-file']));
    expect(res).toBeNull();
  });

  it('devuelve null para un blob vacío', async () => {
    const res = await readEmbeddedLyrics(new Blob([]));
    expect(res).toBeNull();
  });
});
