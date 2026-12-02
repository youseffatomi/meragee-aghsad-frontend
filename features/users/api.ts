import "server-only";

import { apiEndpoints } from "@/config/api-endpoints";
import { apiClient } from "@/lib/api/client";
import { readSessionCookies } from "@/lib/auth/cookies";
import type { Paginated } from "@/types/api";
import type { User, UserWithInvoices } from "@/types/domain";

/**
 * Server-side reads for the customer and staff lists.
 *
 * Like the dashboard, these run inside the page's request and never reach the
 * browser: the token is read from the `httpOnly` cookie here, not passed down.
 */

export const USERS_PAGE_SIZE = 10;
export const USER_INVOICES_PAGE_SIZE = 10;

/**
 * Which slice of `/users/search` to ask for.
 *
 * The customer list and the staff list are two views of the same endpoint: the
 * backend accepts a `role` query value (`user` | `staff`) and computes the
 * pagination meta after filtering. Keeping the mapping here means the two list
 * pages never spell a role out.
 */
export type UserScope = "user" | "staff";

async function searchUsers({
  role,
  search,
  page,
  limit,
}: {
  role: UserScope;
  search?: string;
  page: number;
  limit: number;
}): Promise<Paginated<User>> {
  const { access } = await readSessionCookies();

  return apiClient.get<Paginated<User>>(apiEndpoints.users.list, {
    token: access,
    query: { search, role, page, limit },
  });
}

/** The customer list: only `USER` accounts. */
export async function getUsers({
  search,
  page,
  limit = USERS_PAGE_SIZE,
}: {
  search?: string;
  page: number;
  limit?: number;
}): Promise<Paginated<User>> {
  return searchUsers({ role: "user", search, page, limit });
}

/** The staff list: `SUPER_ADMIN`, `SELLER` and `ACCOUNTANT`. */
export async function getStaffUsers({
  search,
  page,
  limit = USERS_PAGE_SIZE,
}: {
  search?: string;
  page: number;
  limit?: number;
}): Promise<Paginated<User>> {
  return searchUsers({ role: "staff", search, page, limit });
}

export async function getUserWithInvoices(
  id: string,
  { page, limit = USER_INVOICES_PAGE_SIZE }: { page: number; limit?: number },
): Promise<UserWithInvoices> {
  const { access } = await readSessionCookies();

  return apiClient.get<UserWithInvoices>(apiEndpoints.users.one(id), {
    token: access,
    query: { page, limit },
  });
}

/**
 * A single customer, used to label a filter that arrived through the URL.
 * Returns `null` instead of throwing: a missing label must never block the
 * installments page.
 */
export async function getUserById(id: string): Promise<User | null> {
  try {
    const { access } = await readSessionCookies();

    return await apiClient.get<UserWithInvoices>(apiEndpoints.users.one(id), {
      token: access,
      query: { page: 1, limit: 1 },
    });
  } catch {
    return null;
  }
}
