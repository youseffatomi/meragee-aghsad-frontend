"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { bffEndpoints } from "@/config/api-endpoints";
import { bffFetch } from "@/lib/api/browser";
import type { ActionFailure } from "@/types/result";

/** Reads the filename the backend chose, falling back to the invoice name. */
function filenameFrom(header: string | null, invoiceName: string): string {
  if (header) {
    const utf8 = /filename\*=UTF-8''([^;]+)/i.exec(header);
    if (utf8?.[1]) return decodeURIComponent(utf8[1]);

    const plain = /filename="?([^";]+)"?/i.exec(header);
    if (plain?.[1]) return plain[1];
  }

  return `invoice-${invoiceName}.pdf`;
}

/**
 * Downloads the invoice as a PDF.
 *
 * A plain anchor cannot carry the `httpOnly` access token, so the request goes
 * through the BFF route. Fetching as a blob rather than navigating means a
 * backend error stays on the page as a toast instead of replacing the invoice
 * with raw JSON.
 */
export function DownloadInvoicePdfButton({
  invoiceId,
  invoiceName,
}: {
  invoiceId: string;
  invoiceName: string;
}) {
  const [loading, setLoading] = useState(false);

  async function download() {
    setLoading(true);
    try {
      const response = await bffFetch(bffEndpoints.invoices.pdf(invoiceId), {
        cache: "no-store",
      });

      if (!response.ok) {
        const failure = (await response.json().catch(() => null)) as ActionFailure | null;
        toast.error(failure?.message ?? "دانلود فاکتور ناموفق بود.");
        return;
      }

      const blob = await response.blob();
      const filename = filenameFrom(
        response.headers.get("content-disposition"),
        invoiceName,
      );
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      toast.success("فاکتور دانلود شد.");
    } catch {
      toast.error("ارتباط با سرور برقرار نشد. دوباره تلاش کنید.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      isLoading={loading}
      onClick={download}
    >
      <Download className="size-4" aria-hidden="true" />
      دانلود فاکتور
    </Button>
  );
}
