import Link from "next/link";
import { MessageSquareText } from "lucide-react";

import { routes } from "@/config/routes";
import { toPersianDigits } from "@/lib/format/number";
import { getSmsCredit } from "../api";

/**
 * Compact credit pill in the header, wrapped in its own Suspense boundary so a
 * slow sms.ir response never holds up the header chrome.
 *
 * Rendered only for `SUPER_ADMIN` by `HeaderActions`, the same permission that
 * guards `/sms-logs`. When the provider is unavailable the badge disappears
 * quietly instead of breaking the header.
 */
export async function SmsCreditBadge() {
  let credit: number | null = null;
  try {
    ({ credit } = await getSmsCredit());
  } catch {
    return null;
  }

  if (credit === null) return null;

  return (
    <Link
      href={routes.smsLogs}
      aria-label={`اعتبار پیامک: ${toPersianDigits(credit)} — مشاهدهٔ لاگ پیامک‌ها`}
      className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-line bg-brand-soft px-3 text-xs font-bold text-brand-text transition-colors hover:bg-brand-tint focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 focus-visible:ring-offset-surface focus-visible:outline-none"
    >
      <MessageSquareText className="size-4 shrink-0" aria-hidden="true" />
      <span className="hidden sm:inline">اعتبار پیامک</span>
      <span className="tabular-nums">{toPersianDigits(credit)}</span>
    </Link>
  );
}
