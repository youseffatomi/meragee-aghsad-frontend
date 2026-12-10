import { bffEndpoints } from "@/config/api-endpoints";
import { messages } from "@/config/messages";
import { isGuestOnlyRoute, routes } from "@/config/routes";
import type { ActionResult } from "@/types/result";

/**
 * The browser's half of session renewal.
 *
 * `proxy.ts` renews on page requests, but a tab that stays open without
 * navigating — and every `fetch` the panel makes — never passes through it. Once
 * the short-lived access token lapses, those calls answer `401`. So this module
 * renews through the dedicated endpoint and replays the request: the user sees
 * one slightly slower response, never a sign-out and never a 401 dialog.
 *
 * Renewal is reactive rather than timed on purpose. The browser cannot read the
 * `httpOnly` token to know when it lapses, and a timer would hammer the endpoint
 * for a session nobody is using.
 *
 * Nothing here may be imported by server code.
 */

/**
 * One renewal at a time. A page that wakes up after a sleep can fire several
 * calls at once; without this they would all refresh and race for the cookie.
 */
let renewal: Promise<Response | null> | null = null;

function renewSession(): Promise<Response | null> {
  if (!renewal) {
    renewal = fetch(bffEndpoints.auth.refresh, { method: "POST", cache: "no-store" })
      // Offline is not a verdict on the session: let the caller show its own
      // connectivity error while the cookies stay where they are.
      .catch(() => null)
      .finally(() => {
        renewal = null;
      });
  }

  return renewal;
}

/** The login URL, remembering the page the session lapsed on. */
function loginUrl(): string {
  const { pathname, search } = window.location;

  if (isGuestOnlyRoute(pathname)) return routes.login;

  return `${routes.login}?next=${encodeURIComponent(`${pathname}${search}`)}`;
}

/**
 * A `fetch` to our own Route Handlers that survives an expired access token.
 *
 * Exactly one replay: the retry carries the renewed cookies, and a second `401`
 * is the caller's real answer rather than a reason to try again.
 */
export async function bffFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const response = await fetch(path, init);

  if (response.status !== 401) return response;

  const renewed = await renewSession();

  // The refresh endpoint never answered — a network failure, not an expired
  // session. Return the `401` so the caller can show its own copy.
  if (!renewed) return response;

  // The refresh token itself was refused: the session really is over.
  if (renewed.status >= 400 && renewed.status < 500) {
    window.location.replace(loginUrl());
    return response;
  }

  // A backend hiccup on the refresh endpoint is not a sign-out either.
  if (!renewed.ok) return response;

  return fetch(path, init);
}

function headersFor(init: RequestInit): Headers {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");

  if (init.body !== undefined && init.body !== null && !(init.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  return headers;
}

/**
 * The `ActionResult` flavour of `bffFetch`, which is the only failure shape a
 * client component has to handle.
 */
export async function requestAction<T>(
  path: string,
  init: RequestInit = {},
): Promise<ActionResult<T>> {
  try {
    const response = await bffFetch(path, { ...init, headers: headersFor(init) });
    const payload = (await response.json()) as ActionResult<T> | null;

    if (!payload || typeof payload.ok !== "boolean") {
      return { ok: false, message: messages.errors.unexpected, fieldErrors: [] };
    }

    return payload;
  } catch {
    return { ok: false, message: messages.errors.network, fieldErrors: [] };
  }
}
