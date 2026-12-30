import { buildLyricsQuery, prefillQueryFields } from './lyrics-query';
import { Song } from '../models/song.model';

describe('lyrics-query utils', () => {
  const base: Song = {
    id: '1',
    fileName: 'Artist Name - Song Title.mp3',
    processed: true,
  };

  it('buildLyricsQuery uses metadata when present', () => {
    const q = buildLyricsQuery({ ...base, title: 'My Song', artist: 'My Artist', duration: 120 });
    expect(q.artist).toBe('My Artist');
    expect(q.title).toBe('My Song');
    expect(q.duration).toBe(120);
    expect(q.mode).toBe('original');
  });

  it('buildLyricsQuery derives from the file name when metadata is missing', () => {
    const q = buildLyricsQuery(base);
    expect(q.artist).toBe('Artist Name');
    expect(q.title).toBe('Song Title');
  });

  it('buildLyricsQuery applies overrides', () => {
    const q = buildLyricsQuery(base, { artist: 'X', mode: 'translated' });
    expect(q.artist).toBe('X');
    expect(q.mode).toBe('translated');
  });

  it('prefillQueryFields fills from metadata or file name', () => {
    expect(prefillQueryFields({ ...base, artist: 'A', title: 'T', album: 'Al' })).toEqual({ artist: 'A', title: 'T', album: 'Al' });
    const p = prefillQueryFields(base);
    expect(p.artist).toBe('Artist Name');
    expect(p.title).toBe('Song Title');
    expect(p.album).toBe('');
  });
});
