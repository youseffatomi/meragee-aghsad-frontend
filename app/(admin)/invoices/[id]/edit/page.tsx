import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";

import { PageTitle } from "@/components/layout/page-title";
import { routes } from "@/config/routes";
import { getInvoice } from "@/features/invoices/api";
import { CreateInvoiceWizard } from "@/features/invoices/components/create-invoice-wizard";
import { ApiError } from "@/lib/api/errors";
import { requirePermission } from "@/lib/auth/require-permission";

const OBJECT_ID = /^[a-f0-9]{24}$/i;

export async function generateMetadata({
  params,
}: PageProps<"/invoices/[id]/edit">) {
  const { id } = await params;

  return { title: OBJECT_ID.test(id) ? "ویرایش فاکتور" : "فاکتور یافت نشد" };
}

export default async function EditInvoicePage({
  params,
}: PageProps<"/invoices/[id]/edit">) {
  await requirePermission("invoice:update");
  const { id } = await params;

  if (!OBJECT_ID.test(id)) notFound();

  let invoice;

  try {
    invoice = await getInvoice(id);
  } catch (error) {
    if (error instanceof ApiError && error.statusCode === 404) notFound();
    throw error;
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Link
          href={routes.invoices.one(invoice._id)}
          className="inline-flex w-fit items-center gap-1.5 text-xs text-ink-muted transition-colors hover:text-ink focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:outline-none"
        >
          <ArrowRight className="size-3.5" aria-hidden="true" />
          بازگشت به فاکتور
        </Link>

        <PageTitle
          title={`ویرایش فاکتور ${invoice.name}`}
          description="ویرایش محصولات، ضمانت‌ها و برنامهٔ اقساط. تغییر مالی، اقساط را از نو می‌سازد."
        />
      </div>

      <CreateInvoiceWizard invoice={invoice} />
    </div>
  );
}