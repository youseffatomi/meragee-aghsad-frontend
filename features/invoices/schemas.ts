import { isValidJalaaliDate } from "jalaali-js";
import { z } from "zod";

import { validation } from "@/config/validation";
import { todayJalaliInput } from "@/lib/date/range";

/**
 * The invoice payload, mirroring the backend's `InvoiceInput`.
 *
 * `start_date` stays a Jalali string (`1405/08/25`) because that is exactly what
 * the backend expects; the date picker converts to and from it.
 */

const objectId = z.string().regex(/^[a-f0-9]{24}$/i, "مشتری را انتخاب کنید.");

const jalaliInput = z.string().regex(/^\d{4}\/\d{2}\/\d{2}$/, "تاریخ معتبر نیست.");

export const invoiceProductSchema = z.object({
  name: z.string().trim().min(1, "نام محصول را وارد کنید."),
  pictures: z.array(z.string().min(1)).min(1, "حداقل یک تصویر برای محصول لازم است."),
  price: z
    .number({ error: "قیمت محصول را وارد کنید." })
    .nonnegative("قیمت محصول نمی‌تواند منفی باشد."),
  details: z.string().trim().min(1, "جزئیات محصول را وارد کنید."),
  imei: z.string().trim().optional(),
});

export const invoicePledgeSchema = z.object({
  name: z.string().trim().min(1, "نام ضمانت را وارد کنید."),
  picture: z.string().min(1, "تصویر ضمانت را اضافه کنید."),
  details: z.string().trim().min(1, "جزئیات ضمانت را وارد کنید."),
});

const jalaliDate = z
  .string()
  .regex(/^\d{4}\/\d{2}\/\d{2}$/, "تاریخ شروع را انتخاب کنید.");

export const installmentDecisionSchema = z.object({
  no: z.number().int().positive(),
  paidAt: jalaliInput.optional(),
  waivedLateDays: z.number().int().min(0).nullable().optional(),
  paymentReceipt: z.string().min(1).nullable().optional(),
  paymentDescription: z.string().trim().max(1000).nullable().optional(),
});

export const invoicePreviewSchema = z.object({
  products: z.array(z.object({ price: z.number().nonnegative() })).min(1),
  downPayment: z.number().nonnegative(),
  start_date: jalaliDate,
  installmentCount: z
    .number()
    .int()
    .min(validation.invoice.installmentCount.min)
    .max(validation.invoice.installmentCount.max),
});

export const installmentCalculateSchema = z.object({
  amountWithInterest: z.number().nonnegative(),
  dueDate: jalaliInput,
  paidAt: jalaliInput.optional(),
  waivedLateDays: z.number().int().min(0).optional(),
});

export const invoiceInputSchema = z
  .object({
    user: objectId,
    products: z.array(invoiceProductSchema).min(1, "حداقل یک محصول اضافه کنید."),
    pledge: z.array(invoicePledgeSchema),
    downPayment: z
      .number({ error: "مبلغ پیش‌پرداخت را وارد کنید." })
      .nonnegative("پیش‌پرداخت نمی‌تواند منفی باشد."),
    start_date: jalaliDate,
    installmentCount: z
      .number({ error: "تعداد اقساط را وارد کنید." })
      .int("تعداد اقساط باید عدد صحیح باشد.")
      .min(validation.invoice.installmentCount.min, "حداقل یک قسط لازم است.")
      .max(
        validation.invoice.installmentCount.max,
        `حداکثر ${validation.invoice.installmentCount.max} قسط مجاز است.`,
      ),
    installmentDecisions: z.array(installmentDecisionSchema).optional(),
  })
  .superRefine((values, ctx) => {
    const [jy, jm, jd] = values.start_date.split("/").map(Number);

    // The backend's installment generator rejects a day above 30, even in a
    // Jalali month that has 31 days.
    if (!isValidJalaaliDate(jy, jm, jd) || jd > 30) {
      ctx.addIssue({
        code: "custom",
        path: ["start_date"],
        message: "تاریخ شروع معتبر نیست؛ روز باید بین ۱ تا ۳۰ باشد.",
      });
    }

    const total = values.products.reduce(
      (sum, product) => sum + (Number.isFinite(product.price) ? product.price : 0),
      0,
    );

    if (total > 0 && values.downPayment >= total) {
      ctx.addIssue({
        code: "custom",
        path: ["downPayment"],
        message: "پیش‌پرداخت باید کمتر از مبلغ کل محصولات باشد.",
      });
    }

    const decisions = values.installmentDecisions ?? [];
    const seen = new Set<number>();
    const today = todayJalaliInput();

    decisions.forEach((decision, index) => {
      if (decision.no < 1 || decision.no > values.installmentCount) {
        ctx.addIssue({
          code: "custom",
          path: ["installmentDecisions", index, "no"],
          message: "شماره قسط معتبر نیست.",
        });
      }

      if (seen.has(decision.no)) {
        ctx.addIssue({
          code: "custom",
          path: ["installmentDecisions", index, "no"],
          message: "برای این قسط بیش از یک تصمیم ثبت شده است.",
        });
      }
      seen.add(decision.no);

      if (!decision.paidAt && (decision.paymentReceipt || decision.paymentDescription)) {
        ctx.addIssue({
          code: "custom",
          path: ["installmentDecisions", index, "paidAt"],
          message: "برای ثبت رسید یا توضیحات، تاریخ پرداخت لازم است.",
        });
      }

      if (decision.paidAt && decision.paidAt > today) {
        ctx.addIssue({
          code: "custom",
          path: ["installmentDecisions", index, "paidAt"],
          message: "تاریخ پرداخت نمی‌تواند بعد از امروز باشد.",
        });
      }
    });
  });

export type CreateInvoiceInput = z.infer<typeof invoiceInputSchema>;
export type InvoiceProductInput = z.infer<typeof invoiceProductSchema>;
export type InvoicePledgeInput = z.infer<typeof invoicePledgeSchema>;
export type InstallmentDecisionInput = z.infer<typeof installmentDecisionSchema>;
export type InvoicePreviewInput = z.infer<typeof invoicePreviewSchema>;
export type InstallmentCalculateInput = z.infer<typeof installmentCalculateSchema>;

export function emptyProduct(): InvoiceProductInput {
  return { name: "", pictures: [], price: 0, details: "", imei: "" };
}

export function emptyPledge(): InvoicePledgeInput {
  return { name: "", picture: "", details: "" };
}
