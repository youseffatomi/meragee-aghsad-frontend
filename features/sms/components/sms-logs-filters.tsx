"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { JalaliDatePicker } from "@/components/ui/date-picker";
import { routes } from "@/config/routes";
import { cn } from "@/lib/utils/cn";

type SmsLogsFiltersProps = {
  scope: "live" | "archive";
  fromDate: string;
  toDate: string;
  /** sms.ir keeps archive only until the end of yesterday. */
  maxArchiveDate: string;
};

/** Scope and archive date range for the sent-message log; the URL is the source of truth. */
export function SmsLogsFilters({
  scope,
  fromDate,
  toDate,
  maxArchiveDate,
}: SmsLogsFiltersProps) {
  const router = useRouter();
  const [from, setFrom] = useState(fromDate);
  const [to, setTo] = useState(toDate);
  const [pending, startTransition] = useTransition();

  function navigate(nextScope: "live" | "archive", nextFrom = from, nextTo = to) {
    const params = new URLSearchParams();
    if (nextScope === "archive") {
      params.set("scope", "archive");
      params.set("fromDate", nextFrom);
      params.set("toDate", nextTo);
    }
    const query = params.toString();
    startTransition(() => {
      router.push(query ? `${routes.smsLogs}?${query}` : routes.smsLogs, {
        scroll: false,
      });
    });
  }

  function applyRange() {
    if (!from || !to) return;
    navigate("archive", from, to > maxArchiveDate ? maxArchiveDate : to);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => navigate("live")}
          disabled={pending}
          aria-pressed={scope === "live"}
          className={cn(
            "inline-flex h-9 items-center rounded-full border px-4 text-xs font-bold transition-colors focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:outline-none",
            scope === "live"
              ? "border-brand-600 bg-brand-700 text-white"
              : "border-line bg-surface text-ink-muted hover:bg-surface-sunken",
          )}
        >
          امروز
        </button>
        <button
          type="button"
          onClick={() => navigate("archive")}
          disabled={pending}
          aria-pressed={scope === "archive"}
          className={cn(
            "inline-flex h-9 items-center rounded-full border px-4 text-xs font-bold transition-colors focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:outline-none",
            scope === "archive"
              ? "border-brand-600 bg-brand-700 text-white"
              : "border-line bg-surface text-ink-muted hover:bg-surface-sunken",
          )}
        >
          آرشیو
        </button>
      </div>

      {scope === "archive" ? (
        <form
          action={routes.smsLogs}
          method="get"
          onSubmit={(event) => {
            event.preventDefault();
            applyRange();
          }}
          className="flex flex-col gap-3 sm:flex-row sm:items-end"
        >
          <input type="hidden" name="scope" value="archive" />

          <div className="flex flex-1 flex-col gap-1.5">
            <label htmlFor="sms-from" className="text-[11px] text-ink-muted">
              از تاریخ
            </label>
            <JalaliDatePicker
              id="sms-from"
              value={from || null}
              onChange={(next) => setFrom(next ?? "")}
              maxDate={to || maxArchiveDate}
            />
          </div>

          <div className="flex flex-1 flex-col gap-1.5">
            <label htmlFor="sms-to" className="text-[11px] text-ink-muted">
              تا تاریخ
            </label>
            <JalaliDatePicker
              id="sms-to"
              value={to || null}
              onChange={(next) => setTo(next ?? "")}
              minDate={from || null}
              maxDate={maxArchiveDate}
            />
          </div>

          <Button type="submit" variant="primary" isLoading={pending}>
            اعمال بازه
          </Button>
        </form>
      ) : (
        <p className="text-[11px] text-ink-muted">
          پیامک‌های ارسال‌شدهٔ امروز را از sms.ir نمایش میدهد. برای روزهای گذشته، تب «آرشیو» را انتخاب کنید.
        </p>
      )}
    </div>
  );
}
