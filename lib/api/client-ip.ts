import "server-only";

import { isIP } from "node:net";

import { env } from "@/config/env";

/**
 * Headers that let the backend rate-limit the real visitor.
 *
 * ArvanCloud writes the visitor's address to `X-Real-IP` when it forwards the
 * request to this app. The browser never sets that value on the backend hop,
 * and the backend only trusts it when `X-BFF-Secret` matches, so a caller
 * cannot forge the IP by sending headers of its own.
 *
 * `X-Forwarded-For` is intentionally not read: it is a list, and its first
 * entry is client-controlled.
 */
export function bffForwardHeaders(request: Request): Record<string, string> {
  const headers: Record<string, string> = {
    "X-BFF-Secret": env.BFF_SHARED_SECRET,
  };

  const realIp = request.headers.get("x-real-ip")?.trim();

  if (realIp && isIP(realIp)) headers["X-Client-IP"] = realIp;

  return headers;
}
