"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { formatJalaliDate } from "@/lib/format/date";
import { formatNumber, toPersianDigits } from "@/lib/format/number";
import type { Installment } from "@/types/domain";
import { installmentsApi } from "../client-api";

type CancelPaymentDialogProps = {
  installment: Installment;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

function customerName(installment: Installment): string {
  if (typeof installment.user === "string" || !installment.user) return "—";
  return (
    `${installment.user.name ?? ""} ${installment.user.lastName ?? ""}`.trim() || "—"
  );
}

/**
 * Reverts a paid installment to pending. The payment record (date, receipt,
 * description and waiver) is cleared and the receipt file is deleted, so the
 * dialog spells that out before the operator confirms.
 */
export function CancelPaymentDialog({
  installment,
  open,
  onOpenChange,
}: CancelPaymentDialogProps) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  async function handleCancelPayment() {
    setError(null);
    setPending(true);
    const result = await installmentsApi.revert(installment._id);
    setPending(false);

    if (!result.ok) {
      setError(result.message);
      return;
    }

    toast.success("پرداخت قسط لغو شد و قسط به حالت پرداخت‌نشده برگشت.");
    onOpenChange(false);
    router.refresh();
  }

  return (
    <dialog
      ref={dialogRef}
      onCancel={(event) => {
        event.preventDefault();
        if (!pending) onOpenChange(false);
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current && !pending) onOpenChange(false);
      }}
      className="m-auto w-[min(32rem,calc(100vw-2rem))] overflow-hidden rounded-card border border-line bg-surface p-0 whitespace-normal text-ink shadow-panel backdrop:bg-ink/40 backdrop:backdrop-blur-[2px]"
    >
      <div className="max-h-[min(85dvh,44rem)] overflow-y-auto p-6">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h2 className="text-base font-black text-ink">لغو پرداخت قسط</h2>
            <p className="text-xs leading-6 text-ink-muted">
              این عملیات ثبت پرداخت را برمی‌گرداند و قسط دوباره پرداخت‌نشده می‌شود.
            </p>
          </div>

          <Alert tone="error">
            با تأیید، تاریخ پرداخت، تصویر رسید، توضیحات پرداخت و بخشودگی این قسط پاک
            می‌شود و فایل رسید از سرور حذف می‌گردد. این کار قابل بازگشت نیست.
          </Alert>

          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-field bg-surface-sunken px-4 py-3 text-xs">
            <div className="flex flex-col gap-0.5">
              <dt className="text-[11px] text-ink-muted">مشتری</dt>
              <dd className="font-bold text-ink">{customerName(installment)}</dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-[11px] text-ink-muted">شماره قسط</dt>
              <dd className="font-bold text-ink">{toPersianDigits(installment.no)}</dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-[11px] text-ink-muted">سررسید</dt>
              <dd className="font-bold text-ink">
                {toPersianDigits(installment.dueDateJalaly)}
              </dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-[11px] text-ink-muted">تاریخ پرداخت</dt>
              <dd className="font-bold text-ink">
                {formatJalaliDate(installment.paidAt)}
              </dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-[11px] text-ink-muted">مبلغ قسط</dt>
              <dd className="font-bold tabular-nums">
                {formatNumber(installment.amountWithInterest)} تومان
              </dd>
            </div>
          </dl>

          {error ? <Alert tone="error">{error}</Alert> : null}
        </div>
      </div>

      <div className="sticky bottom-0 flex flex-wrap items-center justify-end gap-2 border-t border-line bg-surface-sunken px-6 py-4">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={pending}
          onClick={() => onOpenChange(false)}
        >
          انصراف
        </Button>
        <Button
          type="button"
          variant="danger"
          size="sm"
          isLoading={pending}
          onClick={() => void handleCancelPayment()}
        >
          تأیید و لغو پرداخت
        </Button>
      </div>
    </dialog>
  );
}
