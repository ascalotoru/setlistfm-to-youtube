import { getAccessToken, getSession } from "@/lib/auth";
import { findMatches } from "@/lib/match";
import { clientIdentifier, enforceRateLimit } from "@/lib/ratelimit";
import { matchRequestSchema } from "@/lib/schemas";
import type { Track, TrackMatch } from "@/lib/types";
import { YouTubeError, searchYouTubeCached } from "@/lib/youtube";

const CONCURRENCY = 5;

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let index = 0;

  async function worker() {
    while (index < items.length) {
      const current = index;
      index += 1;
      results[current] = await fn(items[current]);
    }
  }

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

export async function POST(request: Request) {
  const ip = clientIdentifier(request);
  if (!(await enforceRateLimit("match", ip, 20, 60))) {
    return Response.json({ error: "rate_limited" }, { status: 429 });
  }

  const body = await request.json().catch(() => null);
  const parsed = matchRequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "invalid_request" }, { status: 400 });
  }

  let accessToken: string | undefined;
  if (!process.env.YOUTUBE_API_KEY) {
    const session = await getSession();
    if (!session) {
      return Response.json({ error: "unauthorized" }, { status: 401 });
    }
    try {
      accessToken = await getAccessToken(session);
    } catch {
      return Response.json({ error: "unauthorized" }, { status: 401 });
    }
  }

  try {
    const matches = await mapWithConcurrency<Track, TrackMatch>(
      parsed.data.tracks as Track[],
      CONCURRENCY,
      (track) =>
        findMatches(track, parsed.data.coverOriginals, (query) =>
          searchYouTubeCached(query, accessToken),
        ),
    );

    return Response.json({ matches });
  } catch (error) {
    if (error instanceof YouTubeError && error.status === 403) {
      return Response.json({ error: "quota" }, { status: 403 });
    }
    return Response.json({ error: "unknown" }, { status: 500 });
  }
}
