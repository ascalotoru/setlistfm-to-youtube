"use client";

import { useMemo, useState } from "react";
import { useI18n } from "@/i18n/provider";
import { DEFAULT_OPTIONS } from "@/lib/types";
import type {
  ConverterOptions,
  QuotaEstimate,
  SetlistInfo,
  Track,
  TrackMatch,
} from "@/lib/types";
import { OptionsPanel } from "./OptionsPanel";
import { QuotaBanner } from "./QuotaBanner";
import { TrackRow } from "./TrackRow";

interface SetlistResponse {
  setlist: SetlistInfo;
  tracks: Track[];
  skippedTapes: number;
  skippedMedleys: number;
  quota: QuotaEstimate;
  capped: boolean;
}

interface MatchResponse {
  matches: TrackMatch[];
}

const CHUNK_SIZE = 20;

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

export function SetlistConverter({ signedIn }: { signedIn: boolean }) {
  const { dict, locale } = useI18n();

  const [url, setUrl] = useState("");
  const [options, setOptions] = useState<ConverterOptions>(DEFAULT_OPTIONS);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [authRequired, setAuthRequired] = useState(false);

  const [data, setData] = useState<SetlistResponse | null>(null);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [matches, setMatches] = useState<Record<string, TrackMatch>>({});
  const [selected, setSelected] = useState<Record<string, string | null>>({});
  const [searching, setSearching] = useState(false);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [privacy, setPrivacy] = useState<"private" | "unlisted" | "public">(
    "private",
  );
  const [creating, setCreating] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(
    null,
  );
  const [skipped, setSkipped] = useState(0);
  const [playlist, setPlaylist] = useState<{ id: string; url: string } | null>(null);

  const activeTracks = useMemo(
    () => tracks.filter((track) => !excluded.has(track.id)),
    [tracks, excluded],
  );

  const matchedCount = useMemo(
    () => activeTracks.filter((track) => selected[track.id]).length,
    [activeTracks, selected],
  );

  function messageForError(code: string, detail?: string): string {
    let message: string;
    switch (code) {
      case "invalid_url":
      case "invalid_request":
        message = dict.errors.invalidUrl;
        break;
      case "not_found":
        message = dict.errors.notFound;
        break;
      case "rate_limited":
        message = dict.errors.rateLimited;
        break;
      case "quota":
        message = dict.errors.quota;
        break;
      case "unauthorized":
        message = dict.errors.unauthorized;
        break;
      case "missing_api_key":
      case "api_error":
        message = dict.errors.setlistfm;
        break;
      case "youtube_forbidden":
        message = dict.errors.youtubeForbidden;
        break;
      case "youtube_error":
        message = dict.errors.youtubeError;
        break;
      default:
        message = dict.errors.generic;
    }
    return detail ? `${message} (${detail})` : message;
  }

  async function loadSetlist(event: React.FormEvent) {
    event.preventDefault();
    if (!url.trim()) return;
    await requestSetlist(false);
  }

  async function requestSetlist(refresh: boolean) {
    setLoading(true);
    setError(null);
    setAuthRequired(false);

    try {
      const response = await fetch("/api/setlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, options, refresh }),
      });
      const json = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(messageForError(json.error ?? "unknown", json.message ?? json.reason));
        return;
      }

      const payload = json as SetlistResponse;
      setData(payload);
      setTracks(payload.tracks);
      setExcluded(new Set());
      setMatches({});
      setSelected({});
      setPlaylist(null);
      setProgress(null);
      setTitle(
        [payload.setlist.artist, payload.setlist.venue, `(${payload.setlist.eventDate})`]
          .filter(Boolean)
          .join(" — "),
      );
      setDescription(
        payload.setlist.url
          ? `${payload.setlist.artist} · ${payload.setlist.eventDate}\n${payload.setlist.url}`
          : "",
      );
    } catch {
      setError(dict.errors.generic);
    } finally {
      setLoading(false);
    }
  }

  async function searchAll() {
    if (activeTracks.length === 0) return;
    setSearching(true);
    setError(null);
    setAuthRequired(false);

    try {
      const response = await fetch("/api/match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tracks: activeTracks.map((track) => ({
            id: track.id,
            title: track.title,
            performer: track.performer,
            originalArtist: track.originalArtist,
            isCover: track.isCover,
          })),
          coverOriginals: options.coverOriginals,
        }),
      });
      const json = await response.json().catch(() => ({}));

      if (response.status === 401) {
        setAuthRequired(true);
        return;
      }
      if (!response.ok) {
        setError(messageForError(json.error ?? "unknown", json.message ?? json.reason));
        return;
      }

      const { matches: fresh } = json as MatchResponse;
      setMatches((prev) => {
        const next = { ...prev };
        for (const match of fresh) next[match.trackId] = match;
        return next;
      });
      setSelected((prev) => {
        const next = { ...prev };
        for (const match of fresh) {
          if (next[match.trackId] == null) next[match.trackId] = match.selectedVideoId;
        }
        return next;
      });
    } catch {
      setError(dict.errors.generic);
    } finally {
      setSearching(false);
    }
  }

  function reset() {
    setData(null);
    setTracks([]);
    setMatches({});
    setSelected({});
    setExcluded(new Set());
    setPlaylist(null);
    setProgress(null);
    setError(null);
    setAuthRequired(false);
  }

  function moveTrack(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= tracks.length) return;
    setTracks((prev) => {
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  async function createPlaylist() {
    if (!signedIn) {
      setAuthRequired(true);
      return;
    }

    const videoIds = Array.from(
      new Set(
        activeTracks
          .map((track) => selected[track.id])
          .filter((id): id is string => Boolean(id)),
      ),
    );

    if (videoIds.length === 0) {
      setError(dict.playlist.empty);
      return;
    }

    setCreating(true);
    setError(null);
    setSkipped(0);
    setProgress({ done: 0, total: videoIds.length });

    try {
      const createResponse = await fetch("/api/playlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, description, privacyStatus: privacy }),
      });

      if (createResponse.status === 401) {
        setAuthRequired(true);
        return;
      }
      const created = await createResponse.json().catch(() => ({}));
      if (!createResponse.ok) {
        setError(messageForError(created.error ?? "unknown", created.message ?? created.reason));
        return;
      }

      let done = 0;
      let skippedCount = 0;
      for (const group of chunk(videoIds, CHUNK_SIZE)) {
        const itemsResponse = await fetch("/api/playlist/items", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ playlistId: created.id, videoIds: group }),
        });
        const items = await itemsResponse.json().catch(() => ({}));
        if (!itemsResponse.ok) {
          setError(messageForError(items.error ?? "unknown", items.message ?? items.reason));
          setSkipped(skippedCount);
          setPlaylist(created as { id: string; url: string });
          return;
        }
        done += items.inserted ?? 0;
        skippedCount += items.skipped ?? 0;
        if (items.failures?.length) {
          console.warn("[playlist] skipped videos", items.failures);
        }
        setProgress({ done, total: videoIds.length });
      }

      setSkipped(skippedCount);
      setPlaylist(created as { id: string; url: string });
    } catch {
      setError(dict.errors.generic);
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <section className="text-center">
        <h1 className="text-2xl font-semibold sm:text-3xl">{dict.app.title}</h1>
        <p className="mx-auto mt-2 max-w-2xl text-sm text-muted">{dict.app.tagline}</p>
      </section>

      <form onSubmit={loadSetlist} className="card flex flex-col gap-4 p-4">
        <div>
          <label htmlFor="setlist-url" className="mb-1 block text-sm font-medium">
            {dict.form.urlLabel}
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="setlist-url"
              type="url"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              placeholder={dict.form.urlPlaceholder}
              disabled={loading || Boolean(data)}
              className="flex-1 rounded-md border border-border bg-surface-2 px-3 py-2 text-sm outline-none focus:border-accent disabled:opacity-60"
            />
            {data ? (
              <button
                type="button"
                onClick={reset}
                className="rounded-md border border-border px-4 py-2 text-sm hover:bg-surface-2"
              >
                {dict.actions.back}
              </button>
            ) : (
              <button
                type="submit"
                disabled={loading || !url.trim()}
                className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
              >
                {loading ? dict.form.loading : dict.form.load}
              </button>
            )}
          </div>
        </div>

        <div>
          <p className="mb-2 text-sm font-medium">{dict.options.title}</p>
          <OptionsPanel options={options} onChange={setOptions} disabled={Boolean(data)} />
        </div>

        {error ? (
          <p className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">
            {error}
          </p>
        ) : null}

        {authRequired ? (
          <p className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
            {dict.errors.unauthorized}{" "}
            <a className="underline" href={`/api/auth/login?next=/${locale}`}>
              {dict.header.login}
            </a>
          </p>
        ) : null}
      </form>

      {data ? (
        <>
          <section className="card p-4">
            <h2 className="text-lg font-semibold">{dict.setlist.heading}</h2>
            <p className="mt-1 text-sm text-muted">
              {data.setlist.artist} · {data.setlist.eventDate} ·{" "}
              {data.setlist.venue}
              {data.setlist.tour ? ` · ${data.setlist.tour}` : ""}
            </p>
            <p className="mt-1 text-xs text-muted">
              {activeTracks.length} {dict.setlist.songs}
              {data.skippedTapes > 0
                ? ` · ${data.skippedTapes} ${dict.setlist.skippedTapes}`
                : ""}
              {data.skippedMedleys > 0
                ? ` · ${data.skippedMedleys} ${dict.setlist.skippedMedleys}`
                : ""}
            </p>
            <div className="mt-3">
              <QuotaBanner quota={data.quota} capped={data.capped} />
            </div>
          </section>

          {tracks.length === 0 ? (
            <div className="card flex flex-col items-start gap-3 p-4 text-sm text-muted">
              <p className="font-medium text-foreground">{dict.setlist.empty}</p>
              <p>{dict.setlist.emptyHint}</p>
              <button
                type="button"
                onClick={() => requestSetlist(true)}
                disabled={loading}
                className="rounded-md border border-border px-4 py-2 text-sm text-foreground hover:bg-surface-2 disabled:opacity-50"
              >
                {loading ? dict.form.loading : dict.actions.retry}
              </button>
            </div>
          ) : (
            <>
          <section className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={searchAll}
              disabled={searching || activeTracks.length === 0}
              className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              {searching ? dict.actions.searching : dict.actions.search}
            </button>
            <p className="text-sm text-muted">
              {dict.match.summary
                .replace("{matched}", String(matchedCount))
                .replace("{total}", String(activeTracks.length))}
            </p>
          </section>

          <ul className="flex flex-col gap-2">
            {tracks.map((track, index) => (
              <TrackRow
                key={track.id}
                track={track}
                match={matches[track.id]}
                selectedVideoId={selected[track.id] ?? null}
                excluded={excluded.has(track.id)}
                searching={searching && !matches[track.id]}
                canMoveUp={index > 0}
                canMoveDown={index < tracks.length - 1}
                onSelect={(videoId) =>
                  setSelected((prev) => ({ ...prev, [track.id]: videoId }))
                }
                onToggleExclude={() =>
                  setExcluded((prev) => {
                    const next = new Set(prev);
                    if (next.has(track.id)) next.delete(track.id);
                    else next.add(track.id);
                    return next;
                  })
                }
                onMoveUp={() => moveTrack(index, -1)}
                onMoveDown={() => moveTrack(index, 1)}
              />
            ))}
          </ul>

          <section className="card flex flex-col gap-3 p-4">
            <div>
              <label htmlFor="playlist-title" className="mb-1 block text-sm font-medium">
                {dict.playlist.titleLabel}
              </label>
              <input
                id="playlist-title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder={dict.playlist.titlePlaceholder}
                className="w-full rounded-md border border-border bg-surface-2 px-3 py-2 text-sm outline-none focus:border-accent"
              />
            </div>

            <div>
              <label
                htmlFor="playlist-description"
                className="mb-1 block text-sm font-medium"
              >
                {dict.playlist.descriptionLabel}
              </label>
              <textarea
                id="playlist-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder={dict.playlist.descriptionPlaceholder}
                rows={2}
                className="w-full rounded-md border border-border bg-surface-2 px-3 py-2 text-sm outline-none focus:border-accent"
              />
            </div>

            <div>
              <label htmlFor="playlist-privacy" className="mb-1 block text-sm font-medium">
                {dict.privacy.label}
              </label>
              <select
                id="playlist-privacy"
                value={privacy}
                onChange={(event) =>
                  setPrivacy(event.target.value as typeof privacy)
                }
                className="rounded-md border border-border bg-surface-2 px-3 py-2 text-sm outline-none focus:border-accent"
              >
                <option value="private">{dict.privacy.private}</option>
                <option value="unlisted">{dict.privacy.unlisted}</option>
                <option value="public">{dict.privacy.public}</option>
              </select>
            </div>

            <button
              type="button"
              onClick={createPlaylist}
              disabled={creating || matchedCount === 0}
              className="self-start rounded-md bg-accent px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              {creating ? dict.actions.creating : dict.actions.create}
            </button>

            {progress ? (
              <p className="text-sm text-muted">
                {dict.playlist.inserting
                  .replace("{done}", String(progress.done))
                  .replace("{total}", String(progress.total))}
              </p>
            ) : null}

            {playlist ? (
              <div className="rounded-md border border-border bg-surface-2/40 p-3">
                <p className="text-sm font-medium">{dict.playlist.created}</p>
                <p className="mt-1 text-sm text-muted">
                  {dict.playlist.inserted.replace("{count}", String(progress?.done ?? 0))}
                </p>
                {skipped > 0 ? (
                  <p className="mt-1 text-sm text-amber-400">
                    {dict.playlist.skipped.replace("{count}", String(skipped))}
                  </p>
                ) : null}
                <a
                  href={playlist.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 inline-block text-sm text-accent underline"
                >
                  {dict.playlist.open}
                </a>
              </div>
            ) : null}
          </section>
            </>
          )}
        </>
      ) : null}
    </div>
  );
}
