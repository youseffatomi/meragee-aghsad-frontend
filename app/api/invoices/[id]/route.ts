import { apiEndpoints } from "@/config/api-endpoints";
import { messages } from "@/config/messages";
import { apiClient } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import { routeHandler } from "@/lib/api/route-handler";
import { readSessionCookies } from "@/lib/auth/cookies";
import { requireApiPermission } from "@/lib/auth/require-permission";

type RouteContext = { params: Promise<{ id: string }> };

const OBJECT_ID = /^[a-f0-9]{24}$/i;

async function readId(context: RouteContext): Promise<string> {
  const { id } = await context.params;

  if (!OBJECT_ID.test(id)) {
    throw new ApiError({ message: messages.errors.notFound, statusCode: 404 });
  }

  return id;
}

export const DELETE = routeHandler(async (_request, context: RouteContext) => {
  await requireApiPermission("invoice:delete");

  const id = await readId(context);
  const { access } = await readSessionCookies();

  return apiClient.delete<unknown>(apiEndpoints.invoices.remove(id), {
    token: access,
  });
});