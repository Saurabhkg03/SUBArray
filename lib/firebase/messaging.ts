import { getMessaging, getToken, isSupported, onMessage, type MessagePayload } from "firebase/messaging";
import { deleteDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { getFirebaseApp, isVapidConfigured, vapidKey } from "./config";
import { deviceDoc } from "./firestore";

const DEVICE_ID_KEY = "subarray:device-id";

export function getOrCreateDeviceId(): string {
  if (typeof window === "undefined") return "web-default";
  let existing = window.localStorage.getItem(DEVICE_ID_KEY);
  if (!existing) {
    existing = `web-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    window.localStorage.setItem(DEVICE_ID_KEY, existing);
  }
  return existing;
}

export interface PushSupportStatus {
  supported: boolean;
  permission: NotificationPermission | "unsupported";
  vapidReady: boolean;
  reason?: string;
}

export async function getPushSupportStatus(): Promise<PushSupportStatus> {
  if (typeof window === "undefined") {
    return { supported: false, permission: "unsupported", vapidReady: isVapidConfigured };
  }

  if (!("Notification" in window) || !("serviceWorker" in navigator)) {
    return {
      supported: false,
      permission: "unsupported",
      vapidReady: isVapidConfigured,
      reason: "This browser does not support Web Push notifications.",
    };
  }

  const supported = await isSupported().catch(() => false);
  if (!supported) {
    return {
      supported: false,
      permission: Notification.permission,
      vapidReady: isVapidConfigured,
      reason: "Firebase Cloud Messaging is not supported in this browser context.",
    };
  }

  if (!isVapidConfigured) {
    return {
      supported: true,
      permission: Notification.permission,
      vapidReady: false,
      reason: "Add a valid Web Push VAPID public key to NEXT_PUBLIC_FIREBASE_VAPID_KEY to issue FCM device tokens.",
    };
  }

  return {
    supported: true,
    permission: Notification.permission,
    vapidReady: true,
  };
}

export async function registerDeviceForPush(uid: string): Promise<{
  ok: boolean;
  token?: string;
  error?: string;
}> {
  const status = await getPushSupportStatus();
  if (!status.supported) return { ok: false, error: status.reason };

  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    return {
      ok: false,
      error: "Notification permission was denied. Enable notifications in your browser settings.",
    };
  }

  if (!status.vapidReady) {
    return { ok: false, error: status.reason };
  }

  const app = getFirebaseApp();
  if (!app) return { ok: false, error: "Firebase app is not initialized." };

  try {
    const registration = await navigator.serviceWorker.register("/firebase-messaging-sw.js");
    const messaging = getMessaging(app);
    const token = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: registration,
    });

    if (!token) {
      return { ok: false, error: "Could not obtain an FCM registration token." };
    }

    const deviceId = getOrCreateDeviceId();
    const now = new Date().toISOString();
    await setDoc(
      deviceDoc(uid, deviceId),
      {
        id: deviceId,
        userId: uid,
        token,
        platform: "web",
        userAgent: navigator.userAgent.slice(0, 180),
        notificationsEnabled: true,
        createdAt: now,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    return { ok: true, token };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to register push token.",
    };
  }
}

export async function unregisterDevicePush(uid: string): Promise<void> {
  const deviceId = getOrCreateDeviceId();
  try {
    await deleteDoc(deviceDoc(uid, deviceId));
  } catch {
    // Ignore if document does not exist
  }
}

export async function listenForegroundMessages(
  onPayload: (payload: MessagePayload) => void
): Promise<() => void> {
  if (typeof window === "undefined") return () => undefined;
  const supported = await isSupported().catch(() => false);
  if (!supported) return () => undefined;
  const app = getFirebaseApp();
  if (!app) return () => undefined;
  const messaging = getMessaging(app);
  return onMessage(messaging, onPayload);
}
