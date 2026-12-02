import { apiEndpoints } from "@/config/api-endpoints";
import { invoicePreviewSchema } from "@/features/invoices/schemas";
import { apiClient } from "@/lib/api/client";
import { readJson, routeHandler } from "@/lib/api/route-handler";
import { readSessionCookies } from "@/lib/auth/cookies";
import { requireApiPermission } from "@/lib/auth/require-permission";
import type { InvoicePreview } from "@/types/domain";

/** Previews installment amounts/due dates. No database writes. */
export const POST = routeHandler(async (request) => {
  await requireApiPermission("invoice:create");

  const body = await readJson(request, invoicePreviewSchema);
  const { access } = await readSessionCookies();

  return apiClient.post<InvoicePreview>(apiEndpoints.invoices.preview, body, {
    token: access,
  });
});
