"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import type { Installment } from "@/types/domain";
import { CancelPaymentDialog } from "./cancel-payment-dialog";

type CancelPaymentButtonProps = {
  installment: Installment;
  className?: string;
};

/** Opens the confirmation dialog that reverts a paid installment to pending. */
export function CancelPaymentButton({
  installment,
  className,
}: CancelPaymentButtonProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        type="button"
        variant="danger"
        size="sm"
        className={className}
        onClick={() => setOpen(true)}
        aria-label={`لغو پرداخت قسط ${installment.no}`}
      >
        لغو پرداخت
      </Button>

      {/*
        Mounted only while open, so the reason and error state start fresh on
        every visit without a reset effect.
      */}
      {open ? (
        <CancelPaymentDialog
          installment={installment}
          open={open}
          onOpenChange={setOpen}
        />
      ) : null}
    </>
  );
}