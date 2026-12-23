import type { BillingCycle, Subscription } from "@/types/subscription";
import { isSameMonthYear, safeParseDate } from "./dates";
import { endOfMonth, startOfMonth } from "date-fns";
import { generateSubscriptionEvents } from "./calendar";

export function annualMultiplier(cycle: BillingCycle, customBillingDays?: number): number {
  switch (cycle) {
    case "weekly":
      return 52;
    case "monthly":
      return 12;
    case "quarterly":
      return 4;
    case "half-yearly":
      return 2;
    case "yearly":
      return 1;
    case "custom": {
      const days = Math.max(1, Number(customBillingDays) || 30);
      return 365 / days;
    }
    default:
      return 12;
  }
}

export function annualizedCost(sub: Pick<Subscription, "price" | "billingCycle" | "customBillingDays" | "renewalType">): number {
  if (sub.renewalType === "one-time") return sub.price;
  return sub.price * annualMultiplier(sub.billingCycle, sub.customBillingDays);
}

export function monthlyEquivalentCost(
  sub: Pick<Subscription, "price" | "billingCycle" | "customBillingDays" | "renewalType">
): number {
  if (sub.renewalType === "one-time") return sub.price;
  return annualizedCost(sub) / 12;
}

export function cycleLabel(cycle: BillingCycle, customBillingDays?: number): string {
  switch (cycle) {
    case "weekly":
      return "Weekly";
    case "monthly":
      return "Monthly";
    case "quarterly":
      return "Quarterly";
    case "half-yearly":
      return "Half-yearly";
    case "yearly":
      return "Yearly";
    case "custom":
      return customBillingDays ? `Every ${customBillingDays}d` : "Custom";
    default:
      return "Monthly";
  }
}

export function cycleShortLabel(cycle: BillingCycle, customBillingDays?: number): string {
  switch (cycle) {
    case "weekly":
      return "wk";
    case "monthly":
      return "mo";
    case "quarterly":
      return "qtr";
    case "half-yearly":
      return "6mo";
    case "yearly":
      return "yr";
    case "custom":
      return customBillingDays ? `${customBillingDays}d` : "cycle";
    default:
      return "mo";
  }
}

export function formatMoney(amount: number, currency = "INR"): string {
  try {
    return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(Number.isFinite(amount) ? amount : 0);
  } catch {
    return `${currency} ${(Number.isFinite(amount) ? amount : 0).toFixed(2)}`;
  }
}

/**
 * Groups totals by currency so we never silently sum INR + USD as if they had a 1:1 rate.
 */
export function groupTotalsByCurrency(
  subs: Subscription[],
  mode: "month" | "year"
): { currency: string; total: number }[] {
  const active = subs.filter((s) => s.status === "active");
  const totals = new Map<string, number>();

  for (const sub of active) {
    if (sub.isFreeTrial) continue;
    const val = mode === "year" ? annualizedCost(sub) : monthlyEquivalentCost(sub);
    totals.set(sub.currency, (totals.get(sub.currency) || 0) + val);
  }

  return Array.from(totals.entries())
    .map(([currency, total]) => ({ currency, total }))
    .sort((a, b) => b.total - a.total);
}

/**
 * Calculates expected renewals still due in the given month (strictly active, recurring,
 * not already marked paid for that renewal cycle).
 */
export function calculateDueInMonth(
  subs: Subscription[],
  targetMonth: Date = new Date()
): {
  total: number;
  byCurrency: { currency: string; total: number }[];
  renewalCount: number;
  renewingSubs: Subscription[];
  paidThisMonth: number;
  paidByCurrency: { currency: string; total: number }[];
} {
  const start = startOfMonth(targetMonth);
  const end = endOfMonth(targetMonth);
  const byCurrencyMap = new Map<string, number>();
  const paidByCurrencyMap = new Map<string, number>();
  const renewingSubs: Subscription[] = [];
  let renewalCount = 0;

  for (const sub of subs) {
    if (sub.status !== "active") continue;
    if (sub.isFreeTrial) continue;

    // Count already marked paid this month grouped by currency
    if (sub.lastPaidDate && isSameMonthYear(sub.lastPaidDate.slice(0, 10), targetMonth)) {
      paidByCurrencyMap.set(sub.currency, (paidByCurrencyMap.get(sub.currency) || 0) + sub.price);
    }

    const events = generateSubscriptionEvents(sub, start, end).filter((e) => e.type === "renewal");
    if (events.length > 0) {
      renewingSubs.push(sub);
      for (const ev of events) {
        renewalCount += 1;
        byCurrencyMap.set(sub.currency, (byCurrencyMap.get(sub.currency) || 0) + (ev.price ?? sub.price));
      }
    }
  }

  const byCurrency = Array.from(byCurrencyMap.entries()).map(([currency, total]) => ({
    currency,
    total,
  }));

  const paidByCurrency = Array.from(paidByCurrencyMap.entries()).map(([currency, total]) => ({
    currency,
    total,
  }));

  return {
    total: byCurrency[0]?.total ?? 0,
    byCurrency,
    renewalCount,
    renewingSubs,
    paidThisMonth: paidByCurrency[0]?.total ?? 0,
    paidByCurrency,
  };
}

export function getNextUpcomingDate(sub: Subscription): string | null {
  if (sub.status !== "active") return null;
  if (sub.isFreeTrial && sub.trialEndDate) return sub.trialEndDate;
  if (sub.renewalType === "one-time") return sub.endDate || sub.nextRenewalDate || null;
  return sub.nextRenewalDate || sub.endDate || null;
}

export function sortBySoonest(subs: Subscription[]): Subscription[] {
  return [...subs].sort((a, b) => {
    const da = safeParseDate(getNextUpcomingDate(a))?.getTime() ?? Number.MAX_SAFE_INTEGER;
    const db = safeParseDate(getNextUpcomingDate(b))?.getTime() ?? Number.MAX_SAFE_INTEGER;
    return da - db;
  });
}
