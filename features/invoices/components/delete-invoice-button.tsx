"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { routes } from "@/config/routes";
import { invoicesApi } from "../client-api";

const CONFIRM_WORD = "حذف";

export function DeleteInvoiceButton({
  invoiceId,
  invoiceName,
}: {
  invoiceId: string;
  invoiceName: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirmValue, setConfirmValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  function resetState() {
    setConfirmValue("");
    setError(null);
  }

  async function handleConfirm() {
    if (confirmValue.trim() !== CONFIRM_WORD) {
      setError(`برای حذف، دقیقاً کلمه «${CONFIRM_WORD}» را وارد کنید.`);
      return;
    }

    setError(null);
    const result = await invoicesApi.remove(invoiceId);

    if (!result.ok) {
      setError(result.message);
      return;
    }

    setOpen(false);
    resetState();
    toast.success("فاکتور و اقساط مرتبط حذف شدند.");
    router.push(routes.invoices.list);
    router.refresh();
  }

  const isMatch = confirmValue.trim() === CONFIRM_WORD;

  return (
    <>
      <Button
        type="button"
        variant="danger"
        size="sm"
        onClick={() => {
          resetState();
          setOpen(true);
        }}
      >
        <Trash2 className="size-4" aria-hidden="true" />
        حذف فاکتور
      </Button>

      <ConfirmDialog
        open={open}
        onOpenChange={(next) => {
          if (!next) resetState();
          setOpen(next);
        }}
        title="حذف فاکتور"
        description={
          <div className="space-y-3">
            <p className="text-danger-text">
              با حذف فاکتور <strong className="font-bold text-ink">{invoiceName}</strong>،
              تمام اطلاعات فاکتور و تمام اقساط مربوط به آن برای همیشه پاک می‌شود و این
              عملیات قابل بازگشت نیست.
            </p>

            <div className="space-y-2">
              <label
                htmlFor="delete-invoice-confirm"
                className="text-sm font-medium text-ink"
              >
                برای تایید حذف، کلمه{" "}
                <span className="font-bold text-danger-text">«{CONFIRM_WORD}»</span> را
                وارد کنید
              </label>
              <Input
                id="delete-invoice-confirm"
                value={confirmValue}
                onChange={(event) => setConfirmValue(event.target.value)}
                placeholder={CONFIRM_WORD}
                autoComplete="off"
                dir="rtl"
              />
            </div>
          </div>
        }
        error={error}
        confirmLabel="حذف نهایی فاکتور"
        cancelLabel="انصراف"
        tone="danger"
        confirmDisabled={!isMatch}
        onConfirm={handleConfirm}
      />
    </>
  );
}
