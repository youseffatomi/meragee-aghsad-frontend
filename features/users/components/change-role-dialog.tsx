"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil } from "lucide-react";
import { toast } from "sonner";

import { Alert } from "@/components/ui/alert";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Select } from "@/components/ui/select";
import { messages } from "@/config/messages";
import { ROLES, type Role } from "@/config/permissions";
import { usersApi } from "../client-api";

type ChangeRoleDialogProps = {
  userId: string;
  userName: string;
  currentRole: Role;
  /** Only the super admin holds `users:change-role`. */
  canChangeRole: boolean;
  /** The operator changing their own role is rejected by the backend. */
  isSelf: boolean;
};

const ROLE_WARNINGS: Partial<Record<Role, string>> = {
  USER: "با این تغییر، حساب بلافاصله از پنل خارج می‌شود و فقط از لینک عمومی فاکتور استفاده می‌کند.",
  SUPER_ADMIN: "این نقش دسترسی کامل به همهٔ بخش‌های پنل می‌دهد.",
};

/**
 * The role is not part of the profile form: it changes through its own endpoint
 * and only after an explicit confirmation, because it rewrites the account's
 * access from the next request on.
 */
export function ChangeRoleDialog({
  userId,
  userName,
  currentRole,
  canChangeRole,
  isSelf,
}: ChangeRoleDialogProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState<Role>(currentRole);
  const [error, setError] = useState<string | null>(null);

  if (!canChangeRole) return null;

  function start() {
    setRole(currentRole);
    setError(null);
    setOpen(true);
  }

  async function handleConfirm() {
    setError(null);

    const result = await usersApi.changeRole(userId, { role });

    if (!result.ok) {
      setError(result.message);
      return;
    }

    setOpen(false);
    toast.success(`نقش ${userName} به ${messages.roles[role]} تغییر کرد.`);
    router.refresh();
  }

  const demotingLastAdmin = currentRole === "SUPER_ADMIN" && role !== "SUPER_ADMIN";

  return (
    <>
      <button
        type="button"
        onClick={start}
        disabled={isSelf}
        title={isSelf ? "نقش خودتان را نمی‌توانید تغییر دهید." : "تغییر نقش"}
        aria-label={
          isSelf ? "نقش خودتان را نمی‌توانید تغییر دهید" : `تغییر نقش ${userName}`
        }
        className="inline-flex size-8 items-center justify-center rounded-full border border-line text-ink-muted transition-colors hover:bg-surface-sunken hover:text-ink focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-transparent disabled:hover:text-ink-muted"
      >
        <Pencil className="size-3.5" aria-hidden="true" />
      </button>

      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="تغییر نقش"
        tone="primary"
        confirmLabel="ذخیره نقش"
        cancelLabel="انصراف"
        error={error}
        description={
          <div className="flex flex-col gap-4">
            <p>
              نقش <strong className="font-bold text-ink">{userName}</strong> را انتخاب
              کنید. دسترسی‌های جدید از همان درخواست بعدی اعمال می‌شوند.
            </p>

            <label className="flex flex-col gap-2">
              <span className="text-sm font-medium text-ink">نقش جدید</span>
              <Select
                value={role}
                onChange={(event) => setRole(event.target.value as Role)}
              >
                {ROLES.map((value) => (
                  <option key={value} value={value}>
                    {messages.roles[value]}
                  </option>
                ))}
              </Select>
            </label>

            {ROLE_WARNINGS[role] ? (
              <Alert tone="info">{ROLE_WARNINGS[role]}</Alert>
            ) : null}

            {demotingLastAdmin ? (
              <p>
                اگر این حساب تنها مدیر ارشد سامانه باشد، سرور اجازهٔ این تغییر را نمی‌دهد.
              </p>
            ) : null}
          </div>
        }
        onConfirm={handleConfirm}
      />
    </>
  );
}
