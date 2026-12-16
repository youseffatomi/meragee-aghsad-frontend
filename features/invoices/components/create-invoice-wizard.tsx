"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useFieldArray, useForm, useWatch, type Path } from "react-hook-form";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Field } from "@/components/ui/field";
import { ImageUploader } from "@/components/ui/image-uploader";
import { Input } from "@/components/ui/input";
import { JalaliDatePicker } from "@/components/ui/date-picker";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { WizardStepper } from "@/components/ui/wizard-stepper";
import { routes } from "@/config/routes";
import { validation } from "@/config/validation";
import { installmentsApi } from "@/features/installments/client-api";
import {
  isoToJalaliInput,
  jalaliInputToIso,
  todayJalaliInput,
} from "@/lib/date/range";
import { digitsOnly, formatNumber, toPersianDigits } from "@/lib/format/number";
import type {
  InstallmentFinancials,
  Invoice,
  InvoicePreview,
  User,
} from "@/types/domain";
import { invoicesApi } from "../client-api";
import {
  emptyPledge,
  emptyProduct,
  invoiceInputSchema,
  type CreateInvoiceInput,
} from "../schemas";
import { CustomerPicker } from "./customer-picker";

const STEPS = [
  { title: "انتخاب مشتری" },
  { title: "محصولات" },
  { title: "مشخصات فاکتور" },
  { title: "ضمانت‌ها" },
  { title: "برنامه اقساط" },
  { title: "تصمیم پرداخت" },
  { title: "جمع‌بندی و ثبت" },
] as const;

const STEP_FIELDS: Path<CreateInvoiceInput>[][] = [
  ["user"],
  ["products"],
  ["start_date", "downPayment", "installmentCount"],
  ["pledge"],
  [],
  [],
  [],
];

type DecisionDraft = {
  paid: boolean;
  paidAt: string;
  waivedLateDays: number | null;
  paymentReceipt: string | null;
  paymentDescription: string;
  financials?: InstallmentFinancials;
  loading?: boolean;
  error?: string | null;
};

function defaultValues(): CreateInvoiceInput {
  return {
    user: "",
    products: [emptyProduct()],
    pledge: [],
    downPayment: 0,
    start_date: todayJalaliInput(),
    installmentCount: 12,
  };
}

/** Maps a stored invoice back to the create-form shape (edit mode). */
function inputFromInvoice(invoice: Invoice): CreateInvoiceInput {
  const products: CreateInvoiceInput["products"] = (invoice.products ?? []).map(
    (product) => ({
      name: product.name ?? "",
      pictures: product.pictures ?? [],
      price: product.price ?? 0,
      details: product.details ?? "",
      imei: product.imei ?? "",
    }),
  );

  return {
    user: typeof invoice.user === "string" ? invoice.user : invoice.user._id,
    products: products.length > 0 ? products : [emptyProduct()],
    pledge: (invoice.pledge ?? []).map((pledge) => ({
      name: pledge.name ?? "",
      picture: pledge.picture ?? "",
      details: pledge.details ?? "",
    })),
    downPayment: invoice.downPayment ?? 0,
    start_date: invoice.start_date_jalaly ?? invoice.start_date ?? "",
    installmentCount: invoice.installmentCount ?? 1,
  };
}

function selectedUserFromInvoice(invoice: Invoice): User | null {
  if (typeof invoice.user === "string") return null;

  return {
    _id: invoice.user._id,
    name: invoice.user.name ?? "",
    lastName: invoice.user.lastName ?? "",
    nationalId: invoice.user.nationalId ?? "",
    role: "USER",
    phoneNumbers: {
      primary: invoice.user.phoneNumbers?.primary ?? invoice.user.phone ?? "",
    },
  };
}

function stepForField(field: string): number {
  if (field === "user") return 0;
  if (field.startsWith("products")) return 1;
  if (field.startsWith("pledge")) return 3;
  if (field.startsWith("installmentDecisions")) return 5;
  return 2;
}

function numericValue(value: string): number {
  return value === "" ? 0 : Number(value);
}

function previewInputFrom(values: CreateInvoiceInput) {
  return {
    products: (values.products ?? []).map((p) => ({
      price: Number(p?.price) || 0,
    })),
    downPayment: Number(values.downPayment) || 0,
    start_date: values.start_date || "",
    installmentCount: Number(values.installmentCount) || 0,
  };
}

function previewKey(input: ReturnType<typeof previewInputFrom>) {
  return JSON.stringify(input);
}

/**
 * The fields that actually move the installment plan. Kept identical to the
 * backend's `financialChanged` check so the warning modal and the rebuild agree:
 * individual prices only matter through their total.
 */
function planKey(values: CreateInvoiceInput) {
  const total = (values.products ?? []).reduce(
    (sum, product) =>
      sum + (Number.isFinite(product?.price) ? product.price : 0),
    0,
  );

  return JSON.stringify({
    total,
    downPayment: Number(values.downPayment) || 0,
    start_date: values.start_date || "",
    installmentCount: Number(values.installmentCount) || 0,
  });
}

