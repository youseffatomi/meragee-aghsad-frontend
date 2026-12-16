import Link from "next/link";
import { CalendarDays, Eye, Phone } from "lucide-react";

import { EmptyState } from "@/components/ui/empty-state";
import { routes } from "@/config/routes";
import { digitsOnly, formatNumber, toPersianDigits } from "@/lib/format/number";
import { cn } from "@/lib/utils/cn";
import type { Installment } from "@/types/domain";
import { InstallmentStatusBadge } from "./installment-status-badge";
import { CancelPaymentButton } from "./cancel-payment-button";
import { PayInstallmentButton } from "./pay-installment-button";
import { ViewInstallmentButton } from "./view-installment-button";

function customerName(installment: Installment): string {
  if (typeof installment.user === "string" || !installment.user) return "—";
  return (
    `${installment.user.name ?? ""} ${installment.user.lastName ?? ""}`.trim() || "—"
  );
}

function customerPhone(installment: Installment): string | null {
  if (typeof installment.user === "string" || !installment.user) return null;
  return installment.user.phoneNumbers?.primary ?? null;
}

function invoiceName(installment: Installment): string {
  if (typeof installment.invoiceId === "string" || !installment.invoiceId) return "—";
  return installment.invoiceId.name || "—";
}

function invoiceId(installment: Installment): string | null {
  if (typeof installment.invoiceId === "string") return installment.invoiceId || null;
  return installment.invoiceId?._id ?? null;
}

/** The names of every product carried by the invoice this installment belongs to. */
function productNames(installment: Installment): string[] {
  if (typeof installment.invoiceId === "string" || !installment.invoiceId) return [];

  return (installment.invoiceId.products ?? [])
    .map((product) => product.name)
    .filter(Boolean);
}

/** The invoice name as a chip, linked to its detail page when the id is available. */
function InvoiceLink({ installment }: { installment: Installment }) {
  const id = invoiceId(installment);
  const name = invoiceName(installment);

  const chip =
    "inline-block max-w-full truncate rounded-full border border-line bg-surface px-3 py-1 text-[11px] font-medium tabular-nums text-ink";

  if (!id || name === "—") return <span className={chip}>{name}</span>;

  return (
    <Link
      href={routes.invoices.one(id)}
      aria-label={`مشاهده فاکتور ${name}`}
      className={cn(
        chip,
        "transition-colors hover:border-brand-300 hover:bg-brand-tint hover:text-brand-text focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:outline-none",
      )}
    >
      {name}
    </Link>
  );
}

const ACTION_CLASS =
  "inline-flex size-8 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-ink-muted transition-colors hover:bg-surface-sunken hover:text-ink focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:outline-none";

/** The explicit call to action that opens the whole invoice. */
function InvoiceButton({ installment }: { installment: Installment }) {
  const id = invoiceId(installment);
  const name = invoiceName(installment);

  if (!id) return null;

  return (
    <Link
      href={routes.invoices.one(id)}
      aria-label={`مشاهده فاکتور ${name}`}
      title="مشاهده فاکتور"
      className={ACTION_CLASS}
    >
      <Eye className="size-4" aria-hidden="true" />
    </Link>
  );
}

type InstallmentsTableProps = {
  installments: Installment[];
  canPay: boolean;
  canView: boolean;
  canRevert: boolean;
  emptyMessage?: string;
};

/**
 * The full installment feed.
 *
 * The first seven columns are the operator's daily checklist — number, customer,
 * phone, amount, delay, penalty and what is actually payable — followed by the
 * remaining invoice context (due date, products, invoice, status) and actions.
 *
 * Below `xl` the table keeps every column and scrolls horizontally inside the
 * card; crushing twelve columns into a phone width would be unreadable.
 */
