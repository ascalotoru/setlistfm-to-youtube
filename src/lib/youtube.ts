import { cache, searchCacheKey } from "./cache";
import { normalizeText } from "./match";
import type { VideoCandidate } from "./types";

const YT_BASE = "https://www.googleapis.com/youtube/v3";
const SEARCH_TTL = 60 * 60 * 24 * 30;

export class YouTubeError extends Error {
  status: number;
  reason?: string;

  constructor(message: string, status: number, reason?: string) {
    super(message);
    this.name = "YouTubeError";
    this.status = status;
    this.reason = reason;
  }
}

async function toYouTubeError(
  response: Response,
  fallback: string,
): Promise<YouTubeError> {
  let reason: string | undefined;
  let message = fallback;
  try {
    const body = (await response.json()) as {
      error?: { message?: string; errors?: Array<{ reason?: string }> };
    };
    reason = body.error?.errors?.[0]?.reason;
    if (body.error?.message) message = body.error.message;
  } catch {
    // ignore parse errors
  }
  return new YouTubeError(message, response.status, reason);
}

function authHeaders(accessToken?: string): Record<string, string> {
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (apiKey) return {};
  if (accessToken) return { Authorization: `Bearer ${accessToken}` };
  return {};
}

async function searchYouTube(
  query: string,
  accessToken?: string,
): Promise<VideoCandidate[]> {
  const params = new URLSearchParams({
    part: "snippet",
    type: "video",
    maxResults: "5",
    q: query,
    videoEmbeddable: "true",
    videoSyndicated: "true",
  });

  const apiKey = process.env.YOUTUBE_API_KEY;
  if (apiKey) params.set("key", apiKey);

  const response = await fetch(`${YT_BASE}/search?${params.toString()}`, {
    headers: authHeaders(accessToken),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new YouTubeError(
      `YouTube search falló (${response.status})`,
      response.status,
    );
  }

  const data = (await response.json()) as {
    items?: Array<{
      id?: { videoId?: string };
      snippet?: {
        title?: string;
        channelTitle?: string;
        publishedAt?: string;
        thumbnails?: { medium?: { url?: string }; high?: { url?: string } };
      };
    }>;
  };

  return (data.items ?? [])
    .filter((item) => item.id?.videoId)
    .map((item) => ({
      videoId: item.id!.videoId!,
      title: item.snippet?.title ?? "",
      channelTitle: item.snippet?.channelTitle ?? "",
      thumbnail:
        item.snippet?.thumbnails?.medium?.url ??
        item.snippet?.thumbnails?.high?.url ??
        "",
      publishedAt: item.snippet?.publishedAt ?? "",
      score: 0,
    }));
}

export async function searchYouTubeCached(
  query: string,
  accessToken?: string,
): Promise<VideoCandidate[]> {
  const key = searchCacheKey(normalizeText(query));
  const cached = await cache.get<VideoCandidate[]>(key);
  if (cached) return cached;

  const results = await searchYouTube(query, accessToken);
  if (results.length > 0) {
    await cache.set(key, results, SEARCH_TTL);
  }
  return results;
}

export interface CreatePlaylistInput {
  title: string;
  description: string;
  privacyStatus: "private" | "public" | "unlisted";
}

export async function createPlaylist(
  accessToken: string,
  input: CreatePlaylistInput,
): Promise<{ id: string; url: string }> {
  const response = await fetch(`${YT_BASE}/playlists?part=snippet,status`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      snippet: { title: input.title, description: input.description },
      status: { privacyStatus: input.privacyStatus },
    }),
    cache: "no-store",
  });

  if (!response.ok) {
    throw await toYouTubeError(response, `No se pudo crear la playlist (${response.status})`);
  }

  const data = (await response.json()) as { id: string };
  return {
    id: data.id,
    url: `https://www.youtube.com/playlist?list=${data.id}`,
  };
}

export interface InsertResult {
  inserted: number;
  skipped: number;
  failures: Array<{ videoId: string; status: number; reason?: string }>;
}

const TRANSIENT_REASONS = new Set([
  "SERVICE_UNAVAILABLE",
  "backendError",
  "internalError",
  "rateLimitExceeded",
]);

export function isRetryable(status: number, reason?: string): boolean {
  if (status === 429 || status >= 500) return true;
  if (reason && TRANSIENT_REASONS.has(reason)) return true;
  return false;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function insertOne(
  accessToken: string,
  playlistId: string,
  videoId: string,
): Promise<{ ok: true } | { ok: false; status: number; reason?: string; message: string }> {
  const maxAttempts = 5;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const response = await fetch(`${YT_BASE}/playlistItems?part=snippet`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        snippet: {
          playlistId,
          resourceId: { kind: "youtube#video", videoId },
        },
      }),
      cache: "no-store",
    });

    if (response.ok) return { ok: true };

    const error = await toYouTubeError(
      response,
      `No se pudo insertar el vídeo (${response.status})`,
    );

    if (error.reason === "quotaExceeded") throw error;

    if (isRetryable(response.status, error.reason) && attempt < maxAttempts - 1) {
      const delay = 400 * 2 ** attempt + Math.floor(Math.random() * 250);
      console.warn(
        `[youtube] retry ${videoId} attempt=${attempt + 1} status=${response.status} reason=${error.reason ?? "?"} in ${delay}ms`,
      );
      await sleep(delay);
      continue;
    }

    return {
      ok: false,
      status: response.status,
      reason: error.reason,
      message: error.message,
    };
  }

  return { ok: false, status: 0, reason: "retries_exhausted", message: "retries exhausted" };
}

export async function insertPlaylistItems(
  accessToken: string,
  playlistId: string,
  videoIds: string[],
): Promise<InsertResult> {
  const queue = [...videoIds];
  let inserted = 0;
  let skipped = 0;
  const failures: InsertResult["failures"] = [];

  async function worker() {
    while (queue.length > 0) {
      const videoId = queue.shift();
      if (!videoId) return;

      const result = await insertOne(accessToken, playlistId, videoId);
      if (result.ok) {
        inserted += 1;
        continue;
      }

      skipped += 1;
      failures.push({
        videoId,
        status: result.status,
        reason: result.reason,
      });
      console.warn(
        `[youtube] skip ${videoId} status=${result.status} reason=${result.reason ?? "?"} ${result.message}`,
      );
    }
  }

  await Promise.all(Array.from({ length: 2 }, () => worker()));
  return { inserted, skipped, failures };
}
