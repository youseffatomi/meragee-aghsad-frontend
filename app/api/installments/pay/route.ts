import { z } from "zod";

import { apiEndpoints } from "@/config/api-endpoints";
import { apiClient } from "@/lib/api/client";
import { readJson, routeHandler } from "@/lib/api/route-handler";
import { readSessionCookies } from "@/lib/auth/cookies";
import { requireApiPermission } from "@/lib/auth/require-permission";

const payInstallmentSchema = z.object({
  installmentId: z.string().regex(/^[a-f0-9]{24}$/i, "شناسه قسط معتبر نیست."),
  /** Jalali YYYY/MM/DD — empty/omitted means today. */
  paidAt: z
    .string()
    .regex(/^\d{4}\/\d{2}\/\d{2}$/, "تاریخ پرداخت معتبر نیست.")
    .optional(),
  paymentReceipt: z.string().min(1).nullable().optional(),
  paymentDescription: z.string().max(1000).nullable().optional(),
});

/** Marks an installment paid. Receipt and description are optional. */
export const POST = routeHandler(async (request) => {
  await requireApiPermission("installment:pay");

  const body = await readJson(request, payInstallmentSchema);
  const { access } = await readSessionCookies();

  return apiClient.post<unknown>(apiEndpoints.installments.pay, body, {
    token: access,
  });
});
