import { EmptyState } from "@/components/ui/empty-state";
import { formatJalaliDate } from "@/lib/format/date";
import { formatNumber, toPersianDigits } from "@/lib/format/number";
import type { SmsLogItem } from "@/types/domain";
import { DeliveryStateBadge } from "./delivery-state-badge";

type SmsLogsTableProps = {
  items: SmsLogItem[];
};

function sentAtParts(unixSeconds: number): { date: string; time: string } {
  const date = new Date(unixSeconds * 1000);
  if (Number.isNaN(date.getTime())) return { date: "—", time: "" };

  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return { date: formatJalaliDate(date.toISOString()), time: toPersianDigits(`${hh}:${mm}`) };
}

export function SmsLogsTable({ items }: SmsLogsTableProps) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted">
        <span>
          {items.length ? `${toPersianDigits(items.length)} پیامک در این صفحه` : "بدون پیامک"}
        </span>
      </div>

      {items.length === 0 ? (
        <EmptyState title="پیامکی در این بازه یافت نشد" />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[52rem] border-collapse text-sm">
            <thead>
              <tr className="border-b border-line text-[11px] text-ink-muted">
                <th className="pb-2 text-start font-medium">زمان ارسال</th>
                <th className="pb-2 text-start font-medium">گیرنده</th>
                <th className="pb-2 text-start font-medium">متن پیامک</th>
                <th className="pb-2 text-start font-medium">وضعیت</th>
                <th className="pb-2 text-start font-medium">هزینه</th>
                <th className="pb-2 text-start font-medium">شناسه</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const { date, time } = sentAtParts(item.sendDateTime);
                return (
                  <tr
                    key={item.messageId}
                    className="border-b border-line/70 align-top last:border-0"
                  >
                    <td className="py-3 text-xs text-ink tabular-nums whitespace-nowrap">
                      <span className="block font-medium">{date}</span>
                      <span className="block text-[10px] text-ink-muted">{time}</span>
                    </td>
                    <td className="py-3 text-xs text-ink tabular-nums whitespace-nowrap">
                      {toPersianDigits(String(item.mobile ?? ""))}
                    </td>
                    <td className="max-w-md py-3 text-xs leading-6 text-ink whitespace-pre-line break-words">
                      {item.messageText || "—"}
                    </td>
                    <td className="py-3">
                      <DeliveryStateBadge state={item.deliveryState} />
                    </td>
                    <td className="py-3 text-xs text-ink tabular-nums whitespace-nowrap">
                      {formatNumber(item.cost)}
                    </td>
                    <td className="py-3 text-[11px] text-ink-muted tabular-nums whitespace-nowrap">
                      {toPersianDigits(String(item.messageId ?? ""))}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
