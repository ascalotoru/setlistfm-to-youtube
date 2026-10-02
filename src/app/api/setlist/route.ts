import { cache, setlistCacheKey } from "@/lib/cache";
import { estimateQuota, getMaxTracks } from "@/lib/quota";
import { clientIdentifier, enforceRateLimit } from "@/lib/ratelimit";
import { setlistRequestSchema } from "@/lib/schemas";
import {
  SetlistfmError,
  fetchSetlist,
  normalizeSetlist,
  parseSetlistId,
} from "@/lib/setlistfm";
import type { RawSetlist } from "@/lib/types";

const SETLIST_TTL = 60 * 60 * 24 * 7;

async function getCachedSetlist(id: string): Promise<RawSetlist> {
  const key = setlistCacheKey(id);
  const cached = await cache.get<RawSetlist>(key);
  if (cached) return cached;

  const raw = await fetchSetlist(id);
  await cache.set(key, raw, SETLIST_TTL);
  return raw;
}

export async function POST(request: Request) {
  const ip = clientIdentifier(request);
  if (!(await enforceRateLimit("setlist", ip, 30, 60))) {
    return Response.json({ error: "rate_limited" }, { status: 429 });
  }

  const body = await request.json().catch(() => null);
  const parsed = setlistRequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "invalid_request" }, { status: 400 });
  }

  const id = parseSetlistId(parsed.data.url);
  if (!id) {
    return Response.json({ error: "invalid_url" }, { status: 400 });
  }

  try {
    const raw = await getCachedSetlist(id);
    const normalized = normalizeSetlist(raw, parsed.data.options);
    const quota = estimateQuota(normalized.tracks.length);
    const tracks = normalized.tracks.slice(0, getMaxTracks());

    return Response.json({
      setlist: normalized.setlist,
      tracks,
      skippedTapes: normalized.skippedTapes,
      skippedMedleys: normalized.skippedMedleys,
      quota,
      capped: quota.capped,
    });
  } catch (error) {
    if (error instanceof SetlistfmError) {
      const status = error.code === "not_found" ? 404 : error.code === "missing_api_key" ? 500 : 502;
      return Response.json({ error: error.code }, { status });
    }
    return Response.json({ error: "unknown" }, { status: 500 });
  }
}
