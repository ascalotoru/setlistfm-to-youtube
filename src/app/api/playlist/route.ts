import { getAccessToken, getSession } from "@/lib/auth";
import { clientIdentifier, enforceRateLimit } from "@/lib/ratelimit";
import { createPlaylistSchema } from "@/lib/schemas";
import { createPlaylist, YouTubeError } from "@/lib/youtube";

export const maxDuration = 60;

export async function POST(request: Request) {
  const ip = clientIdentifier(request);
  if (!(await enforceRateLimit("playlist", ip, 10, 60))) {
    return Response.json({ error: "rate_limited" }, { status: 429 });
  }

  const session = await getSession();
  if (!session) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = createPlaylistSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "invalid_request" }, { status: 400 });
  }

  try {
    const accessToken = await getAccessToken(session);
    const playlist = await createPlaylist(accessToken, parsed.data);
    return Response.json(playlist);
  } catch (error) {
    if (error instanceof YouTubeError) {
      console.error("[playlist] YouTube error", error.status, error.reason, error.message);
      const code =
        error.reason === "quotaExceeded"
          ? "quota"
          : error.status === 401
            ? "unauthorized"
            : error.status === 403
              ? "youtube_forbidden"
              : "youtube_error";
      return Response.json(
        { error: code, reason: error.reason, message: error.message },
        { status: 502 },
      );
    }
    console.error("[playlist] unexpected error", error);
    return Response.json({ error: "unknown" }, { status: 502 });
  }
}
