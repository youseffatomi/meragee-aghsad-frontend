import { NextResponse, type NextRequest } from "next/server";

import { isGuestOnlyRoute, isPublicRoute, routes } from "@/config/routes";
import { ApiError } from "@/lib/api/errors";
import { refreshTokens } from "@/lib/auth/refresh";
import {
  SESSION_COOKIE_BASE,
  SESSION_COOKIES,
  sessionCookieMaxAge,
} from "@/lib/auth/session-cookie";
import { isTokenExpired } from "@/lib/auth/token";
import { safeInternalPath } from "@/lib/utils/safe-path";
import type { AuthTokens } from "@/types/auth";

/**
 * The edge of the application: every page request passes through here before
 * anything renders.
 *
 * Two jobs, and nothing else:
 *
 * 1. Decide whether the request may proceed at all. This is a *presence* check
 *    on the session cookie, not an authorisation check — the proxy cannot know
 *    what a role may open. Pages assert their own permission with
 *    `requirePermission`.
 * 2. Renew the session *before* it lapses. Refreshing here rather than after a
 *    401 means no Server Component ever renders with a dead token, and the user
 *    never sees a spurious "session expired" for a session that was fine.
 *
 * The refresh token is the real session; the access cookie is a short-lived
 * convenience whose browser lifetime ends exactly at its `exp`. "No access
 * cookie" is therefore the *normal* state of a healthy session between two
 * requests — not a reason to sign the user out. Only the backend can end a
 * session, and it does so by refusing the refresh token.
 */

/** Renew this long before `exp`, so a request in flight cannot arrive too late. */
const REFRESH_LEEWAY_SECONDS = 60;

type Renewal =
  /** The backend handed back a fresh pair. */
  | { status: "renewed"; tokens: AuthTokens }
  /** The backend looked at the refresh token and refused it: the session is over. */
  | { status: "expired" }
  /** We never got an answer — offline, timeout, a 5xx. Not a verdict. */
  | { status: "unknown" };

async function renew(refreshToken: string): Promise<Renewal> {
  try {
    return { status: "renewed", tokens: await refreshTokens(refreshToken) };
  } catch (error) {
    // A 4xx is a considered answer (`ERROR_TINVALID_TOKEN`, a deleted user, an
    // account no longer allowed in). Anything else might be a blip.
    const rejected =
      error instanceof ApiError && error.statusCode >= 400 && error.statusCode < 500;

    return { status: rejected ? "expired" : "unknown" };
  }
}

function loginUrl(request: NextRequest): URL {
  const url = new URL(routes.login, request.url);
  const { pathname, search } = request.nextUrl;

  // Remember where the user was headed, so login can send them back there.
  if (pathname !== "/" && !isPublicRoute(pathname)) {
    url.searchParams.set("next", `${pathname}${search}`);
  }

  return url;
}

/** Where a session that needed no sign-in should land: `?next=`, else home. */
function returnPath(request: NextRequest): string {
  return safeInternalPath(request.nextUrl.searchParams.get("next"), routes.dashboard);
}

/**
 * Forgets both cookies.
 *
 * `delete` has to repeat the path they were written with: without it the
 * browser treats the deletion as belonging to the *current* directory, and a
 * cookie stored with `Path=/` survives while the user keeps being told they are
 * signed out.
 */
function clearSessionCookies(response: NextResponse): NextResponse {
  for (const name of [SESSION_COOKIES.access, SESSION_COOKIES.refresh]) {
    response.cookies.delete({ name, path: SESSION_COOKIE_BASE.path });
  }

  return response;
}

function writeSessionCookies(response: NextResponse, tokens: AuthTokens): NextResponse {
  response.cookies.set(SESSION_COOKIES.access, tokens.access, {
    ...SESSION_COOKIE_BASE,
    maxAge: sessionCookieMaxAge(tokens.access),
  });

  response.cookies.set(SESSION_COOKIES.refresh, tokens.refresh, {
    ...SESSION_COOKIE_BASE,
    maxAge: sessionCookieMaxAge(tokens.refresh),
  });

  return response;
}

/**
 * Continues the request with a renewed pair.
 *
 * The cookies go onto the *request* before `next()` builds the response: Next
 * copies the request headers at that moment, and the render that follows reads
 * the token from them.
 */
function continueWithSession(request: NextRequest, tokens: AuthTokens): NextResponse {
  request.cookies.set(SESSION_COOKIES.access, tokens.access);
  request.cookies.set(SESSION_COOKIES.refresh, tokens.refresh);

  return writeSessionCookies(NextResponse.next({ request }), tokens);
}

function redirectToLogin(request: NextRequest, clearCookies = false): NextResponse {
  const response = NextResponse.redirect(loginUrl(request));

  return clearCookies ? clearSessionCookies(response) : response;
}

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;
  const access = request.cookies.get(SESSION_COOKIES.access)?.value ?? null;
  const refresh = request.cookies.get(SESSION_COOKIES.refresh)?.value ?? null;

  // The access token still has enough life left to carry this request.
  const usable = access !== null && !isTokenExpired(access, REFRESH_LEEWAY_SECONDS);

  // The public invoice link is meant to open without a session, and staff may
  // preview it. It is never renewed and never bounced.
  if (isPublicRoute(pathname) && !isGuestOnlyRoute(pathname)) {
    return NextResponse.next();
  }

  if (isGuestOnlyRoute(pathname)) {
    // A signed-in user has no reason to see the login form again.
    if (usable) return NextResponse.redirect(new URL(routes.dashboard, request.url));

    // No access token but a refresh token is a *live* session, so land the user
    // where they were going instead of asking for an OTP again.
    if (!refresh) return NextResponse.next();

    const renewal = await renew(refresh);

    if (renewal.status === "expired") {
      return clearSessionCookies(NextResponse.next());
    }

    if (renewal.status === "unknown") {
      // The backend is unreachable: show the form, but keep the refresh cookie
      // so the next visit can resume the session on its own.
      return NextResponse.next();
    }

    return writeSessionCookies(
      NextResponse.redirect(new URL(returnPath(request), request.url)),
      renewal.tokens,
    );
  }

  if (usable) return NextResponse.next();

  if (!refresh) {
    // Nothing left to renew with. The cookie the browser already dropped needs
    // no cleanup; a stale one still sitting there does.
    return redirectToLogin(request, access !== null);
  }

  const renewal = await renew(refresh);

  if (renewal.status === "renewed") {
    return continueWithSession(request, renewal.tokens);
  }

  if (renewal.status === "expired") {
    return redirectToLogin(request, true);
  }

  // The backend never answered. A token with life left can still carry this
  // request; a dead one cannot, so ask for a login but keep the refresh cookie
  // — the next page load will try again rather than demand a new OTP.
  return access !== null && !isTokenExpired(access)
    ? NextResponse.next({ request })
    : redirectToLogin(request);
}

export const config = {
  /**
   * Everything except API routes, Next's own assets, and any path with a file
   * extension (the logo, the avatar). Without this the guard would try to
   * redirect image requests to the login page.
   */
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
