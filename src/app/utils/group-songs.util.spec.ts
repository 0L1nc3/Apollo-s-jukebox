import { groupSongs } from './group-songs.util';
import { makeSong } from '../testing/test-helpers';

describe('groupSongs', () => {
  const a1 = makeSong({ id: 'a1', title: 'A1', artist: 'Beatles', album: 'Abbey Road', year: 1969, coverUrl: 'blob:a' });
  const a2 = makeSong({ id: 'a2', title: 'A2', artist: 'Beatles', album: 'Abbey Road' });
  const b1 = makeSong({ id: 'b1', title: 'B1', artist: 'Beatles', album: 'Help!' });
  const c1 = makeSong({ id: 'c1', title: 'C1', artist: 'Solo', album: '' });
  const d1 = makeSong({ id: 'd1', title: 'D1', artist: '', album: '', relativePath: 'Mixtape/track.mp3' });
  const e1 = makeSong({ id: 'e1', title: 'E1', artist: '', album: '', relativePath: 'root.mp3' });

  it('none returns a single group with all songs', () => {
    const groups = groupSongs([a1, a2, c1], 'none');
    expect(groups.length).toBe(1);
    expect(groups[0].kind).toBe('all');
    expect(groups[0].songs.length).toBe(3);
  });

  it('none with no songs returns empty', () => {
    expect(groupSongs([], 'none')).toEqual([]);
  });

  it('album groups by album+artist and sorts groups', () => {
    const groups = groupSongs([a1, b1, a2], 'album');
    expect(groups.map((g) => g.title)).toEqual(['Abbey Road', 'Help!']);
    const abbey = groups[0];
    expect(abbey.kind).toBe('album');
    expect(abbey.subtitle).toBe('Beatles');
    expect(abbey.year).toBe(1969);
    expect(abbey.coverUrl).toBe('blob:a');
    expect(abbey.songs.map((s) => s.id)).toEqual(['a1', 'a2']);
  });

  it('album falls back to folder when the tag is missing and singles when no folder exists', () => {
    const groups = groupSongs([c1, d1, e1], 'album');
    const byTitle = new Map(groups.map((g) => [g.title, g]));
    expect(byTitle.get('Mixtape')?.kind).toBe('folder');
    expect(byTitle.get('Singles')?.songs.map((s) => s.id)).toEqual(['c1', 'e1']);
  });

  it('artist groups by artist and falls back to unknown without a folder', () => {
    const groups = groupSongs([a1, c1, d1, e1], 'artist');
    const byTitle = new Map(groups.map((g) => [g.title, g]));
    expect(byTitle.get('Beatles')?.kind).toBe('artist');
    expect(byTitle.get('Solo')?.kind).toBe('artist');
    expect(byTitle.get('Mixtape')?.kind).toBe('folder');
    expect(byTitle.get('Unknown Artist')?.songs.map((s) => s.id)).toEqual(['e1']);
  });

  it('folder groups by the first segment of relativePath', () => {
    const x = makeSong({ id: 'x', artist: 'X', album: 'X', relativePath: 'Album A/Disc 1/x.mp3' });
    const groups = groupSongs([d1, e1, x], 'folder');
    const byTitle = new Map(groups.map((g) => [g.title, g]));
    expect(byTitle.get('Mixtape')?.songs.length).toBe(1);
    expect(byTitle.get('Album A')?.songs.map((s) => s.id)).toEqual(['x']);
    expect(byTitle.get('No folder')?.songs.map((s) => s.id)).toEqual(['e1']);
  });

  it('accepts localized labels', () => {
    const groups = groupSongs([c1], 'album', { singles: 'Sencillos' });
    expect(groups[0].title).toBe('Sencillos');
  });

  it('normalizes keys to avoid duplicating groups with different casing', () => {
    const x = makeSong({ id: 'x', artist: 'beatles', album: 'abbey road' });
    const groups = groupSongs([a1, x], 'album');
    expect(groups.length).toBe(1);
    expect(groups[0].songs.map((s) => s.id)).toEqual(['a1', 'x']);
  });

  it('sorts groups by title asc/desc', () => {
    const asc = groupSongs([a1, b1], 'album', {}, { field: 'title', direction: 'asc' });
    const desc = groupSongs([a1, b1], 'album', {}, { field: 'title', direction: 'desc' });
    expect(asc.map((g) => g.title)).toEqual(['Abbey Road', 'Help!']);
    expect(desc.map((g) => g.title)).toEqual(['Help!', 'Abbey Road']);
  });

  it('sorts groups by artist and album', () => {
    const x = makeSong({ id: 'x', artist: 'Zed', album: 'Zulu' });
    const byArtist = groupSongs([a1, x], 'album', {}, { field: 'artist', direction: 'asc' });
    const byAlbum = groupSongs([a1, x], 'album', {}, { field: 'album', direction: 'desc' });
    expect(byArtist.map((g) => g.subtitle)).toEqual(['Beatles', 'Zed']);
    expect(byAlbum.map((g) => g.title)).toEqual(['Zulu', 'Abbey Road']);
  });

  it('sorts groups by year, genre, duration, and date', () => {
    const old = makeSong({ id: 'old', album: 'Old', year: 1970, genre: 'Rock', duration: 100, lastModified: 1 });
    const recent = makeSong({ id: 'recent', album: 'Recent', year: 2020, genre: 'Pop', duration: 200, lastModified: 2 });
    const byYear = groupSongs([old, recent], 'album', {}, { field: 'year', direction: 'asc' });
    const byGenre = groupSongs([old, recent], 'album', {}, { field: 'genre', direction: 'desc' });
    const byDuration = groupSongs([old, recent], 'album', {}, { field: 'duration', direction: 'asc' });
    const byDate = groupSongs([old, recent], 'album', {}, { field: 'lastModified', direction: 'desc' });
    expect(byYear.map((g) => g.title)).toEqual(['Old', 'Recent']);
    expect(byGenre.map((g) => g.title)).toEqual(['Old', 'Recent']);
    expect(byDuration.map((g) => g.title)).toEqual(['Old', 'Recent']);
    expect(byDate.map((g) => g.title)).toEqual(['Recent', 'Old']);
  });

  it('sorts folder groups by album and artist of their songs', () => {
    const f1 = makeSong({ id: 'f1', artist: '', album: 'Zulu', relativePath: 'Zulu/a.mp3' });
    const f2 = makeSong({ id: 'f2', artist: '', album: 'Alpha', relativePath: 'Alpha/b.mp3' });
    const byAlbum = groupSongs([f1, f2], 'folder', {}, { field: 'album', direction: 'asc' });
    const byArtist = groupSongs([f1, f2], 'folder', {}, { field: 'artist', direction: 'asc' });
    expect(byAlbum.map((g) => g.title)).toEqual(['Alpha', 'Zulu']);
    expect(byArtist.map((g) => g.title)).toEqual(['Alpha', 'Zulu']);
  });

  it('sorts by genre and date with missing values', () => {
    const withGenre = makeSong({ id: 'g1', album: 'Alpha', genre: 'Rock', lastModified: 10 });
    const noGenre = makeSong({ id: 'g2', album: 'Beta' });
    const byGenre = groupSongs([withGenre, noGenre], 'album', {}, { field: 'genre', direction: 'asc' });
    const byDate = groupSongs([withGenre, noGenre], 'album', {}, { field: 'lastModified', direction: 'asc' });
    expect(byGenre.map((g) => g.title)).toEqual(['Alpha', 'Beta']);
    expect(byDate.map((g) => g.title)).toEqual(['Alpha', 'Beta']);
  });

  it('places groups without a value last and breaks ties by title', () => {
    const withYear = makeSong({ id: 'wy', artist: 'A', album: 'Alpha', year: 2000 });
    const noYear = makeSong({ id: 'ny', artist: 'B', album: 'Beta' });
    const groups = groupSongs([withYear, noYear], 'album', {}, { field: 'year', direction: 'desc' });
    expect(groups.map((g) => g.title)).toEqual(['Alpha', 'Beta']);
  });

  it('does not mutate the original array', () => {
    const songs = [a1, a2];
    const groups = groupSongs(songs, 'album');
    expect(groups[0].songs).not.toBe(songs);
    expect(songs.length).toBe(2);
  });

  it('sorts groups by track number and places tracks without a number last', () => {
    const t1 = makeSong({ id: 't1', album: 'B Album', trackNumber: 2 });
    const t2 = makeSong({ id: 't2', album: 'A Album', trackNumber: 1 });
    const t3 = makeSong({ id: 't3', album: 'C Album' });
    const asc = groupSongs([t1, t2, t3], 'album', {}, { field: 'track', direction: 'asc' });
    expect(asc.map((g) => g.title)).toEqual(['A Album', 'B Album', 'C Album']);
  });
});
