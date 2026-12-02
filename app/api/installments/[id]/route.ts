import { z } from "zod";

import { apiEndpoints } from "@/config/api-endpoints";
import { messages } from "@/config/messages";
import { apiClient } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import { readJson, routeHandler } from "@/lib/api/route-handler";
import { readSessionCookies } from "@/lib/auth/cookies";
import { requireApiPermission } from "@/lib/auth/require-permission";
import type { Installment } from "@/types/domain";

type RouteContext = { params: Promise<{ id: string }> };

const OBJECT_ID = /^[a-f0-9]{24}$/i;

/** Only paymentDescription is editable after invoice creation. */
const updateInstallmentSchema = z
  .object({
    paymentDescription: z.string().trim().max(1000).nullable(),
  })
  .strict();

async function readId(context: RouteContext): Promise<string> {
  const { id } = await context.params;

  if (!OBJECT_ID.test(id)) {
    throw new ApiError({ message: messages.errors.notFound, statusCode: 404 });
  }

  return id;
}

/** Reads the full detail of one installment, including its receipt and note. */
export const GET = routeHandler(async (_request, context: RouteContext) => {
  await requireApiPermission("installment:read");

  const id = await readId(context);
  const { access } = await readSessionCookies();

  return apiClient.get<Installment>(apiEndpoints.installments.one(id), {
    token: access,
  });
});

/** Updates only the payment description. Financial fields/receipt are immutable here. */
export const PATCH = routeHandler(async (request, context: RouteContext) => {
  await requireApiPermission("installment:pay");

  const id = await readId(context);
  const body = await readJson(request, updateInstallmentSchema);
  const { access } = await readSessionCookies();

  return apiClient.patch<Installment>(apiEndpoints.installments.update(id), body, {
    token: access,
  });
});
