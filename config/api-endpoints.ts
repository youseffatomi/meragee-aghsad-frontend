/**
 * Backend paths, mirroring the API contract documented in `AGENTS.md`.
 *
 * Paths that carry an identifier are functions, so a caller cannot forget to
 * encode the value. The base URL is *not* included here — that belongs to
 * `config/env.ts` and is only ever read on the server.
 */
export const apiEndpoints = {
  auth: {
    sendOtp: "/auth/login/send-otp",
    verifyOtp: "/auth/login/verify-otp",
    refresh: "/auth/refresh",
  },

  users: {
    all: "/users/find/all",
    me: "/users/find/me",
    one: (id: string) => `/users/find/one/${encodeURIComponent(id)}`,
    list: "/users/search",
    create: "/users/create",
    update: (id: string) => `/users/update/${encodeURIComponent(id)}`,
    changeRole: (id: string) => `/users/${encodeURIComponent(id)}/role`,
    remove: (id: string) => `/users/remove/${encodeURIComponent(id)}`,
    roles: "/users/roles",
    checkPhoneUnique: "/users/check-phone-unique",
    checkNationalIdUnique: "/users/check-nationalid-unique",
    search: (nationalId: string) => `/users/search/${encodeURIComponent(nationalId)}`,
  },

  invoices: {
    create: "/invoice",
    preview: "/invoice/preview",
    one: (invoiceId: string) => `/invoice/find/one/${encodeURIComponent(invoiceId)}`,
    update: (invoiceId: string) => `/invoice/${encodeURIComponent(invoiceId)}`,
    search: "/invoice/search",
    pdf: (invoiceId: string) => `/invoice/${encodeURIComponent(invoiceId)}/pdf`,
    remove: (invoiceId: string) => `/invoice/${encodeURIComponent(invoiceId)}`,
    public: (token: string) => `/public/invoice/${encodeURIComponent(token)}`,
  },

  installments: {
    search: "/installments/search",
    pay: "/installments/paid",
    revert: "/installments/revert",
    calculate: "/installments/calculate",
    one: (installmentId: string) => `/installments/${encodeURIComponent(installmentId)}`,
    update: (installmentId: string) =>
      `/installments/${encodeURIComponent(installmentId)}`,
  },

  products: {
    search: "/products/search",
  },

  dashboard: "/dashboard",

  reports: {
    summary: "/reports/financial/summary",
    trend: "/reports/financial/trend",
    invoices: "/reports/financial/invoices",
    customers: "/reports/financial/customers",
    products: "/reports/financial/products",
    export: "/reports/financial/export",
  },

  files: {
    send: "/file/send",
    remove: "/file/delete",
  },

  sms: {
    credit: "/sms/credit",
    logs: "/sms/logs",
  },
} as const;

/**
 * Our own Route Handlers — the Browser-For-Frontend layer. The browser talks
 * only to these; they in turn call the endpoints above with the session token.
 */
export const bffEndpoints = {
  auth: {
    sendOtp: "/api/auth/send-otp",
    verifyOtp: "/api/auth/verify-otp",
    refresh: "/api/auth/refresh",
    logout: "/api/auth/logout",
  },

  users: {
    create: "/api/users",
    one: (id: string) => `/api/users/${encodeURIComponent(id)}`,
    changeRole: (id: string) => `/api/users/${encodeURIComponent(id)}/role`,
    search: "/api/users/search",
    checkUnique: "/api/users/check-unique",
  },

  invoices: {
    create: "/api/invoices",
    preview: "/api/invoices/preview",
    update: (id: string) => `/api/invoices/${encodeURIComponent(id)}`,
    pdf: (id: string) => `/api/invoices/${encodeURIComponent(id)}/pdf`,
    remove: (id: string) => `/api/invoices/${encodeURIComponent(id)}`,
  },

  installments: {
    pay: "/api/installments/pay",
    revert: "/api/installments/revert",
    calculate: "/api/installments/calculate",
    one: (id: string) => `/api/installments/${encodeURIComponent(id)}`,
    update: (id: string) => `/api/installments/${encodeURIComponent(id)}`,
  },

  files: {
    upload: "/api/files/upload",
    remove: "/api/files/delete",
  },

  reports: {
    export: "/api/reports/export",
  },
} as const;
