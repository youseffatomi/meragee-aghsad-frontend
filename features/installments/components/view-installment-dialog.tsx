"use client";

import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Lightbox } from "@/components/ui/lightbox";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { fileSrc } from "@/lib/files/url";
import { formatJalaliDate } from "@/lib/format/date";
import { formatNumber, toPersianDigits } from "@/lib/format/number";
import type { Installment } from "@/types/domain";
import { installmentsApi } from "../client-api";
import { InstallmentStatusBadge } from "./installment-status-badge";

type ViewInstallmentDialogProps = {
  installment: Installment;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canEditDescription?: boolean;
};

function customerName(installment: Installment): string {
  if (typeof installment.user === "string" || !installment.user) return "—";
  return (
    `${installment.user.name ?? ""} ${installment.user.lastName ?? ""}`.trim() || "—"
  );
}

function invoiceName(installment: Installment): string {
  if (typeof installment.invoiceId === "string" || !installment.invoiceId) return "—";
  return installment.invoiceId.name || "—";
}

function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-[11px] text-ink-muted">{label}</dt>
      <dd className="font-bold text-ink">{children}</dd>
    </div>
  );
}

/**
 * Read-only detail of a settled installment.
 *
 * The list row is a search projection, so the receipt and the payment note are
 * only guaranteed by `GET /installments/{id}`. The dialog fetches that endpoint
 * every time it opens instead of trusting the row.
 */
