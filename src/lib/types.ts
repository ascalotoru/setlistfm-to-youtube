export type Locale = "es" | "en";

export const LOCALES: Locale[] = ["es", "en"];
export const DEFAULT_LOCALE: Locale = "es";

export function isLocale(value: string): value is Locale {
  return (LOCALES as string[]).includes(value);
}

export interface RawSong {
  name: string;
  tape?: boolean;
  info?: string;
  with?: { mbid: string; name: string; sortName: string; url: string };
  cover?: { mbid: string; name: string; sortName: string; url: string };
}

export interface RawSet {
  name?: string;
  encore?: number;
  song: RawSong[];
}

export interface RawSetlist {
  id: string;
  eventDate: string;
  url: string;
  artist: { mbid: string; name: string; sortName: string; url: string };
  venue: {
    id: string;
    name: string;
    url: string;
    city: {
      name: string;
      country: { code: string; name: string };
      coords?: { lat: number; long: number };
    };
  };
  tour?: { name: string };
  sets?: { set: RawSet[] };
}

export interface SetlistInfo {
  id: string;
  url: string;
  artist: string;
  artistMbid: string;
  eventDate: string;
  venue: string;
  city: string;
  country: string;
  tour?: string;
  songCount: number;
}

export interface ConverterOptions {
  includeMainTapes: boolean;
  includeForeignTapes: boolean;
  coverOriginals: boolean;
  splitMedleys: boolean;
}

export const DEFAULT_OPTIONS: ConverterOptions = {
  includeMainTapes: false,
  includeForeignTapes: false,
  coverOriginals: true,
  splitMedleys: true,
};

export interface Track {
  id: string;
  title: string;
  performer: string;
  originalArtist?: string;
  isCover: boolean;
  isTape: boolean;
  info?: string;
  setLabel: string;
  position: number;
}

export interface SetlistResult {
  setlist: SetlistInfo;
  tracks: Track[];
  skippedTapes: number;
  skippedMedleys: number;
}

export interface VideoCandidate {
  videoId: string;
  title: string;
  channelTitle: string;
  thumbnail: string;
  publishedAt: string;
  duration?: string;
  score: number;
  embeddable?: boolean;
}

export interface TrackMatch {
  trackId: string;
  query: string;
  candidates: VideoCandidate[];
  selectedVideoId: string | null;
}

export interface QuotaEstimate {
  searchUnits: number;
  insertUnits: number;
  createUnits: number;
  total: number;
  trackCount: number;
  capped: boolean;
  cap: number;
}

export interface SessionUser {
  sub: string;
  name: string;
  email: string;
  picture?: string;
}

export interface SessionData extends SessionUser {
  refreshToken: string;
}
