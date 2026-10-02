import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { buildAuthUrl, setNextCookie, setStateCookie } from "@/lib/auth";

export function GET(request: NextRequest) {
  return handle(request);
}

async function handle(request: NextRequest) {
  const origin = process.env.NEXT_PUBLIC_APP_URL ?? request.nextUrl.origin;
  const redirectUri = `${origin}/api/auth/callback/google`;

  const requestedNext = request.nextUrl.searchParams.get("next") ?? "/";
  const next = requestedNext.startsWith("/") && !requestedNext.startsWith("//")
    ? requestedNext
    : "/";

  const state = randomBytes(16).toString("hex");
  await setStateCookie(state);
  await setNextCookie(next);

  return NextResponse.redirect(buildAuthUrl(redirectUri, state));
}
