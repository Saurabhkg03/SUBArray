import { addMonths, endOfMonth, startOfMonth } from "date-fns";
import type { CalendarEvent, CalendarEventType, Subscription } from "@/types/subscription";
import { advanceByCycle, formatDateISO, safeParseDate } from "./dates";

const MAX_PROJECTIONS = 120;

export function generateSubscriptionEvents(
  sub: Subscription,
  rangeStart: Date,
  rangeEnd: Date
): CalendarEvent[] {
  const events: CalendarEvent[] = [];
  const startKey = formatDateISO(rangeStart);
  const endKey = formatDateISO(rangeEnd);

  const pushIfInRange = (
    date: string | undefined,
    type: CalendarEventType,
    isProjected: boolean,
    suffix: string
  ) => {
    if (!date) return;
    if (date < startKey || date > endKey) return;
    events.push({
      id: `${sub.id}:${type}:${date}:${suffix}`,
      subscriptionId: sub.id,
      subscriptionName: sub.name,
      type,
      date,
      price: type === "renewal" ? sub.price : undefined,
      currency: sub.currency,
      isProjected,
      status: sub.status,
      color: sub.color,
      logo: sub.logo,
      logoUrl: sub.logoUrl,
      icon: sub.icon,
      domain: sub.domain,
      planName: sub.planName,
    });
  };

  // 1. Start date (always shown)
  pushIfInRange(sub.startDate, "start", false, "start");

  // 2. Trial end date
  if (sub.isFreeTrial && sub.trialEndDate && sub.status !== "cancelled") {
    pushIfInRange(sub.trialEndDate, "trial_end", false, "trial");
  }

  // 3. End / Expiry date
  if (sub.endDate) {
    pushIfInRange(
      sub.endDate,
      sub.status === "cancelled" ? "cancelled" : "end",
      false,
      "end"
    );
  }

  // 4. Renewal date & projected future renewals
  // Cancelled subscriptions MUST NOT generate future renewal projections!
  // Paused subscriptions don't generate projected renewals either.
  if (sub.status === "cancelled" && sub.nextRenewalDate && !sub.endDate) {
    pushIfInRange(sub.nextRenewalDate, "cancelled", false, "cancelled");
    return events;
  }

  if (sub.status !== "active" || sub.renewalType === "one-time" || !sub.nextRenewalDate) {
    return events;
  }

  const endBound = sub.endDate && sub.endDate < endKey ? sub.endDate : endKey;
  const anchorDay = sub.anchorDay ?? safeParseDate(sub.nextRenewalDate)?.getDate();

  let cursor = sub.nextRenewalDate;
  let count = 0;

  while (cursor <= endBound && count < MAX_PROJECTIONS) {
    pushIfInRange(cursor, "renewal", count > 0, `r${count}`);
    const nextCursor = advanceByCycle(cursor, sub.billingCycle, sub.customBillingDays, anchorDay);
    if (nextCursor <= cursor) break;
    cursor = nextCursor;
    count += 1;
  }

  return events;
}

export function buildCalendarEvents(
  subs: Subscription[],
  rangeStart: Date,
  rangeEnd: Date,
  activeFilters: Record<"start" | "renewal" | "end", boolean> = {
    start: true,
    renewal: true,
    end: true,
  }
): CalendarEvent[] {
  const all: CalendarEvent[] = [];

  for (const sub of subs) {
    const items = generateSubscriptionEvents(sub, rangeStart, rangeEnd);
    for (const item of items) {
      if (item.type === "start" && !activeFilters.start) continue;
      if (item.type === "renewal" && !activeFilters.renewal) continue;
      if ((item.type === "end" || item.type === "cancelled" || item.type === "trial_end") && !activeFilters.end) {
        continue;
      }
      all.push(item);
    }
  }

  return all.sort((a, b) => a.date.localeCompare(b.date) || a.subscriptionName.localeCompare(b.subscriptionName));
}

export function buildMonthEventsMap(
  subs: Subscription[],
  monthDate: Date,
  activeFilters: Record<"start" | "renewal" | "end", boolean>
): Map<string, CalendarEvent[]> {
  // Include 7 days padding for adjacent month cells visible in calendar grid
  const start = addMonths(startOfMonth(monthDate), -1);
  const end = addMonths(endOfMonth(monthDate), 1);
  const list = buildCalendarEvents(subs, start, end, activeFilters);
  const map = new Map<string, CalendarEvent[]>();

  for (const ev of list) {
    const bucket = map.get(ev.date);
    if (bucket) bucket.push(ev);
    else map.set(ev.date, [ev]);
  }
  return map;
}
