import { z } from "zod";

import { apiEndpoints } from "@/config/api-endpoints";
import { apiClient } from "@/lib/api/client";
import { readJson, routeHandler } from "@/lib/api/route-handler";
import { readSessionCookies } from "@/lib/auth/cookies";
import { requireApiPermission } from "@/lib/auth/require-permission";

const revertInstallmentSchema = z.object({
  installmentId: z.string().regex(/^[a-f0-9]{24}$/i, "شناسه قسط معتبر نیست."),
});

/** Reverts a paid installment back to pending (resets its payment record). */
export const POST = routeHandler(async (request) => {
  await requireApiPermission("installment:revert");

  const body = await readJson(request, revertInstallmentSchema);
  const { access } = await readSessionCookies();

  return apiClient.post<unknown>(apiEndpoints.installments.revert, body, {
    token: access,
  });
});