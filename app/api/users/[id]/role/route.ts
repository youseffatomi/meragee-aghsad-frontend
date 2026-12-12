import { apiEndpoints } from "@/config/api-endpoints";
import { messages } from "@/config/messages";
import { changeRoleSchema } from "@/features/users/schemas";
import { apiClient } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import { readJson, routeHandler } from "@/lib/api/route-handler";
import { readSessionCookies } from "@/lib/auth/cookies";
import { requireApiPermission } from "@/lib/auth/require-permission";
import type { User } from "@/types/domain";

type RouteContext = { params: Promise<{ id: string }> };

const OBJECT_ID = /^[a-f0-9]{24}$/i;

async function readId(context: RouteContext): Promise<string> {
  const { id } = await context.params;

  if (!OBJECT_ID.test(id)) {
    throw new ApiError({ message: messages.errors.notFound, statusCode: 404 });
  }

  return id;
}

/**
 * Changes a user's role.
 *
 * A role is not a profile field: it is a separate, confirmed action. The backend
 * reads the role from the database on every request, so the selected access is
 * in force from the next request on — no re-login required.
 */
export const PATCH = routeHandler(async (request, context: RouteContext) => {
  await requireApiPermission("users:change-role");

  const id = await readId(context);
  const body = await readJson(request, changeRoleSchema);
  const { access } = await readSessionCookies();

  return apiClient.patch<User>(apiEndpoints.users.changeRole(id), body, {
    token: access,
  });
});
