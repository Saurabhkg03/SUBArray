import {
  doc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from "firebase/firestore";
import { addDays, format } from "date-fns";
import type {
  NotificationPreferences,
  NotificationSchedule,
  Subscription,
} from "@/types/subscription";
import {
  notificationSchedulesCol,
  notificationSettingsDoc,
  requireDb,
  serializeTimestamps,
} from "@/lib/firebase/firestore";
import { safeParseDate } from "@/lib/calculations/dates";
import { stripUndefined } from "@/lib/utils";

export const DEFAULT_NOTIFICATION_PREFS: NotificationPreferences = {
  enabled: true,
  renewalReminders: true,
  expiryReminders: true,
  trialReminders: true,
  defaultDaysBefore: [7, 3, 1],
  onEventDate: true,
  preferredTime: "09:00",
  timezone:
    typeof Intl !== "undefined"
      ? Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata"
      : "Asia/Kolkata",
  updatedAt: new Date().toISOString(),
};

export function subscribeToNotificationPreferences(
  uid: string,
  onData: (prefs: NotificationPreferences) => void
): Unsubscribe {
  return onSnapshot(
    notificationSettingsDoc(uid),
    (snap) => {
      if (!snap.exists()) {
        onData(DEFAULT_NOTIFICATION_PREFS);
        return;
      }
      const data = serializeTimestamps<Partial<NotificationPreferences>>(snap.data());
      onData({ ...DEFAULT_NOTIFICATION_PREFS, ...data });
    },
    () => onData(DEFAULT_NOTIFICATION_PREFS)
  );
}

export async function saveNotificationPreferences(
  uid: string,
  prefs: Partial<NotificationPreferences>
): Promise<void> {
  await setDoc(
    notificationSettingsDoc(uid),
    stripUndefined({
      ...prefs,
      updatedAt: new Date().toISOString(),
    }),
    { merge: true }
  );
}

function buildDesiredSchedules(uid: string, sub: Subscription): NotificationSchedule[] {
  // Paused, cancelled, or expired subscriptions NEVER generate ordinary reminders.
  if (sub.status !== "active" || !sub.reminderSettings.enabled) return [];

  const schedules: NotificationSchedule[] = [];
  const todayStr = format(new Date(), "yyyy-MM-dd");
  const nowIso = new Date().toISOString();

  const offsets = [...new Set(sub.reminderSettings.daysBefore)].filter((n) => n > 0);
  if (sub.reminderSettings.onEventDate) offsets.push(0);

  const addForEvent = (
    eventType: NotificationSchedule["eventType"],
    eventDate?: string
  ) => {
    const parsed = safeParseDate(eventDate);
    if (!parsed || !eventDate) return;

    for (const daysBefore of offsets) {
      const scheduledFor = format(addDays(parsed, -daysBefore), "yyyy-MM-dd");
      if (scheduledFor < todayStr) continue;

      const scheduleId = `${sub.id}__${eventType}__${eventDate}__d${daysBefore}`;
      schedules.push({
        id: scheduleId,
        userId: uid,
        subscriptionId: sub.id,
        subscriptionName: sub.name,
        eventType,
        eventDate,
        daysBefore,
        scheduledFor,
        amount: eventType === "renewal" ? sub.price : undefined,
        currency: sub.currency,
        status: "pending",
        retryCount: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }
  };

  if (sub.renewalType === "recurring" && sub.nextRenewalDate) {
    addForEvent("renewal", sub.nextRenewalDate);
  }
  if (sub.endDate) {
    addForEvent("expiry", sub.endDate);
  }
  if (sub.isFreeTrial && sub.trialEndDate) {
    addForEvent("trial_end", sub.trialEndDate);
  }

  return schedules;
}

/**
 * Replaces obsolete pending schedules for a subscription with idempotent schedules
 * keyed by `{subId}__{eventType}__{eventDate}__d{daysBefore}`.
 */
export async function syncSubscriptionSchedules(
  uid: string,
  sub: Subscription
): Promise<void> {
  const db = requireDb();
  const desired = buildDesiredSchedules(uid, sub);
  const desiredIds = new Set(desired.map((s) => s.id));

  const q = query(
    notificationSchedulesCol(uid),
    where("subscriptionId", "==", sub.id)
  );
  const existingSnap = await getDocs(q);
  const batch = writeBatch(db);

  for (const docSnap of existingSnap.docs) {
    const data = docSnap.data();
    if (data.status === "pending" && !desiredIds.has(docSnap.id)) {
      batch.delete(docSnap.ref);
    }
  }

  for (const item of desired) {
    const ref = doc(notificationSchedulesCol(uid), item.id);
    // Keep already-sent schedules untouched so we never duplicate a notification
    const existing = existingSnap.docs.find((d) => d.id === item.id);
    if (existing && existing.data().status === "sent") continue;
    batch.set(ref, stripUndefined({ ...item }), { merge: true });
  }

  await batch.commit();
}

export async function cancelSubscriptionSchedules(
  uid: string,
  subscriptionId: string
): Promise<void> {
  const db = requireDb();
  const q = query(
    notificationSchedulesCol(uid),
    where("subscriptionId", "==", subscriptionId)
  );
  const snap = await getDocs(q);
  if (snap.empty) return;

  const batch = writeBatch(db);
  for (const docSnap of snap.docs) {
    if (docSnap.data().status === "pending") {
      batch.delete(docSnap.ref);
    }
  }
  await batch.commit();
}
