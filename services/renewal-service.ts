import {
  onSnapshot,
  orderBy,
  query,
  setDoc,
  where,
  type Unsubscribe,
} from "firebase/firestore";
import type { RenewalHistory, Subscription } from "@/types/subscription";
import {
  renewalHistoryCol,
  renewalHistoryDoc,
  serializeTimestamps,
} from "@/lib/firebase/firestore";
import { generateId, stripUndefined } from "@/lib/utils";

export function subscribeToRenewalHistory(
  uid: string,
  subscriptionId: string,
  onData: (items: RenewalHistory[]) => void
): Unsubscribe {
  const q = query(
    renewalHistoryCol(uid),
    where("subscriptionId", "==", subscriptionId),
    orderBy("createdAt", "desc")
  );
  let fallbackUnsub: Unsubscribe | undefined;
  const primaryUnsub = onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => {
        const s = serializeTimestamps<RenewalHistory>(d.data());
        return { ...s, id: d.id };
      });
      onData(items);
    },
    () => {
      // Fallback without compound index if index is not deployed yet
      const fallbackQ = query(
        renewalHistoryCol(uid),
        where("subscriptionId", "==", subscriptionId)
      );
      fallbackUnsub?.();
      fallbackUnsub = onSnapshot(fallbackQ, (snapshot) => {
        const items = snapshot.docs
          .map((d) => ({ ...serializeTimestamps<RenewalHistory>(d.data()), id: d.id }))
          .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
        onData(items);
      });
    }
  );
  return () => {
    primaryUnsub();
    fallbackUnsub?.();
  };
}

export async function recordRenewalEvent(
  uid: string,
  sub: Subscription,
  eventKind: "renewal" | "payment",
  paymentStatus: "paid" | "unconfirmed",
  renewalDate: string,
  notes?: string
): Promise<RenewalHistory> {
  const id = generateId("ren");
  const entry: RenewalHistory = {
    id,
    userId: uid,
    subscriptionId: sub.id,
    subscriptionName: sub.name,
    amount: sub.price,
    currency: sub.currency,
    renewalDate,
    paymentStatus,
    eventKind,
    notes,
    createdAt: new Date().toISOString(),
  };

  await setDoc(renewalHistoryDoc(uid, id), stripUndefined({ ...entry }));
  return entry;
}
