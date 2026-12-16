import { bffEndpoints } from "@/config/api-endpoints";
import { requestAction } from "@/lib/api/browser";
import type { Installment, InstallmentFinancials } from "@/types/domain";
import type { InstallmentCalculateInput } from "@/features/invoices/schemas";

export const installmentsApi = {
  calculate: (input: InstallmentCalculateInput, signal?: AbortSignal) =>
    requestAction<InstallmentFinancials>(bffEndpoints.installments.calculate, {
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
    requestAction<unknown>(bffEndpoints.installments.pay, {
      method: "POST",
      body: JSON.stringify(input),
    }),

  /** Reverts a paid installment to pending and clears its payment record. */
  revert: (installmentId: string) =>
    requestAction<Installment>(bffEndpoints.installments.revert, {
      method: "POST",
      body: JSON.stringify({ installmentId }),
    }),

  /** Reads one installment with its receipt and payment note. */
  getOne: (installmentId: string) =>
    requestAction<Installment>(bffEndpoints.installments.one(installmentId), {
      method: "GET",
    }),

  /** Updates only the payment description. Financial fields/receipt are immutable. */
  updatePaymentDescription: (installmentId: string, paymentDescription: string | null) =>
    requestAction<Installment>(bffEndpoints.installments.update(installmentId), {
      method: "PATCH",
      body: JSON.stringify({ paymentDescription }),
    }),
};
