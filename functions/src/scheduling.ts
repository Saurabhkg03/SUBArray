import * as admin from "firebase-admin";
import { logger } from "firebase-functions";
import { deliverReminderForUser, type ScheduleRecord } from "./notifications";

const LOCK_DOC_PATH = "systemLocks/reminderSweep";
const LOCK_TTL_MS = 55 * 60 * 1000;
const PAGE_SIZE = 250;
const MAX_PAGES = 4;

async function acquireSweepLock(db: admin.firestore.Firestore): Promise<boolean> {
  const lockRef = db.doc(LOCK_DOC_PATH);
  const now = Date.now();

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(lockRef);
    if (snap.exists) {
      const expiresAt = Number(snap.data()?.expiresAt || 0);
      if (expiresAt > now) {
        return false;
      }
    }
    tx.set(lockRef, {
      lockedAt: new Date(now).toISOString(),
      expiresAt: now + LOCK_TTL_MS,
    });
    return true;
  });
}

export async function runReminderSweep() {
  const db = admin.firestore();
  const acquired = await acquireSweepLock(db);
  if (!acquired) {
    logger.info("Skipping Subarray reminder sweep: another sweep holds the lock");
    return { total: 0, sent: 0, skipped: 0, failed: 0, locked: true };
  }

  // Include +1 day in UTC so users in positive timezones (up to UTC+14) are evaluated
  // against their own local date/preferredTime inside deliverReminderForUser.
  const upperBound = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  logger.info("Running Subarray reminder sweep", { upperBound });

  let total = 0;
  let sent = 0;
  let skipped = 0;
  let failed = 0;

  try {
    let lastDoc: admin.firestore.QueryDocumentSnapshot | null = null;

    for (let page = 0; page < MAX_PAGES; page += 1) {
      let query = db
        .collectionGroup("notificationSchedules")
        .where("status", "==", "pending")
        .where("scheduledFor", "<=", upperBound)
        .orderBy("scheduledFor")
        .limit(PAGE_SIZE);

      if (lastDoc) {
        query = query.startAfter(lastDoc);
      }

      const dueSnap = await query.get();
      if (dueSnap.empty) break;

      total += dueSnap.size;
      for (const docSnap of dueSnap.docs) {
        const data = docSnap.data() as ScheduleRecord;
        const outcome = await deliverReminderForUser(db, { ...data, id: docSnap.id }, docSnap.ref);
        if (outcome === "sent") sent += 1;
        else if (outcome === "skipped") skipped += 1;
        else failed += 1;
      }

      if (dueSnap.size < PAGE_SIZE) break;
      lastDoc = dueSnap.docs[dueSnap.docs.length - 1];
    }

    logger.info("Subarray reminder sweep finished", { total, sent, skipped, failed });
    return { total, sent, skipped, failed };
  } finally {
    await db.doc(LOCK_DOC_PATH).delete().catch(() => undefined);
  }
}
