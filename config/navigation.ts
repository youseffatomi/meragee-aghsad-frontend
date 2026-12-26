import { can, type Permission } from "./permissions";
import { routes } from "./routes";

/**
 * The application's navigable structure.
 *
 * Each entry declares the permission it needs, so the sidebar and the route
 * guards are generated from the same data and cannot drift apart. Icons are
 * referenced by name and resolved in `components/layout/nav-icon.tsx`; keeping
 * the mapping out of here means this module stays plain data that server code
 * can import freely.
 */

export type NavIconName =
  | "home"
  | "users"
  | "user"
  | "user-plus"
  | "receipt"
  | "file-plus"
  | "calendar"
  | "package"
  | "chart"
  | "sms";

export type NavigationItem = {
  label: string;
  href: string;
  icon: NavIconName;
  permission: Permission;
  children?: readonly NavigationItem[];
};

export const navigation: readonly NavigationItem[] = [
  {
    label: "داشبورد",
    href: routes.dashboard,
    icon: "home",
    permission: "dashboard:view",
  },
  {
    label: "مدیران",
    href: routes.staff.list,
    icon: "users",
    permission: "staff:view",
  },
  {
    label: "مشتریان",
    href: routes.users.list,
    icon: "user",
    permission: "users:read",
  },
  {
    label: "ساخت حساب کاربری",
    href: routes.accounts.create,
    icon: "user-plus",
    permission: "users:create",
  },
  {
    label: "فاکتورها",
    href: routes.invoices.list,
    icon: "receipt",
    permission: "invoice:read",
    children: [
      {
        label: "فاکتور جدید",
        href: routes.invoices.create,
        icon: "file-plus",
        permission: "invoice:create",
      },
    ],
  },
  {
    label: "اقساط",
    href: routes.installments.list,
    icon: "calendar",
    permission: "installment:read",
  },
  {
    label: "محصولات",
    href: routes.products.list,
    icon: "package",
    permission: "product:read",
  },
  {
    label: "گزارش مالی",
    href: routes.reports.financial,
    icon: "chart",
    permission: "report:read",
  },
  {
    label: "لاگ پیامک‌ها",
    href: routes.smsLogs,
    icon: "sms",
    permission: "sms:read",
  },
];

/** Drops every entry the given permissions cannot reach, children included. */
export function visibleNavigation(
  permissions: ReadonlySet<Permission>,
): NavigationItem[] {
  return navigation
    .filter((item) => can(permissions, item.permission))
    .map((item) => ({
      ...item,
      children: item.children?.filter((child) =>
        can(permissions, child.permission),
      ),
    }));
}

/**
 * Where to send a user right after login.
 *
 * The dashboard wins when the account can open it. Staff without dashboard
 * access (SELLER, ACCOUNTANT) go straight to the invoice list, the one screen
 * every staff role can use. Only an account that can open neither falls back to
 * its own first menu entry, which keeps the "no access" page reachable for an
 * account granted nothing at all.
 */
const LANDING_ORDER: readonly string[] = [
  routes.dashboard,
  routes.invoices.list,
];

export function landingPathFor(permissions: ReadonlySet<Permission>): string {
  const visible = visibleNavigation(permissions);
  const preferred = LANDING_ORDER.find((href) =>
    visible.some((item) => item.href === href),
  );

  return preferred ?? visible[0]?.href ?? routes.noAccess;
}

/** True when `href` is the current page or one of its descendants. */
export function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
