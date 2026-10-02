import { getAccessToken, getSession } from "@/lib/auth";
import { clientIdentifier, enforceRateLimit } from "@/lib/ratelimit";
import { createPlaylistSchema } from "@/lib/schemas";
import { createPlaylist } from "@/lib/youtube";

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
  } catch {
    return Response.json({ error: "unknown" }, { status: 502 });
  }
}