export function ViewInstallmentDialog({
  installment,
  open,
  onOpenChange,
  canEditDescription = false,
}: ViewInstallmentDialogProps) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [detail, setDetail] = useState<Installment | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [descriptionDraft, setDescriptionDraft] = useState("");
  const [savingDescription, setSavingDescription] = useState(false);
  const [descriptionError, setDescriptionError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    const timer = setTimeout(() => {
      setLoading(true);
      setError(null);
      setDetail(null);
      setDescriptionError(null);

      void installmentsApi.getOne(installment._id).then((result) => {
        if (cancelled) return;

        if (!result.ok) {
          setError(result.message);
        } else {
          setDetail(result.data);
          setDescriptionDraft(result.data.paymentDescription ?? "");
        }

        setLoading(false);
      });
    }, 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, installment._id]);

  const data = detail ?? installment;
  const receiptSrc = fileSrc(detail?.paymentReceipt);
  const description = detail?.paymentDescription?.trim();

  async function saveDescription() {
    const next = descriptionDraft.trim();
    setSavingDescription(true);
    setDescriptionError(null);
    const result = await installmentsApi.updatePaymentDescription(
      installment._id,
      next.length > 0 ? next : null,
    );
    setSavingDescription(false);

    if (!result.ok) {
      setDescriptionError(result.message);
      return;
    }

    setDetail(result.data);
    setDescriptionDraft(result.data.paymentDescription ?? "");
    toast.success("توضیحات پرداخت به‌روزرسانی شد.");
    router.refresh();
  }

  return (
    <>
      <dialog
        ref={dialogRef}
        onCancel={(event) => {
          event.preventDefault();
          onOpenChange(false);
        }}
        onClick={(event) => {
          if (event.target === dialogRef.current) onOpenChange(false);
        }}
        className="m-auto w-[min(34rem,calc(100vw-2rem))] rounded-card border border-line bg-surface p-0 whitespace-normal text-ink shadow-panel backdrop:bg-ink/40 backdrop:backdrop-blur-[2px]"
      >
        <div className="flex max-h-[85vh] flex-col gap-4 overflow-y-auto p-6">
          <div className="flex flex-col gap-1">
            <h2 className="text-base font-black text-ink">جزئیات پرداخت قسط</h2>
            <p className="text-xs leading-6 text-ink-muted">
              اطلاعات ثبت‌شده برای این قسط، همراه با رسید و توضیحات پرداخت.
            </p>
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-xs text-ink-muted">
              <Spinner />
              در حال دریافت اطلاعات…
            </div>
          ) : error ? (
            <Alert tone="error">{error}</Alert>
          ) : (
            <>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-field bg-surface-sunken px-4 py-3 text-xs">
                <DetailRow label="مشتری">{customerName(data)}</DetailRow>
                <DetailRow label="شماره قسط">{toPersianDigits(data.no)}</DetailRow>
                <DetailRow label="فاکتور">{invoiceName(data)}</DetailRow>
                <DetailRow label="وضعیت">
                  <InstallmentStatusBadge status={data.status} />
                </DetailRow>
                <DetailRow label="سررسید">
                  {toPersianDigits(data.dueDateJalaly)}
                </DetailRow>
                <DetailRow label="تاریخ پرداخت">
                  {formatJalaliDate(data.paidAt)}
                </DetailRow>
                <DetailRow label="مبلغ قسط">
                  {formatNumber(data.amountWithInterest)} تومان
                </DetailRow>
                <DetailRow label="مبلغ قابل پرداخت">
                  {formatNumber(data.payableAmount ?? data.amountWithInterest)} تومان
                </DetailRow>
                <DetailRow label="روزهای دیرکرد">
                  {toPersianDigits(data.daysOverdue ?? 0)} روز
                </DetailRow>
                <DetailRow label="جریمه دیرکرد">
                  <span className="text-danger-text">
                    {formatNumber(data.latePenalty ?? 0)} تومان
                  </span>
                </DetailRow>
                <DetailRow label="بخشودگی">
                  {toPersianDigits(data.waivedLateDays ?? 0)} روز
                </DetailRow>
              </dl>

              <div className="flex flex-col gap-1.5">
                <h3 className="text-sm font-bold text-ink">توضیحات پرداخت</h3>
                {canEditDescription ? (
                  <div className="flex flex-col gap-2">
                    <Field
                      id="payment-description-view"
                      label="توضیحات"
                      hint="فقط توضیحات قابل ویرایش است."
                    >
                      {(control) => (
                        <Textarea
                          {...control}
                          value={descriptionDraft}
                          maxLength={1000}
                          onChange={(e) => setDescriptionDraft(e.target.value)}
                          disabled={savingDescription}
                        />
                      )}
                    </Field>
                    {descriptionError ? (
                      <Alert tone="error">{descriptionError}</Alert>
                    ) : null}
                    <div>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        isLoading={savingDescription}
                        onClick={() => void saveDescription()}
                      >
                        ذخیره توضیحات
                      </Button>
                    </div>
                  </div>
                ) : (
                  <p className="rounded-field border border-line bg-surface px-4 py-3 text-xs leading-6 whitespace-pre-wrap text-ink">
                    {description || "—"}
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-1.5">
                <h3 className="text-sm font-bold text-ink">تصویر رسید پرداخت</h3>
                {receiptSrc ? (
                  <button
                    type="button"
                    onClick={() => setLightboxOpen(true)}
                    aria-label="نمایش اندازه کامل رسید پرداخت"
                    className="block w-full overflow-hidden rounded-field border border-line bg-surface-sunken transition-shadow hover:shadow-card focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:outline-none"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={receiptSrc}
                      alt="رسید پرداخت"
                      className="max-h-72 w-full object-contain"
                    />
                  </button>
                ) : (
                  <p className="rounded-field bg-surface-sunken px-4 py-3 text-xs text-ink-muted">
                    رسیدی برای این قسط ثبت نشده است.
                  </p>
                )}
              </div>
            </>
          )}
        </div>

        <div className="flex justify-end border-t border-line bg-surface-sunken px-6 py-4">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => onOpenChange(false)}
          >
            بستن
          </Button>
        </div>
      </dialog>

      <Lightbox
        open={lightboxOpen}
        onOpenChange={setLightboxOpen}
        src={receiptSrc}
        alt="رسید پرداخت"
      />
    </>
  );
}
