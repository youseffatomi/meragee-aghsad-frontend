import { bffEndpoints } from "@/config/api-endpoints";
import { filesApi } from "@/features/files/client-api";
import { requestAction } from "@/lib/api/browser";
import type { Paginated } from "@/types/api";
import type { User } from "@/types/domain";
import type {
  ChangeRoleInput,
  CheckUniqueInput,
  CreateUserInput,
  UpdateUserInput,
} from "./schemas";

/**
 * The browser's view of the users feature.
 *
 * Every call goes to our own Route Handler, never to the backend, so the
 * `httpOnly` token never reaches JavaScript. Network failures are flattened to
 * `ActionResult` here, which is the only shape a form has to handle.
 */

export const usersApi = {
  create: (input: CreateUserInput) =>
    requestAction<User>(bffEndpoints.users.create, {
      method: "POST",
      body: JSON.stringify(input),
    }),

  update: (id: string, input: UpdateUserInput) =>
    requestAction<User>(bffEndpoints.users.one(id), {
      method: "PUT",
      body: JSON.stringify(input),
    }),

  changeRole: (id: string, input: ChangeRoleInput) =>
    requestAction<User>(bffEndpoints.users.changeRole(id), {
      method: "PATCH",
      body: JSON.stringify(input),
    }),

  remove: (id: string) =>
    requestAction<null>(bffEndpoints.users.one(id), { method: "DELETE" }),

  upload: (file: File) => filesApi.upload(file),

  removeFile: (filename: string) => filesApi.remove(filename),

  checkUnique: (input: CheckUniqueInput) =>
    requestAction<{ taken: boolean }>(bffEndpoints.users.checkUnique, {
      method: "POST",
      body: JSON.stringify(input),
    }),

  /** Debounced customer lookup used by the invoice and installment filters. */
  search: (search: string, signal?: AbortSignal) => {
    const params = new URLSearchParams();
    if (search.trim()) params.set("search", search.trim());
    params.set("limit", "8");

    return requestAction<Paginated<User>>(
      `${bffEndpoints.users.search}?${params.toString()}`,
      { method: "GET", signal },
    );
  },
};
