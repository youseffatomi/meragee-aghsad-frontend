import { apiEndpoints } from "@/config/api-endpoints";
import { messages } from "@/config/messages";
import { apiClient } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import { routeHandler } from "@/lib/api/route-handler";
import { readSessionCookies } from "@/lib/auth/cookies";
import { requireApiPermission } from "@/lib/auth/require-permission";
import type { ResendInvoiceSmsResult } from "@/types/domain";

type RouteContext = { params: Promise<{ id: string }> };

const OBJECT_ID = /^[a-f0-9]{24}$/i;

async function readId(context: RouteContext): Promise<string> {
  const { id } = await context.params;

  if (!OBJECT_ID.test(id)) {
    throw new ApiError({ message: messages.errors.notFound, statusCode: 404 });
  }

  return id;
}

/** Re-sends the invoice SMS link to the customer. */
export const POST = routeHandler(async (_request, context: RouteContext) => {
  await requireApiPermission("invoice:resend");

  const id = await readId(context);
  const { access } = await readSessionCookies();

  return apiClient.post<ResendInvoiceSmsResult>(
    apiEndpoints.invoices.resendSms(id),
    undefined,
    { token: access },
  );
});
