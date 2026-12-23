import * as admin from "firebase-admin";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { onDocumentDeleted } from "firebase-functions/v2/firestore";
import { runReminderSweep } from "./scheduling";

if (!admin.apps.length) {
  admin.initializeApp();
}

/**
 * Hourly scheduled sweep so users in different timezones receive due reminders
 * reliably and idempotently without relying on an open browser tab.
 */
export const processSubscriptionReminders = onSchedule("every 60 minutes", async () => {
  await runReminderSweep();
});

/**
 * Server-side safety net: whenever a subscription document is deleted,
 * remove all of its pending notification schedules.
 */
export const cleanupSubscriptionSchedules = onDocumentDeleted(
  "users/{uid}/subscriptions/{subscriptionId}",
  async (event) => {
    const { uid, subscriptionId } = event.params;
    const db = admin.firestore();
    const snap = await db
      .collection(`users/${uid}/notificationSchedules`)
      .where("subscriptionId", "==", subscriptionId)
      .where("status", "==", "pending")
      .get();

    if (snap.empty) return;
    const BATCH_LIMIT = 450;
    for (let i = 0; i < snap.docs.length; i += BATCH_LIMIT) {
      const batch = db.batch();
      snap.docs.slice(i, i + BATCH_LIMIT).forEach((doc) => batch.delete(doc.ref));
      await batch.commit();
    }
  }
);
