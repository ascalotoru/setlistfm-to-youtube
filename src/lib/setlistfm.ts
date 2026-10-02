import type {
  ConverterOptions,
  RawSetlist,
  RawSong,
  SetlistInfo,
  SetlistResult,
  Track,
} from "./types";

const API_BASE = "https://api.setlist.fm/rest/1.0";

export class SetlistfmError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = "SetlistfmError";
    this.status = status;
    this.code = code;
  }
}

export function parseSetlistId(input: string): string | null {
  const value = input.trim();
  if (!value) return null;

  const withoutHash = value.split("#")[0].split("?")[0];
  const fromUrl = withoutHash.match(/-([0-9a-zA-Z]+)\.html?$/i);
  if (fromUrl) return fromUrl[1];

  if (/setlist\.fm/i.test(withoutHash)) {
    const segments = withoutHash.split("/").filter(Boolean);
    const last = segments[segments.length - 1]?.replace(/\.html?$/i, "");
    const id = last?.match(/([0-9a-f]{6,})$/i);
    if (id) return id[1];
    return null;
  }

  const bare = withoutHash.replace(/\.html?$/i, "");
  if (/^[0-9a-zA-Z]{6,}$/.test(bare)) return bare;

  return null;
}

async function setlistfmFetch<T>(path: string): Promise<T> {
  const apiKey = process.env.SETLISTFM_API_KEY;
  if (!apiKey) {
    throw new SetlistfmError("Falta SETLISTFM_API_KEY", 500, "missing_api_key");
  }

  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      Accept: "application/json",
      "x-api-key": apiKey,
    },
    cache: "no-store",
  });

  if (!response.ok) {
    const code = response.status === 404 ? "not_found" : "api_error";
    throw new SetlistfmError(
      `Setlist.fm respondió ${response.status}`,
      response.status,
      code,
    );
  }

  return (await response.json()) as T;
}

export async function fetchSetlist(id: string): Promise<RawSetlist> {
  const raw = await setlistfmFetch<RawSetlist>(`/setlist/${encodeURIComponent(id)}`);
  return raw;
}

function splitMedley(name: string): string[] {
  if (!name.includes(" / ")) return [name];
  return name
    .split(" / ")
    .map((part) => part.trim())
    .filter(Boolean);
}

function toInfo(raw: RawSetlist, songCount: number): SetlistInfo {
  return {
    id: raw.id,
    url: raw.url,
    artist: raw.artist.name,
    artistMbid: raw.artist.mbid,
    eventDate: raw.eventDate,
    venue: raw.venue?.name ?? "",
    city: raw.venue?.city?.name ?? "",
    country: raw.venue?.city?.country?.name ?? "",
    tour: raw.tour?.name,
    songCount,
  };
}

export function normalizeSetlist(
  raw: RawSetlist,
  options: ConverterOptions,
): SetlistResult {
  const tracks: Track[] = [];
  let skippedTapes = 0;
  let skippedMedleys = 0;
  let position = 0;

  const sets = raw.sets?.set ?? [];

  for (const set of sets) {
    const setLabel = set.name
      ? set.name
      : set.encore
        ? `Encore ${set.encore}`
        : "";

    for (const song of set.song ?? []) {
      if (!song?.name) continue;

      if (song.tape) {
        if (song.cover && !options.includeForeignTapes) {
          skippedTapes += 1;
          continue;
        }
        if (!song.cover && !options.includeMainTapes) {
          skippedTapes += 1;
          continue;
        }
      }

      const parts = splitMedley(song.name);
      if (parts.length > 1 && !options.splitMedleys) {
        skippedMedleys += 1;
        continue;
      }

      for (const part of parts) {
        position += 1;
        tracks.push(buildTrack(raw, song, part, setLabel, position));
      }
    }
  }

  return {
    setlist: toInfo(raw, tracks.length),
    tracks,
    skippedTapes,
    skippedMedleys,
  };
}

function buildTrack(
  raw: RawSetlist,
  song: RawSong,
  title: string,
  setLabel: string,
  position: number,
): Track {
  const performer = raw.artist.name;
  const isForeignTape = Boolean(song.tape && song.cover);

  return {
    id: `${raw.id}:${position}`,
    title,
    performer: isForeignTape && song.cover ? song.cover.name : performer,
    originalArtist: !isForeignTape && song.cover ? song.cover.name : undefined,
    isCover: Boolean(song.cover) && !isForeignTape,
    isTape: Boolean(song.tape),
    info: song.info,
    setLabel,
    position,
  };
}