export function CreateInvoiceWizard({ invoice }: { invoice?: Invoice }) {
  const router = useRouter();
  const isEdit = Boolean(invoice);
  const initialInput = useMemo(
    () => (invoice ? inputFromInvoice(invoice) : defaultValues()),
    [invoice],
  );
  const [step, setStep] = useState(0);
  const [selectedUser, setSelectedUser] = useState<User | null>(() =>
    invoice ? selectedUserFromInvoice(invoice) : null,
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [preview, setPreview] = useState<InvoicePreview | null>(null);
  const [previewKeyState, setPreviewKeyState] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [decisions, setDecisions] = useState<Record<number, DecisionDraft>>({});
  const [activeDecisionNo, setActiveDecisionNo] = useState<number | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [pendingPayload, setPendingPayload] =
    useState<CreateInvoiceInput | null>(null);
  const previewAbort = useRef<AbortController | null>(null);
  const previewReq = useRef(0);
  const calcTimers = useRef<Record<number, ReturnType<typeof setTimeout>>>({});

  const form = useForm<CreateInvoiceInput>({
    resolver: zodResolver(invoiceInputSchema),
    defaultValues: initialInput,
  });

  const productsArray = useFieldArray({
    control: form.control,
    name: "products",
  });
  const pledgeArray = useFieldArray({ control: form.control, name: "pledge" });

  const { errors, isSubmitting } = form.formState;
  const values = useWatch({ control: form.control }) as CreateInvoiceInput;
  const watchedProducts = values.products ?? [];
  const watchedPledges = values.pledge ?? [];
  const total = watchedProducts.reduce(
    (sum, product) =>
      sum + (Number.isFinite(product?.price) ? product.price : 0),
    0,
  );

  const currentPreviewInput = useMemo(() => previewInputFrom(values), [values]);
  const currentPreviewKey = useMemo(
    () => previewKey(currentPreviewInput),
    [currentPreviewInput],
  );
  const previewReady =
    Boolean(preview) && previewKeyState === currentPreviewKey;
  const today = todayJalaliInput();
  const initialPreviewKey = useMemo(
    () => planKey(initialInput),
    [initialInput],
  );
  // Stored files of the original invoice: they must be rendered from `uploads/`,
  // not the temp folder, and removing them is deferred to save-time reconciliation.
  const persistedFiles = useMemo(() => {
    if (!isEdit) return [];

    const files: string[] = [];

    for (const product of initialInput.products) {
      files.push(...(product.pictures ?? []));
    }

    for (const pledge of initialInput.pledge) {
      if (pledge.picture) files.push(pledge.picture);
    }

    return files;
  }, [isEdit, initialInput]);

  const loadPreview = useCallback(
    async (input: ReturnType<typeof previewInputFrom>) => {
      const key = previewKey(input);
      previewAbort.current?.abort();
      const controller = new AbortController();
      previewAbort.current = controller;
      const reqId = ++previewReq.current;
      setPreviewLoading(true);
      setPreviewError(null);
      const result = await invoicesApi.preview(input, controller.signal);
      if (controller.signal.aborted || reqId !== previewReq.current) return;
      setPreviewLoading(false);
      if (!result.ok) {
        setPreview(null);
        setPreviewKeyState(null);
        setPreviewError(result.message);
        for (const fe of result.fieldErrors) {
          if (
            fe.field.startsWith("downPayment") ||
            fe.field.startsWith("installmentCount") ||
            fe.field.startsWith("start_date")
          ) {
            form.setError(fe.field as Path<CreateInvoiceInput>, {
              type: "server",
              message: fe.message,
            });
          }
        }
        return;
      }
      setPreview(result.data);
      setPreviewKeyState(key);
      setDecisions((prev) => {
        const allowed = new Set(result.data.installments.map((i) => i.no));
        const next: Record<number, DecisionDraft> = {};
        for (const [k, v] of Object.entries(prev)) {
          const no = Number(k);
          if (allowed.has(no)) next[no] = v;
        }
        return next;
      });
    },
    [form],
  );

  useEffect(() => {
    if (step < 4) return;
    const timer = setTimeout(() => {
      void loadPreview(currentPreviewInput);
    }, 400);
    return () => clearTimeout(timer);
  }, [step, currentPreviewInput, loadPreview]);

  useEffect(() => {
    const timers = calcTimers.current;
    return () => {
      previewAbort.current?.abort();
      for (const t of Object.values(timers)) clearTimeout(t);
    };
  }, []);

  function setDecision(no: number, patch: Partial<DecisionDraft>) {
    setDecisions((prev) => {
      const current: DecisionDraft = prev[no] ?? {
        paid: false,
        paidAt: "",
        waivedLateDays: null,
        paymentReceipt: null,
        paymentDescription: "",
      };
      return {
        ...prev,
        [no]: { ...current, ...patch, error: patch.error ?? null },
      };
    });
  }

  async function calculateRow(no: number, draft: DecisionDraft) {
    const row = preview?.installments.find((i) => i.no === no);
    if (!row) return;
    setDecision(no, { loading: true, error: null });
    const result = await installmentsApi.calculate({
      amountWithInterest: row.amountWithInterest,
      dueDate: row.dueDateJalaly,
      paidAt: draft.paid ? draft.paidAt || undefined : undefined,
      waivedLateDays: draft.waivedLateDays ?? undefined,
    });
    if (!result.ok) {
      setDecision(no, { loading: false, error: result.message });
      return;
    }
    const fin = result.data;
    let waived = draft.waivedLateDays;
    let clampMsg: string | null = null;
    if (waived != null && waived > fin.daysOverdue) {
      waived = fin.daysOverdue;
      clampMsg = `بخشودگی به ${toPersianDigits(fin.daysOverdue)} روز (حداکثر دیرکرد) تنظیم شد.`;
    }
    setDecision(no, {
      loading: false,
      financials: fin,
      waivedLateDays: waived,
      error: clampMsg,
    });
  }

  function scheduleCalculate(no: number, draft: DecisionDraft) {
    if (calcTimers.current[no]) clearTimeout(calcTimers.current[no]);
    calcTimers.current[no] = setTimeout(() => {
      void calculateRow(no, draft);
    }, 300);
  }

  const autoCalcKey = useMemo(() => {
    if (step !== 5 || !previewReady || !preview) return "";
    return preview.installments
      .filter((row) => row.isPast)
      .map(
        (row) =>
          `${row.no}:${Boolean(decisions[row.no]?.financials)}:${Boolean(decisions[row.no]?.loading)}`,
      )
      .join("|");
  }, [step, previewReady, preview, decisions]);

  useEffect(() => {
    if (!autoCalcKey || !preview) return;
    const timer = setTimeout(() => {
      for (const row of preview.installments) {
        if (!row.isPast) continue;
        const draft = decisions[row.no];
        if (draft?.financials || draft?.loading) continue;
        const base: DecisionDraft = draft ?? {
          paid: false,
          paidAt: "",
          waivedLateDays: null,
          paymentReceipt: null,
          paymentDescription: "",
        };
        setDecision(row.no, { loading: true, error: null });
        void installmentsApi
          .calculate({
            amountWithInterest: row.amountWithInterest,
            dueDate: row.dueDateJalaly,
            paidAt: base.paid ? base.paidAt || undefined : undefined,
            waivedLateDays: base.waivedLateDays ?? undefined,
          })
          .then((result) => {
            if (!result.ok) {
              setDecision(row.no, { loading: false, error: result.message });
              return;
            }
            const fin = result.data;
            let waived = base.waivedLateDays;
            let clampMsg: string | null = null;
            if (waived != null && waived > fin.daysOverdue) {
              waived = fin.daysOverdue;
              clampMsg = `بخشودگی به ${toPersianDigits(fin.daysOverdue)} روز (حداکثر دیرکرد) تنظیم شد.`;
            }
            setDecision(row.no, {
              loading: false,
              financials: fin,
              waivedLateDays: waived,
              error: clampMsg,
            });
          });
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [autoCalcKey, preview, decisions]);

  async function next() {
    if (step < 4) {
      const valid = await form.trigger(STEP_FIELDS[step], {
        shouldFocus: true,
      });
      if (!valid) return;
    }

    if (step === 4) {
      const valid = await form.trigger(STEP_FIELDS[2], { shouldFocus: true });
      if (!valid) {
        setStep(2);
        return;
      }
      if (!previewReady) {
        await loadPreview(currentPreviewInput);
        return;
      }
      if (previewError) return;
    }

    if (step === 5) {
      const rowError = validateDecisions();
      if (rowError) return;
    }

    setStep((current) => Math.min(current + 1, STEPS.length - 1));
  }

  function back() {
    setStep((current) => Math.max(current - 1, 0));
  }

  function resetWizard() {
    previewAbort.current?.abort();
    for (const t of Object.values(calcTimers.current)) clearTimeout(t);
    form.reset(defaultValues());
    setSelectedUser(null);
    setStep(0);
    setFormError(null);
    setPreview(null);
    setPreviewKeyState(null);
    setPreviewLoading(false);
    setPreviewError(null);
    setDecisions({});
  }

  function validateDecisions(): boolean {
    let hasError = false;
    const nextDecisions = { ...decisions };
    for (const [k, draft] of Object.entries(decisions)) {
      const no = Number(k);
      if (draft.paid && !draft.paidAt) {
        nextDecisions[no] = { ...draft, error: "تاریخ پرداخت را انتخاب کنید." };
        hasError = true;
      }
      if (draft.paidAt && draft.paidAt > today) {
        nextDecisions[no] = {
          ...draft,
          error: "تاریخ پرداخت نمی‌تواند بعد از امروز باشد.",
        };
        hasError = true;
      }
      const days = draft.financials?.daysOverdue;
      if (
        draft.waivedLateDays != null &&
        days != null &&
        draft.waivedLateDays > days
      ) {
        nextDecisions[no] = {
          ...draft,
          error: `بخشودگی نمی‌تواند بیشتر از ${toPersianDigits(days)} روز دیرکرد باشد.`,
        };
        hasError = true;
      }
      if (
        !draft.paid &&
        (draft.paymentReceipt || draft.paymentDescription.trim())
      ) {
        nextDecisions[no] = {
          ...draft,
          error: "برای ثبت رسید یا توضیحات، قسط را پرداخت‌شده کنید.",
        };
        hasError = true;
      }
    }
    if (hasError) setDecisions(nextDecisions);
    return hasError;
  }

  function buildInstallmentDecisions() {
    return Object.entries(decisions)
      .map(([no, d]) => ({ no: Number(no), d }))
      .filter(({ d }) => d.paid || d.waivedLateDays != null)
      .map(({ no, d }) => ({
        no,
        ...(d.paid && d.paidAt ? { paidAt: d.paidAt } : {}),
        ...(d.waivedLateDays != null
          ? { waivedLateDays: d.waivedLateDays }
          : {}),
        ...(d.paid && d.paymentReceipt
          ? { paymentReceipt: d.paymentReceipt }
          : {}),
        ...(d.paid && d.paymentDescription.trim()
          ? { paymentDescription: d.paymentDescription.trim() }
          : {}),
      }));
  }

  async function submitPayload(payload: CreateInvoiceInput): Promise<boolean> {
    const result =
      isEdit && invoice
        ? await invoicesApi.update(invoice._id, payload)
        : await invoicesApi.create(payload);

    if (!result.ok) {
      let targetStep = STEPS.length - 1;
      for (const { field, message } of result.fieldErrors) {
        if (field.startsWith("installmentDecisions")) {
          const match = /installmentDecisions\.(\d+)/.exec(field);
          if (match) {
            const idx = Number(match[1]);
            const no = payload.installmentDecisions?.[idx]?.no;
            if (no) setDecision(no, { error: message });
          }
          targetStep = Math.min(targetStep, 5);
          continue;
        }
        form.setError(field as Path<CreateInvoiceInput>, {
          type: "server",
          message,
        });
        targetStep = Math.min(targetStep, stepForField(field));
      }
      if (result.fieldErrors.length > 0) setStep(targetStep);
      setFormError(result.message);
      return false;
    }

    if (isEdit) {
      toast.success("تغییرات فاکتور ذخیره شد.");
      router.replace(routes.invoices.one(result.data._id));
      router.refresh();
    } else {
      toast.success("فاکتور ثبت شد و اقساط با تصمیم‌های پرداخت ساخته شدند.");
      resetWizard();
      router.replace(routes.invoices.one(result.data._id));
    }

    return true;
  }

  async function onSubmit(formValues: CreateInvoiceInput) {
    setFormError(null);

    // Creating always builds a plan; editing only when a financial field moved.
    // Compare the submitted values, not the watched ones, to avoid a render lag.
    const needsPlan = isEdit
      ? planKey(formValues) !== initialPreviewKey
      : true;

    if (needsPlan) {
      // Trust the preview only when it was built from exactly these values.
      const submittedPreviewKey = previewKey(previewInputFrom(formValues));

      if (!preview || previewKeyState !== submittedPreviewKey) {
        setStep(4);
        setFormError("ابتدا برنامه اقساط را از سرور دریافت کنید.");
        await loadPreview(previewInputFrom(formValues));
        return;
      }

      if (validateDecisions()) {
        setStep(5);
        setFormError("لطفاً خطاهای تصمیم پرداخت را اصلاح کنید.");
        return;
      }
    }

    const hasAnyDecision = Object.values(decisions).some(
      (draft) => draft.paid || draft.waivedLateDays != null,
    );

    // Decisions only land on the rebuilt plan; without a financial change they
    // would be silently dropped, so say so instead.
    if (isEdit && !needsPlan && hasAnyDecision) {
      setStep(5);
      setFormError(
        "برای اعمال تصمیم پرداخت روی اقساط، یکی از فیلدهای مالی (قیمت محصول، پیش‌پرداخت، تاریخ شروع یا تعداد اقساط) را تغییر دهید.",
      );
      return;
    }

    const payload: CreateInvoiceInput = needsPlan
      ? { ...formValues, installmentDecisions: buildInstallmentDecisions() }
      : { ...formValues, installmentDecisions: [] };

    // Editing the money wipes the old installments, so require an explicit yes.
    if (isEdit && needsPlan) {
      setConfirmError(null);
      setPendingPayload(payload);
      setConfirmOpen(true);
      return;
    }

    await submitPayload(payload);
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="rounded-card border border-line bg-surface p-5 shadow-card">
        <WizardStepper steps={STEPS} current={step} />
      </div>

      <form
        onSubmit={(e) => {
          void form.handleSubmit(onSubmit)(e);
        }}
        noValidate
        className="rounded-card border border-line bg-surface p-5 shadow-card sm:p-6"
      >
        {step === 0 ? (
          <StepCustomer
            form={form}
            errors={errors}
            selectedUser={selectedUser}
            setSelectedUser={setSelectedUser}
          />
        ) : null}

        {step === 1 ? (
          <StepProducts
            form={form}
            errors={errors}
            productsArray={productsArray}
            watchedProducts={watchedProducts}
            persistedFiles={persistedFiles}
          />
        ) : null}

        {step === 2 ? (
          <StepInvoiceInfo
            form={form}
            errors={errors}
            values={values}
            total={total}
          />
        ) : null}

        {step === 3 ? (
          <StepPledges
            form={form}
            errors={errors}
            pledgeArray={pledgeArray}
            watchedPledges={watchedPledges}
            persistedFiles={persistedFiles}
          />
        ) : null}

        {step === 4 ? (
          <StepPreview
            preview={previewReady ? preview : null}
            loading={previewLoading}
            error={previewError}
            onRetry={() => void loadPreview(currentPreviewInput)}
          />
        ) : null}

        {step === 5 ? (
          <StepDecisions
            preview={previewReady ? preview : null}
            decisions={decisions}
            today={today}
            activeDecisionNo={activeDecisionNo}
            onOpenDecision={setActiveDecisionNo}
            onCloseDecision={() => setActiveDecisionNo(null)}
            onSaveDecision={(no, draft) => {
              setDecisions((prev) => ({
                ...prev,
                [no]: { ...draft, error: null },
              }));
              const row = preview?.installments.find((i) => i.no === no);
              if (row) scheduleCalculate(no, draft);
            }}
            onClearDecision={(no) => {
              setDecisions((prev) => {
                const next = { ...prev };
                delete next[no];
                return next;
              });
            }}
          />
        ) : null}

        {step === 6 ? (
          <StepReview
            selectedUser={selectedUser}
            values={values}
            preview={previewReady ? preview : null}
            decisions={decisions}
          />
        ) : null}

        {formError ? (
          <Alert tone="error" className="mt-5">
            {formError}
          </Alert>
        ) : null}

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
          <Link
            href={
              isEdit && invoice
                ? routes.invoices.one(invoice._id)
                : routes.invoices.list
            }
            onClick={() => {
              if (!isEdit) resetWizard();
            }}
            className="text-xs font-medium text-ink-muted transition-colors hover:text-ink"
          >
            انصراف
          </Link>
          <div className="flex items-center gap-2">
            {step > 0 ? (
              <Button type="button" variant="secondary" onClick={back}>
                مرحله قبل
              </Button>
            ) : null}
            {step === 3 ? (
              <Button type="button" variant="ghost" onClick={() => setStep(4)}>
                رد کردن
              </Button>
            ) : null}
            {step < STEPS.length - 1 ? (
              <Button
                type="button"
                onClick={() => void next()}
                disabled={step === 4 && previewLoading}
              >
                مرحله بعد
              </Button>
            ) : null}
            {step === STEPS.length - 1 ? (
              <Button type="submit" isLoading={isSubmitting}>
                {isEdit ? "ذخیره تغییرات" : "ثبت فاکتور"}
              </Button>
            ) : null}
          </div>
        </div>
      </form>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={(open) => {
          setConfirmOpen(open);
          if (!open) {
            setConfirmError(null);
            setPendingPayload(null);
          }
        }}
        title="جایگزینی اقساط فاکتور"
        description={
          <div className="space-y-3">
            <p className="text-danger-text">
              با ذخیره این تغییرات،{" "}
              <strong className="font-bold text-ink">
                تمام اقساط فعلی این فاکتور پاک می‌شوند
              </strong>{" "}
              و برنامهٔ اقساط جدید با مبالغ و سررسیدهای تازه جایگزین می‌شود.
            </p>
            <p>
              تصمیم‌های پرداختی که در مرحله «تصمیم پرداخت» برای اقساط جدید
              ثبت کرده‌اید روی برنامهٔ جدید اعمال می‌شود. پرداخت‌های قبلی حفظ
              نمی‌شوند.
            </p>
            <p>این عملیات قابل بازگشت نیست.</p>
          </div>
        }
        error={confirmError}
        confirmLabel="تأیید و جایگزینی اقساط"
        cancelLabel="انصراف"
        tone="danger"
        onConfirm={async () => {
          if (!pendingPayload) return;

          const ok = await submitPayload(pendingPayload);

          if (ok) {
            setConfirmOpen(false);
            setPendingPayload(null);
          } else {
            setConfirmError(
              "ذخیره تغییرات ناموفق بود. خطاها را بررسی و دوباره تلاش کنید.",
            );
          }
        }}
      />
    </div>
  );
}

type FormProps = {
  form: ReturnType<typeof useForm<CreateInvoiceInput>>;
  errors: ReturnType<typeof useForm<CreateInvoiceInput>>["formState"]["errors"];
};

function StepCustomer({
  form,
  errors,
  selectedUser,
  setSelectedUser,
}: FormProps & {
  selectedUser: User | null;
  setSelectedUser: (u: User | null) => void;
}) {
  return (
    <div className="flex flex-col gap-5">
      <header>
        <h2 className="text-sm font-bold text-ink">انتخاب مشتری</h2>
        <p className="mt-1 text-xs text-ink-muted">
          مشتری را با نام، کد ملی یا شماره تماس پیدا کنید.
        </p>
      </header>
      <CustomerPicker
        selected={selectedUser}
        onSelect={(user) => {
          setSelectedUser(user);
          form.setValue("user", user?._id ?? "", { shouldValidate: true });
        }}
        error={errors.user?.message}
      />
    </div>
  );
}

function StepProducts({
  form,
  errors,
  productsArray,
  watchedProducts,
  persistedFiles,
}: FormProps & {
  productsArray: ReturnType<
    typeof useFieldArray<CreateInvoiceInput, "products">
  >;
  watchedProducts: CreateInvoiceInput["products"];
  persistedFiles: readonly string[];
}) {
  return (
    <div className="flex flex-col gap-6">
      <header>
        <h2 className="text-sm font-bold text-ink">محصولات</h2>
        <p className="mt-1 text-xs text-ink-muted">
          اطلاعات محصول را وارد کنید. افزودن تصویر و توضیحات اختیاری است.
        </p>
      </header>
      {errors.products?.message ? (
        <p className="text-xs leading-5 text-danger-text" role="alert">
          {errors.products.message}
        </p>
      ) : null}
      <div className="flex flex-col gap-5">
        {productsArray.fields.map((field, index) => {
          const product = watchedProducts[index];
          const productErrors = errors.products?.[index];
          return (
            <section
              key={field.id}
              className="flex flex-col gap-4 rounded-field border border-line bg-surface-sunken/40 p-4"
            >
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-xs font-bold text-ink">
                  محصول {toPersianDigits(index + 1)}
                </h3>
                {productsArray.fields.length > 1 ? (
                  <button
                    type="button"
                    onClick={() => productsArray.remove(index)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-danger-text"
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" /> حذف
                  </button>
                ) : null}
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field
                  id={`product-${index}-name`}
                  label="نام محصول"
                  required
                  error={productErrors?.name?.message}
                >
                  {(control) => (
                    <Input
                      {...control}
                      {...form.register(`products.${index}.name`)}
                      invalid={Boolean(productErrors?.name)}
                    />
                  )}
                </Field>
                <Field
                  id={`product-${index}-price`}
                  label="قیمت (تومان)"
                  required
                  error={productErrors?.price?.message}
                >
                  {(control) => (
                    <CurrencyInput
                      {...control}
                      value={product?.price ?? 0}
                      onChange={(price) =>
                        form.setValue(`products.${index}.price`, price, {
                          shouldValidate: form.formState.isSubmitted,
                          shouldDirty: true,
                        })
                      }
                      invalid={Boolean(productErrors?.price)}
                    />
                  )}
                </Field>
                <Field
                  id={`product-${index}-imei`}
                  label="IMEI"
                  error={productErrors?.imei?.message}
                  hint="اختیاری"
                >
                  {(control) => (
                    <Input
                      {...control}
                      {...form.register(`products.${index}.imei`)}
                      dir="ltr"
                      inputMode="numeric"
                      invalid={Boolean(productErrors?.imei)}
                    />
                  )}
                </Field>
                <Field
                  id={`product-${index}-details`}
                  label="توضیحات (اختیاری)"
                  error={productErrors?.details?.message}
                  className="sm:col-span-2"
                >
                  {(control) => (
                    <Textarea
                      {...control}
                      {...form.register(`products.${index}.details`)}
                      invalid={Boolean(productErrors?.details)}
                      className="min-h-20"
                    />
                  )}
                </Field>
              </div>
              <ImageUploader
                label="تصاویر محصول (اختیاری)"
                description="در صورت عدم انتخاب، تصویر پیش‌فرض نمایش داده می‌شود"
                multiple
                compact
                persisted={persistedFiles}
                value={product?.pictures ?? []}
                onChange={(next) =>
                  form.setValue(`products.${index}.pictures`, next, {
                    shouldValidate: form.formState.isSubmitted,
                    shouldDirty: true,
                  })
                }
              />
              {productErrors?.pictures?.message ? (
                <p className="text-xs leading-5 text-danger-text" role="alert">
                  {productErrors.pictures.message}
                </p>
              ) : null}
            </section>
          );
        })}
      </div>
      <div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => productsArray.append(emptyProduct())}
        >
          <Plus className="size-4" aria-hidden="true" /> افزودن محصول
        </Button>
      </div>
    </div>
  );
}

function StepInvoiceInfo({
  form,
  errors,
  values,
  total,
}: FormProps & { values: CreateInvoiceInput; total: number }) {
  return (
    <div className="flex flex-col gap-5">
      <header>
        <h2 className="text-sm font-bold text-ink">مشخصات فاکتور</h2>
      </header>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-field border border-brand-200 bg-brand-50 px-4 py-3">
        <span className="text-xs font-medium text-ink-muted">
          مبلغ کل محصولات
        </span>
        <strong className="text-base font-bold text-ink tabular-nums">
          {formatNumber(total)}{" "}
          <span className="text-xs font-medium text-ink-muted">تومان</span>
        </strong>
      </div>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Field
          id="startDate"
          label="تاریخ شروع"
          required
          error={errors.start_date?.message}
          hint="تاریخ شمسی؛ روز حداکثر ۳۰"
        >
          {(control) => (
            <JalaliDatePicker
              id={control.id}
              value={jalaliInputToIso(values.start_date)}
              onChange={(iso) =>
                form.setValue("start_date", iso ? isoToJalaliInput(iso) : "", {
                  shouldValidate: form.formState.isSubmitted,
                })
              }
              invalid={Boolean(errors.start_date)}
              aria-describedby={control["aria-describedby"]}
            />
          )}
        </Field>
        <Field
          id="installmentCount"
          label="تعداد اقساط"
          required
          error={errors.installmentCount?.message}
          hint={`بین ${toPersianDigits(validation.invoice.installmentCount.min)} تا ${toPersianDigits(validation.invoice.installmentCount.max)} قسط`}
        >
          {(control) => (
            <Input
              {...control}
              {...form.register("installmentCount", {
                setValueAs: numericValue,
              })}
              type="number"
              min={validation.invoice.installmentCount.min}
              max={validation.invoice.installmentCount.max}
              inputMode="numeric"
              invalid={Boolean(errors.installmentCount)}
            />
          )}
        </Field>
        <Field
          id="downPayment"
          label="پیش‌پرداخت (تومان)"
          required
          error={errors.downPayment?.message}
          className="sm:col-span-2"
        >
          {(control) => (
            <CurrencyInput
              {...control}
              value={values.downPayment ?? 0}
              onChange={(downPayment) =>
                form.setValue("downPayment", downPayment, {
                  shouldValidate: form.formState.isSubmitted,
                  shouldDirty: true,
                })
              }
              invalid={Boolean(errors.downPayment)}
            />
          )}
        </Field>
      </div>
    </div>
  );
}

function StepPledges({
  form,
  errors,
  pledgeArray,
  watchedPledges,
  persistedFiles,
}: FormProps & {
  pledgeArray: ReturnType<typeof useFieldArray<CreateInvoiceInput, "pledge">>;
  watchedPledges: CreateInvoiceInput["pledge"];
  persistedFiles: readonly string[];
}) {
  return (
    <div className="flex flex-col gap-6">
      <header>
        <h2 className="text-sm font-bold text-ink">ضمانت‌ها</h2>
        <p className="mt-1 text-xs text-ink-muted">این مرحله اختیاری است.</p>
      </header>
      {pledgeArray.fields.length === 0 ? (
        <p className="rounded-field bg-surface-sunken px-4 py-8 text-center text-xs text-ink-muted">
          هنوز ضمانتی اضافه نشده است.
        </p>
      ) : null}
      <div className="flex flex-col gap-5">
        {pledgeArray.fields.map((field, index) => {
          const pledge = watchedPledges[index];
          const pledgeErrors = errors.pledge?.[index];
          return (
            <section
              key={field.id}
              className="flex flex-col gap-4 rounded-field border border-line bg-surface-sunken/40 p-4"
            >
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-xs font-bold text-ink">
                  ضمانت {toPersianDigits(index + 1)}
                </h3>
                <button
                  type="button"
                  onClick={() => pledgeArray.remove(index)}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-danger-text"
                >
                  <Trash2 className="size-3.5" aria-hidden="true" /> حذف
                </button>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field
                  id={`pledge-${index}-name`}
                  label="نام ضمانت"
                  required
                  error={pledgeErrors?.name?.message}
                >
                  {(control) => (
                    <Input
                      {...control}
                      {...form.register(`pledge.${index}.name`)}
                      invalid={Boolean(pledgeErrors?.name)}
                    />
                  )}
                </Field>
                <Field
                  id={`pledge-${index}-details`}
                  label="توضیحات (اختیاری)"
                  error={pledgeErrors?.details?.message}
                >
                  {(control) => (
                    <Input
                      {...control}
                      {...form.register(`pledge.${index}.details`)}
                      invalid={Boolean(pledgeErrors?.details)}
                    />
                  )}
                </Field>
              </div>
              <ImageUploader
                label="تصویر ضمانت (اختیاری)"
                description="در صورت عدم انتخاب، تصویر پیش‌فرض نمایش داده می‌شود"
                compact
                persisted={persistedFiles}
                value={pledge?.picture ? [pledge.picture] : []}
                onChange={(next) =>
                  form.setValue(`pledge.${index}.picture`, next[0] ?? "", {
                    shouldValidate: form.formState.isSubmitted,
                    shouldDirty: true,
                  })
                }
              />
              {pledgeErrors?.picture?.message ? (
                <p className="text-xs leading-5 text-danger-text" role="alert">
                  {pledgeErrors.picture.message}
                </p>
              ) : null}
            </section>
          );
        })}
      </div>
      <div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => pledgeArray.append(emptyPledge())}
        >
          <Plus className="size-4" aria-hidden="true" /> افزودن ضمانت
        </Button>
      </div>
    </div>
  );
}

function StepPreview({
  preview,
  loading,
  error,
  onRetry,
}: {
  preview: InvoicePreview | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}) {
  return (
    <div className="flex flex-col gap-5">
      <header>
        <h2 className="text-sm font-bold text-ink">برنامه اقساط</h2>
        <p className="mt-1 text-xs text-ink-muted">پیشنمایشی از جزییات اقساط</p>
      </header>

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-10 text-xs text-ink-muted">
          <Spinner /> در حال دریافت برنامه اقساط…
        </div>
      ) : error ? (
        <div className="flex flex-col gap-3">
          <Alert tone="error">{error}</Alert>
          <div>
            <Button type="button" variant="secondary" onClick={onRetry}>
              تلاش دوباره
            </Button>
          </div>
        </div>
      ) : preview ? (
        <>
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <ReviewItem
              label="مبلغ کل"
              value={`${formatNumber(preview.totalAmount)} تومان`}
            />
            <ReviewItem
              label="پیش‌پرداخت"
              value={`${formatNumber(preview.downPayment)} تومان`}
            />
            <ReviewItem
              label="تعداد اقساط"
              value={toPersianDigits(preview.installmentCount)}
            />
          </dl>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[36rem] border-collapse text-xs">
              <thead>
                <tr className="text-ink-muted">
                  <th className="pb-2 text-start font-medium">شماره</th>
                  <th className="pb-2 text-start font-medium">سررسید</th>
                  <th className="pb-2 text-start font-medium">مبلغ قسط</th>
                  <th className="pb-2 text-start font-medium">مبلغ با سود</th>
                  <th className="pb-2 text-start font-medium">وضعیت اولیه</th>
                </tr>
              </thead>
              <tbody>
                {preview.installments.map((row) => (
                  <tr key={row.no} className="border-t border-line">
                    <td className="py-2 pe-3 font-bold text-ink tabular-nums">
                      {toPersianDigits(row.no)}
                    </td>
                    <td className="py-2 pe-3 text-ink tabular-nums">
                      {toPersianDigits(row.dueDateJalaly)}
                    </td>
                    <td className="py-2 pe-3 text-ink tabular-nums">
                      {formatNumber(row.amount)}
                    </td>
                    <td className="py-2 pe-3 text-ink tabular-nums">
                      {formatNumber(row.amountWithInterest)}
                    </td>
                    <td className="py-2 text-ink-muted">
                      {row.isPast ? "سررسید گذشته" : "آینده"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <p className="text-xs text-ink-muted">
          برنامه اقساط هنوز دریافت نشده است.
        </p>
      )}
    </div>
  );
}

function StepDecisions({
  preview,
  decisions,
  today,
  activeDecisionNo,
  onOpenDecision,
  onCloseDecision,
  onSaveDecision,
  onClearDecision,
}: {
  preview: InvoicePreview | null;
  decisions: Record<number, DecisionDraft>;
  today: string;
  activeDecisionNo: number | null;
  onOpenDecision: (no: number) => void;
  onCloseDecision: () => void;
  onSaveDecision: (no: number, draft: DecisionDraft) => void;
  onClearDecision: (no: number) => void;
}) {
  if (!preview)
    return <Alert tone="error">ابتدا برنامه اقساط را دریافت کنید.</Alert>;

  const activeRow =
    preview.installments.find((i) => i.no === activeDecisionNo) ?? null;
  const activeDraft = activeRow ? decisions[activeRow.no] : undefined;

  return (
    <div className="flex flex-col gap-5">
      <header>
        <h2 className="text-sm font-bold text-ink">تصمیم پرداخت</h2>
        <p className="mt-1 text-xs text-ink-muted">
          اقساط را در جدول بررسی کنید. برای ثبت پرداخت یا بخشودگی، از دکمه
          عملیات مودال را باز کنید.
        </p>
      </header>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[44rem] border-collapse text-xs">
          <thead>
            <tr className="text-ink-muted">
              <th className="pb-2 text-start font-medium">شماره قسط</th>
              <th className="pb-2 text-start font-medium">سررسید</th>
              <th className="pb-2 text-start font-medium">مبلغ با سود</th>
              <th className="pb-2 text-start font-medium">وضعیت/قابل پرداخت</th>
              <th className="pb-2 text-start font-medium">عملیات</th>
            </tr>
          </thead>
          <tbody>
            {preview.installments.map((row) => {
              const draft = decisions[row.no];
              const payable =
                draft?.financials?.payableAmount ?? row.amountWithInterest;
              const hasDecision = Boolean(
                draft?.paid || draft?.waivedLateDays != null,
              );
              return (
                <tr key={row.no} className="border-t border-line align-top">
                  <td className="py-3 pe-3 font-bold text-ink tabular-nums">
                    {toPersianDigits(row.no)}
                  </td>
                  <td className="py-3 pe-3 text-ink tabular-nums">
                    {toPersianDigits(row.dueDateJalaly)}
                    {row.isPast ? (
                      <span className="bg-danger-tint ms-2 rounded-full px-2 py-0.5 text-[10px] text-danger-text">
                        سررسید گذشته
                      </span>
                    ) : null}
                  </td>
                  <td className="py-3 pe-3 text-ink tabular-nums">
                    {formatNumber(row.amountWithInterest)} تومان
                  </td>
                  <td className="py-3 pe-3 text-ink-muted">
                    <div className="flex flex-col gap-1">
                      <span className="font-medium text-ink tabular-nums">
                        {formatNumber(payable)} تومان
                      </span>
                      <span>
                        {draft?.paid
                          ? `پرداخت‌شده${draft.paidAt ? ` (${toPersianDigits(draft.paidAt)})` : ""}`
                          : draft?.waivedLateDays != null
                            ? `بخشودگی ${toPersianDigits(draft.waivedLateDays)} روز`
                            : "در انتظار"}
                      </span>
                      {draft?.error ? (
                        <span className="text-[11px] text-danger-text">
                          {draft.error}
                        </span>
                      ) : null}
                    </div>
                  </td>
                  <td className="py-3">
                    <Button
                      type="button"
                      size="sm"
                      variant={hasDecision ? "secondary" : "primary"}
                      onClick={() => onOpenDecision(row.no)}
                    >
                      {hasDecision ? "ویرایش پرداخت" : "پرداخت"}
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {activeRow ? (
        <InstallmentDecisionDialog
          key={activeRow.no}
          open={activeDecisionNo === activeRow.no}
          row={activeRow}
          draft={activeDraft}
          today={today}
          onOpenChange={(open) => {
            if (!open) onCloseDecision();
          }}
          onSave={(draft) => {
            onSaveDecision(activeRow.no, draft);
            onCloseDecision();
          }}
          onClear={() => {
            onClearDecision(activeRow.no);
            onCloseDecision();
          }}
        />
      ) : null}
    </div>
  );
}

function InstallmentDecisionDialog({
  open,
  row,
  draft,
  today,
  onOpenChange,
  onSave,
  onClear,
}: {
  open: boolean;
  row: InvoicePreview["installments"][number];
  draft?: DecisionDraft;
  today: string;
  onOpenChange: (open: boolean) => void;
  onSave: (draft: DecisionDraft) => void;
  onClear: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const calcReq = useRef(0);
  const [local, setLocal] = useState<DecisionDraft>(
    draft
      ? { ...draft, paid: true, paidAt: draft.paidAt || today }
      : {
          paid: true,
          paidAt: today,
          waivedLateDays: null,
          paymentReceipt: null,
          paymentDescription: "",
        },
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const fin = local.financials;
  const daysOverdue = fin?.daysOverdue ?? (row.isPast ? undefined : 0);
  const showWaiver = row.isPast || (daysOverdue ?? 0) > 0;
  const payableAmount = fin?.payableAmount ?? row.amountWithInterest;
  const latePenalty = fin?.latePenalty ?? 0;
  const hasExistingDecision = Boolean(
    draft?.paid || draft?.waivedLateDays != null,
  );

  useEffect(() => {
    if (!open) return;
    const reqId = ++calcReq.current;
    const timer = setTimeout(() => {
      setLocal((prev) => ({ ...prev, loading: true, error: null }));
      void installmentsApi
        .calculate({
          amountWithInterest: row.amountWithInterest,
          dueDate: row.dueDateJalaly,
          paidAt: local.paidAt || undefined,
          waivedLateDays: local.waivedLateDays ?? undefined,
        })
        .then((result) => {
          if (reqId !== calcReq.current) return;
          if (!result.ok) {
            setLocal((prev) => ({
              ...prev,
              loading: false,
              error: result.message,
            }));
            return;
          }
          setLocal((prev) => {
            if (reqId !== calcReq.current) return prev;
            let waived = prev.waivedLateDays;
            let clampMsg: string | null = null;
            if (waived != null && waived > result.data.daysOverdue) {
              waived = result.data.daysOverdue;
              clampMsg = `بخشودگی به ${toPersianDigits(result.data.daysOverdue)} روز تنظیم شد.`;
            }
            return {
              ...prev,
              loading: false,
              financials: result.data,
              waivedLateDays: waived,
              error: clampMsg,
            };
          });
        });
    }, 300);

    return () => clearTimeout(timer);
  }, [
    open,
    local.paidAt,
    local.waivedLateDays,
    row.amountWithInterest,
    row.dueDateJalaly,
  ]);

  function updateLocal(patch: Partial<DecisionDraft>) {
    setLocal((prev) => ({ ...prev, ...patch, error: null }));
  }

  function validateLocal(): string | null {
    if (local.paidAt && local.paidAt > today)
      return "تاریخ پرداخت نمی‌تواند بعد از امروز باشد.";
    if (local.waivedLateDays != null) {
      if (!Number.isInteger(local.waivedLateDays) || local.waivedLateDays < 0) {
        return "تعداد روزهای بخشودگی باید عدد صحیح و نامنفی باشد.";
      }
      if (daysOverdue != null && local.waivedLateDays > daysOverdue) {
        return `بخشودگی نمی‌تواند بیشتر از ${toPersianDigits(daysOverdue)} روز دیرکرد باشد.`;
      }
    }
    return null;
  }

  function handleSave() {
    const message = validateLocal();
    if (message) {
      setLocal((prev) => ({ ...prev, error: message }));
      return;
    }
    onSave({
      ...local,
      paid: true,
      paidAt: local.paidAt || today,
      loading: false,
      error: null,
    });
  }

  const [portalTarget, setPortalTarget] = useState<HTMLDivElement | null>(null);

  return (
    <dialog
      ref={dialogRef}
      onCancel={(event) => {
        event.preventDefault();
        onOpenChange(false);
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) onOpenChange(false);
      }}
      className="m-auto w-[min(32rem,calc(100vw-2rem))] overflow-hidden rounded-card border border-line bg-surface p-0 text-ink shadow-panel backdrop:bg-ink/40 backdrop:backdrop-blur-[2px]"
    >
      <div
        ref={setPortalTarget}
        className="max-h-[min(85dvh,44rem)] overflow-y-auto p-6"
      >
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h2 className="text-base font-black text-ink">
              {hasExistingDecision ? "ویرایش پرداخت" : "ثبت پرداخت"} قسط{" "}
              {toPersianDigits(row.no)}
            </h2>
          </div>

          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-field bg-surface-sunken px-4 py-3 text-xs">
            <div className="flex flex-col gap-0.5">
              <dt className="text-[11px] text-ink-muted">سررسید</dt>
              <dd className="font-bold text-ink">
                {toPersianDigits(row.dueDateJalaly)}
              </dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-[11px] text-ink-muted">مبلغ با سود</dt>
              <dd className="font-bold tabular-nums">
                {formatNumber(row.amountWithInterest)} تومان
              </dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-[11px] text-ink-muted">روزهای دیرکرد</dt>
              <dd className="font-bold text-danger-text tabular-nums">
                {toPersianDigits(daysOverdue ?? 0)} روز
              </dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-[11px] text-ink-muted">جریمه دیرکرد</dt>
              <dd className="font-bold text-danger-text tabular-nums">
                {formatNumber(latePenalty)} تومان
              </dd>
            </div>
          </dl>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field
              id={`modal-paidAt-${row.no}`}
              label="تاریخ پرداخت"
              hint="پیش‌فرض امروز"
            >
              {(control) => (
                <JalaliDatePicker
                  id={control.id}
                  value={jalaliInputToIso(local.paidAt)}
                  onChange={(iso) =>
                    updateLocal({ paidAt: iso ? isoToJalaliInput(iso) : "" })
                  }
                  maxDate={jalaliInputToIso(today)}
                  portal={Boolean(portalTarget)}
                  portalTarget={portalTarget ?? undefined}
                  aria-describedby={control["aria-describedby"]}
                />
              )}
            </Field>

            {showWaiver ? (
              <Field
                id={`modal-waived-${row.no}`}
                label="بخشودگی (روز)"
                hint={
                  daysOverdue != null
                    ? `حداکثر ${toPersianDigits(daysOverdue)} روز`
                    : "پس از محاسبه مشخص می‌شود"
                }
              >
                {(control) => (
                  <Input
                    {...control}
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    placeholder="۰"
                    value={
                      local.waivedLateDays == null
                        ? ""
                        : String(local.waivedLateDays)
                    }
                    onChange={(e) => {
                      const raw = digitsOnly(e.target.value);
                      updateLocal({
                        waivedLateDays: raw === "" ? null : Number(raw),
                      });
                    }}
                  />
                )}
              </Field>
            ) : null}
          </div>

          {local.loading ? (
            <p className="inline-flex items-center gap-2 text-[11px] text-ink-muted">
              <Spinner /> در حال محاسبه مبلغ قابل پرداخت…
            </p>
          ) : null}

          <ImageUploader
            label="تصویر رسید پرداخت (اختیاری)"
            description="JPG، PNG یا WEBP — حداکثر ۵ مگابایت"
            value={local.paymentReceipt ? [local.paymentReceipt] : []}
            onChange={(next) =>
              updateLocal({ paymentReceipt: next[0] ?? null })
            }
          />
          <Field
            id={`modal-desc-${row.no}`}
            label="توضیحات پرداخت"
            hint="اختیاری — حداکثر ۱۰۰۰ کاراکتر"
          >
            {(control) => (
              <Textarea
                {...control}
                value={local.paymentDescription}
                maxLength={1000}
                onChange={(e) =>
                  updateLocal({ paymentDescription: e.target.value })
                }
              />
            )}
          </Field>

          {local.error ? <Alert tone="error">{local.error}</Alert> : null}
        </div>
      </div>

      <div className="sticky bottom-0 flex flex-wrap items-end justify-between gap-3 border-t border-line bg-surface-sunken px-6 py-4">
        <div className="flex flex-col gap-0.5">
          <dt className="text-[11px] text-ink-muted">قابل پرداخت</dt>
          <dd className="font-bold text-ink tabular-nums">
            {formatNumber(payableAmount)} تومان
          </dd>
        </div>
        <div className="flex items-center gap-2">
          {hasExistingDecision ? (
            <Button type="button" variant="ghost" size="sm" onClick={onClear}>
              حذف پرداخت
            </Button>
          ) : null}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => onOpenChange(false)}
          >
            انصراف
          </Button>
          <Button
            type="button"
            size="sm"
            isLoading={local.loading}
            onClick={handleSave}
          >
            ذخیره پرداخت
          </Button>
        </div>
      </div>
    </dialog>
  );
}

function StepReview({
  selectedUser,
  values,
  preview,
  decisions,
}: {
  selectedUser: User | null;
  values: CreateInvoiceInput;
  preview: InvoicePreview | null;
  decisions: Record<number, DecisionDraft>;
}) {
  const paidCount = Object.values(decisions).filter((d) => d.paid).length;
  const waivedCount = Object.values(decisions).filter(
    (d) => d.waivedLateDays != null,
  ).length;

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h2 className="text-sm font-bold text-ink">جمع‌بندی و ثبت</h2>
        <p className="mt-1 text-xs text-ink-muted">
          با ثبت، فاکتور و تصمیم‌های پرداخت شما ذخیره می‌شوند.
        </p>
      </header>
      <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
        <ReviewItem
          label="مشتری"
          value={
            selectedUser
              ? `${selectedUser.name} ${selectedUser.lastName}`.trim()
              : "—"
          }
        />
        <ReviewItem
          label="کد ملی"
          value={selectedUser ? toPersianDigits(selectedUser.nationalId) : "—"}
          ltr
        />
        <ReviewItem
          label="تاریخ شروع"
          value={toPersianDigits(values.start_date || "—")}
        />
        <ReviewItem
          label="تعداد اقساط"
          value={toPersianDigits(
            preview?.installmentCount ?? values.installmentCount ?? 0,
          )}
        />
        <ReviewItem
          label="مبلغ کل"
          value={formatNumber(preview?.totalAmount ?? 0)}
        />
        <ReviewItem
          label="پیش‌پرداخت"
          value={formatNumber(preview?.downPayment ?? values.downPayment ?? 0)}
        />
        <ReviewItem
          label="اقساط پرداخت‌شده"
          value={toPersianDigits(paidCount)}
        />
        <ReviewItem
          label="اقساط دارای بخشودگی"
          value={toPersianDigits(waivedCount)}
        />
      </dl>
      {preview ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[32rem] border-collapse text-xs">
            <thead>
              <tr className="text-ink-muted">
                <th className="pb-2 text-start font-medium">قسط</th>
                <th className="pb-2 text-start font-medium">سررسید</th>
                <th className="pb-2 text-start font-medium">قابل پرداخت</th>
                <th className="pb-2 text-start font-medium">تصمیم</th>
              </tr>
            </thead>
            <tbody>
              {preview.installments.map((row) => {
                const d = decisions[row.no];
                const fin = d?.financials;
                return (
                  <tr key={row.no} className="border-t border-line">
                    <td className="py-2 pe-3 font-bold text-ink">
                      {toPersianDigits(row.no)}
                    </td>
                    <td className="py-2 pe-3 text-ink-muted">
                      {toPersianDigits(row.dueDateJalaly)}
                    </td>
                    <td className="py-2 pe-3 text-ink tabular-nums">
                      {formatNumber(
                        fin?.payableAmount ?? row.amountWithInterest,
                      )}
                    </td>
                    <td className="py-2 text-ink-muted">
                      {d?.paid
                        ? `پرداخت‌شده ${toPersianDigits(d.paidAt || "")}`
                        : "در انتظار"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}

function ReviewItem({
  label,
  value,
  ltr = false,
}: {
  label: string;
  value: string;
  ltr?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1 border-b border-line/70 pb-2">
      <dt className="text-[11px] text-ink-muted">{label}</dt>
      <dd
        className="text-sm font-medium break-words text-ink"
        dir={ltr ? "ltr" : undefined}
      >
        {value}
      </dd>
    </div>
  );
}
