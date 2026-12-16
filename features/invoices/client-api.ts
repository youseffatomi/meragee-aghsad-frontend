import { bffEndpoints } from "@/config/api-endpoints";
import { requestAction } from "@/lib/api/browser";
import type { Invoice, InvoicePreview } from "@/types/domain";
import type { CreateInvoiceInput, InvoicePreviewInput } from "./schemas";

export const invoicesApi = {
  preview: (input: InvoicePreviewInput, signal?: AbortSignal) =>
    requestAction<InvoicePreview>(bffEndpoints.invoices.preview, {
      method: "POST",
      body: JSON.stringify(input),
      signal,
    }),

  create: (input: CreateInvoiceInput) =>
    requestAction<Invoice>(bffEndpoints.invoices.create, {
      method: "POST",
      body: JSON.stringify(input),
    }),

  update: (id: string, input: CreateInvoiceInput) =>
    requestAction<Invoice>(bffEndpoints.invoices.update(id), {
      method: "PUT",
      body: JSON.stringify(input),
    }),


  remove: (id: string) =>
    requestAction<unknown>(bffEndpoints.invoices.remove(id), {
      method: "DELETE",
    }),
};
