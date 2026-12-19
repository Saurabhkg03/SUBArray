import {
  addDays,
  addMonths,
  addWeeks,
  differenceInCalendarDays,
  format,
  getDaysInMonth,
  isValid,
  parseISO,
  setDate,
  startOfDay,
} from "date-fns";
import type { BillingCycle } from "@/types/subscription";

export function todayISO(): string {
  return format(new Date(), "yyyy-MM-dd");
}

export function safeParseDate(value?: string | null): Date | null {
  if (!value) return null;
  const parsed = parseISO(value);
  return isValid(parsed) ? startOfDay(parsed) : null;
}

export function formatDateISO(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

export function formatDisplayDate(value?: string | null, pattern = "d MMM yyyy"): string {
  const parsed = safeParseDate(value);
  return parsed ? format(parsed, pattern) : "—";
}

/**
 * Adds months while preserving an optional month-end anchor day.
 * E.g. Jan 31 + 1 month -> Feb 28 (or Feb 29 on leap years), then +1 month -> Mar 31.
 */
export function addMonthsAnchored(date: Date, months: number, anchorDay?: number): Date {
  const targetDay = anchorDay ?? date.getDate();
  const base = new Date(date.getFullYear(), date.getMonth() + months, 1, 12, 0, 0);
  const maxDay = getDaysInMonth(base);
  return startOfDay(setDate(base, Math.min(targetDay, maxDay)));
}

export function advanceByCycle(
  dateValue: string,
  cycle: BillingCycle,
  customBillingDays?: number,
  anchorDay?: number
): string {
  const parsed = safeParseDate(dateValue);
  if (!parsed) return todayISO();

  const effectiveAnchor = anchorDay ?? parsed.getDate();

  switch (cycle) {
    case "weekly":
      return formatDateISO(addWeeks(parsed, 1));
    case "monthly":
      return formatDateISO(addMonthsAnchored(parsed, 1, effectiveAnchor));
    case "quarterly":
      return formatDateISO(addMonthsAnchored(parsed, 3, effectiveAnchor));
    case "half-yearly":
      return formatDateISO(addMonthsAnchored(parsed, 6, effectiveAnchor));
    case "yearly":
      return formatDateISO(addMonthsAnchored(parsed, 12, effectiveAnchor));
    case "custom": {
      const days = Math.max(1, Number(customBillingDays) || 30);
      return formatDateISO(addDays(parsed, days));
    }
    default:
      return formatDateISO(addMonthsAnchored(parsed, 1, effectiveAnchor));
  }
}

export function daysUntilDate(dateValue?: string | null, referenceDate = new Date()): number | null {
  const parsed = safeParseDate(dateValue);
  if (!parsed) return null;
  return differenceInCalendarDays(parsed, startOfDay(referenceDate));
}

export function formatRelativeDays(dateValue?: string | null, referenceDate = new Date()): string {
  const diff = daysUntilDate(dateValue, referenceDate);
  if (diff === null) return "No date set";
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "1 day overdue";
  if (diff < 0) return `${Math.abs(diff)} days overdue`;
  return `${diff} days left`;
}

export function isSameMonthYear(dateValue: string | undefined, monthDate: Date): boolean {
  const parsed = safeParseDate(dateValue);
  if (!parsed) return false;
  return parsed.getFullYear() === monthDate.getFullYear() && parsed.getMonth() === monthDate.getMonth();
}

export function getProgressPercent(
  startDate?: string,
  nextRenewalDate?: string,
  billingCycle: BillingCycle = "monthly",
  customBillingDays?: number
): number {
  const daysLeft = daysUntilDate(nextRenewalDate);
  if (daysLeft === null) return 0;
  if (daysLeft <= 0) return 100;

  const start = safeParseDate(startDate);
  const next = safeParseDate(nextRenewalDate);
  if (start && next && next > start) {
    const total = Math.max(1, differenceInCalendarDays(next, start));
    const elapsed = Math.max(0, total - daysLeft);
    return Math.min(100, Math.max(6, Math.round((elapsed / total) * 100)));
  }

  const cycleDays =
    billingCycle === "weekly"
      ? 7
      : billingCycle === "monthly"
      ? 30
      : billingCycle === "quarterly"
      ? 90
      : billingCycle === "half-yearly"
      ? 182
      : billingCycle === "yearly"
      ? 365
      : Math.max(1, customBillingDays || 30);

  return Math.min(100, Math.max(6, Math.round(((cycleDays - Math.min(cycleDays, daysLeft)) / cycleDays) * 100)));
}
