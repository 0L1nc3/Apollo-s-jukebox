import { Song, SortDirection, SortField } from '../models/song.model';
import { GroupMode, SongGroup, SongGroupKind } from '../models/group.model';

export interface GroupSort {
  field: SortField;
  direction: SortDirection;
}

export interface GroupLabels {
  singles: string;
  unknownArtist: string;
  noFolder: string;
  all: string;
}

const DEFAULT_LABELS: GroupLabels = {
  singles: 'Singles',
  unknownArtist: 'Unknown Artist',
  noFolder: 'No folder',
  all: 'All songs',
};

function clean(value?: string): string {
  return (value ?? '').replace(/\s+/g, ' ').trim();
}

function keyOf(value: string): string {
  return clean(value).toLocaleLowerCase();
}

function folderOf(song: Song): string | null {
  const path = clean(song.relativePath);
  if (!path) return null;
  const segments = path.split('/').filter((s) => s.length > 0);
  if (segments.length <= 1) return null;
  return clean(segments[0]) || null;
}

interface GroupBuilder {
  group: SongGroup;
}

function makeGroup(id: string, kind: SongGroupKind, title: string, subtitle?: string): GroupBuilder {
  return { group: { id, kind, title, subtitle, songs: [] } };
}

function addSong(builder: GroupBuilder, song: Song): void {
  const group = builder.group;
  group.songs.push(song);
  if (!group.coverUrl && song.coverUrl) group.coverUrl = song.coverUrl;
  if (group.year === undefined && song.year !== undefined) group.year = song.year;
}

function byTitle(a: SongGroup, b: SongGroup): number {
  return a.title.localeCompare(b.title, 'en', { sensitivity: 'base', numeric: true });
}

function groupSortValue(group: SongGroup, field: SortField): string | number | undefined {
  switch (field) {
    case 'title':
      return group.title;
    case 'artist':
      return group.subtitle || group.songs[0]?.artist || group.title;
    case 'album':
      return group.kind === 'album' ? group.title : group.songs[0]?.album || group.title;
    case 'track':
      return group.songs[0]?.trackNumber;
    case 'year': {
      const years = group.songs
        .map((s) => s.year)
        .filter((y): y is number => typeof y === 'number');
      return years.length > 0 ? Math.max(...years) : group.year;
    }
    case 'genre':
      return group.songs.find((s) => !!s.genre)?.genre;
    case 'duration':
      return group.songs.reduce((sum, s) => sum + (s.duration ?? 0), 0);
    case 'lastModified': {
      const stamps = group.songs
        .map((s) => s.lastModified)
        .filter((v): v is number => typeof v === 'number');
      return stamps.length > 0 ? Math.max(...stamps) : undefined;
    }
  }
}

function sortGroups(groups: SongGroup[], sort?: GroupSort): SongGroup[] {
  if (!sort) return groups.sort(byTitle);
  const { field, direction } = sort;
  return groups.sort((a, b) => {
    const va = groupSortValue(a, field);
    const vb = groupSortValue(b, field);
    if (va == null && vb == null) return byTitle(a, b);
    if (va == null) return 1;
    if (vb == null) return -1;
    const cmp =
      typeof va === 'number' && typeof vb === 'number'
        ? va < vb
          ? -1
          : va > vb
            ? 1
            : 0
        : String(va).localeCompare(String(vb), 'en', {
            sensitivity: 'base',
            numeric: true,
          });
    return cmp === 0 ? byTitle(a, b) : direction === 'asc' ? cmp : -cmp;
  });
}

/**
 * Groups songs for browsing. Metadata tags win; when an album or artist tag is
 * missing a folder-derived custom group is used; only when neither exists do
 * songs fall into the synthetic "Singles"/"Unknown Artist" group.
 */
export function groupSongs(
  songs: Song[],
  mode: GroupMode,
  labels: Partial<GroupLabels> = {},
  sort?: GroupSort,
): SongGroup[] {
  const l: GroupLabels = { ...DEFAULT_LABELS, ...labels };

  if (mode === 'none') {
    if (songs.length === 0) return [];
    const builder = makeGroup('all', 'all', l.all);
    for (const song of songs) addSong(builder, song);
    return [builder.group];
  }

  const groups = new Map<string, GroupBuilder>();

  const ensure = (
    id: string,
    kind: SongGroupKind,
    title: string,
    subtitle?: string,
  ): GroupBuilder => {
    let builder = groups.get(id);
    if (!builder) {
      builder = makeGroup(id, kind, title, subtitle);
      groups.set(id, builder);
    }
    return builder;
  };

  for (const song of songs) {
    const folder = folderOf(song);

    if (mode === 'album') {
      const album = clean(song.album);
      const artist = clean(song.artist);
      if (album) {
        const id = `album:${keyOf(album)}|${keyOf(artist)}`;
        addSong(ensure(id, 'album', album, artist || undefined), song);
      } else if (folder) {
        addSong(ensure(`folder:${keyOf(folder)}`, 'folder', folder), song);
      } else {
        addSong(ensure('singles', 'singles', l.singles), song);
      }
      continue;
    }

    if (mode === 'artist') {
      const artist = clean(song.artist);
      if (artist) {
        addSong(ensure(`artist:${keyOf(artist)}`, 'artist', artist), song);
      } else if (folder) {
        addSong(ensure(`folder:${keyOf(folder)}`, 'folder', folder), song);
      } else {
        addSong(ensure('artist:unknown', 'unknown', l.unknownArtist), song);
      }
      continue;
    }

    // mode === 'folder'
    if (folder) {
      addSong(ensure(`folder:${keyOf(folder)}`, 'folder', folder), song);
    } else {
      addSong(ensure('folder:none', 'folder', l.noFolder), song);
    }
  }

  return sortGroups([...groups.values()].map((b) => b.group), sort);
}
