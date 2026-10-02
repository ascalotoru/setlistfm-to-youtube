import { getAccessToken, getSession } from "@/lib/auth";
import { clientIdentifier, enforceRateLimit } from "@/lib/ratelimit";
import { insertItemsSchema } from "@/lib/schemas";
import { insertPlaylistItems } from "@/lib/youtube";

export const maxDuration = 60;

export async function POST(request: Request) {
  const ip = clientIdentifier(request);
  if (!(await enforceRateLimit("playlist-items", ip, 40, 60))) {
    return Response.json({ error: "rate_limited" }, { status: 429 });
  }

  const session = await getSession();
  if (!session) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = insertItemsSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "invalid_request" }, { status: 400 });
  }

  try {
    const accessToken = await getAccessToken(session);
    const inserted = await insertPlaylistItems(
      accessToken,
      parsed.data.playlistId,
      parsed.data.videoIds,
    );
    return Response.json({ inserted });
  } catch {
    return Response.json({ error: "unknown" }, { status: 502 });
  }
}
