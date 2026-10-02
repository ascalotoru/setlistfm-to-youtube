import { EncryptJWT, jwtDecrypt } from "jose";
import { cookies } from "next/headers";
import { cache } from "./cache";
import type { SessionData, SessionUser } from "./types";

const SESSION_COOKIE = "syt_session";
const STATE_COOKIE = "syt_oauth_state";
const NEXT_COOKIE = "syt_next";
const SESSION_MAX_AGE = 60 * 60 * 24 * 30;

const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_USERINFO_URL = "https://www.googleapis.com/oauth2/v3/userinfo";

export const YOUTUBE_SCOPES = [
  "openid",
  "email",
  "profile",
  "https://www.googleapis.com/auth/youtube",
].join(" ");

function getSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("Falta AUTH_SECRET");
  return secret;
}

let cachedKey: Uint8Array | null = null;

async function getEncryptionKey(): Promise<Uint8Array> {
  if (cachedKey) return cachedKey;
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(getSecret()),
  );
  cachedKey = new Uint8Array(digest);
  return cachedKey;
}

export async function sealSession(data: SessionData): Promise<string> {
  const key = await getEncryptionKey();
  return new EncryptJWT({ ...data })
    .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .encrypt(key);
}

export async function unsealSession(token: string): Promise<SessionData | null> {
  try {
    const key = await getEncryptionKey();
    const { payload } = await jwtDecrypt(token, key);
    if (!payload.sub || !payload.refreshToken) return null;
    return {
      sub: String(payload.sub),
      name: String(payload.name ?? ""),
      email: String(payload.email ?? ""),
      picture: payload.picture ? String(payload.picture) : undefined,
      refreshToken: String(payload.refreshToken),
    };
  } catch {
    return null;
  }
}

export async function getSession(): Promise<SessionData | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return unsealSession(token);
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const session = await getSession();
  if (!session) return null;
  return {
    sub: session.sub,
    name: session.name,
    email: session.email,
    picture: session.picture,
  };
}

export async function setSessionCookie(data: SessionData): Promise<void> {
  const token = await sealSession(data);
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

export async function setStateCookie(state: string): Promise<void> {
  const store = await cookies();
  store.set(STATE_COOKIE, state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });
}

export async function readStateCookie(): Promise<string | null> {
  const store = await cookies();
  return store.get(STATE_COOKIE)?.value ?? null;
}

export async function clearStateCookie(): Promise<void> {
  const store = await cookies();
  store.delete(STATE_COOKIE);
}

export async function setNextCookie(next: string): Promise<void> {
  const store = await cookies();
  store.set(NEXT_COOKIE, next, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });
}

export async function readNextCookie(): Promise<string | null> {
  const store = await cookies();
  return store.get(NEXT_COOKIE)?.value ?? null;
}

export async function clearNextCookie(): Promise<void> {
  const store = await cookies();
  store.delete(NEXT_COOKIE);
}

export function buildAuthUrl(redirectUri: string, state: string): string {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID ?? "",
    redirect_uri: redirectUri,
    response_type: "code",
    scope: YOUTUBE_SCOPES,
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return `${GOOGLE_AUTH_URL}?${params.toString()}`;
}

interface TokenResponse {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  id_token?: string;
}

export async function exchangeCode(
  code: string,
  redirectUri: string,
): Promise<TokenResponse> {
  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`Intercambio de token falló (${response.status})`);
  }
  return (await response.json()) as TokenResponse;
}

export async function fetchUserInfo(accessToken: string): Promise<SessionUser> {
  const response = await fetch(GOOGLE_USERINFO_URL, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(`No se pudo obtener el perfil (${response.status})`);
  }
  const data = (await response.json()) as {
    sub: string;
    name?: string;
    email?: string;
    picture?: string;
  };
  return {
    sub: data.sub,
    name: data.name ?? data.email ?? "Usuario",
    email: data.email ?? "",
    picture: data.picture,
  };
}

async function refreshAccessToken(refreshToken: string): Promise<TokenResponse> {
  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: process.env.GOOGLE_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      grant_type: "refresh_token",
    }),
    cache: "no-store",
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Refresco de token falló (${response.status}): ${detail}`);
  }
  return (await response.json()) as TokenResponse;
}

export async function getAccessToken(session: SessionData): Promise<string> {
  const cacheKey = `yt:token:${session.sub}`;
  const cached = await cache.get<string>(cacheKey);
  if (cached) return cached;

  const tokens = await refreshAccessToken(session.refreshToken);
  const ttl = Math.max(60, tokens.expires_in - 120);
  await cache.set(cacheKey, tokens.access_token, ttl);
  return tokens.access_token;
}
