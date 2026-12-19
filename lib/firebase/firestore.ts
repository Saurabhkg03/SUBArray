import { collection, doc, type DocumentData } from "firebase/firestore";
import { getFirebaseDb } from "./config";

export function requireDb() {
  const db = getFirebaseDb();
  if (!db) {
    throw new Error("Firebase Firestore is not configured.");
  }
  return db;
}

export function userDoc(uid: string) {
  return doc(requireDb(), "users", uid);
}

export function subscriptionsCol(uid: string) {
  return collection(requireDb(), "users", uid, "subscriptions");
}

export function subscriptionDoc(uid: string, subscriptionId: string) {
  return doc(requireDb(), "users", uid, "subscriptions", subscriptionId);
}

export function renewalHistoryCol(uid: string) {
  return collection(requireDb(), "users", uid, "renewalHistory");
}

export function renewalHistoryDoc(uid: string, renewalId: string) {
  return doc(requireDb(), "users", uid, "renewalHistory", renewalId);
}

export function profileSettingsDoc(uid: string) {
  return doc(requireDb(), "users", uid, "profile", "settings");
}

export function dashboardSettingsDoc(uid: string) {
  return doc(requireDb(), "users", uid, "dashboardSettings", "preferences");
}

export function notificationSettingsDoc(uid: string) {
  return doc(requireDb(), "users", uid, "notificationSettings", "preferences");
}

export function devicesCol(uid: string) {
  return collection(requireDb(), "users", uid, "devices");
}

export function deviceDoc(uid: string, deviceId: string) {
  return doc(requireDb(), "users", uid, "devices", deviceId);
}

export function notificationSchedulesCol(uid: string) {
  return collection(requireDb(), "users", uid, "notificationSchedules");
}

export function notificationLogsCol(uid: string) {
  return collection(requireDb(), "users", uid, "notificationLogs");
}

export function serializeTimestamps<T = Record<string, unknown>>(data: DocumentData): T {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (
      value &&
      typeof value === "object" &&
      "toDate" in value &&
      typeof (value as { toDate?: unknown }).toDate === "function"
    ) {
      result[key] = (value as { toDate: () => Date }).toDate().toISOString();
    } else if (value && typeof value === "object" && !Array.isArray(value)) {
      result[key] = serializeTimestamps(value as DocumentData);
    } else {
      result[key] = value;
    }
  }
  return result as T;
}
