import { io } from "next/cache";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";

import { PageTitle } from "@/components/layout/page-title";
import { Pagination } from "@/components/ui/pagination";
import { routes } from "@/config/routes";
import { getSmsLogs } from "@/features/sms/api";
import { SmsLogsFilters } from "@/features/sms/components/sms-logs-filters";
import { SmsLogsTable } from "@/features/sms/components/sms-logs-table";
import { requirePermission } from "@/lib/auth/require-permission";
import { addDays, startOfDay, toIsoDate } from "@/lib/date/range";

export const metadata = { title: "لاگ پیامک‌ها" };

const PAGE_LIMIT = 20;

function single(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

function isoDate(value: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";
}

function readPage(value: string): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1;
}

export default async function SmsLogsPage({
  searchParams,
}: PageProps<"/sms-logs">) {
  await requirePermission("sms:read");
  await io();

  const params = await searchParams;
  const scope = single(params.scope) === "archive" ? "archive" : "live";
  const page = readPage(single(params.page));

  const today = new Date();
  const yesterday = toIsoDate(addDays(startOfDay(today), -1));
  const defaultFrom = toIsoDate(addDays(startOfDay(today), -7));

  const rawFrom = isoDate(single(params.fromDate)) || defaultFrom;
  const rawTo = isoDate(single(params.toDate)) || yesterday;
  const fromDate = rawFrom <= rawTo ? rawFrom : rawTo;
  const toDate = rawFrom <= rawTo ? (rawTo < yesterday ? rawTo : yesterday) : yesterday;

  const query = {
    scope: scope as "live" | "archive",
    page,
    limit: PAGE_LIMIT,
    ...(scope === "archive" ? { fromDate, toDate } : {}),
  };

  let result;
  let errorMessage: string | null = null;
  try {
    result = await getSmsLogs(query);
  } catch (error) {
    errorMessage =
      error instanceof Error ? error.message : "دریافت لاگ از sms.ir ناموفق بود";
  }

  const hrefForPage = (nextPage: number) => {
    const search = new URLSearchParams();
    if (scope === "archive") {
      search.set("scope", "archive");
      search.set("fromDate", fromDate);
      search.set("toDate", toDate);
    }
    if (nextPage > 1) search.set("page", String(nextPage));
    const suffix = search.toString();
    return suffix ? `${routes.smsLogs}?${suffix}` : routes.smsLogs;
  };

  return (
    <div className="flex flex-col gap-6">
      <PageTitle
        title="لاگ پیامک‌ها"
        description="پیامک‌های ارسال‌شده از سرویس sms.ir، همان‌طور که در پنل ارسال‌کننده ثبت شده‌اند."
      />

      <section className="rounded-card border border-line bg-surface p-4 shadow-card sm:p-5">
        <SmsLogsFilters
          scope={query.scope}
          fromDate={fromDate}
          toDate={toDate}
          maxArchiveDate={yesterday}
        />
      </section>

      <section className="rounded-card border border-line bg-surface p-4 shadow-card sm:p-5">
        {errorMessage ? (
          <div className="flex flex-col items-start gap-3 py-6">
            <div className="flex items-center gap-2 text-sm font-bold text-danger-text">
              <AlertTriangle className="size-5" aria-hidden="true" />
              دریافت لاگ پیامک‌ها ناموفق بود
            </div>
            <p className="text-xs text-ink-muted">{errorMessage}</p>
            <Link
              href={hrefForPage(page)}
              className="inline-flex h-9 items-center rounded-field border border-line bg-surface px-3 text-xs font-bold text-ink transition-colors hover:bg-surface-sunken"
            >
              تلاش دوباره
            </Link>
          </div>
        ) : result ? (
          <>
            <SmsLogsTable items={result.items} />
            <Pagination meta={result.meta} hrefFor={hrefForPage} className="mt-5" />
          </>
        ) : null}
      </section>
    </div>
  );
}
