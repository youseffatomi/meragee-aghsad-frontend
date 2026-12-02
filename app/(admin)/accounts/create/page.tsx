import { PageTitle } from "@/components/layout/page-title";
import { CreateUserWizard } from "@/features/users/components/create-user-wizard";
import { requirePermission } from "@/lib/auth/require-permission";

export const metadata = { title: "ساخت حساب کاربری" };

export default async function CreateAccountPage() {
  await requirePermission("users:create");

  return (
    <div className="flex flex-col gap-6">
      <PageTitle title="ساخت حساب کاربری" />

      <CreateUserWizard />
    </div>
  );
}
