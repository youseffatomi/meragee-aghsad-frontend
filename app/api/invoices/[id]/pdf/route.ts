import { NextResponse } from "next/server";

import { apiEndpoints } from "@/config/api-endpoints";
import { env } from "@/config/env";
import { messages } from "@/config/messages";
import { ApiError, toActionFailure } from "@/lib/api/errors";
import { readSessionCookies } from "@/lib/auth/cookies";
import { requireApiPermission } from "@/lib/auth/require-permission";
import { toAuthorizationHeader } from "@/lib/auth/token";

type RouteContext = { params: Promise<{ id: string }> };

const OBJECT_ID = /^[a-f0-9]{24}$/i;

/**
 * Streams the backend-generated invoice PDF through the BFF.
 *
 * A plain `<a href>` cannot carry the `httpOnly` access token, so the browser
 * downloads from here and this handler attaches the token on the server. The
 * PDF's own `Content-Type` and `Content-Disposition` are forwarded untouched;
 * failures keep the `ActionResult` JSON shape the download button expects.
 */
export async function GET(_request: Request, context: RouteContext) {
  try {
    await requireApiPermission("invoice:read");
  } catch (error) {
    const failure = toActionFailure(error);
    const status = error instanceof ApiError ? error.statusCode || 500 : 500;

    return NextResponse.json(failure, { status });
  }

  const { id } = await context.params;

  if (!OBJECT_ID.test(id)) {
    return NextResponse.json(
      toActionFailure(
        new ApiError({ message: messages.errors.notFound, statusCode: 404 }),
      ),
      { status: 404 },
    );
  }

  const { access } = await readSessionCookies();

  let response: Response;

  try {
    response = await fetch(`${env.API_BASE_URL}${apiEndpoints.invoices.pdf(id)}`, {
      headers: access ? { Authorization: toAuthorizationHeader(access) } : {},
      cache: "no-store",
    });
  } catch {
    return NextResponse.json(
      toActionFailure(
        new ApiError({ message: messages.errors.network, statusCode: 502 }),
      ),
      { status: 502 },
    );
  }

  if (!response.ok) {
    // The backend answers errors with its JSON envelope; pass the status and
    // body through so the button can show the same message as the rest of the app.
    const body = await response.text();

    return new NextResponse(body, {
      status: response.status,
      headers: {
        "Content-Type": response.headers.get("content-type") ?? "application/json",
      },
    });
  }

  const headers = new Headers();
  headers.set("Content-Type", response.headers.get("content-type") ?? "application/pdf");

  const disposition = response.headers.get("content-disposition");
  if (disposition) headers.set("Content-Disposition", disposition);
  headers.set("Cache-Control", "no-store");

  return new NextResponse(response.body, { status: 200, headers });
}
