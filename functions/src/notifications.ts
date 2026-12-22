import * as admin from "firebase-admin";
import { logger } from "firebase-functions";

export interface ScheduleRecord {
  id: string;
  userId: string;
  subscriptionId: string;
  subscriptionName: string;
  eventType: "renewal" | "expiry" | "trial_end";
  eventDate: string;
  daysBefore: number;
  scheduledFor: string;
  amount?: number;
  currency?: string;
  status: "pending" | "processing" | "sent" | "cancelled" | "failed" | "skipped";
  retryCount?: number;
}

function getLocalDateAndTime(timezone: string, now: Date): { localDate: string; localTime: string } {
  let tz = timezone || "UTC";
  try {
    // Validate timezone name
    Intl.DateTimeFormat(undefined, { timeZone: tz });
  } catch {
    tz = "UTC";
  }

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);

  const get = (type: string) => parts.find((p) => p.type === type)?.value || "00";
  const hour = get("hour") === "24" ? "00" : get("hour");
  return {
    localDate: `${get("year")}-${get("month")}-${get("day")}`,
    localTime: `${hour}:${get("minute")}`,
  };
}

function buildMessageText(schedule: ScheduleRecord): { title: string; body: string } {
  const days = schedule.daysBefore;
  const whenText = days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`;
  const priceText =
    schedule.amount !== undefined
      ? ` (${schedule.currency || "INR"} ${schedule.amount})`
      : "";

  if (schedule.eventType === "expiry") {
    return {
      title: `${schedule.subscriptionName} expires ${whenText}`,
      body: `Scheduled end date: ${schedule.eventDate}. Review in Subarray.`,
    };
  }
  if (schedule.eventType === "trial_end") {
    return {
      title: `${schedule.subscriptionName} free trial ends ${whenText}`,
      body: `Trial ending on ${schedule.eventDate}. Decide whether to keep or cancel.`,
    };
  }
  return {
    title: `${schedule.subscriptionName} renews ${whenText}`,
    body: `Expected renewal on ${schedule.eventDate}${priceText}.`,
  };
}

export async function deliverReminderForUser(
  db: admin.firestore.Firestore,
  schedule: ScheduleRecord,
  scheduleRef: admin.firestore.DocumentReference
): Promise<"sent" | "skipped" | "failed"> {
  const logId = `${schedule.id}`;
  const logRef = db.doc(`users/${schedule.userId}/notificationLogs/${logId}`);
  const claimNowIso = new Date().toISOString();

  // Atomically claim the schedule and check idempotency so concurrent sweeps
  // cannot send duplicate notifications.
  const claimResult = await db.runTransaction(async (tx) => {
    const [existingLog, currentSchedule] = await Promise.all([
      tx.get(logRef),
      tx.get(scheduleRef),
    ]);

    if (existingLog.exists) {
      tx.update(scheduleRef, {
        status: "sent",
        updatedAt: claimNowIso,
      });
      return "already_sent" as const;
    }

    if (!currentSchedule.exists || currentSchedule.data()?.status !== "pending") {
      return "not_pending" as const;
    }

    tx.update(scheduleRef, {
      status: "processing",
      updatedAt: claimNowIso,
    });
    return "claimed" as const;
  });

  if (claimResult !== "claimed") {
    return "skipped";
  }

  // Respect user's global notification preferences and timezone
  const prefsSnap = await db.doc(`users/${schedule.userId}/notificationSettings/preferences`).get();
  if (prefsSnap.exists) {
    const prefs = prefsSnap.data() || {};
    const disabled =
      prefs.enabled === false ||
      (schedule.eventType === "renewal" && prefs.renewalReminders === false) ||
      (schedule.eventType === "expiry" && prefs.expiryReminders === false) ||
      (schedule.eventType === "trial_end" && prefs.trialReminders === false);

    if (disabled) {
      await scheduleRef.update({
        status: "skipped",
        updatedAt: new Date().toISOString(),
      });
      return "skipped";
    }

    const userTimezone = typeof prefs.timezone === "string" ? prefs.timezone : "UTC";
    const preferredTime =
      typeof prefs.preferredTime === "string" && /^\d{2}:\d{2}$/.test(prefs.preferredTime)
        ? prefs.preferredTime
        : "09:00";
    const { localDate, localTime } = getLocalDateAndTime(userTimezone, new Date());

    // Defer delivery until the user's local scheduled date and preferred time
    if (
      localDate < schedule.scheduledFor ||
      (localDate === schedule.scheduledFor && localTime < preferredTime)
    ) {
      await scheduleRef.update({
        status: "pending",
        updatedAt: new Date().toISOString(),
      });
      return "skipped";
    }
  }

  // Verify the subscription is still active
  const subSnap = await db.doc(`users/${schedule.userId}/subscriptions/${schedule.subscriptionId}`).get();
  if (!subSnap.exists || subSnap.data()?.status !== "active") {
    await scheduleRef.update({
      status: "cancelled",
      updatedAt: new Date().toISOString(),
    });
    return "skipped";
  }

  // Load device FCM tokens
  const devicesSnap = await db
    .collection(`users/${schedule.userId}/devices`)
    .where("notificationsEnabled", "==", true)
    .get();

  const tokens: { docRef: admin.firestore.DocumentReference; token: string }[] = [];
  for (const d of devicesSnap.docs) {
    const tok = d.data().token;
    if (typeof tok === "string" && tok.length > 10) {
      tokens.push({ docRef: d.ref, token: tok });
    }
  }

  if (tokens.length === 0) {
    await scheduleRef.update({
      status: "skipped",
      updatedAt: new Date().toISOString(),
    });
    return "skipped";
  }

  const { title, body } = buildMessageText(schedule);

  try {
    const response = await admin.messaging().sendEachForMulticast({
      tokens: tokens.map((t) => t.token),
      notification: { title, body },
      data: {
        subscriptionId: schedule.subscriptionId,
        eventType: schedule.eventType,
        eventDate: schedule.eventDate,
        url: `/subscriptions/${schedule.subscriptionId}`,
      },
      webpush: {
        fcmOptions: {
          link: `/subscriptions/${schedule.subscriptionId}`,
        },
      },
    });

    // Clean up invalid / expired device tokens automatically
    const cleanupPromises: Promise<unknown>[] = [];
    response.responses.forEach((res, idx) => {
      if (!res.success && res.error) {
        const code = res.error.code;
        if (
          code === "messaging/registration-token-not-registered" ||
          code === "messaging/invalid-registration-token"
        ) {
          cleanupPromises.push(tokens[idx].docRef.delete());
        }
      }
    });
    await Promise.all(cleanupPromises);

    const nowIso = new Date().toISOString();
    if (response.successCount > 0) {
      await logRef.set({
        id: logId,
        userId: schedule.userId,
        subscriptionId: schedule.subscriptionId,
        eventType: schedule.eventType,
        eventDate: schedule.eventDate,
        successCount: response.successCount,
        failureCount: response.failureCount,
        sentAt: nowIso,
      });

      await scheduleRef.update({
        status: "sent",
        updatedAt: nowIso,
      });

      return "sent";
    }

    // Do not write notificationLogs when 0 messages succeeded so retries are not blocked
    const retries = (schedule.retryCount || 0) + 1;
    await scheduleRef.update({
      retryCount: retries,
      status: retries >= 3 ? "failed" : "pending",
      updatedAt: nowIso,
    });

    return "failed";
  } catch (err) {
    logger.error("FCM delivery failed", { scheduleId: schedule.id, err });
    const retries = (schedule.retryCount || 0) + 1;
    await scheduleRef.update({
      retryCount: retries,
      status: retries >= 3 ? "failed" : "pending",
      updatedAt: new Date().toISOString(),
    });
    return "failed";
  }
}
