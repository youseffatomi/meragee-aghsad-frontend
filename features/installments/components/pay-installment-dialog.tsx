"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { ImageUploader } from "@/components/ui/image-uploader";
import { Spinner } from "@/components/ui/spinner";
import { Input } from "@/components/ui/input";
import { JalaliDatePicker } from "@/components/ui/date-picker";
import { Textarea } from "@/components/ui/textarea";
import {
  isoToJalaliInput,
  jalaliInputToIso,
  todayJalaliInput,
} from "@/lib/date/range";
import { digitsOnly, formatNumber, toPersianDigits } from "@/lib/format/number";
import type { Installment, InstallmentFinancials } from "@/types/domain";
import { installmentsApi } from "../client-api";

type PayInstallmentDialogProps = {
  installment: Installment;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

function customerName(installment: Installment): string {
  if (typeof installment.user === "string" || !installment.user) return "—";
  return (
    `${installment.user.name ?? ""} ${installment.user.lastName ?? ""}`.trim() ||
    "—"
  );
}

/** Registers payment for an installment. Receipt and paidAt are optional. */
export function PayInstallmentDialog({
  installment,
  open,
  onOpenChange,
}: PayInstallmentDialogProps) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [receipt, setReceipt] = useState<string[]>([]);
  const [description, setDescription] = useState("");
  const [paidAt, setPaidAt] = useState("");
  const [waiverInput, setWaiverInput] = useState(() =>
    installment.waivedLateDays ? String(installment.waivedLateDays) : "",
  );
  const [preview, setPreview] = useState<InstallmentFinancials | null>(null);
  const [waiverError, setWaiverError] = useState<string | null>(null);
  const [calculating, setCalculating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const calcReq = useRef(0);
  const [portalTarget, setPortalTarget] = useState<HTMLDivElement | null>(null);

  const today = todayJalaliInput();
  const daysOverdue = preview?.daysOverdue ?? installment.daysOverdue ?? 0;
  const latePenalty = preview?.latePenalty ?? installment.latePenalty ?? 0;
  const payableAmount =
    preview?.payableAmount ??
    installment.payableAmount ??
    installment.amountWithInterest;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const raw = waiverInput.trim();
    const value = raw === "" ? undefined : Number(raw);
    if (value !== undefined && (!Number.isInteger(value) || value < 0)) return;
    if (paidAt && paidAt > today) return;

    const reqId = ++calcReq.current;
    const timer = setTimeout(() => {
      setCalculating(true);
      setWaiverError(null);
      void installmentsApi
        .calculate({
          amountWithInterest: installment.amountWithInterest,
          dueDate: installment.dueDateJalaly,
          paidAt: paidAt || undefined,
          waivedLateDays: value,
        })
        .then((result) => {
          if (reqId !== calcReq.current) return;
          setCalculating(false);
          if (!result.ok) {
            setWaiverError(result.message);
            return;
          }
          if (value !== undefined && value > result.data.daysOverdue) {
            setWaiverError(
              `بخشودگی نمی‌تواند بیشتر از ${toPersianDigits(result.data.daysOverdue)} روز دیرکرد باشد.`,
            );
          }
          setPreview(result.data);
        });
    }, 300);
    return () => clearTimeout(timer);
  }, [
    open,
    paidAt,
    waiverInput,
    today,
    installment.amountWithInterest,
    installment.dueDateJalaly,
  ]);

  async function handlePay() {
    if (paidAt && paidAt > today) {
      setError("تاریخ پرداخت نمی‌تواند بعد از امروز باشد.");
      return;
    }

    const raw = waiverInput.trim();
    const waived = raw === "" ? undefined : Number(raw);
    if (waived !== undefined && (!Number.isInteger(waived) || waived < 0)) {
      setError("تعداد روزهای بخشودگی باید عدد صحیح و نامنفی باشد.");
      return;
    }
    if (waived !== undefined && waived > daysOverdue) {
      setError(
        `تعداد روزهای بخشودگی نمی‌تواند بیشتر از ${toPersianDigits(daysOverdue)} روز دیرکرد باشد.`,
      );
      return;
    }

    setError(null);
    setPending(true);
    const result = await installmentsApi.pay({
      installmentId: installment._id,
      ...(paidAt ? { paidAt } : {}),
      ...(receipt[0] ? { paymentReceipt: receipt[0] } : {}),
      ...(description.trim() ? { paymentDescription: description.trim() } : {}),
    });
    setPending(false);

    if (!result.ok) {
      setError(result.message);
      return;
    }

    toast.success("قسط با موفقیت پرداخت شد.");
    setReceipt([]);
    setDescription("");
    setPaidAt("");
    setPreview(null);
    setWaiverInput("");
    setWaiverError(null);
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
      <div
        ref={setPortalTarget}
        className="max-h-[min(85dvh,44rem)] overflow-y-auto p-6"
      >
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h2 className="text-base font-black text-ink">ثبت پرداخت قسط</h2>
            <p className="text-xs leading-6 text-ink-muted">
              تاریخ پرداخت و رسید اختیاری هستند
            </p>
          </div>

          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-field bg-surface-sunken px-4 py-3 text-xs">
            <div className="flex flex-col gap-0.5">
              <dt className="text-[11px] text-ink-muted">مشتری</dt>
              <dd className="font-bold text-ink">
                {customerName(installment)}
              </dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-[11px] text-ink-muted">شماره قسط</dt>
              <dd className="font-bold text-ink">
                {toPersianDigits(installment.no)}
              </dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-[11px] text-ink-muted">سررسید</dt>
              <dd className="font-bold text-ink">
                {toPersianDigits(installment.dueDateJalaly)}
              </dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-[11px] text-ink-muted">مبلغ قسط</dt>
              <dd className="font-bold tabular-nums">
                {formatNumber(installment.amountWithInterest)} تومان
              </dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-[11px] text-ink-muted">روزهای دیرکرد</dt>
              <dd className="font-bold text-danger-text tabular-nums">
                {toPersianDigits(daysOverdue)} روز
              </dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-[11px] text-ink-muted">جریمه دیرکرد</dt>
              <dd className="font-bold text-danger-text tabular-nums">
                {formatNumber(latePenalty)} تومان
              </dd>
            </div>
          </dl>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field id="paid-at" label="تاریخ پرداخت" hint="خالی یعنی امروز">
              {(control) => (
                <JalaliDatePicker
                  id={control.id}
                  value={jalaliInputToIso(paidAt)}
                  onChange={(iso) =>
                    setPaidAt(iso ? isoToJalaliInput(iso) : "")
                  }
                  maxDate={jalaliInputToIso(today)}
                  portal={Boolean(portalTarget)}
                  portalTarget={portalTarget ?? undefined}
                  aria-describedby={control["aria-describedby"]}
                />
              )}
            </Field>

            <Field
              id="waived-late-days"
              label="بخشودگی (روز)"
              hint={`حداکثر ${toPersianDigits(daysOverdue)} روز`}
              error={waiverError ?? undefined}
            >
              {(control) => (
                <Input
                  {...control}
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  placeholder="۰"
                  value={waiverInput}
                  disabled={calculating || pending}
                  onChange={(event) =>
                    setWaiverInput(digitsOnly(event.target.value))
                  }
                />
              )}
            </Field>
          </div>

          {calculating ? (
            <p className="inline-flex items-center gap-2 text-[11px] text-ink-muted">
              <Spinner /> در حال محاسبه مبلغ قابل پرداخت…
            </p>
          ) : null}

          <ImageUploader
            label="تصویر رسید پرداخت (اختیاری)"
            description="JPG، PNG یا WEBP — حداکثر ۵ مگابایت"
            value={receipt}
            onChange={setReceipt}
          />

          <Field
            id="payment-description"
            label="توضیحات پرداخت"
            hint="اختیاری — حداکثر ۱۰۰۰ کاراکتر."
          >
            {(control) => (
              <Textarea
                {...control}
                value={description}
                maxLength={1000}
                placeholder="مثلاً پرداخت نقدی در دفتر"
                disabled={pending}
                onChange={(event) => setDescription(event.target.value)}
              />
            )}
          </Field>

          {error ? <Alert tone="error">{error}</Alert> : null}
        </div>
      </div>

      <div className="sticky bottom-0 flex flex-wrap items-end justify-between gap-3 border-t border-line bg-surface-sunken px-6 py-4">
        <div className="flex flex-col gap-0.5">
          <dt className="text-[11px] text-ink-muted">قابل پرداخت</dt>
          <dd className="font-bold text-ink tabular-nums">
            {formatNumber(payableAmount)} تومان
          </dd>
        </div>
        <div className="flex items-center gap-2">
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
            size="sm"
            isLoading={pending}
            onClick={handlePay}
          >
            ثبت پرداخت
          </Button>
        </div>
      </div>
    </dialog>
  );
}
