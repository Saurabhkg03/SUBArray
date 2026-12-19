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
  status: "pending" | "sent" | "cancelled" | "failed";
  retryCount?: number;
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

  // Idempotency check: never send duplicate notifications
  const existingLog = await logRef.get();
  if (existingLog.exists) {
    await scheduleRef.update({
      status: "sent",
      updatedAt: new Date().toISOString(),
    });
    return "skipped";
  }

  // Respect user's global notification preferences
  const prefsSnap = await db.doc(`users/${schedule.userId}/notificationSettings/preferences`).get();
  if (prefsSnap.exists) {
    const prefs = prefsSnap.data() || {};
    if (prefs.enabled === false) return "skipped";
    if (schedule.eventType === "renewal" && prefs.renewalReminders === false) return "skipped";
    if (schedule.eventType === "expiry" && prefs.expiryReminders === false) return "skipped";
    if (schedule.eventType === "trial_end" && prefs.trialReminders === false) return "skipped";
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
      status: response.successCount > 0 ? "sent" : "failed",
      updatedAt: nowIso,
    });

    return response.successCount > 0 ? "sent" : "failed";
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
