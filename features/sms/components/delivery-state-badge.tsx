import { Badge } from "@/components/ui/badge";

/** sms.ir deliveryState codes and their Persian labels. */
const STATES: Record<number, { label: string; tone: "success" | "danger" | "info" | "neutral" }> = {
  1: { label: "رسیده به گوشی", tone: "success" },
  2: { label: "نرسیده به گوشی", tone: "danger" },
  3: { label: "پردازش در مخابرات", tone: "info" },
  4: { label: "نرسیده به مخابرات", tone: "danger" },
  5: { label: "رسیده به مخابرات", tone: "info" },
  6: { label: "خطا", tone: "danger" },
  7: { label: "لیست سیاه", tone: "danger" },
};

export function DeliveryStateBadge({ state }: { state: number }) {
  const entry = STATES[state] ?? { label: "نامشخص", tone: "neutral" as const };
  return <Badge tone={entry.tone}>{entry.label}</Badge>;
}
