import { bffEndpoints } from "@/config/api-endpoints";
import { messages } from "@/config/messages";
import type { Installment, InstallmentFinancials } from "@/types/domain";
import type { ActionResult } from "@/types/result";
import type { InstallmentCalculateInput } from "@/features/invoices/schemas";

async function request<T>(path: string, init: RequestInit): Promise<ActionResult<T>> {
  try {
    const response = await fetch(path, {
      ...init,
      headers: {
        Accept: "application/json",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...init.headers,
      },
    });

    const payload = (await response.json()) as ActionResult<T> | null;

    if (!payload || typeof payload.ok !== "boolean") {
      return { ok: false, message: messages.errors.unexpected, fieldErrors: [] };
    }

    return payload;
  } catch {
    return { ok: false, message: messages.errors.network, fieldErrors: [] };
  }
}

export const installmentsApi = {
  calculate: (input: InstallmentCalculateInput, signal?: AbortSignal) =>
    request<InstallmentFinancials>(bffEndpoints.installments.calculate, {
      method: "POST",
      body: JSON.stringify(input),
      signal,
    }),

  pay: (input: {
    installmentId: string;
    paidAt?: string;
    paymentReceipt?: string | null;
    paymentDescription?: string | null;
  }) =>
    request<unknown>(bffEndpoints.installments.pay, {
      method: "POST",
      body: JSON.stringify(input),
    }),

  /** Reads one installment with its receipt and payment note. */
  getOne: (installmentId: string) =>
    request<Installment>(bffEndpoints.installments.one(installmentId), {
      method: "GET",
    }),

  /** Updates only the payment description. Financial fields/receipt are immutable. */
  updatePaymentDescription: (installmentId: string, paymentDescription: string | null) =>
    request<Installment>(bffEndpoints.installments.update(installmentId), {
      method: "PATCH",
      body: JSON.stringify({ paymentDescription }),
    }),
};
