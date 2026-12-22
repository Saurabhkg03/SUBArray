import {
  deleteDoc,
  getDocs,
  onSnapshot,
  serverTimestamp,
  setDoc,
  writeBatch,
  type Unsubscribe,
} from "firebase/firestore";
import type { Subscription } from "@/types/subscription";
import { stripUndefined } from "@/lib/utils";
import {
  requireDb,
  serializeTimestamps,
  subscriptionDoc,
  subscriptionsCol,
} from "@/lib/firebase/firestore";
import {
  cancelSubscriptionSchedules,
  syncSubscriptionSchedules,
} from "./notification-service";

export function normalizeSubscriptionRecord(
  id: string,
  userId: string,
  raw: Record<string, unknown>
): Subscription {
  const rs = (raw.reminderSettings as Record<string, unknown>) || {};
  const legacyDays = Array.isArray(raw.reminderDays)
    ? (raw.reminderDays as number[])
    : undefined;

  return {
    id,
    userId: String(raw.userId || userId),
    name: String(raw.name || "Untitled subscription"),
    logo: raw.logo ? String(raw.logo) : undefined,
    logoUrl: raw.logoUrl ? String(raw.logoUrl) : undefined,
    logoPendingUpload: Boolean(raw.logoPendingUpload),
    icon: raw.icon ? String(raw.icon) : undefined,
    domain: raw.domain ? String(raw.domain) : undefined,
    color: String(raw.color || "#ffffff"),
    category: String(raw.category || "Other"),
    planName: raw.planName ? String(raw.planName) : undefined,
    description: raw.description ? String(raw.description) : undefined,
    notes: raw.notes ? String(raw.notes) : undefined,
    paymentMethodLabel: raw.paymentMethodLabel ? String(raw.paymentMethodLabel) : undefined,
    price: Number(raw.price || 0),
    currency: String(raw.currency || "INR"),
    billingCycle: (raw.billingCycle as Subscription["billingCycle"]) || "monthly",
    customBillingDays: raw.customBillingDays ? Number(raw.customBillingDays) : undefined,
    startDate: String(raw.startDate || new Date().toISOString().slice(0, 10)),
    nextRenewalDate: raw.nextRenewalDate ? String(raw.nextRenewalDate) : undefined,
    endDate: raw.endDate ? String(raw.endDate) : undefined,
    anchorDay: raw.anchorDay ? Number(raw.anchorDay) : undefined,
    renewalType: raw.renewalType === "one-time" ? "one-time" : "recurring",
    status: (raw.status as Subscription["status"]) || "active",
    isFreeTrial: Boolean(raw.isFreeTrial),
    trialEndDate: raw.trialEndDate ? String(raw.trialEndDate) : undefined,
    reminderSettings: {
      enabled: rs.enabled !== undefined ? Boolean(rs.enabled) : raw.reminderEnabled !== false,
      daysBefore: Array.isArray(rs.daysBefore)
        ? (rs.daysBefore as number[]).map(Number).filter((n) => n > 0)
        : legacyDays || [7, 3, 1],
      onEventDate: rs.onEventDate !== undefined ? Boolean(rs.onEventDate) : raw.onEventDate !== false,
    },
    tags: Array.isArray(raw.tags) ? raw.tags.map(String).filter(Boolean) : [],
    isDemo: Boolean(raw.isDemo),
    lastPaidDate: raw.lastPaidDate ? String(raw.lastPaidDate) : undefined,
    createdAt: String(raw.createdAt || new Date().toISOString()),
    updatedAt: String(raw.updatedAt || new Date().toISOString()),
  };
}

export function subscribeToSubscriptions(
  uid: string,
  onData: (subs: Subscription[], fromCache: boolean, hasPendingWrites: boolean) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    subscriptionsCol(uid),
    { includeMetadataChanges: true },
    (snapshot) => {
      const items = snapshot.docs.map((docSnap) => {
        const serialized = serializeTimestamps(docSnap.data());
        return normalizeSubscriptionRecord(docSnap.id, uid, serialized);
      });
      items.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
      onData(items, snapshot.metadata.fromCache, snapshot.metadata.hasPendingWrites);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export async function saveSubscription(uid: string, sub: Subscription): Promise<void> {
  const now = new Date().toISOString();
  const payload = stripUndefined({
    ...sub,
    userId: uid,
    createdAt: sub.createdAt || now,
    updatedAt: now,
  });

  await setDoc(
    subscriptionDoc(uid, sub.id),
    {
      ...payload,
      updatedAtServer: serverTimestamp(),
    },
    { merge: true }
  );

  // Best-effort idempotent reminder schedule sync
  await syncSubscriptionSchedules(uid, { ...sub, userId: uid, updatedAt: now }).catch(() => undefined);
}

export async function deleteSubscription(uid: string, subscriptionId: string): Promise<void> {
  await deleteDoc(subscriptionDoc(uid, subscriptionId));
  await cancelSubscriptionSchedules(uid, subscriptionId).catch(() => undefined);
}

const BATCH_LIMIT = 450;

export async function batchSaveSubscriptions(uid: string, subs: Subscription[]): Promise<void> {
  const db = requireDb();
  const now = new Date().toISOString();

  for (let i = 0; i < subs.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db);
    for (const sub of subs.slice(i, i + BATCH_LIMIT)) {
      const payload = stripUndefined({
        ...sub,
        userId: uid,
        createdAt: sub.createdAt || now,
        updatedAt: now,
      });
      batch.set(
        subscriptionDoc(uid, sub.id),
        { ...payload, updatedAtServer: serverTimestamp() },
        { merge: true }
      );
    }
    await batch.commit();
  }

  // Best-effort idempotent reminder schedule sync for batch-saved / imported subs
  await Promise.allSettled(
    subs.map((sub) =>
      syncSubscriptionSchedules(uid, { ...sub, userId: uid, updatedAt: now })
    )
  );
}

export async function removeDemoSubscriptions(uid: string): Promise<number> {
  const db = requireDb();
  const snap = await getDocs(subscriptionsCol(uid));
  const demoDocs = snap.docs.filter((d) => Boolean(d.data().isDemo) || d.id.startsWith("demo-"));
  if (!demoDocs.length) return 0;

  for (let i = 0; i < demoDocs.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db);
    for (const docSnap of demoDocs.slice(i, i + BATCH_LIMIT)) {
      batch.delete(docSnap.ref);
    }
    await batch.commit();
  }
  return demoDocs.length;
}

export async function clearAllSubscriptions(uid: string): Promise<void> {
  const db = requireDb();
  const snap = await getDocs(subscriptionsCol(uid));
  if (snap.empty) return;

  for (let i = 0; i < snap.docs.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db);
    for (const docSnap of snap.docs.slice(i, i + BATCH_LIMIT)) {
      batch.delete(docSnap.ref);
    }
    await batch.commit();
  }
}
