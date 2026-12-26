import "server-only";

import { apiEndpoints } from "@/config/api-endpoints";
import { apiClient } from "@/lib/api/client";
import { readSessionCookies } from "@/lib/auth/cookies";
import type { SmsCredit, SmsLogsPage } from "@/types/domain";

/** Server-side reads for sms.ir credit and sent-message logs. */
export async function getSmsCredit(): Promise<SmsCredit> {
  const { access } = await readSessionCookies();
  return apiClient.get<SmsCredit>(apiEndpoints.sms.credit, { token: access });
}

export type SmsLogsQuery = {
  scope: "live" | "archive";
  page: number;
  limit?: number;
  fromDate?: string;
  toDate?: string;
};

export async function getSmsLogs({
  scope,
  page,
  limit = 20,
  fromDate,
  toDate,
}: SmsLogsQuery): Promise<SmsLogsPage> {
  const { access } = await readSessionCookies();

  return apiClient.get<SmsLogsPage>(apiEndpoints.sms.logs, {
    token: access,
    query: { scope, page, limit, ...(scope === "archive" ? { fromDate, toDate } : {}) },
  });
}
