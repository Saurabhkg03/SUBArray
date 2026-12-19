import * as admin from "firebase-admin";
import { logger } from "firebase-functions";
import { deliverReminderForUser, type ScheduleRecord } from "./notifications";

export async function runReminderSweep() {
  const db = admin.firestore();
  const today = new Date().toISOString().slice(0, 10);

  logger.info("Running Subarray reminder sweep", { today });

  const dueSnap = await db
    .collectionGroup("notificationSchedules")
    .where("status", "==", "pending")
    .where("scheduledFor", "<=", today)
    .limit(250)
    .get();

  let sent = 0;
  let skipped = 0;
  let failed = 0;

  for (const docSnap of dueSnap.docs) {
    const data = docSnap.data() as ScheduleRecord;
    const outcome = await deliverReminderForUser(db, { ...data, id: docSnap.id }, docSnap.ref);
    if (outcome === "sent") sent += 1;
    else if (outcome === "skipped") skipped += 1;
    else failed += 1;
  }

  logger.info("Subarray reminder sweep finished", {
    total: dueSnap.size,
    sent,
    skipped,
    failed,
  });

  return { total: dueSnap.size, sent, skipped, failed };
}
