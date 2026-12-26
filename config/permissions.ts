/**
 * The single source of truth for authorisation.
 *
 * Nothing outside this file may compare against a role. Pages, menu entries and
 * guards all ask for a *permission*, so granting a role new access is a one-line
 * change here and never a hunt through components.
 *
 * The grants mirror the `x-allowed-roles` values in the backend OpenAPI spec.
 * `ACCOUNTANT` can read products, reports and invoices; `USER` is a customer
 * account and never signs in to the panel — customers only open their public
 * invoice link.
 */

export const ROLES = ["SUPER_ADMIN", "SELLER", "ACCOUNTANT", "USER"] as const;

export type Role = (typeof ROLES)[number];

export const PERMISSIONS = [
  "dashboard:view",
  "staff:view",
  "users:read",
  "users:create",
  "users:update",
  "users:change-role",
  "users:delete",
  "invoice:read",
  "invoice:create",
  "invoice:update",
  "invoice:delete",
  "installment:read",
  "installment:pay",
  "installment:revert",
  "product:read",
  "report:read",
  "report:download",
  "sms:read",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const GRANTS: Record<Role, readonly Permission[]> = {
  SUPER_ADMIN: PERMISSIONS,
  SELLER: [
    "dashboard:view",
    "users:read",
    "users:create",
    "invoice:read",
    "invoice:create",
    "invoice:update",
    "product:read",
    "installment:read",
  ],
  ACCOUNTANT: [
    "dashboard:view",
    "invoice:read",
    "product:read",
    "report:read",
    "installment:read",
  ],
  USER: [],
};

/** The roles allowed to sign in to the panel. `USER` is deliberately excluded. */
export const STAFF_ROLES = ["SUPER_ADMIN", "SELLER", "ACCOUNTANT"] as const;

export type StaffRole = (typeof STAFF_ROLES)[number];

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

export function isStaffRole(value: unknown): value is StaffRole {
  return typeof value === "string" && (STAFF_ROLES as readonly string[]).includes(value);
}

export function permissionsFor(role: Role): ReadonlySet<Permission> {
  return new Set(GRANTS[role]);
}

/**
 * The roles an account creator may assign.
 *
 * A seller creates customers, not colleagues: only `USER` is offered. Everyone
 * else (in practice the super admin) can assign any role. This mirrors the
 * panel's rule, not a backend constraint — the backend still owns enforcement.
 */
export function creatableRolesFor(role: Role): readonly Role[] {
  return role === "SELLER" ? (["USER"] as const) : ROLES;
}

export function can(
  permissions: ReadonlySet<Permission>,
  permission: Permission,
): boolean {
  return permissions.has(permission);
}

export function canAll(
  permissions: ReadonlySet<Permission>,
  required: readonly Permission[],
): boolean {
  return required.every((permission) => permissions.has(permission));
}
