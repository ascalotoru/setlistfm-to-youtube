# Setlist.fm → YouTube

Convierte cualquier setlist de [setlist.fm](https://www.setlist.fm) en una lista de reproducción de YouTube. Pegas la URL, revisas las coincidencias y creas la playlist en tu cuenta de Google.

Inspirado en [SetlistFmToSpotifyPlaylist](https://github.com/Selbi182/SetlistFmToSpotifyPlaylist), pero para YouTube.

## Stack

- **Next.js 16** (App Router, Turbopack) + React 19 + TypeScript
- **Tailwind CSS v4**
- **Auth.js manual**: OAuth 2.0 de Google (scope `youtube`) con cookie de sesión cifrada (JWE vía `jose`)
- **Upstash Redis** para caché de búsquedas/tokens y rate limiting (fallback en memoria en dev)
- **Vitest** para tests unitarios

## Cómo funciona

1. `POST /api/setlist` — parsea la URL, consulta la API de setlist.fm y normaliza las canciones aplicando las opciones.
2. `POST /api/match` — busca cada tema en YouTube (`search.list`), puntúa los resultados y devuelve los 3 mejores candidatos.
3. `POST /api/playlist` — crea la playlist (`playlists.insert`).
4. `POST /api/playlist/items` — añade los vídeos en lotes de 20 (`playlistItems.insert`), orquestado desde el cliente para evitar timeouts.

## Requisitos previos

### 1. API key de setlist.fm

Regístrate y solicita una key en <https://api.setlist.fm/docs/1.0/index.html>. Se envía en la cabecera `x-api-key`.

### 2. Google Cloud (OAuth + YouTube Data API)

1. Crea un proyecto en <https://console.cloud.google.com>.
2. Habilita **YouTube Data API v3** (APIs & Services → Library).
3. Configura la pantalla de consentimiento (OAuth consent screen). El scope `https://www.googleapis.com/auth/youtube` es **sensible**: mientras la app esté en modo *Testing* solo podrán usarla los usuarios de prueba que añadas. Para uso público hay que pasar la verificación de Google.
4. Crea credenciales **OAuth client ID** de tipo *Web application*.
5. Añade los redirect URIs autorizados:
   - `http://localhost:3000/api/auth/callback/google`
   - `https://<tu-dominio>/api/auth/callback/google`

### 3. Upstash Redis

Crea una base de datos gratuita en <https://console.upstash.com> y copia la `REST URL` y el `REST TOKEN`. Sin estas variables la app usa una caché en memoria (solo válida para desarrollo).

## Configuración local

```bash
cp .env.example .env.local
```

Rellena `.env.local`:

```bash
SETLISTFM_API_KEY=...
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
AUTH_SECRET=            # openssl rand -base64 32
NEXT_PUBLIC_APP_URL=http://localhost:3000
YOUTUBE_API_KEY=        # opcional; si falta se usa el token OAuth del usuario
UPSTASH_REDIS_REST_URL=...
UPSTASH_REDIS_REST_TOKEN=...
NEXT_PUBLIC_MAX_TRACKS=60
```

Instala y arranca:

```bash
npm install
npm run dev
```

Abre <http://localhost:3000>.

## Deploy en Vercel

1. Importa el repositorio en Vercel.
2. Añade todas las variables de `.env.example` en *Settings → Environment Variables*. En producción:
   - `NEXT_PUBLIC_APP_URL=https://<tu-dominio>`
   - añade `https://<tu-dominio>/api/auth/callback/google` a los redirect URIs de Google Cloud.
3. Deploy.

## Cuota de YouTube (importante)

La YouTube Data API v3 concede **10.000 unidades/día** por proyecto. Costes:

| Operación              | Unidades |
| ---------------------- | -------- |
| `search.list`          | 100      |
| `playlists.insert`     | 50       |
| `playlistItems.insert` | 50       |

Un setlist de 60 canciones consume ~9.050 unidades, cerca del límite diario. Medidas implementadas:

- **Caché global** de resultados de búsqueda en Redis (30 días) — ahorra búsquedas entre usuarios.
- **Aviso y límite** (`NEXT_PUBLIC_MAX_TRACKS`, por defecto 60): los temas sobrantes se descartan antes de gastar cuota.
- **Rate limiting** por IP en todos los endpoints.

Para más volumen, solicita un aumento de cuota en Google Cloud.

## Estructura

```
src/
  app/[locale]/            # UI (es/en) con root layout por locale
  app/api/
    auth/                  # login, callback, session, logout (OAuth Google)
    setlist/               # setlist.fm → tracks
    match/                 # tracks → candidatos de YouTube
    playlist/              # crear playlist
    playlist/items/        # insertar vídeos (lotes)
  components/              # SetlistConverter, TrackRow, OptionsPanel...
  i18n/                    # diccionarios es/en + provider
  lib/                     # auth, setlistfm, youtube, match, cache, quota...
  proxy.ts                 # redirección de locale (ex-middleware)
```

## Scripts

```bash
npm run dev        # desarrollo
npm run build      # build de producción
npm run lint       # ESLint
npm run typecheck  # tsc --noEmit
npm test           # Vitest
```

## Limitaciones

- La coincidencia de vídeos es heurística; revisa el preview antes de crear la playlist.
- Algunos vídeos pueden tener el embed o la reproducción restringidos por región.
- Si un usuario ya autorizó la app y no se guarda `refresh_token`, vuelve a conceder permiso (`prompt=consent` ya está forzado).

No afiliado a setlist.fm ni a YouTube.
