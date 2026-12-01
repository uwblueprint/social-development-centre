/**
 * The Payments page's view state as search params, so any view can be bookmarked, shared or reopened.
 *
 *   range    2026-01..2026-03 | 2026-11 (one month) | all        (default: the last 12 months, left out)
 *   tab      transactions                                          (default: overview, left out). Old
 *            tab=tiers links redirect to /admin/join-page, where tiers are now (page.tsx).
 *   on       2026-11-08 (a week) | 2026-03 (a month or quarter) | 2025   the chart column opened in Transactions
 *   q        search text (Transactions)
 *   tier     friend,supporter (Transactions)
 *   type     membership | gifted | declined | chargeback   what the row is (Transactions)
 *   status   matched | unmatched   linked to a person or not (Transactions). Old links with
 *            status=declined or status=gifted open as the matching type.
 *   method   online | etransfer | cash | cheque   how it was paid (Transactions, demo data only)
 *   page     2 and up (Transactions; 1 is left out)
 *   payment  the payment whose details are open (Transactions)
 *
 * The links to it and the writer are in src/lib/links.ts (paymentsHref, writePaymentsParams).
 * Anything invalid falls back to its default without a message. Defaults never appear in the URL.
 */
import { writePaymentsParams } from "@/lib/links";
import type { Period, PaymentsData } from "./data";
import { defaultPeriod, periodBuckets } from "./data";

export type Tab = "overview" | "transactions";

export interface PaymentsUrl {
  period: Period;
  tab: Tab;
  /** The chart column's key ("2026-11-08", "2026-03" or "2025"), or null. */
  on: string | null;
  q: string;
  tiers: string[];
  types: string[];
  statuses: string[];
  methods: string[];
  page: number;
  payment: string | null;
}

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
export const TYPE_VALUES = ["membership", "gifted", "declined", "chargeback"];
export const STATUS_VALUES = ["matched", "unmatched"];
export const METHOD_VALUES = ["online", "etransfer", "cash", "cheque"] as const;
/** Status values from before the Type filter existed: they now name a type. */
const OLD_STATUS_TYPES = ["declined", "gifted"];

/** The first and last months anyone can pick: from the first payment to this month. */
export function monthBounds(data: PaymentsData) {
  return { min: (data.payments[0]?.paidAt ?? data.today).slice(0, 7), max: data.today.slice(0, 7) };
}

function parsePeriod(text: string | null, data: PaymentsData): Period {
  const fallback = defaultPeriod(data);
  if (!text) return fallback;
  if (text === "all") return null;
  const { min, max } = monthBounds(data);
  const [from, to = from, extra] = text.split("..");
  if (extra !== undefined || !MONTH.test(from) || !MONTH.test(to) || from > to || from < min || to > max) return fallback;
  return { from, to };
}

export function parseUrl(params: URLSearchParams, data: PaymentsData): PaymentsUrl {
  const period = parsePeriod(params.get("range"), data);
  const tabText = params.get("tab");
  const tab: Tab = tabText === "transactions" ? tabText : "overview";

  const onText = params.get("on");
  const on =
    onText && periodBuckets(period, data).some((b) => b.key === onText && b.range.from <= data.today) ? onText : null;

  const base: PaymentsUrl = { period, tab, on, q: "", tiers: [], types: [], statuses: [], methods: [], page: 1, payment: null };
  // Search, filters, page and details belong to Transactions; on another tab they don't apply.
  if (tab !== "transactions") return base;

  // Real data has no tier on a payment, gifted memberships, declined rows or manual payments yet, so those filters don't exist there.
  const methodValues: readonly string[] = data.live ? [] : METHOD_VALUES;
  const tierIds = new Set(data.live ? [] : data.tiers.map((t) => t.id));
  const typeValues = data.live ? TYPE_VALUES.filter((t) => t !== "gifted" && t !== "declined") : TYPE_VALUES;
  const pageNumber = Number(params.get("page"));
  const statusList = (params.get("status") ?? "").split(",");
  const paymentId = params.get("payment");
  return {
    ...base,
    q: (params.get("q") ?? "").trim(),
    tiers: (params.get("tier") ?? "").split(",").filter((id, i, all) => tierIds.has(id) && all.indexOf(id) === i),
    types: [...(params.get("type") ?? "").split(","), ...statusList.filter((s) => OLD_STATUS_TYPES.includes(s))].filter(
      (t, i, all) => typeValues.includes(t) && all.indexOf(t) === i,
    ),
    statuses: statusList.filter((s, i, all) => STATUS_VALUES.includes(s) && all.indexOf(s) === i),
    methods: (params.get("method") ?? "").split(",").filter((m, i, all) => methodValues.includes(m) && all.indexOf(m) === i),
    page: Number.isInteger(pageNumber) && pageNumber > 1 ? pageNumber : 1,
    payment: paymentId && data.payments.some((p) => p.id === paymentId) ? paymentId : null,
  };
}

/** The search string for a view (the shared writer in src/lib/links.ts). Params this page doesn't own (?state, ?grid) are carried over from `current`. */
export function toSearch(state: PaymentsUrl, data: PaymentsData, current: URLSearchParams): string {
  const fallback = defaultPeriod(data);
  const { period } = state;
  const range =
    period === null ? "all" : period.from !== fallback.from || period.to !== fallback.to ? (period.from === period.to ? period.from : `${period.from}..${period.to}`) : null;
  return writePaymentsParams(new URLSearchParams(current), {
    tab: state.tab,
    range,
    on: state.on,
    q: state.q,
    tier: state.tiers,
    type: state.types,
    status: state.statuses,
    method: state.methods,
    page: state.page,
    payment: state.payment,
  }).toString();
}