export function InstallmentsTable({
  installments,
  canPay,
  canView,
  canRevert,
  emptyMessage = "قسطی با این فیلترها پیدا نشد.",
}: InstallmentsTableProps) {
  if (installments.length === 0) {
    return (
      <EmptyState
        icon={<CalendarDays className="size-5" aria-hidden="true" />}
        title="قسطی پیدا نشد"
        description={emptyMessage}
      />
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[80rem] border-collapse text-xs">
        <thead>
          <tr className="text-ink-muted">
            <th scope="col" className="pb-3 text-center font-medium whitespace-nowrap">
              شماره قسط
            </th>
            <th scope="col" className="pb-3 text-center font-medium whitespace-nowrap">
              اسم و فامیل
            </th>
            <th scope="col" className="pb-3 text-center font-medium whitespace-nowrap">
              شماره تماس
            </th>
            <th scope="col" className="pb-3 text-center font-medium whitespace-nowrap">
              مبلغ قسط
            </th>
            <th scope="col" className="pb-3 text-center font-medium whitespace-nowrap">
              روز های عقب افتاده
            </th>
            <th scope="col" className="pb-3 text-center font-medium whitespace-nowrap">
              میزان جریمه
            </th>
            <th scope="col" className="pb-3 text-center font-medium whitespace-nowrap">
              قابل پرداخت
            </th>
            <th scope="col" className="pb-3 text-center font-medium whitespace-nowrap">
              سررسید
            </th>
            <th scope="col" className="pb-3 text-center font-medium whitespace-nowrap">
              محصولات
            </th>
            <th scope="col" className="pb-3 text-center font-medium whitespace-nowrap">
              فاکتور
            </th>
            <th scope="col" className="pb-3 text-center font-medium whitespace-nowrap">
              وضعیت
            </th>
            <th scope="col" className="pb-3 text-center font-medium whitespace-nowrap">
              عملیات
            </th>
          </tr>
        </thead>

        <tbody>
          {installments.map((installment) => {
            const phone = customerPhone(installment);
            const payable = installment.payableAmount ?? installment.amountWithInterest;
            const canPayThis = canPay && installment.status !== "paid";
            const canRevertThis = canRevert && installment.status === "paid";
            const daysOverdue = installment.daysOverdue ?? 0;
            const waivedDays = installment.waivedLateDays ?? 0;
            const latePenalty = installment.latePenalty ?? 0;
            const products = productNames(installment);

            return (
              <tr key={installment._id} className="border-t border-line">
                <td className="py-3 pe-3 font-bold whitespace-nowrap text-ink tabular-nums">
                  قسط {toPersianDigits(installment.no)}
                </td>

                <td className="py-3 pe-3 font-bold whitespace-nowrap text-ink">
                  {customerName(installment)}
                </td>

                <td className="py-3 pe-3 whitespace-nowrap">
                  {phone ? (
                    <a
                      href={`tel:${digitsOnly(phone)}`}
                      aria-label={`تماس با ${customerName(installment)}`}
                      className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2 py-1 text-ink tabular-nums transition-colors hover:border-brand-300 hover:bg-brand-tint hover:text-brand-text focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:outline-none"
                    >
                      <Phone className="size-3.5" aria-hidden="true" />
                      <span dir="ltr">{toPersianDigits(phone)}</span>
                    </a>
                  ) : (
                    <span className="text-ink-muted">—</span>
                  )}
                </td>

                <td className="py-3 pe-3 whitespace-nowrap text-ink tabular-nums">
                  {formatNumber(installment.amountWithInterest)}{" "}
                  <span className="text-ink-muted">تومان</span>
                </td>

                <td className="py-3 pe-3 whitespace-nowrap">
                  <DelayCell daysOverdue={daysOverdue} waivedDays={waivedDays} />
                </td>

                <td
                  className={cn(
                    "py-3 pe-3 whitespace-nowrap tabular-nums",
                    latePenalty > 0 ? "text-danger-text" : "text-ink-muted",
                  )}
                >
                  {latePenalty > 0 ? (
                    <>
                      {formatNumber(latePenalty)}{" "}
                      <span className="text-ink-muted">تومان</span>
                    </>
                  ) : (
                    "—"
                  )}
                </td>

                <td className="py-3 pe-3 font-bold whitespace-nowrap text-ink tabular-nums">
                  {formatNumber(payable)}{" "}
                  <span className="font-normal text-ink-muted">تومان</span>
                </td>

                <td className="py-3 pe-3 whitespace-nowrap text-ink-muted tabular-nums">
                  {toPersianDigits(installment.dueDateJalaly)}
                </td>

                <td className="max-w-[14rem] py-3 pe-3">
                  {products.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {products.map((name, index) => (
                        <span
                          key={`${name}-${index}`}
                          className="inline-flex max-w-full items-center rounded-full bg-surface-sunken px-2 py-0.5 text-[11px] text-ink"
                        >
                          <span className="truncate">{name}</span>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className="text-ink-muted">—</span>
                  )}
                </td>

                <td className="max-w-[14rem] py-3 pe-3 whitespace-nowrap">
                  <InvoiceLink installment={installment} />
                </td>

                <td className="py-3 pe-3 whitespace-nowrap">
                  <InstallmentStatusBadge status={installment.status} />
                </td>

                <td className="py-3 whitespace-nowrap">
                  <div className="flex items-center gap-1.5">
                    {canPayThis ? (
                      <PayInstallmentButton
                        installment={installment}
                        variant="primary"
                        size="sm"
                      />
                    ) : null}
                    {canView && installment.status === "paid" ? (
                      <ViewInstallmentButton
                        installment={installment}
                        canEditDescription={canPay}
                      />
                    ) : null}
                    {canRevertThis ? (
                      <CancelPaymentButton installment={installment} />
                    ) : null}
                    <InvoiceButton installment={installment} />
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/**
 * The lateness cell: days overdue with any forgiven days beside them. Both are
 * absent until the installment is actually late.
 */
function DelayCell({
  daysOverdue,
  waivedDays,
}: {
  daysOverdue: number;
  waivedDays: number;
}) {
  if (daysOverdue <= 0 && waivedDays <= 0) {
    return <span className="text-ink-muted">—</span>;
  }

  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {daysOverdue > 0 ? (
        <span className="font-medium text-danger-text tabular-nums">
          {toPersianDigits(daysOverdue)} روز
        </span>
      ) : null}

      {waivedDays > 0 ? (
        <span className="rounded-full bg-brand-tint px-2 py-0.5 text-[11px] text-brand-text">
          بخشودگی {toPersianDigits(waivedDays)} روز
        </span>
      ) : null}
    </span>
  );
}
