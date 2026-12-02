import { bffEndpoints } from "@/config/api-endpoints";
import { messages } from "@/config/messages";
import type { ActionResult } from "@/types/result";
import type { Invoice, InvoicePreview, ResendInvoiceSmsResult } from "@/types/domain";
import type { CreateInvoiceInput, InvoicePreviewInput } from "./schemas";

async function request<T>(path: string, init: RequestInit): Promise<ActionResult<T>> {
  try {
    const response = await fetch(path, {
      ...init,
      headers: {
        Accept: "application/json",
        ...(init.body && !(init.body instanceof FormData)
          ? { "Content-Type": "application/json" }
          : {}),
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

export const invoicesApi = {
  preview: (input: InvoicePreviewInput, signal?: AbortSignal) =>
    request<InvoicePreview>(bffEndpoints.invoices.preview, {
      method: "POST",
      body: JSON.stringify(input),
      signal,
    }),

  create: (input: CreateInvoiceInput) =>
    request<Invoice>(bffEndpoints.invoices.create, {
      method: "POST",
      body: JSON.stringify(input),
    }),

  resendSms: (id: string) =>
    request<ResendInvoiceSmsResult>(bffEndpoints.invoices.resendSms(id), {
      method: "POST",
    }),
};
