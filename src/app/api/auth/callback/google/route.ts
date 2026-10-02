import { NextResponse, type NextRequest } from "next/server";
import {
  clearNextCookie,
  clearStateCookie,
  exchangeCode,
  fetchUserInfo,
  readNextCookie,
  readStateCookie,
  setSessionCookie,
} from "@/lib/auth";

export async function GET(request: NextRequest) {
  const origin = process.env.NEXT_PUBLIC_APP_URL ?? request.nextUrl.origin;
  const redirectUri = `${origin}/api/auth/callback/google`;

  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const oauthError = request.nextUrl.searchParams.get("error");
  const storedState = await readStateCookie();
  const next = (await readNextCookie()) ?? "/";

  await clearStateCookie();
  await clearNextCookie();

  if (oauthError || !code || !state || !storedState || state !== storedState) {
    return NextResponse.redirect(new URL(`/?auth=error`, origin));
  }

  try {
    const tokens = await exchangeCode(code, redirectUri);
    if (!tokens.refresh_token) {
      return NextResponse.redirect(new URL(`/?auth=no_refresh`, origin));
    }
    const user = await fetchUserInfo(tokens.access_token);
    await setSessionCookie({ ...user, refreshToken: tokens.refresh_token });
  } catch {
    return NextResponse.redirect(new URL(`/?auth=error`, origin));
  }

  return NextResponse.redirect(new URL(next, origin));
}
