import { PageTitle } from "@/components/layout/page-title";
import { Pagination } from "@/components/ui/pagination";
import { can } from "@/config/permissions";
import { routes } from "@/config/routes";
import { getStaffUsers } from "@/features/users/api";
import { UsersSearchForm } from "@/features/users/components/users-search-form";
import { UsersTable } from "@/features/users/components/users-table";
import { requirePermission } from "@/lib/auth/require-permission";

export const metadata = { title: "مدیران" };

/** Reads a query value that may arrive repeated; the first one wins. */
function single(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

function positivePage(value: string): number {
  const page = Number.parseInt(value, 10);
  return Number.isFinite(page) && page > 0 ? page : 1;
}

export default async function StaffPage({ searchParams }: PageProps<"/staff">) {
  const session = await requirePermission("users:read");

  const params = await searchParams;
  const search = single(params.search).trim();
  const page = positivePage(single(params.page));

  const staff = await getStaffUsers({ search: search || undefined, page });

  const hrefForPage = (nextPage: number) => {
    const query = new URLSearchParams();
    if (search) query.set("search", search);
    if (nextPage > 1) query.set("page", String(nextPage));
    const suffix = query.toString();
    return suffix ? `${routes.staff.list}?${suffix}` : routes.staff.list;
  };

  return (
    <div className="flex flex-col gap-6">
      <PageTitle title="مدیران" />

      <section className="rounded-card border border-line bg-surface p-4 shadow-card sm:p-5">
        <UsersSearchForm key={search} search={search} ariaLabel="جستجوی مدیران" />

        <div className="mt-4">
          <UsersTable
            users={staff.result}
            canUpdate={can(session.permissions, "users:update")}
            canDelete={can(session.permissions, "users:delete")}
            emptyTitle="مدیری پیدا نشد"
            emptyDescription="عبارت جستجو را تغییر دهید یا حساب جدیدی بسازید."
          />
        </div>

        <Pagination meta={staff.meta} hrefFor={hrefForPage} className="mt-5" />
      </section>
    </div>
  );
}
