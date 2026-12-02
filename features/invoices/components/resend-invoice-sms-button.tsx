"use client";

import { useState } from "react";
import { Send } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { invoicesApi } from "../client-api";

/**
 * Re-sends the invoice's public link to the customer's phone by SMS.
 *
 * The backend uses the same template as invoice creation; confirmation prevents
 * accidental duplicate messages.
 */
export function ResendInvoiceSmsButton({
  invoiceId,
  invoiceName,
}: {
  invoiceId: string;
  invoiceName: string;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleConfirm() {
    setError(null);
    const result = await invoicesApi.resendSms(invoiceId);

    if (!result.ok) {
      setError(result.message);
      return;
    }

    setOpen(false);
    toast.success("لینک فاکتور برای مشتری پیامک شد.");
  }

  return (
    <>
      <Button type="button" variant="secondary" size="sm" onClick={() => setOpen(true)}>
        <Send className="size-4" aria-hidden="true" />
        ارسال مجدد لینک به مشتری
      </Button>

      <ConfirmDialog
        open={open}
        onOpenChange={(next) => {
          if (!next) setError(null);
          setOpen(next);
        }}
        title="ارسال مجدد لینک فاکتور"
        description={
          <>
            لینک فاکتور <strong className="font-bold text-ink">{invoiceName}</strong> با
            پیامک برای مشتری ارسال شود؟
          </>
        }
        error={error}
        confirmLabel="بله، ارسال شود"
        cancelLabel="انصراف"
        tone="primary"
        onConfirm={handleConfirm}
      />
    </>
  );
}
