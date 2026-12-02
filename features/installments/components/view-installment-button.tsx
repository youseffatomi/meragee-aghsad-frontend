"use client";

import { useState } from "react";
import { Eye } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { Installment } from "@/types/domain";
import { ViewInstallmentDialog } from "./view-installment-dialog";

type ViewInstallmentButtonProps = {
  installment: Installment;
  canEditDescription?: boolean;
};

/** Opens the read-only detail of a settled installment. */
export function ViewInstallmentButton({
  installment,
  canEditDescription = false,
}: ViewInstallmentButtonProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        onClick={() => setOpen(true)}
        aria-label={`مشاهده جزئیات قسط ${installment.no}`}
      >
        <Eye className="size-3.5" aria-hidden="true" />
        مشاهده
      </Button>

      {open ? (
        <ViewInstallmentDialog
          installment={installment}
          open={open}
          onOpenChange={setOpen}
          canEditDescription={canEditDescription}
        />
      ) : null}
    </>
  );
}
