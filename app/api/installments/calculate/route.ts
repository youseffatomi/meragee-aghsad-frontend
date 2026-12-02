import { apiEndpoints } from "@/config/api-endpoints";
import { installmentCalculateSchema } from "@/features/invoices/schemas";
import { apiClient } from "@/lib/api/client";
import { readJson, routeHandler } from "@/lib/api/route-handler";
import { readSessionCookies } from "@/lib/auth/cookies";
import { requireApiPermission } from "@/lib/auth/require-permission";
import type { InstallmentFinancials } from "@/types/domain";

/** Calculates installment financials. Stateless, no database writes. */
export const POST = routeHandler(async (request) => {
  await requireApiPermission("invoice:create");

  const body = await readJson(request, installmentCalculateSchema);
  const { access } = await readSessionCookies();

  return apiClient.post<InstallmentFinancials>(
    apiEndpoints.installments.calculate,
    body,
    { token: access },
  );
});
