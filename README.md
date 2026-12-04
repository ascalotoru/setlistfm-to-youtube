# Setlist.fm → YouTube

Turn any [setlist.fm](https://www.setlist.fm) setlist into a YouTube playlist. Paste the URL, review the matches, and create the playlist on your Google account.

Inspired by [SetlistFmToSpotifyPlaylist](https://github.com/Selbi182/SetlistFmToSpotifyPlaylist), but for YouTube.

## Stack

- **Next.js 16** (App Router, Turbopack) + React 19 + TypeScript
- **Tailwind CSS v4**
- **Manual OAuth 2.0** with Google (`youtube` scope), session stored in an encrypted JWE cookie via `jose`
- **Upstash Redis** for search/token caching and rate limiting (in-memory fallback in dev)
- **Vitest** for unit tests

## How it works

1. `POST /api/setlist` — parses the URL, queries the setlist.fm API, and normalizes the songs applying the options.
2. `POST /api/match` — searches each track on YouTube (`search.list`), scores the results, and returns the top 3 candidates.
3. `POST /api/playlist` — creates the playlist (`playlists.insert`).
4. `POST /api/playlist/items` — adds the videos in batches of 10 (`playlistItems.insert`), orchestrated from the client to avoid serverless timeouts. Transient YouTube errors are retried with exponential backoff.

## Prerequisites

### 1. setlist.fm API key

Sign up and request a key at <https://api.setlist.fm/docs/1.0/index.html>. It is sent in the `x-api-key` header.

### 2. Google Cloud (OAuth + YouTube Data API)

1. Create a project at <https://console.cloud.google.com>.
2. Enable **YouTube Data API v3** (APIs & Services → Library).
3. Configure the OAuth consent screen. The `https://www.googleapis.com/auth/youtube` scope is **sensitive**: while the app is in *Testing* mode only the test users you add can use it. Public use requires Google verification.
4. Create **OAuth client ID** credentials of type *Web application*.
5. Add the authorized redirect URIs:
   - `http://localhost:3000/api/auth/callback/google`
   - `https://<your-domain>/api/auth/callback/google`

### 3. Upstash Redis

Create a free database at <https://console.upstash.com> and copy the `REST URL` and `REST TOKEN`. Without these variables the app uses an in-memory cache (development only).

On Vercel, install the Upstash integration instead of setting these by hand: it injects `KV_REST_API_URL` and `KV_REST_API_TOKEN`, which the app reads with priority over the `UPSTASH_*` names.

## Local setup

```bash
cp .env.example .env.local
```

Fill in `.env.local`:

```bash
SETLISTFM_API_KEY=...
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
AUTH_SECRET=            # openssl rand -base64 32
NEXT_PUBLIC_APP_URL=http://localhost:3000
YOUTUBE_API_KEY=        # optional; falls back to the user's OAuth token
UPSTASH_REDIS_REST_URL=...
UPSTASH_REDIS_REST_TOKEN=...
NEXT_PUBLIC_MAX_TRACKS=60
```

Install and run:

```bash
npm install
npm run dev
```

Open <http://localhost:3000>.

## Deploying to Vercel

1. Import the repository into Vercel.
2. Add all the variables from `.env.example` under *Settings → Environment Variables*. In production:
   - `NEXT_PUBLIC_APP_URL=https://<your-domain>`
   - add `https://<your-domain>/api/auth/callback/google` to the Google Cloud authorized redirect URIs.
3. Deploy.

## YouTube quota (important)

The YouTube Data API v3 grants **10,000 units/day** per project. Costs:

| Operation              | Units |
| ---------------------- | ----- |
| `search.list`          | 100   |
| `playlists.insert`     | 50    |
| `playlistItems.insert` | 50    |

A 60-song setlist consumes ~9,050 units, close to the daily limit. Safeguards in place:

- **Global search cache** in Redis (30 days) — saves searches across users.
- **Warning and limit** (`NEXT_PUBLIC_MAX_TRACKS`, default 60): extra tracks are dropped before spending quota.
- **Rate limiting** per IP on every endpoint.

For more volume, request a quota increase in Google Cloud.

## Project structure

```
src/
  app/[locale]/            # UI (es/en) with a root layout per locale
  app/api/
    auth/                  # login, callback, session, logout (Google OAuth)
    setlist/               # setlist.fm → tracks
    match/                 # tracks → YouTube candidates
    playlist/              # create playlist
    playlist/items/        # insert videos (batches)
  components/              # SetlistConverter, TrackRow, OptionsPanel...
  i18n/                    # es/en dictionaries + provider
  lib/                     # auth, setlistfm, youtube, match, cache, quota...
  proxy.ts                 # locale redirect (former middleware)
```

## Scripts

```bash
npm run dev        # development
npm run build      # production build
npm run lint       # ESLint
npm run typecheck  # tsc --noEmit
npm test           # Vitest
```

## Limitations

- Video matching is heuristic; review the preview before creating the playlist.
- Some videos may have embedding or playback restricted by region.
- If a user already authorized the app without a stored `refresh_token`, they must grant permission again (`prompt=consent` is already forced).

Not affiliated with setlist.fm or YouTube.

## License

Licensed under the [GNU Affero General Public License v3.0 or later](LICENSE) (AGPL-3.0-or-later).

Because AGPL section 13 requires offering the source to users interacting with the app over a network, the UI footer links back to this repository.
