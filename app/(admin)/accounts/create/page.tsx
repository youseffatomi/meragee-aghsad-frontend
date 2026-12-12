import { PageTitle } from "@/components/layout/page-title";
import { creatableRolesFor } from "@/config/permissions";
import { CreateUserWizard } from "@/features/users/components/create-user-wizard";
import { requirePermission } from "@/lib/auth/require-permission";

export const metadata = { title: "ساخت حساب کاربری" };

export default async function CreateAccountPage() {
  const session = await requirePermission("users:create");
  const allowedRoles = creatableRolesFor(session.user.role);

  return (
    <div className="flex flex-col gap-6">
      <PageTitle title="ساخت حساب کاربری" />

      <CreateUserWizard allowedRoles={allowedRoles} />
    </div>
  );
}
